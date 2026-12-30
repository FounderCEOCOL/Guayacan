/** Bump when a table or the demo data changes: it retires the cached template. */
export const SCHEMA_VERSION = 2;

export const DDL = /* sql */ `
CREATE TABLE properties (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  commune TEXT NOT NULL,
  stratum INTEGER NOT NULL CHECK (stratum BETWEEN 1 AND 6),
  epm_contract TEXT NOT NULL UNIQUE
);
CREATE TABLE units (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id INTEGER NOT NULL REFERENCES properties(id),
  code TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('apartment','studio','commercial')),
  bedrooms INTEGER NOT NULL,
  area_m2 INTEGER NOT NULL,
  list_rent INTEGER NOT NULL CHECK (list_rent > 0),
  condition TEXT NOT NULL DEFAULT 'ready' CHECK (condition IN ('ready','repair'))
);
CREATE UNIQUE INDEX units_property_code ON units(property_id, code);
CREATE TABLE meters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  unit_id INTEGER NOT NULL REFERENCES units(id),
  service TEXT NOT NULL CHECK (service IN ('energy','water','gas')),
  serial TEXT NOT NULL
);
CREATE UNIQUE INDEX meters_unit_service ON meters(unit_id, service);
CREATE TABLE tenants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  document_number TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  occupation TEXT NOT NULL DEFAULT ''
);
CREATE TABLE contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  unit_id INTEGER NOT NULL REFERENCES units(id),
  tenant_id INTEGER NOT NULL REFERENCES tenants(id),
  kind TEXT NOT NULL CHECK (kind IN ('housing','commercial')),
  move_in TEXT NOT NULL,
  move_out TEXT CHECK (move_out IS NULL OR move_out >= move_in),
  planned_move_out TEXT,
  notice_date TEXT,
  exit_reason TEXT,
  due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 30),
  occupants INTEGER NOT NULL CHECK (occupants > 0),
  guarantee TEXT NOT NULL CHECK (guarantee IN ('cosigner','insurance','deposit')),
  guarantee_detail TEXT NOT NULL,
  deposit_amount INTEGER NOT NULL DEFAULT 0 CHECK (deposit_amount >= 0),
  -- Law 820 of 2003, art. 16: no cash deposits on housing leases.
  CHECK (kind = 'commercial' OR (guarantee <> 'deposit' AND deposit_amount = 0))
);
CREATE INDEX contracts_unit ON contracts(unit_id);
CREATE INDEX contracts_tenant ON contracts(tenant_id);
-- A unit holds one live contract at a time, whatever the code above it does.
CREATE UNIQUE INDEX contracts_one_active_per_unit ON contracts(unit_id) WHERE move_out IS NULL;
CREATE TABLE contract_terms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id INTEGER NOT NULL REFERENCES contracts(id),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL CHECK (end_date > start_date),
  monthly_rent INTEGER NOT NULL CHECK (monthly_rent > 0),
  increase_pct REAL NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX terms_contract_start ON contract_terms(contract_id, start_date);
CREATE TABLE epm_mailbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  received_on TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','imported','rejected')),
  detail TEXT NOT NULL DEFAULT ''
);
CREATE TABLE epm_bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id INTEGER NOT NULL REFERENCES properties(id),
  period TEXT NOT NULL,
  document_number TEXT NOT NULL UNIQUE,
  issued_on TEXT NOT NULL,
  due_on TEXT NOT NULL,
  paid_on TEXT,
  energy_kwh REAL NOT NULL,
  energy_cost INTEGER NOT NULL,
  water_m3 REAL NOT NULL,
  water_cost INTEGER NOT NULL,
  sewer_cost INTEGER NOT NULL,
  gas_m3 REAL NOT NULL,
  gas_cost INTEGER NOT NULL,
  fixed_charges INTEGER NOT NULL,
  cleaning_cost INTEGER NOT NULL,
  lighting_cost INTEGER NOT NULL,
  total INTEGER NOT NULL,
  raw_text TEXT NOT NULL,
  CHECK (total = energy_cost + water_cost + sewer_cost + gas_cost + fixed_charges + cleaning_cost + lighting_cost)
);
CREATE UNIQUE INDEX bills_property_period ON epm_bills(property_id, period);
CREATE TABLE readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  meter_id INTEGER NOT NULL REFERENCES meters(id),
  period TEXT NOT NULL,
  read_on TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('initial','monthly','entry','exit')),
  previous_value REAL NOT NULL,
  value REAL NOT NULL CHECK (value >= previous_value),
  contract_id INTEGER REFERENCES contracts(id)
);
CREATE UNIQUE INDEX readings_meter_date_kind ON readings(meter_id, read_on, kind);
CREATE INDEX readings_period ON readings(period);
CREATE INDEX readings_contract ON readings(contract_id);
CREATE TABLE charges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id INTEGER NOT NULL REFERENCES contracts(id),
  period TEXT NOT NULL,
  due_on TEXT NOT NULL,
  services TEXT NOT NULL CHECK (services IN ('pending','included','none')),
  is_final INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX charges_contract_period ON charges(contract_id, period);
CREATE INDEX charges_period ON charges(period);
CREATE TABLE charge_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  charge_id INTEGER NOT NULL REFERENCES charges(id),
  concept TEXT NOT NULL,
  period TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  quantity REAL NOT NULL DEFAULT 0,
  unit_rate REAL NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL
);
CREATE INDEX items_charge ON charge_items(charge_id);
CREATE TABLE payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  charge_id INTEGER NOT NULL REFERENCES charges(id),
  paid_on TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('transfer','nequi','pse','cash')),
  reference TEXT NOT NULL DEFAULT '',
  voided_on TEXT
);
CREATE INDEX payments_charge ON payments(charge_id);
CREATE INDEX payments_date ON payments(paid_on);
CREATE TABLE activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  happened_at TEXT NOT NULL,
  actor TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('contract','payment','utilities','property','tenant')),
  summary TEXT NOT NULL,
  link TEXT NOT NULL DEFAULT ''
);
`;
