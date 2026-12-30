/** Invented buildings in real neighbourhoods. House numbers end in 00: they match no door. */
export interface StaySeed {
  person: number;
  /** Months before today's month, and the day of entry. */
  from?: { monthsAgo: number; day: number };
  /** Or: a one or two year contract that ends this many days from today. */
  endsIn?: { days: number; years: number };
  /** Rent agreed at the start, before any renewal. */
  rent: number;
  dueDay: number;
  occupants: number;
  /** Day of exit, or the last day of that month. */
  exit?: { monthsAgo: number; day: number | "last"; reason: string };
  /** Notice given: leaves this many days from today. */
  leavesIn?: number;
  pays?: "onTime" | "late" | "partial" | "stopped";
  /** Points over the CPI, for shops. */
  extraIncrease?: number;
}

export interface UnitSeed {
  code: string;
  kind: "apartment" | "studio" | "commercial";
  bedrooms: number;
  areaM2: number;
  listRent: number;
  /** Set only for a unit that is still being repaired after an exit. */
  underRepair?: boolean;
  stays: StaySeed[];
}

export interface PropertySeed {
  name: string;
  address: string;
  neighborhood: string;
  commune: string;
  stratum: 3 | 4 | 5;
  epmContract: string;
  /** Share of the consumption that no unit meter explains (stairs, pump, leaks). */
  common: number;
  /** Last month's bill and readings are left for the visitor to load. */
  openMonth?: boolean;
  units: UnitSeed[];
}

