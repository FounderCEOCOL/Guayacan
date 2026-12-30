import { and, eq, isNull, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activity, epmBills, epmMailbox, meters, properties, readings, tenants, units } from "@/db/schema";
import { type Consumption, METERED, type Service } from "@/domain/allocation";
import {
  type IsoDate, type Period, addDays, addMonths, addPeriods, dateIn, daysInPeriod, diffDays, lastDay, maxDate, minDate, periodOf,
} from "@/domain/dates";
import { renderEpmBill } from "@/domain/epm-bill";
import { contractsIn, ensureCharge, registerPayment } from "@/features/billing";
import type { Ctx } from "@/features/context";
import { createContract, listContracts, markUnitReady, registerExit, registerNotice, renewContract, renewalTerms } from "@/features/contracts";
import { listCharges } from "@/features/ledger";
import { saveReadings, syncEpm } from "@/features/utilities";
import { buildBill } from "./epm";
import { cosigner, people } from "./people";
import { type PropertySeed, type StaySeed, type UnitSeed, portfolio } from "./portfolio";

const HISTORY_MONTHS = 25;
const ACTIVITY_DAYS = 75;

/** Same inputs, same number: the demo looks alike for everyone on a given day. */
function noise(...parts: (string | number)[]): number {
  let hash = 2166136261;
  for (const char of parts.join("|")) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822519);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

interface UnitState {
  id: number;
  propertyId: number;
  seed: UnitSeed;
  property: PropertySeed;
  meters: { id: number; service: Service }[];
  value: Record<Service, number>;
}

/** A month of normal use for the people living there. */
function monthlyUse(unit: UnitState, stay: StaySeed, service: Service, period: Period): number {
  const isShop = unit.seed.kind === "commercial";
  const base = {
    energy: isShop ? 210 : 62 + 31 * stay.occupants,
    water: isShop ? 5.5 : 3.2 + 3.1 * stay.occupants,
    gas: 3.8 + 2.4 * stay.occupants,
  }[service];
  const habit = 0.88 + 0.24 * noise(unit.id, service);
  const month = 0.93 + 0.14 * noise(unit.id, service, period);
  return base * habit * month;
}

const roundReading = (service: Service, value: number) => (service === "energy" ? Math.round(value) : Math.round(value * 10) / 10);

const moveInOf = (stay: StaySeed, today: IsoDate): IsoDate =>
  stay.from
    ? dateIn(addPeriods(periodOf(today), -stay.from.monthsAgo), stay.from.day)
    : addMonths(addDays(today, stay.endsIn!.days + 1), -12 * stay.endsIn!.years);

function moveOutOf(stay: StaySeed, today: IsoDate): IsoDate | null {
  if (!stay.exit) return null;
  const period = addPeriods(periodOf(today), -stay.exit.monthsAgo);
  return stay.exit.day === "last" ? lastDay(period) : dateIn(period, stay.exit.day);
}

/**
 * Replays two years of business, day by day, through the same operations the
 * screens use. Every balance in the demo is therefore a result of the rules,
 * not a number typed here.
 */
