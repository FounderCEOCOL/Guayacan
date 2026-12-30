import Link from "next/link";
import type { ReactNode } from "react";
import type { ChargeState } from "@/features/ledger";
import type { ContractStatus } from "@/features/contracts";
import type { UnitStatus } from "@/features/properties";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

const BUTTON = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  secondary: "border border-[#b9c3bb] bg-surface text-ink hover:border-[#8d9a90] hover:bg-mist",
  danger: "bg-brick text-white hover:bg-brick-ink",
  quiet: "text-ink-2 hover:bg-mist hover:text-ink",
} as const;

export const buttonClass = (variant: keyof typeof BUTTON = "primary", size: "md" | "sm" = "md") =>
  cx(
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors disabled:opacity-60",
    size === "md" ? "min-h-10 px-4 text-[0.9375rem]" : "min-h-8 px-3 text-sm",
    BUTTON[variant],
  );

export function PageHeader({ title, detail, actions, back }: { title: ReactNode; detail?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="no-print mb-1 inline-block text-sm text-ink-3 hover:text-ink hover:underline">
            ← {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {detail && <div className="mt-1 text-[0.9375rem] text-ink-2">{detail}</div>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("min-w-0 rounded-xl border border-line bg-surface", className)}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3">
          <h2 className="font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Wide tables scroll inside their own box, never the page. */
export const TableScroll = ({ children }: { children: ReactNode }) => <div className="overflow-x-auto">{children}</div>;

export const Empty = ({ children }: { children: ReactNode }) => <p className="px-5 pt-1 pb-6 text-[0.9375rem] text-ink-3">{children}</p>;

const TONE = {
  good: "bg-leaf text-leaf-ink",
  warn: "bg-bloom-soft text-bloom-ink",
  bad: "bg-brick-soft text-brick-ink",
  info: "bg-sky text-sky-ink",
  calm: "bg-mist text-ink-2",
} as const;
export type Tone = keyof typeof TONE;

export const Badge = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={cx("inline-flex items-center rounded-md px-2 py-0.5 text-[0.8125rem] font-medium whitespace-nowrap", TONE[tone])}>{children}</span>
);

const CHARGE: Record<ChargeState, [Tone, string]> = {
  paid: ["good", "Pagado"],
  partial: ["warn", "Abonado"],
  pending: ["calm", "Por pagar"],
  overdue: ["bad", "Vencido"],
  credit: ["info", "Saldo a favor"],
  awaiting: ["warn", "Faltan servicios"],
};
export const ChargeBadge = ({ state }: { state: ChargeState }) => <Badge tone={CHARGE[state][0]}>{CHARGE[state][1]}</Badge>;

const CONTRACT: Record<ContractStatus, [Tone, string]> = {
  scheduled: ["info", "Por iniciar"],
  active: ["good", "Vigente"],
  expiring: ["warn", "Por vencer"],
  extended: ["warn", "Prórroga automática"],
  leaving: ["bad", "Con preaviso"],
  ended: ["calm", "Terminado"],
};
export const ContractBadge = ({ status }: { status: ContractStatus }) => <Badge tone={CONTRACT[status][0]}>{CONTRACT[status][1]}</Badge>;

const UNIT: Record<UnitStatus, [Tone, string]> = {
  rented: ["good", "Arrendada"],
  leaving: ["warn", "Se desocupa"],
  ready: ["info", "Disponible"],
  repair: ["calm", "En adecuación"],
};
export const UnitBadge = ({ status }: { status: UnitStatus }) => <Badge tone={UNIT[status][0]}>{UNIT[status][1]}</Badge>;

export function Facts({ items, columns = 3 }: { items: [label: string, value: ReactNode][]; columns?: 2 | 3 | 4 }) {
  const grid = { 2: "", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" }[columns];
  return (
    <dl className={cx("grid grid-cols-2 gap-x-6 gap-y-4 px-5 py-4 lg:gap-x-8", grid)}>
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-ink-3">{label}</dt>
          <dd className="mt-0.5 font-medium break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Notice({ tone = "info", children }: { tone?: Tone; children: ReactNode }) {
  return <div className={cx("rounded-lg px-4 py-3 text-[0.9375rem]", TONE[tone])}>{children}</div>;
}

export function Tabs({ items }: { items: { href: string; label: string; active: boolean; count?: number }[] }) {
  return (
    <nav className="flex flex-wrap gap-1" aria-label="Filtros">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          scroll={false}
          aria-current={item.active ? "page" : undefined}
          className={cx(
            "rounded-lg px-3 py-1.5 text-[0.9375rem] font-medium transition-colors",
            item.active ? "bg-ink text-white" : "text-ink-2 hover:bg-mist hover:text-ink",
          )}
        >
          {item.label}
          {item.count !== undefined && <span className={cx("ml-1.5 tnum", item.active ? "text-white/75" : "text-ink-3")}>{item.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export const textLink = "font-medium text-brand underline-offset-2 hover:underline";