export const portfolio: PropertySeed[] = [
  {
    name: "Edificio Los Guayacanes",
    address: "Circular 74 # 39-00",
    neighborhood: "Laureles",
    commune: "Comuna 11",
    stratum: 5,
    epmContract: "9900211",
    common: 0.05,
    units: [
      { code: "201", kind: "apartment", bedrooms: 2, areaM2: 72, listRent: 2_650_000, stays: [{ person: 0, from: { monthsAgo: 22, day: 5 }, rent: 2_450_000, dueDay: 5, occupants: 2 }] },
      { code: "202", kind: "apartment", bedrooms: 2, areaM2: 70, listRent: 2_600_000, stays: [{ person: 1, endsIn: { days: 24, years: 2 }, rent: 2_380_000, dueDay: 8, occupants: 2 }] },
      { code: "301", kind: "apartment", bedrooms: 3, areaM2: 94, listRent: 3_100_000, stays: [{ person: 2, from: { monthsAgo: 14, day: 1 }, rent: 2_900_000, dueDay: 28, occupants: 4 }] },
      { code: "302", kind: "apartment", bedrooms: 2, areaM2: 72, listRent: 2_700_000, stays: [{ person: 3, from: { monthsAgo: 9, day: 12 }, rent: 2_600_000, dueDay: 10, occupants: 1, pays: "late" }] },
      { code: "401", kind: "apartment", bedrooms: 3, areaM2: 96, listRent: 3_200_000, stays: [{ person: 4, from: { monthsAgo: 19, day: 10 }, rent: 2_950_000, dueDay: 10, occupants: 3 }] },
      {
        code: "402", kind: "apartment", bedrooms: 2, areaM2: 74, listRent: 2_750_000,
        stays: [
          { person: 5, from: { monthsAgo: 24, day: 1 }, rent: 2_300_000, dueDay: 5, occupants: 2, exit: { monthsAgo: 6, day: 15, reason: "Se trasladó a otra ciudad" } },
          { person: 6, from: { monthsAgo: 5, day: 1 }, rent: 2_680_000, dueDay: 5, occupants: 2 },
        ],
      },
    ],
  },
  {
    name: "Casa Gardel",
    address: "Carrera 45 # 76-00",
    neighborhood: "Manrique Central",
    commune: "Comuna 3",
    stratum: 3,
    epmContract: "9900345",
    common: 0.04,
    units: [
      { code: "Piso 1", kind: "apartment", bedrooms: 3, areaM2: 88, listRent: 1_250_000, stays: [{ person: 7, from: { monthsAgo: 24, day: 15 }, rent: 1_090_000, dueDay: 15, occupants: 5, pays: "stopped" }] },
      { code: "Piso 2", kind: "apartment", bedrooms: 3, areaM2: 84, listRent: 1_200_000, stays: [{ person: 8, from: { monthsAgo: 11, day: 1 }, rent: 1_150_000, dueDay: 5, occupants: 3 }] },
      { code: "Piso 3", kind: "apartment", bedrooms: 2, areaM2: 66, listRent: 1_050_000, stays: [{ person: 9, from: { monthsAgo: 16, day: 20 }, rent: 960_000, dueDay: 20, occupants: 2, leavesIn: 38 }] },
      {
        code: "Interior", kind: "studio", bedrooms: 1, areaM2: 38, listRent: 780_000, underRepair: true,
        stays: [{ person: 10, from: { monthsAgo: 13, day: 1 }, rent: 690_000, dueDay: 5, occupants: 1, pays: "late", exit: { monthsAgo: 2, day: 12, reason: "Compró vivienda" } }],
      },
    ],
  },
  {
    name: "Edificio Ayacucho",
    address: "Calle 49 # 30-00",
    neighborhood: "Buenos Aires",
    commune: "Comuna 9",
    stratum: 3,
    epmContract: "9900478",
    common: 0.05,
    units: [
      { code: "Local 1", kind: "commercial", bedrooms: 0, areaM2: 64, listRent: 2_300_000, stays: [{ person: 11, from: { monthsAgo: 24, day: 1 }, rent: 1_950_000, dueDay: 5, occupants: 3, extraIncrease: 2 }] },
      { code: "Local 2", kind: "commercial", bedrooms: 0, areaM2: 41, listRent: 1_700_000, stays: [{ person: 12, from: { monthsAgo: 9, day: 1 }, rent: 1_650_000, dueDay: 5, occupants: 2 }] },
      { code: "201", kind: "apartment", bedrooms: 2, areaM2: 61, listRent: 1_380_000, stays: [{ person: 13, from: { monthsAgo: 18, day: 8 }, rent: 1_260_000, dueDay: 8, occupants: 3, pays: "late" }] },
      { code: "202", kind: "apartment", bedrooms: 2, areaM2: 60, listRent: 1_380_000, stays: [{ person: 14, from: { monthsAgo: 7, day: 1 }, rent: 1_350_000, dueDay: 30, occupants: 2 }] },
      { code: "301", kind: "apartment", bedrooms: 2, areaM2: 61, listRent: 1_420_000, stays: [{ person: 15, from: { monthsAgo: 20, day: 1 }, rent: 1_240_000, dueDay: 5, occupants: 2, exit: { monthsAgo: 1, day: 18, reason: "Terminó el contrato" } }] },
      { code: "302", kind: "apartment", bedrooms: 2, areaM2: 60, listRent: 1_420_000, stays: [{ person: 16, from: { monthsAgo: 1, day: 16 }, rent: 1_420_000, dueDay: 16, occupants: 2 }] },
    ],
  },
  {
    name: "Balcones de Belén",
    address: "Carrera 78 # 29-00",
    neighborhood: "Belén Rosales",
    commune: "Comuna 16",
    stratum: 4,
    epmContract: "9900512",
    common: 0.09,
    openMonth: true,
    units: [
      { code: "101", kind: "apartment", bedrooms: 2, areaM2: 64, listRent: 1_780_000, stays: [{ person: 17, from: { monthsAgo: 15, day: 1 }, rent: 1_650_000, dueDay: 5, occupants: 2 }] },
      { code: "102", kind: "apartment", bedrooms: 3, areaM2: 79, listRent: 1_980_000, stays: [{ person: 18, from: { monthsAgo: 21, day: 1 }, rent: 1_760_000, dueDay: 5, occupants: 4 }] },
      { code: "201", kind: "apartment", bedrooms: 2, areaM2: 64, listRent: 1_800_000, stays: [{ person: 19, from: { monthsAgo: 10, day: 15 }, rent: 1_740_000, dueDay: 28, occupants: 2 }] },
      { code: "202", kind: "apartment", bedrooms: 3, areaM2: 80, listRent: 2_000_000, stays: [{ person: 20, endsIn: { days: -40, years: 1 }, rent: 1_850_000, dueDay: 10, occupants: 3 }] },
    ],
  },
  {
    name: "Casa Boston",
    address: "Calle 54 # 38-00",
    neighborhood: "Boston",
    commune: "Comuna 10",
    stratum: 3,
    epmContract: "9900689",
    common: 0.04,
    units: [
      { code: "Estudio A", kind: "studio", bedrooms: 1, areaM2: 32, listRent: 890_000, stays: [{ person: 21, from: { monthsAgo: 17, day: 3 }, rent: 820_000, dueDay: 5, occupants: 1 }] },
      { code: "Estudio B", kind: "studio", bedrooms: 1, areaM2: 34, listRent: 900_000, stays: [{ person: 22, from: { monthsAgo: 8, day: 12 }, rent: 880_000, dueDay: 12, occupants: 1, pays: "partial" }] },
      {
        code: "Estudio C", kind: "studio", bedrooms: 1, areaM2: 36, listRent: 940_000,
        stays: [
          { person: 23, from: { monthsAgo: 24, day: 1 }, rent: 790_000, dueDay: 5, occupants: 1, exit: { monthsAgo: 13, day: 20, reason: "Cambio de trabajo" } },
          { person: 24, from: { monthsAgo: 12, day: 5 }, rent: 870_000, dueDay: 5, occupants: 1 },
        ],
      },
      { code: "Estudio D", kind: "studio", bedrooms: 1, areaM2: 33, listRent: 900_000, stays: [{ person: 25, from: { monthsAgo: 6, day: 1 }, rent: 890_000, dueDay: 30, occupants: 1 }] },
    ],
  },
];
