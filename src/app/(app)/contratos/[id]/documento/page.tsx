import { notFound } from "next/navigation";
import { PrintButton } from "@/components/buttons";
import { PageHeader } from "@/components/ui";
import { NOTICE_MONTHS, listContracts } from "@/features/contracts";
import { GUARANTEE, LEASE_KIND, UNIT_KIND } from "@/lib/format";
import { getI18n, pageTitle } from "@/lib/language";
import { idParam } from "@/lib/params";
import { requireSession } from "@/lib/session";

export const generateMetadata = pageTitle("Documento del contrato");

const OWNER = "Guayacán Arriendos";

export default async function ContractDocumentPage({ params }: PageProps<"/contratos/[id]/documento">) {
  const { t, longDate } = await getI18n();
  const { ctx } = await requireSession();
  const row = listContracts(ctx.db, ctx.today, { id: idParam((await params).id) })[0];
  if (!row) notFound();
  const { contract, tenant, unit, property, terms } = row;
  const first = terms[0]!;
  const isHousing = contract.kind === "housing";
  const clauses: [string, string][] = [
    [t("Inmueble"), t("{kind} {unit} de {property}, ubicado en {address}, barrio {neighborhood}, Medellín, con {area} m². Uso: {use}, para {people}.", { kind: t(UNIT_KIND[unit.kind]), unit: unit.code, property: property.name, address: property.address, neighborhood: property.neighborhood, area: unit.areaM2, use: { lower: LEASE_KIND[contract.kind] }, people: { count: contract.occupants, noun: "person" } })],
    [t("Vigencia"), t("Del {from} al {to}. Si ninguna de las partes avisa, se prorroga por el mismo tiempo y en las mismas condiciones.", { from: longDate(first.startDate), to: longDate(first.endDate) })],
    [t("Canon"), t("{rent} mensuales, pagaderos dentro de los primeros {n} días de cada mes. El mes de entrada y el de salida se cobran por los días ocupados.", { rent: { money: first.monthlyRent }, n: contract.dueDay })],
    [t("Aumento"), isHousing ? t("Cada 12 meses de ejecución, hasta el 100 % del IPC del año calendario anterior (Ley 820 de 2003, artículo 20).") : t("El que acuerden las partes en cada renovación.")],
    [t("Servicios públicos"), t("A cargo del arrendatario. La factura de EPM del inmueble, contrato {number}, se reparte según el contador de cada unidad. Los cargos fijos, el aseo y el alumbrado se dividen por días habitados.", { number: property.epmContract })],
    [t("Garantía"), contract.guarantee === "deposit" ? t("Depósito de {amount}, que se descuenta o se devuelve en la liquidación final.", { amount: { money: contract.depositAmount } }) : `${t(GUARANTEE[contract.guarantee])}: ${contract.guaranteeDetail}.`],
    [t("Terminación"), isHousing ? t("Con aviso escrito de {n} meses, según los artículos 22 a 25 de la Ley 820 de 2003.", { n: NOTICE_MONTHS }) : t("Con aviso escrito de {n} meses.", { n: NOTICE_MONTHS })],
    [t("Entrega"), t("Al entrar y al salir se anotan las lecturas de los contadores. Con las de salida se hace la liquidación final el mismo día.")],
  ];
  return (
    <>
      <PageHeader back={{ href: `/contratos/${contract.id}`, label: t("Contrato {number}", { number: contract.number }) }} title={t("Documento del contrato")} actions={<PrintButton />} />
      <article className="mx-auto max-w-3xl rounded-xl border border-line bg-surface px-6 py-8 leading-relaxed sm:px-12 sm:py-12 print:border-0 print:p-0">
        <p className="mb-6 rounded-lg bg-bloom-soft px-4 py-2 text-sm text-bloom-ink">{t("Modelo de demostración con datos ficticios. No tiene validez legal.")}</p>
        <h2 className="text-xl font-semibold text-balance">{isHousing ? t("Contrato de arrendamiento de vivienda urbana") : t("Contrato de arrendamiento de local comercial")} {contract.number}</h2>
        <p className="mt-4">
          {t("Entre el arrendador, {owner} (empresa ficticia), y el arrendatario, {name}, con cédula {document}, se acuerda lo siguiente:", { owner: OWNER, name: tenant.fullName, document: tenant.documentNumber })}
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
          {[[t("Arrendador"), OWNER], [t("Arrendatario"), tenant.fullName]].map(([party, name]) => (
            <p key={party} className="border-t border-ink pt-2">
              {party}
              <span className="block text-ink-3">{name}</span>
            </p>
          ))}
        </div>
      </article>
    </>
  );
}
