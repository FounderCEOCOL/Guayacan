import type { Lang } from "@/lib/i18n";

interface Content {
  title: string;
  lead: string;
  cta: string;
  back: string;
  cycleTitle: string;
  cycle: [title: string, text: string][];
  rulesTitle: string;
  rules: [title: string, text: string][];
  buildTitle: string;
  build: [title: string, text: string][];
  stackTitle: string;
  stack: [part: string, tool: string][];
  realTitle: string;
  real: string[];
  madeBy: string;
}

export const content: Record<Lang, Content> = {
  es: {
    title: "Cómo está hecho Guayacán",
    lead: "Una app para administrar arriendos en Medellín. Nace de un problema concreto: EPM manda una sola factura por casa o edificio, y alguien tiene que repartirla entre varios inquilinos, cada mes, sin equivocarse.",
    cta: "Abrir la vista previa",
    back: "Volver a la app",
    cycleTitle: "El ciclo de un mes",
    cycle: [
      ["Llega la factura", "La app lee el texto del correo, revisa que los conceptos sumen el total impreso y la asocia al inmueble por su contrato EPM. Si algo no cuadra, la aparta y dice por qué."],
      ["Se anotan los contadores", "Cada unidad tiene los suyos. Una lectura menor que la anterior se rechaza, y una que duplica lo normal se avisa antes de guardar."],
      ["Se reparte el costo", "Cada quien paga lo que consumió. Los cargos fijos se dividen por días habitados y el propietario asume las unidades vacías."],
      ["Se cobra", "Arriendo del mes más servicios del mes anterior, con el cálculo a la vista. Acepta abonos y deja rastro de cada pago."],
    ],
    rulesTitle: "Reglas de negocio que resuelve",
    rules: [
      ["Entradas y salidas a mitad de mes", "El arriendo se cobra por días, con el mes comercial de 30. Las partes de un mes siempre suman 30, sea febrero o agosto."],
      ["Liquidación el mismo día", "Al salir un inquilino, sus lecturas y la última tarifa cierran la cuenta sin esperar la factura siguiente."],
      ["Tope legal del aumento", "En vivienda, la renovación no pasa del IPC del año anterior (Ley 820 de 2003). En locales comerciales se acuerda."],
      ["Reparto exacto", "Inquilinos más propietario suman el total de la factura, peso por peso. Lo que sobra al redondear se asigna, no se pierde."],
    ],
    buildTitle: "Decisiones técnicas",
    build: [
      ["Una base de datos por visitante", "Abrir la vista previa copia una plantilla SQLite. Cada persona cambia lo que quiera sin ver a las demás, y la copia se borra sola."],
      ["Datos que no envejecen", "La plantilla se reconstruye cada día. No son filas escritas a mano: se simulan dos años de negocio con las mismas funciones que usan las pantallas."],
      ["La vista previa de una salida es la salida", "La liquidación se calcula con la operación real dentro de una transacción que se revierte. Lo que ves es lo que se guarda."],
      ["Reglas separadas de la interfaz", "Los cálculos son funciones puras con sus propias pruebas. La base de datos repite las reglas críticas: un solo contrato vigente por unidad, facturas que suman."],
      ["Permisos en el servidor", "Cambia de perfil en el menú. Los botones desaparecen, y el servidor también rechaza la acción si alguien la envía a mano."],
      ["Ataques como prueba", "Un script ataca la app siguiendo el OWASP Top 10 de 2025: inyección SQL, scripts escondidos, sesiones y permisos falsos. Si uno pasa, la prueba falla."],
    ],
    stackTitle: "Herramientas",
    stack: [
      ["Interfaz", "Next.js 16, React 19, Tailwind CSS 4"],
      ["Lenguaje", "TypeScript estricto"],
      ["Datos", "SQLite con Drizzle ORM, validación con Zod"],
      ["Gráficos", "SVG y HTML propios, sin librerías"],
      ["Pruebas", "Vitest para las reglas, Playwright para el recorrido"],
    ],
    realTitle: "Qué es real y qué no",
    real: [
      "Las personas, los edificios, los documentos y los pagos son inventados.",
      "El buzón de EPM es simulado. El lector de facturas y sus validaciones funcionan de verdad, con un formato propio de esta demo.",
      "Las tarifas son ilustrativas, no las que publica EPM. Guayacán no tiene relación con EPM.",
      "El formulario de correo y contraseña es decorativo: no envía ni guarda nada.",
      "Los nombres, las direcciones y el texto de cada factura de EPM siguen en español cuando la app está en inglés.",
    ],
    madeBy: "Diseño y desarrollo",
  },
  en: {
    title: "How Guayacán is built",
    lead: "A rental management app for Medellín, Colombia. It starts from a concrete problem: the utility company, EPM, sends one bill per house or building, and someone has to split it among several tenants, every month, without mistakes.",
    cta: "Open the live preview",
    back: "Back to the app",
    cycleTitle: "One month, start to finish",
    cycle: [
      ["The bill arrives", "The app reads the email text, checks that the lines add up to the printed total and matches it to a property by its EPM account. If something is off, it sets the bill aside and says why."],
      ["Meters are read", "Every unit has its own. A reading below the last one is refused, and one that doubles the usual is flagged before saving."],
      ["The cost is split", "Each tenant pays for what they used. Fixed charges are shared by days lived in, and the owner covers empty units."],
      ["Tenants are charged", "This month's rent plus last month's utilities, with the arithmetic in plain sight. Partial payments are fine and every payment leaves a trail."],
    ],
    rulesTitle: "Business rules it handles",
    rules: [
      ["Mid-month arrivals and departures", "Rent is charged by the day on Colombia's 30-day commercial month. The parts of a month always add up to 30, in February or in August."],
      ["Same-day settlement", "When a tenant leaves, their meter readings and the last known rates close the account without waiting for the next bill."],
      ["Legal cap on increases", "Housing renewals cannot go above last year's inflation (Law 820 of 2003). Commercial leases negotiate their own."],
      ["Exact splits", "Tenants plus owner add up to the bill, to the peso. Rounding leftovers are assigned, never lost."],
    ],
    buildTitle: "Technical decisions",
    build: [
      ["One database per visitor", "Opening the preview copies a SQLite template. Everyone can change anything without seeing anyone else, and the copy deletes itself."],
      ["Data that never looks old", "The template is rebuilt daily. Its rows are not typed by hand: two years of business are replayed through the same functions the screens call."],
      ["The exit preview is the exit", "The settlement is computed by running the real operation inside a transaction that rolls back. What you see is what gets saved."],
      ["Rules live apart from the interface", "Calculations are pure functions with their own tests. The database repeats the critical ones: one live contract per unit, bills that add up."],
      ["Permissions on the server", "Switch roles in the menu. The buttons disappear, and the server also refuses the action if someone sends it by hand."],
      ["Attacks as tests", "A script attacks the app following the 2025 OWASP Top 10: SQL injection, hidden scripts, forged sessions and roles. If one gets through, the test fails."],
    ],
    stackTitle: "Tools",
    stack: [
      ["Interface", "Next.js 16, React 19, Tailwind CSS 4"],
      ["Language", "Strict TypeScript"],
      ["Data", "SQLite with Drizzle ORM, validation with Zod"],
      ["Charts", "Hand-built SVG and HTML, no libraries"],
      ["Tests", "Vitest for the rules, Playwright for the walkthrough"],
    ],
    realTitle: "What is real and what is not",
    real: [
      "People, buildings, documents and payments are invented.",
      "The EPM mailbox is simulated. The bill reader and its checks really work, on a layout made for this demo.",
      "Rates are illustrative, not the ones EPM publishes. Guayacán is not affiliated with EPM.",
      "The email and password form is decorative: it sends and stores nothing.",
      "The names, the addresses and the text of each EPM bill stay in Spanish, as they would be in Medellín.",
    ],
    madeBy: "Design and development",
  },
};
