import { describe, expect, it } from "vitest";
import { activity, chargeItems } from "@/db/schema";
import { type SyncResult, syncEpm } from "@/features/utilities";
import { EN } from "@/lib/en";
import { type Text, SpokenError, i18n, preferredLang } from "@/lib/i18n";
import { demoCtx } from "./helpers";

const es = i18n("es");
const en = i18n("en");
const slots = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe("languages", () => {
  it("keeps the same slots in both, so no value gets lost in translation", () => {
    for (const [spanish, english] of Object.entries(EN)) expect(slots(english), spanish).toEqual(slots(spanish));
  });

  it("writes amounts and dates the way each reader expects", () => {
    expect([es.money(-1_450_000), en.money(-1_450_000)]).toEqual(["-$1.450.000", "-$1,450,000"]);
    expect([es.moneyShort(12_400_000), en.moneyShort(12_400_000)]).toEqual(["$12,4 M", "$12.4M"]);
    expect([es.percent(5.2), en.percent(5.2)]).toEqual(["5,2 %", "5.2%"]);
    expect([es.shortDate("2026-03-05"), en.shortDate("2026-03-05")]).toEqual(["5 mar 2026", "Mar 5, 2026"]);
    expect([es.longDate("2026-03-05"), en.longDate("2026-03-05")]).toEqual(["5 de marzo de 2026", "March 5, 2026"]);
    expect([es.count(1, "day"), en.count(2, "person")]).toEqual(["1 día", "2 people"]);
  });

  it("opens in English for browsers in English and in Spanish for the rest", () => {
    for (const accepted of ["en-US,en;q=0.9,es;q=0.8", "en-CA", "EN"]) expect(preferredLang(accepted), accepted).toBe("en");
    for (const accepted of ["es-CO,es;q=0.9,en;q=0.8", "fr-FR,fr;q=0.9,en;q=0.8", "pt-BR", "*", "", null]) expect(preferredLang(accepted), String(accepted)).toBe("es");
  });

  it("never reads a value as a template", () => {
    expect(en.t("Salida de {name}", { name: "{name} $& {constructor}" })).toBe("Move-out of {name} $& {constructor}");
    expect(es.t("{constructor}" as Text)).toBe("{constructor}");
  });

  it("tells an error in either language", () => {
    const { said, message } = new SpokenError("La renovación se abre {n} días antes de que termine el contrato.", { n: 90 });
    expect(message).toBe("La renovación se abre 90 días antes de que termine el contrato.");
    expect(en.say(said)).toBe("Renewal opens 90 days before the lease ends.");
  });

  it("can tell the whole history of the demo in both", () => {
    const ctx = demoCtx("2026-12-29");
    const results: SyncResult[] = syncEpm(ctx);
    const said = [...ctx.db.select().from(activity).all().map((row) => row.summary), ...ctx.db.select().from(chargeItems).all().map((row) => row.detail), ...results.map((row) => row.detail)];
    expect(said.length).toBeGreaterThan(500);
    for (const message of said) {
      expect(EN).toHaveProperty([message.text]);
      expect(es.say(message)).not.toMatch(/\{\w+\}|undefined|NaN/);
      expect(en.say(message)).not.toMatch(/\{\w+\}|undefined|NaN/);
    }
  });
});