export function seedDemo(db: Db, today: IsoDate): void {
  const at = (date: IsoDate, actor: string): Ctx => ({ db, today: date, time: "09:00", actor });
  const currentPeriod = periodOf(today);
  const firstPeriod = addPeriods(currentPeriod, -HISTORY_MONTHS);
  const lastClosed = addPeriods(currentPeriod, -1);

  const tenantIds = people.map((person) => db.insert(tenants).values(person).returning({ id: tenants.id }).get().id);
  const propertyIds = new Map<PropertySeed, number>();
  const unitStates: UnitState[] = [];
  for (const seed of portfolio) {
    const { units: unitSeeds, name, address, neighborhood, commune, stratum, epmContract } = seed;
    const propertyId = db
      .insert(properties)
      .values({ name, address, neighborhood, commune, stratum, epmContract })
      .returning({ id: properties.id })
      .get().id;
    propertyIds.set(seed, propertyId);
    for (const unit of unitSeeds) {
      const { code, kind, bedrooms, areaM2, listRent } = unit;
      const unitId = db.insert(units).values({ propertyId, code, kind, bedrooms, areaM2, listRent }).returning({ id: units.id }).get().id;
      const services = kind === "commercial" ? METERED.filter((s) => s !== "gas") : [...METERED];
      const state: UnitState = { id: unitId, propertyId, seed: unit, property: seed, meters: [], value: { energy: 0, water: 0, gas: 0 } };
      for (const service of services) {
        const serial = `${service[0]!.toUpperCase()}-${epmContract.slice(-3)}${String(unitId).padStart(3, "0")}`;
        const meterId = db.insert(meters).values({ unitId, service, serial }).returning({ id: meters.id }).get().id;
        const value = roundReading(service, (service === "energy" ? 9000 : 700) * (0.3 + noise(unitId, service, "start")));
        const readOn = lastDay(addPeriods(firstPeriod, -1));
        db.insert(readings).values({ meterId, period: periodOf(readOn), readOn, kind: "initial", previousValue: value, value }).run();
        state.meters.push({ id: meterId, service });
        state.value[service] = value;
      }
      unitStates.push(state);
    }
  }

  const contractIds = new Map<StaySeed, number>();
  const stays = unitStates.flatMap((unit) =>
    unit.seed.stays.map((stay) => ({ unit, stay, moveIn: moveInOf(stay, today), moveOut: moveOutOf(stay, today) })),
  );
  const used = new Map<string, Consumption>();

  /** Moves the unit's meters forward to a date and returns the new values. */
  const advance = (unit: UnitState, stay: StaySeed | null, from: IsoDate, to: IsoDate) => {
    const period = periodOf(to);
    const key = `${unit.propertyId}|${period}`;
    const total = used.get(key) ?? { energy: 0, water: 0, gas: 0 };
    const values: Record<number, number> = {};
    for (const meter of unit.meters) {
      const share = Math.max(0, diffDays(from, to)) / daysInPeriod(period);
      const use = stay ? monthlyUse(unit, stay, meter.service, period) * share : meter.service === "energy" ? 4 * share : 0;
      const next = roundReading(meter.service, unit.value[meter.service] + use);
      total[meter.service] += next - unit.value[meter.service];
      unit.value[meter.service] = next;
      values[meter.id] = next;
    }
    used.set(key, total);
    return values;
  };

  for (let period = firstPeriod; period <= currentPeriod; period = addPeriods(period, 1)) {
    const previous = addPeriods(period, -1);
    const start = `${period}-01`;
    const readUpTo = new Map<number, IsoDate>(unitStates.map((unit) => [unit.id, lastDay(previous)]));

    for (const contract of contractsIn(at(start, "Sistema"), period)) ensureCharge(at(start, "Sistema"), contract, period);

    if (previous >= firstPeriod) {
      const receivedOn = minDate(dateIn(period, 3), today);
      // The open property goes last: its bill of last month stays unread, for the
      // visitor to import, and a later sync would pick it up.
      for (const property of portfolio.toSorted((a, b) => Number(a.openMonth ?? false) - Number(b.openMonth ?? false))) {
        const bill = buildBill(property, previous, used.get(`${propertyIds.get(property)}|${previous}`)!, today);
        db.insert(epmMailbox)
          .values({ receivedOn, subject: `Tu factura EPM de ${previous}, contrato ${bill.epmContract}`, body: renderEpmBill(bill) })
          .run();
        if (!(property.openMonth && previous === lastClosed)) syncEpm(at(receivedOn, "Sistema"));
      }
      for (const bill of db.select().from(epmBills).where(and(isNull(epmBills.paidOn), eq(epmBills.period, previous))).all()) {
        const paidOn = addDays(bill.dueOn, -2 - Math.floor(noise(bill.id, "bill") * 14));
        if (paidOn <= today) db.update(epmBills).set({ paidOn }).where(eq(epmBills.id, bill.id)).run();
      }
    }

    // Entries, renewals and exits, in the order they happened.
    const events: { date: IsoDate; run: (date: IsoDate) => void }[] = [];
    for (const { unit, stay, moveIn, moveOut } of stays) {
      if (periodOf(moveIn) === period) {
        events.push({
          date: moveIn,
          run: (date) => {
            markUnitReady(at(date, "Administrador"), unit.id);
            const isShop = unit.seed.kind === "commercial";
            const entryReadings = advance(unit, null, readUpTo.get(unit.id)!, date);
            readUpTo.set(unit.id, date);
            const guarantee = isShop ? "deposit" : stay.person % 3 === 0 ? "insurance" : "cosigner";
            contractIds.set(
              stay,
              createContract(at(date, "Administrador"), {
                unitId: unit.id,
                tenantId: tenantIds[stay.person]!,
                moveIn: date,
                months: 12,
                monthlyRent: stay.rent,
                dueDay: stay.dueDay,
                occupants: stay.occupants,
                guarantee,
                guaranteeDetail: { deposit: "Un mes de arriendo", insurance: `Póliza DEMO-${4100 + stay.person}`, cosigner: cosigner(stay.person) }[guarantee],
                depositAmount: isShop ? stay.rent : 0,
                entryReadings,
              }),
            );
          },
        });
      }
      if (moveOut && periodOf(moveOut) === period) {
        events.push({
          date: moveOut,
          run: (date) => {
            const values = advance(unit, stay, readUpTo.get(unit.id)!, date);
            readUpTo.set(unit.id, date);
            registerExit(at(date, "Administrador"), contractIds.get(stay)!, { moveOut: date, reason: stay.exit!.reason, readings: values });
            const readyOn = addDays(date, 9);
            if (!unit.seed.underRepair && readyOn <= today) markUnitReady(at(readyOn, "Administrador"), unit.id);
          },
        });
      }
      for (let year = 1; year <= 2; year += 1) {
        const termEnd = addDays(addMonths(moveIn, 12 * year), -1);
        const renewOn = addDays(termEnd, -30);
        // Contracts described by their end date are the ones left for the visitor to renew.
        const isOpen = stay.endsIn !== undefined && Math.abs(diffDays(termEnd, addDays(today, stay.endsIn.days))) <= 2;
        if (periodOf(renewOn) !== period || renewOn > today || isOpen || stay.leavesIn !== undefined || (moveOut && moveOut <= termEnd)) continue;
        events.push({
          date: renewOn,
          run: (date) => {
            const id = contractIds.get(stay)!;
            const offer = renewalTerms(listContracts(db, date, { id })[0]!, date)!;
            const rent = stay.extraIncrease
              ? Math.floor((offer.currentRent * (100 + offer.cpiPct + stay.extraIncrease)) / 100_000) * 1000
              : offer.suggestedRent;
            renewContract(at(date, "Administrador"), id, { months: 12, monthlyRent: rent });
          },
        });
      }
    }
    events.sort((a, b) => a.date.localeCompare(b.date)).forEach((event) => event.run(event.date));

    payMonth(at, tenantIds, stays, period, today);

    if (period < currentPeriod) {
      const end = lastDay(period);
      const values = new Map<number, Record<number, number>>();
      for (const unit of unitStates) {
        const present = stays.find((s) => s.unit === unit && s.moveIn <= end && (!s.moveOut || s.moveOut > end));
        values.set(unit.propertyId, { ...values.get(unit.propertyId), ...advance(unit, present?.stay ?? null, readUpTo.get(unit.id)!, end) });
      }
      for (const [property, propertyId] of propertyIds) {
        if (property.openMonth && period === lastClosed) continue;
        // Readings close on the first day of the month after.
        saveReadings(at(addDays(end, 1), "Sistema"), propertyId, period, values.get(propertyId)!);
      }
    }
  }

  for (const { stay } of stays) {
    if (stay.leavesIn === undefined) continue;
    const noticeOn = addDays(today, -55);
    registerNotice(at(noticeOn, "Administrador"), contractIds.get(stay)!, {
      plannedMoveOut: addDays(today, stay.leavesIn),
      reason: "Se muda con su familia",
    });
  }

  // A second message that cannot be matched: the sync has to set it aside.
  const stray = { ...portfolio[0]!, epmContract: "9900999", address: "Calle 10 # 43-00", openMonth: false };
  db.insert(epmMailbox)
    .values({
      receivedOn: minDate(dateIn(currentPeriod, 3), today),
      subject: `Tu factura EPM de ${lastClosed}, contrato ${stray.epmContract}`,
      body: renderEpmBill(buildBill(stray, lastClosed, { energy: 640, water: 58, gas: 41 }, today)),
    })
    .run();
  db.delete(activity).where(lt(activity.happenedAt, addDays(today, -ACTIVITY_DAYS))).run();
}

