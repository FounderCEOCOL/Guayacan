/**
 * Invented people. Document numbers start with 99, a range that is not issued,
 * phones start with 300 000 and emails use example.com, which nobody can own.
 */
const NAMES: [name: string, occupation: string][] = [
  ["Valentina Restrepo Arango", "Arquitecta"],
  ["Juan Esteban Gallego Mejía", "Ingeniero de sistemas"],
  ["Mariana Zapata Correa", "Odontóloga"],
  ["Samuel Ochoa Benítez", "Contador"],
  ["Laura Sofía Jaramillo", "Diseñadora gráfica"],
  ["Andrés Felipe Tobón", "Chef"],
  ["Camila Henao Vélez", "Abogada"],
  ["Wilson Marulanda Ríos", "Conductor"],
  ["Daniela Quintero Usme", "Enfermera"],
  ["Mateo Cárdenas Loaiza", "Profesor de música"],
  ["Yuliana Bedoya Franco", "Estilista"],
  ["Hernán Darío Posada", "Panadería El Trigal de la 49"],
  ["Paula Andrea Montoya", "Papelería Punto y Coma"],
  ["Sebastián Agudelo Pino", "Técnico electricista"],
  ["Isabel Cristina Duque", "Auxiliar contable"],
  ["Jorge Iván Castaño", "Asesor comercial"],
  ["Natalia Giraldo Osorio", "Bacterióloga"],
  ["Santiago Uribe Cano", "Desarrollador web"],
  ["Gloria Patricia Muñoz", "Docente"],
  ["Felipe Londoño Sierra", "Fisioterapeuta"],
  ["Adriana Lucía Vergara", "Administradora"],
  ["Manuela Escobar Rojas", "Estudiante de medicina"],
  ["David Alejandro Parra", "Fotógrafo"],
  ["Carolina Mesa Builes", "Periodista"],
  ["Tomás Arbeláez Gil", "Barista"],
  ["Sara Lucía Pineda", "Ilustradora"],
];

const COSIGNERS = ["Marta Elena Ríos", "Luis Alberto Correa", "Beatriz Helena Pino", "Óscar Iván Mejía", "Rosa Amelia Cano", "Fabio León Duque"];

export const people = NAMES.map(([fullName, occupation], index) => ({
  fullName,
  occupation,
  documentNumber: `99${String(10_000_137 + index * 73_291).padStart(8, "0")}`,
  phone: `300 000 ${String(1200 + index * 37).padStart(4, "0")}`,
  email: `${fullName.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(" ").slice(0, 2).join(".")}@example.com`,
}));

export const cosigner = (index: number): string => COSIGNERS[index % COSIGNERS.length]!;
