import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonClass, cx } from "@/components/ui";
import { getSession } from "@/lib/session";
import { author } from "./author";
import { type Lang, content } from "./content";

export const metadata: Metadata = { title: "Cómo está hecho" };

export default async function AboutPage({ searchParams }: PageProps<"/acerca">) {
  const lang: Lang = (await searchParams).lang === "en" ? "en" : "es";
  const t = content[lang];
  const isInside = (await getSession()) !== null;
  return (
    <div lang={lang}>
      <header className="bg-night text-white">
        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-8">
          <div className="flex items-center justify-between gap-4">
            <Link href={isInside ? "/panel" : "/login"} className="rounded-md focus-visible:outline-bloom">
              <Logo />
            </Link>
            <nav aria-label="Idioma / Language" className="flex rounded-lg bg-night-2 p-1 text-sm font-medium">
              {([["es", "Español"], ["en", "English"]] as const).map(([code, label]) => (
                <Link key={code} href={`/acerca?lang=${code}`} lang={code} aria-current={code === lang ? "page" : undefined} className={cx("rounded-md px-3 py-1.5 focus-visible:outline-bloom", code === lang ? "bg-white text-ink" : "text-white/80 hover:text-white")}>
                  {label}
                </Link>
              ))}
            </nav>
          </div>
          <h1 className="mt-14 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{t.title}</h1>
          <p className="mt-4 max-w-2xl text-lg text-white/80">{t.lead}</p>
          <Link href={isInside ? "/panel" : "/login"} className="mt-7 mb-12 inline-flex min-h-11 items-center rounded-lg bg-bloom px-5 font-medium text-ink hover:bg-[#ffd84a] focus-visible:outline-white">
            {isInside ? t.back : t.cta}
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-14 px-4 py-12 sm:px-8">
        <section>
          <h2 className="text-xl font-semibold tracking-tight">{t.cycleTitle}</h2>
          <ol className="mt-5 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {t.cycle.map(([title, text], index) => (
              <li key={title} className="bg-surface p-5">
                <span className="flex size-7 items-center justify-center rounded-full bg-bloom text-sm font-semibold">{index + 1}</span>
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1.5 text-[0.9375rem] text-ink-2">{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <Definitions title={t.rulesTitle} items={t.rules} />
        <Definitions title={t.buildTitle} items={t.build} />
        <div className="grid gap-14 lg:grid-cols-2">
          <section>
            <h2 className="text-xl font-semibold tracking-tight">{t.stackTitle}</h2>
            <dl className="mt-4 divide-y divide-line border-y border-line">
              {t.stack.map(([part, tool]) => (
                <div key={part} className="grid gap-x-4 py-3 sm:grid-cols-[11rem_1fr]">
                  <dt className="text-ink-3">{part}</dt>
                  <dd className="font-medium">{tool}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section>
            <h2 className="text-xl font-semibold tracking-tight">{t.realTitle}</h2>
            <ul className="mt-4 list-disc space-y-2.5 pl-5 text-ink-2 marker:text-ink-3">
              {t.real.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        </div>
        {author && (
          <section className="flex flex-wrap items-center justify-between gap-4 border-y border-line py-5">
            <p>
              <span className="block text-ink-3">{t.madeBy}</span>
              <span className="text-lg font-semibold">{author.name}</span>
            </p>
            <a href={author.linkedin} target="_blank" rel="noopener" className={buttonClass("secondary")}>
              LinkedIn
            </a>
          </section>
        )}
        {!isInside && (
          <Link href="/login" className={buttonClass()}>
            {t.cta}
          </Link>
        )}
      </main>
    </div>
  );
}

const Definitions = ({ title, items }: { title: string; items: [string, string][] }) => (
  <section>
    <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
    <dl className="mt-4 divide-y divide-line border-y border-line">
      {items.map(([term, text]) => (
        <div key={term} className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[17rem_1fr]">
          <dt className="font-semibold">{term}</dt>
          <dd className="text-ink-2">{text}</dd>
        </div>
      ))}
    </dl>
  </section>
);
