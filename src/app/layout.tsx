import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { ToastHost } from "@/components/form";
import "./globals.css";

const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-hanken" });

export const metadata: Metadata = {
  title: { default: "Guayacán, gestión de arriendos", template: "%s · Guayacán" },
  description: "Demo de gestión de arriendos en Medellín: contratos, entradas y salidas, servicios de EPM repartidos por unidad y cobros. Datos ficticios.",
};

export const viewport: Viewport = { themeColor: "#0b2a20" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={hanken.variable}>
      <body>
        {children}
        <ToastHost />
      </body>
    </html>
  );
}
