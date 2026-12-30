// Attacks the demo the way the OWASP Top 10 (2025) describes, and fails if any
// attack gets through. Only for a local copy: it reads the build to find the
// server actions. Usage: npm start, then npm run attack
import { readFileSync } from "node:fs";

const base = "http://127.0.0.1:3010";
const manifest = JSON.parse(readFileSync(`${process.env.NEXT_DIST_DIR || ".next"}/server/server-reference-manifest.json`, "utf8"));
const actions = Object.fromEntries(Object.entries(manifest.node).map(([id, { exportedName }]) => [exportedName, id]));

/** New addresses on every run, so the counts of the last one do not get in the way. */
const run = Math.ceil(Math.random() * 250);

let failures = 0;
function check(category, condition, message) {
  console.log(`${condition ? "ok  " : "FAIL"} ${category} ${message}`);
  if (!condition) failures += 1;
}

async function get(path, { cookie = "", headers = {} } = {}) {
  const response = await fetch(base + path, { redirect: "manual", headers: { cookie, ...headers } });
  return { status: response.status, headers: response.headers, body: await response.text() };
}

/** Sends a server action by hand, as an attacker would: no screen, no browser checks. */
async function act(name, args, { cookie = "", headers = {}, path = "/panel" } = {}) {
  if (!actions[name]) throw new Error(`The build has no action called ${name}`);
  const body = new FormData();
  // React's own wire format: a form travels as "_1_<field>" and is named "$K1".
  const list = args.map((arg) => {
    if (!(arg instanceof FormData)) return arg;
    for (const [key, value] of arg) body.append(`_1_${key}`, value);
    return "$K1";
  });
  body.append("0", JSON.stringify(list));
  const response = await fetch(base + path, {
    method: "POST",
    redirect: "manual",
    body,
    headers: { accept: "text/x-component", "next-action": actions[name], origin: base, cookie, ...headers },
  });
  return { status: response.status, headers: response.headers, body: await response.text() };
}
const form = (values) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.append(key, String(value));
  return data;
};
const cookieOf = (response) => response.headers.getSetCookie().find((line) => line.startsWith("rentas_demo=") && !/Max-Age=0|1970/.test(line))?.split(";")[0];

let visitors = 0;
/** Every call is a different visitor unless it says which address it comes from. */
async function enter(ip = `10.${run}.0.${(visitors += 1)}`) {
  const response = await act("startPreview", [null], { path: "/login", headers: { "cf-connecting-ip": ip } });
  return { response, cookie: cookieOf(response) };
}

const { response: opened, cookie: admin } = await enter();
const { cookie: other } = await enter();
const as = (role) => `${admin.split(".")[0]}.${role}`;
const panel = await get("/panel", { cookie: admin });
const chargeId = (await get("/cobros?ver=cartera", { cookie: admin })).body.match(/\/cobros\/(\d+)/)[1];
const SEEN = "Restrepo"; // A tenant's surname: finding it means data came out.
check("setup", panel.status === 200, "a visitor gets a copy of the demo");

// ── A01 Broken access control ────────────────────────────────────────────────
for (const path of ["/panel", "/cobros/1", "/contratos/1/documento", "/inquilinos/1", "/actividad"]) {
  const bare = await get(path);
  const bypass = await get(path, { cookie: "rentas_demo=x", headers: { "x-middleware-subrequest": Array(5).fill("src/middleware").join(":") } });
  check("A01", [bare, bypass].every(({ status, body }) => status === 307 && !body.includes(SEEN)), `${path} shows nothing without a session, even past the proxy`);
}
const pay = (cookie, values = {}, options = {}) =>
  act("payAction", [null, form({ chargeId, paidOn: "2020-01-01", amount: 1000, method: "cash", reference: "", ...values })], { cookie, ...options });
check("A01", (await pay(as("viewer"))).body.includes("perfil no permite"), "a read-only role cannot record a payment by hand");
check("A01", (await act("createPropertyAction", [null, form({})], { cookie: as("collector") })).body.includes("perfil no permite"), "a collections clerk cannot create properties by hand");
for (const role of ["root", "constructor", "__proto__", ""]) {
  check("A01", (await get("/panel", { cookie: as(role) })).status === 307, `the invented role "${role}" opens nothing`);
}
const forged = await pay(admin, {}, { headers: { origin: "https://evil.example" } });
check("A01", forged.status >= 400 && !forged.body.includes('"ok":true'), "another site cannot send a change on the visitor's behalf (CSRF)");
const elsewhere = await pay(other, { reference: "OTHER-VISITOR" });
check("A01", elsewhere.body.includes('"ok":true') && !(await get(`/cobros/${chargeId}`, { cookie: admin })).body.includes("OTHER-VISITOR"), "what one visitor writes never reaches another");
check("A01", (await get("/_next/image?url=http%3A%2F%2F169.254.169.254%2Flatest&w=64&q=75")).status >= 400, "the server cannot be sent to fetch another address (SSRF)");

