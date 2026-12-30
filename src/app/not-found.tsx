import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <h1 className="text-2xl font-semibold tracking-tight">Esa página no existe</h1>
      <p className="mt-2 text-ink-2">Puede que el registro fuera de otra copia de la demo, o que la dirección tenga un error.</p>
      <Link href="/panel" className={`${buttonClass()} mt-6`}>
        Ir al panel
      </Link>
    </main>
  );
}
