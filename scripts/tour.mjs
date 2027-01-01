// Walks the demo as a visitor would, in a headless Firefox, and fails on any
// page error. Usage: node scripts/tour.mjs [baseUrl] [screenshotFolder]
import path from "node:path";
import { firefox } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:3010";
const shots = process.argv[3];
const browser = await firefox.launch();
// Reduced motion leaves out the login video, whose download never lets the network go quiet.
const context = await browser.newContext({ viewport: { width: 1360, height: 860 }, locale: "es-CO", reducedMotion: "reduce" });
const page = await context.newPage();
page.setDefaultTimeout(15_000);
const problems = [];
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
page.on("console", async (message) => {
  if (message.type() !== "error") return;
  const parts = await Promise.all(message.args().map((arg) => arg.evaluate((value) => (value instanceof Error ? value.stack : String(value))).catch(() => "")));
  problems.push(`console on ${page.url()}: ${parts.join(" ") || message.text()}`);
});
page.on("response", (response) => response.status() >= 500 && problems.push(`${response.status()} ${response.url()}`));

let count = 0;
async function shot(name, fullPage = true) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) problems.push(`${name}: the page scrolls sideways by ${overflow}px`);
  if (shots) await page.screenshot({ path: path.join(shots, `${String((count += 1)).padStart(2, "0")}-${name}.png`), fullPage });
}
function check(condition, message) {
  console.log(`${condition ? "ok  " : "FAIL"} ${message}`);
  if (!condition) problems.push(message);
}
const go = (url) => page.goto(base + url, { waitUntil: "networkidle" });
const text = () => page.locator("main").innerText();

await go("/panel");
check(page.url().endsWith("/login"), "without a session every page leads to the login");
await shot("login", false);
async function speak(current, other, name, proof) {
  await page.getByRole("button", { name: `${current}: ` }).click();
  await page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: proof }).waitFor();
  return (await page.locator("html").getAttribute("lang")) === other;
}
check(await speak("Idioma", "en", "English", "Live preview"), "the language button puts the login in English");
check(await speak("Language", "es", "Español", "Vista previa"), "and back in Spanish");
{
  const moving = await browser.newPage({ viewport: { width: 1360, height: 860 }, reducedMotion: "no-preference" });
  await moving.clock.install();
  await moving.goto(`${base}/login`);
  const turns = [];
  for (const name of ["guayacan", "system", "medellin", "guayacan"]) {
    // One loop to start the download of the next video and another to end the turn.
    if (turns.length) for (let loop = 0; loop < 2; loop += 1) await moving.clock.runFor(8_000);
    const shown = moving.locator(`video[class*="shown"]:has(source[src*="${name}"])`);
    turns.push(await shown.waitFor().then(() => true, () => false));
  }
  check(turns.every(Boolean), "the three login videos take turns and start over");
  await moving.close();
}
await page.getByLabel("Correo").fill("alguien@example.com");
await page.getByLabel("Contraseña").fill("nada");
await page.getByRole("button", { name: "Iniciar sesión" }).click();
check(await page.getByText("no tiene cuentas").isVisible(), "the login form says it is a façade");
await page.getByRole("button", { name: "Vista previa" }).click();
await page.waitForURL("**/panel");
await page.waitForLoadState("networkidle");
await shot("panel");

await go("/servicios");
await page.getByRole("button", { name: "Importar facturas" }).click();
await page.getByText("Apartada.").waitFor();
check((await text()).includes("Importada. Balcones de Belén"), "the EPM sync imports one bill and sets the stray one aside");
await shot("servicios");

await page.getByRole("link", { name: /^Faltan/ }).click();
await page.getByRole("button", { name: "Llenar con valores de ejemplo" }).click();
await shot("lecturas");
const firstReading = page.getByLabel("Energía de 101");
const good = await firstReading.inputValue();
await firstReading.fill("1");
await page.getByRole("button", { name: "Guardar lecturas" }).click();
await page.getByText(/es menor que la anterior/).waitFor();
check(true, "a reading below the previous one is refused");
await firstReading.fill(good);
await page.getByRole("button", { name: "Guardar lecturas" }).click();
await page.getByText(/servicios repartidos en 4 cobros/).waitFor();
check(true, "readings plus bill put the utilities on four charges");

await page.getByRole("link", { name: /Ver la factura de EPM/ }).click();
await page.getByText("Suma igual al total de la factura").waitFor();
check(true, "the split adds up to the bill");
await shot("factura");

await go("/cobros");
await shot("cobros");
await page.getByRole("link", { name: "Santiago Uribe Cano" }).click();
await page.getByRole("button", { name: "Registrar pago" }).click();
await page.getByLabel("Valor").fill("100000");
await shot("pago", false);
await page.getByRole("button", { name: "Guardar pago" }).click();
await page.getByRole("cell", { name: "$100.000", exact: true }).waitFor();
check(true, "a partial payment is recorded");
await shot("cobro");
await go("/cobros?ver=cartera");
await shot("cartera");

await go("/contratos");
await shot("contratos");
await page.getByRole("link", { name: "Juan Esteban Gallego Mejía" }).click();
await page.getByRole("button", { name: "Renovar" }).click();
await page.getByLabel("Nuevo arriendo").fill("9000000");
await page.getByRole("dialog").getByRole("button", { name: "Renovar" }).click();
await page.getByText(/El aumento supera el IPC/).waitFor();
check(true, "a raise over the CPI is refused");
await shot("renovar", false);
await page.getByLabel("Nuevo arriendo").fill("2600000");
await page.getByRole("dialog").getByRole("button", { name: "Renovar" }).click();
await page.getByText("Contrato renovado").waitFor();
await shot("contrato");
await page.getByRole("link", { name: "Documento" }).click();
await page.waitForURL("**/documento");
await page.waitForLoadState("networkidle");
await shot("documento");