function payMonth(
  at: (date: IsoDate, actor: string) => Ctx,
  tenantIds: number[],
  stays: { stay: StaySeed; moveOut: IsoDate | null }[],
  period: Period,
  today: IsoDate,
): void {
  const { db } = at(today, "");
  const monthsAgo = (Number(today.slice(0, 4)) - Number(period.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(period.slice(5, 7));
  for (const charge of listCharges(db, { period })) {
    const { stay } = stays.find((s) => tenantIds[s.stay.person] === charge.tenantId)!;
    if (charge.balance <= 0) continue;
    if (stay.pays === "stopped" && monthsAgo < 2) continue;
    const roll = noise(charge.contractId, period);
    const delay = stay.pays === "late" ? 5 + Math.floor(roll * 8) : Math.floor(roll * 4) - 2;
    const paidOn = maxDate(maxDate(addDays(charge.dueOn, delay), dateIn(period, 4)), charge.isFinal ? charge.dueOn : `${period}-01`);
    if (paidOn > today) continue;
    const half = stay.pays === "partial" && monthsAgo === 0;
    const method = (["transfer", "nequi", "pse", "transfer", "cash"] as const)[Math.floor(noise(charge.tenantId, "method") * 5)]!;
    registerPayment(at(paidOn, "Auxiliar de cartera"), {
      chargeId: charge.id,
      paidOn,
      amount: half ? Math.round(charge.balance / 2 / 10_000) * 10_000 : charge.balance,
      method,
      reference: method === "cash" ? "" : `DEMO${String(charge.id * 7919).padStart(8, "0").slice(-8)}`,
    });
  }
}
