# AGENTS.md: Rentas-Medellin (Guayacán)

Public portfolio demo of rental management. Read `README.md` first for what it does.
This repository is public: nothing private goes in code, docs or commit messages.

## Never

- Never connect it to a real database, mailbox or EPM account, and never copy names,
  addresses, documents or amounts from a real one. Everything is invented:
  EPM contracts and documents start with `99`, emails use `example.com`.
- Never add a real login. The email form must keep sending nothing.
- Never add a secret. The app needs none.

## Where things go

- A calculation: `src/domain/`, pure, with a test. No database, no React.
- An operation: `src/features/`, taking `Ctx`. "Today" is always `ctx.today`, never
  `new Date()`: the demo data is built by replaying past days.
- A write from a screen: `src/app/actions.ts`, with its permission and Zod schema.
- A business refusal: `throw new RuleError("…", { params })`, in Spanish, for the visitor
  to read. Amounts and dates go as params (`{ money: 1000 }`), never already formatted.
- A text on screen: in Spanish inside `t("…")`, with its English twin in `src/lib/en.ts`.
  Without it the code does not compile. `getI18n()` in server components, `useI18n()` in
  client ones.
- A sentence saved in the database (activity, charge detail): a `Message`, not text.
- A schema change: `src/db/schema.ts` **and** `src/db/ddl.ts` (a test compares them),
  and raise `SCHEMA_VERSION`. Raise it too when the demo data changes, or today's
  template is reused.
- File access in `src/db/sandbox.ts` keeps its `turbopackIgnore` comments: without
  them the build packs the whole project, databases included.

## Every January

DANE publishes last year's CPI. Add it to `CPI_BY_YEAR` in
`src/domain/rent-increase.ts`. Until then the app uses the last one and says so.

## Checks before a commit

`npm run lint && npm run typecheck && npm test && npm run build`, then `npm start` and
`npm run tour` and `npm run attack`. Add a dated line to `CHANGELOG.md` in the same commit.

## Style

Code, comments, docs and commits in English. Screens in Spanish (Colombia) and
English, short, no em dashes. `/acerca` keeps both in `content.ts`: change both. Tables before cards.
Chart colors were checked for color blindness. If you change them, check them again.

## Running on a server

`scripts/deploy.sh`, run on the server inside the clone, does it all: code, build in
`.next-staging`, swap, PM2 reload, health check, and the previous build back if the new
one does not answer. PM2 reads `ecosystem.config.cjs`.

- Loopback only, port 3010 (`APP_PORT` changes it).
- `DEMO_DATA_DIR` is an absolute folder **outside** the build tree (`~/data`). It is
  disposable: no backup needed.
- One process only: open sandboxes and the rate limit live in memory.
- The proxy must send `X-Forwarded-Proto: https`, so the cookie is marked secure, and
  the visitor's address (`CF-Connecting-IP` or `X-Forwarded-For`), for the rate limit.
- Health: `GET /api/health`.
- Agents never push or deploy: the owner decides when.
