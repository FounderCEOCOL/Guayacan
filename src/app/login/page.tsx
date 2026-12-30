import type { Metadata } from "next";
import { Gelasio } from "next/font/google";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { textLink } from "@/components/ui";
import { getSession } from "@/lib/session";
import { LoginForm } from "./login-form";
import styles from "./login.module.css";
import { Scene } from "./scene";

const gelasio = Gelasio({ subsets: ["latin"], weight: "400" });

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getSession()) redirect("/panel");
  const isExpired = (await searchParams).sesion === "vencida";
  return (
    <main className={styles.login}>
      <Scene />
      <div className={styles.panel}>
        <h1>
          <Logo className="w-56" />
        </h1>
        <p className={`${styles.claim} ${gelasio.className}`}>Arriendos en Medellín: contratos, servicios de EPM y cobros en un solo lugar.</p>
        {isExpired && <p className="mt-(--gap) rounded-lg bg-bloom-soft px-4 py-3 text-[0.9375rem] text-bloom-ink">Tu vista previa se cerró por falta de uso. Abre una nueva cuando quieras.</p>}
        <LoginForm />
        <p className="mt-(--gap) text-[0.9375rem] text-ink-2">
          Proyecto de portafolio con datos ficticios.{" "}
          <Link href="/acerca" className={textLink}>
            Cómo está hecho
          </Link>
        </p>
      </div>
    </main>
  );
}
