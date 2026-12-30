"use client";

import { ArrowRight } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import { startPreview } from "@/app/actions";
import { buttonClass } from "@/components/ui";

export function LoginForm() {
  const [state, start, isPending] = useActionState(startPreview, null);
  const [tried, setTried] = useState(false);
  return (
    <div className="mt-8">
      <button type="button" disabled={isPending} onClick={() => startTransition(start)} className={`${buttonClass()} min-h-12 w-full text-base`}>
        {isPending ? "Preparando tu copia…" : "Vista previa"}
        {!isPending && <ArrowRight size={18} aria-hidden />}
      </button>
      <p className="mt-2 text-[0.9375rem] text-ink-3">Entra sin registro. Puedes cambiar todo: es una copia solo para ti.</p>
      {state && !state.ok && (
        <p role="alert" className="mt-3 rounded-lg bg-brick-soft px-4 py-3 text-[0.9375rem] text-brick-ink">
          {state.message}
        </p>
      )}
      {/* A façade: nothing typed here leaves the browser, and the page says so. */}
      <form
        className="mt-8 space-y-4 border-t border-line pt-6"
        onSubmit={(event) => {
          event.preventDefault();
          event.currentTarget.reset();
          setTried(true);
        }}
      >
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium text-ink-2">
            Correo
          </label>
          <input id="email" type="email" className="control" autoComplete="off" required />
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-medium text-ink-2">
            Contraseña
          </label>
          <input id="password" type="password" className="control" autoComplete="off" required />
        </div>
        <button type="submit" className={`${buttonClass("secondary")} w-full`}>
          Iniciar sesión
        </button>
        {tried && (
          <p role="status" className="rounded-lg bg-sky px-4 py-3 text-[0.9375rem] text-sky-ink">
            Esta es una demostración y no tiene cuentas. Lo que escribiste no se envió ni se guardó. Usa «Vista previa» para entrar.
          </p>
        )}
      </form>
    </div>
  );
}
