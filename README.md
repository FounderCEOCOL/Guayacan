# Guayacán: rentals in Medellín

A rental management app built as a portfolio piece. In Medellín the utility
company, EPM, sends **one bill per building**. Someone has to split it among the
tenants every month, on top of rents, contracts and people moving in and out
mid-month. Guayacán does that arithmetic and shows its work.

**Live demo: [in English](https://arriendos.aqmqgroup.com/login?lang=en) · [en
español](https://arriendos.aqmqgroup.com/login?lang=es)** · [how it is
built](https://arriendos.aqmqgroup.com/acerca?lang=en)

Everything in it is invented. The login is a façade: **Live preview** opens a
private copy of the demo, and the email form sends and stores nothing.

## Run it

```bash
npm install
npm run build
npm start        # http://127.0.0.1:3010
```

`npm run dev` works on the same port. No account, key or configuration file is
needed. Optional settings are listed in `.env.example`.

## What it does

| Area | What to look at |
| :--- | :--- |
| Contracts | Move-in, term, renewal, notice and move-out, on one timeline. Printable model contract |
| Utilities | Reads the EPM bill from email text, checks it, takes meter readings, splits the cost |
| Collections | Rent plus last month's utilities, partial payments, overdue by age, printable statement |
| Move-out | Final settlement on the same day, previewed before saving |
| Roles | Administrator, collections assistant, read only. Enforced on the server |

## Rules worth reading

- **Rent by days** (`src/domain/proration.ts`): 30-day commercial month. The parts
  of any month add up to exactly 30.
- **Bill split** (`src/domain/allocation.ts`): metered services by consumption at the
  bill's effective rate, shared charges by days lived in, vacancy to the owner.
  Tenants plus owner equal the bill to the peso.
- **Rent increases** (`src/domain/rent-increase.ts`): housing renewals are capped at
  last year's CPI (Law 820 of 2003, art. 20). No cash deposits for housing (art. 16).
- **Move-out** (`registerExit` in `src/features/contracts.ts`): utilities not billed
  yet are charged from the exit readings at the last known rates. The bill that
  arrives later never reopens the account.

## How it is built

```
src/domain/     pure functions: dates, proration, split, bill reader, CPI cap
src/features/   operations on the database, one transaction each
src/db/         schema, per-visitor sandboxes, demo data
src/app/        Next.js pages and server actions (input goes through Zod)
```

- **One SQLite database per visitor.** Opening the preview copies a template file.
  Copies expire after 2 idle hours and are capped in number (150) and size (4 MB).
- **Demo data that never looks old.** The template is rebuilt every day by replaying
  two years of business through the same functions the screens call.
- **Two languages, one source.** Browsers in English open the app in English, the rest
  in Spanish, and the button at the top right changes it. The Spanish text is the key
  and `src/lib/en.ts` holds its English twin: a text without one does not compile. The
  history is stored as data (what happened, how much, when), so old entries read well
  in both.
- **The exit preview is the exit.** It runs the real operation inside a transaction
  that rolls back.

Stack: Next.js 16, React 19, strict TypeScript, Tailwind CSS 4, Drizzle ORM, SQLite, Zod.

## Tests

```bash
npm test         # rules, bill reader, demo data on seven dates, operations, isolation
npm run tour     # walks the running app in a headless Firefox (npx playwright install firefox)
npm run attack   # attacks the running app by hand-made requests
npm run lint && npm run typecheck
```

## Security

`npm run attack` plays the attacker against a local copy, category by category of the
[OWASP Top 10 (2025)](https://top10.owasp.org/2025/): SQL and script injection, forged
roles and sessions, requests from another site, hidden files, absurd amounts, floods of
previews and malformed input. It fails if any attack gets through.

What protects the app: every query is parameterized, every input goes through Zod,
permissions are checked on the server, each page carries a one-time nonce in its content
policy, and each visitor only ever touches their own database.

It is not a professional penetration test. There are no accounts or real data to steal,
and nobody is alerted automatically when someone tries.

## Deploy

`scripts/deploy.sh` runs on a server with Node 22 and PM2: it builds in a separate
folder, swaps the build in, checks `/api/health`, and restores the previous build if the
new one does not answer. The app listens on `127.0.0.1:3010`, behind a proxy.

## What is not real

People, buildings, documents and payments are fictional. The EPM mailbox is
simulated and the bill layout was made for this demo. Rates are illustrative. The
CPI figures are the ones published by DANE. Not affiliated with EPM, and the model
contract is not legal advice.
