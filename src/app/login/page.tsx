import { Gelasio } from "next/font/google";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LanguageButton } from "@/components/language";
import { Logo } from "@/components/logo";
import { textLink } from "@/components/ui";
import { getI18n, pageTitle } from "@/lib/language";
import { getSession } from "@/lib/session";
import { LoginForm } from "./login-form";
import styles from "./login.module.css";
import { Scene } from "./scene";

const gelasio = Gelasio({ subsets: ["latin"], weight: "400" });

export const generateMetadata = pageTitle("Entrar");

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { t } = await getI18n();
  if (await getSession()) redirect("/panel");
  const isExpired = (await searchParams).sesion === "vencida";
  return (
    <main className={styles.login}>
      <Scene />
      <div className={styles.panel}>
        <h1>
          <Logo className="w-56" />
        </h1>
        <p className={`${styles.claim} ${gelasio.className}`}>{t("Arriendos en Medellín: contratos, servicios de EPM y cobros en un solo lugar.")}</p>
        {isExpired && <p className="mt-(--gap) rounded-lg bg-bloom-soft px-4 py-3 text-[0.9375rem] text-bloom-ink">{t("Tu vista previa se cerró por falta de uso. Abre una nueva cuando quieras.")}</p>}
        <LoginForm />
        <Link href="/acerca" className={`${textLink} mt-(--gap) self-start text-[0.9375rem]`}>
          {t("Cómo está hecho")}
        </Link>
      </div>
      <LanguageButton className={styles.language} />
    </main>
  );
}