// ── A02 Security misconfiguration ────────────────────────────────────────────
const login = await get("/login");
const policy = login.headers.get("content-security-policy") ?? "";
check("A02", /frame-ancestors 'none'/.test(policy) && /object-src 'none'/.test(policy) && /base-uri 'self'/.test(policy), "pages cannot be framed or rebased");
check("A02", /script-src/.test(policy) && !/script-src[^;]*'unsafe-/.test(policy), "the content policy blocks injected scripts");
check("A02", login.headers.get("x-content-type-options") === "nosniff" && !login.headers.has("x-powered-by"), "headers are strict and do not name the framework");
check("A02", /no-store/.test(panel.headers.get("cache-control")), "pages with data are never cached");
for (const path of ["/.git/config", "/package.json", "/data/sandboxes", "/..%2f..%2fetc/passwd", "/media/..%2f..%2fpackage.json", "/_next/static/..%2f..%2fserver/app-paths-manifest.json"]) {
  const { status, body } = await get(path, { cookie: admin });
  check("A02", status >= 300 && !/root:|\[core\]|"dependencies"/.test(body), `${path} gives nothing away (${status})`);
}

// ── A04 Cryptographic failures, A07 Authentication failures ──────────────────
const setCookie = opened.headers.getSetCookie()[0];
check("A04", /^rentas_demo=[a-f0-9]{32}\.admin;/.test(setCookie) && /HttpOnly/i.test(setCookie) && /SameSite=lax/i.test(setCookie), "the session is 128 random bits that scripts cannot read");
const secure = await act("startPreview", [null], { path: "/login", headers: { "cf-connecting-ip": `10.${run}.1.1`, "x-forwarded-proto": "https" } });
check("A04", /;\s*Secure/i.test(secure.headers.getSetCookie()[0]), "over https the cookie never travels in the clear");
for (const id of ["../../etc/passwd", "..%2f..%2ftemplate", "0".repeat(32), "' OR '1'='1", "A".repeat(32), "a".repeat(5000)]) {
  check("A07", (await get("/panel", { cookie: `rentas_demo=${encodeURIComponent(id)}.admin` })).status === 307, `the made-up session "${id.slice(0, 20)}" opens nothing`);
}
const { cookie: leaver } = await enter();
await act("leavePreview", [], { cookie: leaver });
check("A07", (await get("/panel", { cookie: leaver })).status === 307, "a closed session cannot be used again");

// ── A05 Injection ────────────────────────────────────────────────────────────
const rowsIn = async (path) => ((await get(path, { cookie: admin })).body.match(/<tr/g) ?? []).length;
const everyone = await rowsIn("/inquilinos");
const SQL = [
  "' OR '1'='1", "'; DROP TABLE tenants; --", '" OR 1=1 --', "' UNION SELECT sql FROM sqlite_master --",
  "%' AND 1=randomblob(500000000) --", "\\'; ATTACH DATABASE '/tmp/x' AS x; --",
];
for (const attack of SQL) {
  const found = await Promise.all(["/inquilinos", "/contratos"].map((path) => get(`${path}?buscar=${encodeURIComponent(attack)}`, { cookie: admin })));
  check("A05", found.every(({ status, body }) => status === 200 && !/CREATE TABLE|SqliteError/.test(body) && !body.includes(SEEN)), `SQL in a search finds nothing: ${attack}`);
}
for (const attack of ["1 OR 1=1", "1;DROP TABLE charges", "-1", "1e9", "0x1", "1%00", "99999999999999999999"]) {
  check("A05", (await get(`/cobros/${encodeURIComponent(attack)}`, { cookie: admin })).status === 404, `SQL in an address finds nothing: /cobros/${attack}`);
}
const XSS = "<img src=x onerror=alert(1)></script><script>alert('X')</script>";
const created = await act(
  "createPropertyAction",
  [null, form({ name: "'); DROP TABLE units; --", address: XSS, neighborhood: "${7*7}{{7*7}}", commune: "Comuna 1", stratum: 3, epmContract: "9912340" })],
  { cookie: admin },
);
check("A05", created.body.includes('"ok":true'), "hostile text is accepted as plain text");
const listed = (await get("/inmuebles", { cookie: admin })).body;
check("A05", listed.includes("DROP TABLE units") && !listed.includes("<img src=x") && !listed.includes("<script>alert(") && !/>49/.test(listed), "stored text is shown, never run (XSS and templates)");
const echoed = (await get(`/contratos?buscar=${encodeURIComponent(XSS)}`, { cookie: admin })).body;
check("A05", !echoed.includes("<img src=x") && !echoed.includes("<script>alert("), "searched text is shown, never run");
check("A05", (await rowsIn("/inquilinos")) === everyone && (await get("/unidades/1", { cookie: admin })).status === 200, "after all of it, the tables are intact");

// ── A06 Insecure design ──────────────────────────────────────────────────────
const badPayments = [
  ["of zero", { amount: 0 }, "mayor que cero"],
  ["above the balance", { amount: 499_999_999 }, "supera el saldo"],
  ["dated in the future", { paidOn: "2099-01-01" }, "no puede ser futura"],
  ["on a charge that does not exist", { chargeId: 99_999 }, "ya no existe"],
  ["by an invented method", { method: "bitcoin" }, "no es válido"],
];
for (const [what, values, reason] of badPayments) {
  const { body } = await pay(admin, values);
  check("A06", body.includes('"ok":false') && body.includes(reason), `a payment ${what} is refused`);
}
async function refusals(address) {
  let refused = 0;
  for (let i = 0; i < 14; i += 1) if (!(await enter(address(i))).cookie) refused += 1;
  return refused;
}
check("A06", (await refusals(() => `198.51.100.${run}`)) === 2, "one address opens 12 previews every ten minutes, not more");
check("A06", (await refusals((i) => `2001:db8:1:${run}:${i + 1}::1`)) === 2, "a whole IPv6 network counts as one address");
let { cookie: resetter } = await enter(`192.0.2.${run}`);
let resets = 0;
for (let i = 0; i < 14; i += 1) {
  const next = cookieOf(await act("resetPreview", [null, form({})], { cookie: resetter, headers: { "cf-connecting-ip": `192.0.2.${run}` } }));
  if (next) [resetter, resets] = [next, resets + 1];
}
check("A06", resets > 0 && resets < 14, `resetting over and over is limited too (${resets} of 14)`);
const huge = await act("createPropertyAction", [null, form({ name: "x".repeat(3_000_000) })], { cookie: admin }).catch(() => ({ body: "" }));
check("A06", !huge.body.includes('"ok":true') && (await get("/api/health")).status === 200, "a 3 MB form is refused and the app stays up");

// ── A10 Mishandling of exceptional conditions ────────────────────────────────
const ODD = [
  "/contratos?estado=constructor", "/cobros?ver=toString", "/actividad?tipo=__proto__", "/cobros?mes=9999-99", "/servicios/lecturas?inmueble=abc",
  "/contratos?buscar=a&buscar=b", "/contratos/nuevo?unidad=NaN", "/login?lang=en&lang=../..", "/%E0%A4%A",
];
for (const path of ODD) {
  const { status, body } = await get(path, { cookie: admin });
  check("A10", status < 500 && !/"digest"|at .*\.js:\d+/.test(body), `${path} is answered without breaking (${status})`);
}
const NONSENSE = [
  ["voidPaymentAction", [null, form({ id: "abc" })]],
  ["renewAction", [null, form({ id: "1; DROP", months: 1e9, monthlyRent: "x" })]],
  ["saveReadingsAction", [null, form({ propertyId: 1, period: "x", "reading-1": "NaN" })]],
  ["quoteExitAction", [form({ id: -1 })]],
  ["changeRole", ["root"]],
  ["changeLanguage", [{ $ne: null }]],
];
for (const [name, args] of NONSENSE) {
  const { status, body } = await act(name, args, { cookie: admin });
  check("A10", status < 500 && !body.includes('"ok":true') && !/^\d+:E\{|SqliteError|ZodError|node_modules/m.test(body), `${name} with nonsense is refused without breaking (${status})`);
}
check("A10", (await pay("")).status < 500 && !(await pay("")).body.includes('"ok":true'), "a change without a session only leads to the login");

console.log(failures ? `\n${failures} attacks got through` : "\nNo attack got through");
process.exit(failures ? 1 : 0);
