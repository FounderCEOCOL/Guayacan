import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/buttons";
import { PageHeader } from "@/components/ui";
import { NOTICE_MONTHS, listContracts } from "@/features/contracts";
import { GUARANTEE, UNIT_KIND, longDate, money, plural } from "@/lib/format";
import { idParam } from "@/lib/params";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Documento del contrato" };

export default async function ContractDocumentPage({ params }: PageProps<"/contratos/[id]/documento">) {
  const { ctx } = await requireSession();
  const row = listContracts(ctx.db, ctx.today, { id: idParam((await params).id) })[0];
  if (!row) notFound();
  const { contract, tenant, unit, property, terms } = row;
  const first = terms[0]!;
  const isHousing = contract.kind === "housing";
  const clauses: [string, string][] = [
    ["Inmueble", `${UNIT_KIND[unit.kind]} ${unit.code} de ${property.name}, ubicado en ${property.address}, barrio ${property.neighborhood}, Medellín, con ${unit.areaM2} m² y destinado a ${isHousing ? "vivienda" : "actividad comercial"} de ${plural(contract.occupants, "persona", "personas")}.`],
    ["Vigencia", `Del ${longDate(first.startDate)} al ${longDate(first.endDate)}. Si ninguna de las partes avisa, se prorroga por el mismo tiempo y en las mismas condiciones.`],
    ["Canon", `${money(first.monthlyRent)} mensuales, pagaderos dentro de los primeros ${contract.dueDay} días de cada mes. El mes de entrada y el de salida se cobran por los días ocupados.`],
    ["Aumento", isHousing ? "Cada 12 meses de ejecución, hasta el 100 % del IPC del año calendario anterior (Ley 820 de 2003, artículo 20)." : "El que acuerden las partes en cada renovación."],
    ["Servicios públicos", `A cargo del arrendatario. La factura de EPM del inmueble, contrato ${property.epmContract}, se reparte según el contador de cada unidad. Los cargos fijos, el aseo y el alumbrado se dividen por días habitados.`],
    ["Garantía", contract.guarantee === "deposit" ? `Depósito de ${money(contract.depositAmount)}, que se descuenta o se devuelve en la liquidación final.` : `${GUARANTEE[contract.guarantee]}: ${contract.guaranteeDetail}.`],
    ["Terminación", isHousing ? `Con aviso escrito de ${NOTICE_MONTHS} meses, según los artículos 22 a 25 de la Ley 820 de 2003.` : `Con aviso escrito de ${NOTICE_MONTHS} meses.`],
    ["Entrega", "Al entrar y al salir se anotan las lecturas de los contadores. Con las de salida se hace la liquidación final el mismo día."],
  ];
  return (
    <>
      <PageHeader back={{ href: `/contratos/${contract.id}`, label: `Contrato ${contract.number}` }} title="Documento del contrato" actions={<PrintButton />} />
      <article className="mx-auto max-w-3xl rounded-xl border border-line bg-surface px-6 py-8 leading-relaxed sm:px-12 sm:py-12 print:border-0 print:p-0">
        <p className="mb-6 rounded-lg bg-bloom-soft px-4 py-2 text-sm text-bloom-ink">Modelo de demostración con datos ficticios. No tiene validez legal.</p>
        <h2 className="text-xl font-semibold text-balance">Contrato de arrendamiento de {isHousing ? "vivienda urbana" : "local comercial"} {contract.number}</h2>
        <p className="mt-4">
          Entre el <strong>arrendador</strong>, Guayacán Arriendos (empresa ficticia), y el <strong>arrendatario</strong>, {tenant.fullName}, con cédula {tenant.documentNumber}, se acuerda lo siguiente:
        </p>
        <ol className="mt-6 space-y-4">
          {clauses.map(([title, body], index) => (
            <li key={title} className="break-inside-avoid">
              <strong>
                {index + 1}. {title}.
              </strong>{" "}
              {body}
            </li>
          ))}
        </ol>
        <div className="mt-16 grid grid-cols-2 gap-10 break-inside-avoid">
          {["Arrendador", "Arrendatario"].map((party) => (
            <p key={party} className="border-t border-ink pt-2">
              {party}
              <span className="block text-ink-3">{party === "Arrendador" ? "Guayacán Arriendos" : tenant.fullName}</span>
            </p>
          ))}
        </div>
      </article>
    </>
  );
}
