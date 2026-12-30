import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Hillside } from "@/components/hillside";
import { LogoMark } from "@/components/logo";
import { textLink } from "@/components/ui";
import { getSession } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getSession()) redirect("/panel");
  const isExpired = (await searchParams).sesion === "vencida";
  return (
    <main className="grid min-h-dvh bg-surface lg:grid-cols-[minmax(26rem,5fr)_7fr]">
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <LogoMark size={44} />
          <h1 className="mt-5 text-3xl font-semibold tracking-tight">Guayacán</h1>
          <p className="mt-2 text-lg text-ink-2">Arriendos en Medellín: contratos, servicios de EPM y cobros en un solo lugar.</p>
          {isExpired && <p className="mt-5 rounded-lg bg-bloom-soft px-4 py-3 text-[0.9375rem] text-bloom-ink">Tu vista previa se cerró por falta de uso. Abre una nueva cuando quieras.</p>}
          <LoginForm />
          <p className="mt-8 text-[0.9375rem] text-ink-2">
            Proyecto de portafolio con datos ficticios.{" "}
            <Link href="/acerca" className={textLink}>
              Cómo está hecho
            </Link>
          </p>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-night lg:block">
        <Hillside className="absolute inset-0 h-full w-full" />
      </div>
    </main>
  );
}