await go("/contratos?buscar=mateo");
await page.getByRole("link", { name: "Mateo Cárdenas Loaiza" }).click();
await page.getByRole("link", { name: "Registrar salida" }).click();
await page.waitForURL("**/salida");
for (const input of await page.locator("input[name^=reading-]").all()) await input.fill(String(Number(await input.getAttribute("min")) + 9));
await page.getByRole("button", { name: "Calcular liquidación" }).click();
await page.getByRole("button", { name: "Confirmar salida" }).waitFor();
await shot("salida");
await page.getByRole("button", { name: "Confirmar salida" }).click();
await page.waitForURL("**/cobros/*");
check((await text()).includes("Liquidación de salida"), "an exit ends in a final settlement");
await shot("liquidacion");

await go("/contratos/nuevo");
await shot("nuevo");
await page.getByLabel("Nombre completo").fill("Lucía Prueba Demo");
await page.getByLabel("Cédula").fill("9912345678");
await page.getByLabel("Teléfono").fill("300 000 9999");
await page.getByLabel("Correo").fill("lucia@example.com");
await page.getByRole("button", { name: "Crear contrato" }).click();
await page.getByText(/Completa la garantía|Escribe/).first().waitFor();
await page.getByLabel("Nombre del codeudor").fill("Pedro Prueba");
await page.getByRole("button", { name: "Crear contrato" }).click();
await page.waitForURL(/contratos\/\d+\?nuevo=1/);
check((await text()).includes("Contrato creado"), "a new contract is created with its first charge");
await shot("contrato-nuevo");

for (const [name, url] of [["inmuebles", "/inmuebles"], ["inmueble", "/inmuebles/1"], ["unidad", "/unidades/1"], ["inquilinos", "/inquilinos"], ["inquilino", "/inquilinos/1"], ["actividad", "/actividad"], ["acerca", "/acerca"], ["no-existe", "/contratos/9999"], ["no-existe-2", "/contratos/9999/nada"]]) {
  const status = (await go(url)).status();
  if (!name.startsWith("no-existe")) check(status === 200, `${url} answers ${status}`);
  await shot(name);
}
const expected = problems.filter((p) => /404/.test(p));
for (const item of expected) problems.splice(problems.indexOf(item), 1);

await go("/panel");
await Promise.all([page.waitForResponse((response) => response.request().method() === "POST"), page.getByLabel("Ver como").selectOption("viewer")]);
await page.locator("#role:not([disabled])").waitFor();
await go("/contratos");
check((await page.getByRole("link", { name: "Nuevo contrato" }).count()) === 0, "read-only visitors see no actions");

// The form was open before the role changed, as if someone sent the request by hand.
await page.getByLabel("Ver como").selectOption("admin");
await page.getByRole("link", { name: "Nuevo contrato" }).waitFor();
await go("/cobros?ver=cartera");
await page.locator("main table a").first().click();
await page.waitForURL(/cobros\/\d+/);
await page.getByRole("button", { name: "Registrar pago" }).click();
const [session] = (await context.cookies()).filter((cookie) => cookie.name === "rentas_demo");
await context.addCookies([{ ...session, value: session.value.replace(/\.\w+$/, ".viewer") }]);
await page.getByRole("button", { name: "Guardar pago" }).click();
await page.getByRole("dialog").getByText(/perfil|permiso/i).waitFor();
check(true, "the server refuses a payment from a read-only role");

await context.addCookies([session]);
await go("/actividad?lang=en");
check(!page.url().includes("lang") && /Payment of \$[\d,]+ from/.test(await text()), "a link with ?lang=en opens in English, history included");
await shot("actividad-en");
await go("/cobros?ver=cartera&lang=es");

const other = await browser.newContext({ locale: "en-CA" });
const stranger = await other.newPage();
await stranger.goto(`${base}/login`);
check(await stranger.getByRole("button", { name: "Live preview" }).isVisible(), "a browser in English opens the app in English on its own");
await stranger.goto(`${base}/login?lang=es`);
await stranger.getByRole("button", { name: "Vista previa" }).click();
await stranger.waitForURL("**/panel");
await stranger.goto(`${base}/inquilinos?buscar=lucia+prueba`);
check((await stranger.locator("main").innerText()).includes("Nadie coincide"), "another visitor does not see these changes");
await other.close();

for (const width of [320, 360, 390]) {
  await page.setViewportSize({ width, height: 844 });
  await go("/panel");
  const margin = await page.evaluate(() => Math.min(...[...document.querySelectorAll("main section")].map((box) => document.documentElement.clientWidth - box.getBoundingClientRect().right)));
  check(margin >= 15.5, `the dashboard keeps its right margin on a ${width}px phone`);
}
for (const [name, url] of [["movil-panel", "/panel"], ["movil-cobros", "/cobros"], ["movil-contrato", "/contratos/1"], ["movil-lecturas", "/servicios/lecturas?inmueble=4"], ["movil-acerca", "/acerca"]]) {
  await go(url);
  await shot(name);
}
await page.getByRole("button", { name: "Abrir menú" }).click().catch(() => {});
await context.clearCookies();
await go("/login");
await shot("movil-login");
await browser.close();
if (problems.length > 0) {
  console.error(`\n${problems.length} problems:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("\nTour finished without problems");
