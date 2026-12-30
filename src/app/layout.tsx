import type { Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { ToastHost } from "@/components/form";
import { LanguageProvider } from "@/components/language";
import { getI18n } from "@/lib/language";
import "./globals.css";

const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-hanken" });

export async function generateMetadata() {
  const { t } = await getI18n();
  return {
    title: { default: t("Guayacán, gestión de arriendos"), template: "%s · Guayacán" },
    description: t("Demo de gestión de arriendos en Medellín: contratos, entradas y salidas, servicios de EPM repartidos por unidad y cobros. Datos ficticios."),
  };
}

export const viewport: Viewport = { themeColor: "#0b2a20" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { lang } = await getI18n();
  return (
    <html lang={lang} className={hanken.variable}>
      <body>
        <LanguageProvider lang={lang}>
          {children}
          <ToastHost />
        </LanguageProvider>
      </body>
    </html>
  );
}
