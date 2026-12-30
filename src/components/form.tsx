"use client";

import { X } from "lucide-react";
import {
  type ComponentProps, type ReactNode, createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState,
} from "react";
import type { FormState } from "@/app/actions";
import { buttonClass, cx } from "./ui";
import { useI18n } from "./language";

// ── Toast ────────────────────────────────────────────────────────────────────

export function toast(message: string): void {
  window.dispatchEvent(new CustomEvent("app-toast", { detail: message }));
}

export function ToastHost() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (event: Event) => {
      setMessage((event as CustomEvent<string>).detail);
      clearTimeout(timer);
      timer = setTimeout(() => setMessage(""), 4500);
    };
    window.addEventListener("app-toast", show);
    return () => {
      window.removeEventListener("app-toast", show);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div role="status" className="no-print pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      {message && <p className="animate-[toast-in_.2s_ease-out] rounded-lg bg-ink px-4 py-3 text-[0.9375rem] font-medium text-white shadow-lg">{message}</p>}
    </div>
  );
}

// ── Dialog ───────────────────────────────────────────────────────────────────

const DialogContext = createContext<(() => void) | null>(null);

export function DialogButton({ label, title, children, className, wide }: { label: ReactNode; title: string; children: ReactNode; className?: string; wide?: boolean }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  // The form is mounted on opening, so it never shows a previous attempt.
  const [isOpen, setIsOpen] = useState(false);
  const titleId = useId();
  useEffect(() => {
    if (isOpen) ref.current?.showModal();
  }, [isOpen]);
  const close = () => ref.current?.close();
  return (
    <>
      <button type="button" className={className ?? buttonClass()} onClick={() => setIsOpen(true)}>
        {label}
      </button>
      {isOpen && (
        <dialog
          ref={ref}
          aria-labelledby={titleId}
          onClose={() => setIsOpen(false)}
          onClick={(event) => event.target === event.currentTarget && close()}
          className={cx(
            "w-[calc(100%-2rem)] rounded-2xl bg-surface p-0 text-left font-normal whitespace-normal text-ink shadow-2xl backdrop:bg-night/50",
            wide ? "max-w-2xl" : "max-w-md",
          )}
        >
          <div className="p-6">
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 id={titleId} className="text-lg font-semibold">
                {title}
              </h2>
              <button type="button" onClick={close} aria-label={t("Cerrar")} className="-m-2 rounded-lg p-2 text-ink-3 hover:bg-mist hover:text-ink">
                <X size={20} />
              </button>
            </div>
            <DialogContext value={close}>{children}</DialogContext>
          </div>
        </dialog>
      )}
    </>
  );
}

// ── Form ─────────────────────────────────────────────────────────────────────

const ErrorsContext = createContext<Record<string, string>>({});
export const FieldErrors = ErrorsContext.Provider;

type Action = (state: FormState | null, form: FormData) => Promise<FormState>;

export function ActionForm({
  action, submit, children, className, variant = "primary", size = "md", inline,
}: {
  action: Action;
  submit: ReactNode;
  children?: ReactNode;
  className?: string;
  variant?: "primary" | "secondary" | "danger" | "quiet";
  size?: "md" | "sm";
  /** One button and nothing else: the error shows as a toast. */
  inline?: boolean;
}) {
  const { t } = useI18n();
  const [state, dispatch, isPending] = useActionState(async (previous: FormState | null, form: FormData) => {
    const result = await action(previous, form);
    // Told here and not in an effect: the change itself often takes this form
    // off the page, and then no effect would run. A redirect returns nothing.
    if (result && (result.ok || inline)) toast(result.message);
    return result;
  }, null);
  const closeDialog = useContext(DialogContext);
  useEffect(() => {
    if (state?.ok) closeDialog?.();
  }, [state, closeDialog]);
  return (
    <form
      noValidate
      className={className ?? (inline ? "inline" : "space-y-4")}
      onSubmit={(event) => {
        // Dispatched by hand: React clears the form after an action, and a
        // rejected form must keep what the person typed.
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      <ErrorsContext value={state?.fields ?? {}}>{children}</ErrorsContext>
      {!inline && state && !state.ok && <ErrorText>{state.message}</ErrorText>}
      <div className={inline ? "contents" : "flex justify-end gap-2 pt-1"}>
        <button type="submit" disabled={isPending} className={buttonClass(variant, size)}>
          {isPending ? t("Guardando…") : submit}
        </button>
      </div>
    </form>
  );
}

export const ErrorText = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="rounded-lg bg-brick-soft px-3 py-2 text-[0.9375rem] text-brick-ink">
    {children}
  </p>
);

export function Field({ name, label, hint, children, className }: { name: string; label: string; hint?: ReactNode; className?: string; children: (props: { id: string; name: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => ReactNode }) {
  const error = useContext(ErrorsContext)[name];
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink-2">
        {label}
      </label>
      {children({ id, name, "aria-invalid": Boolean(error), "aria-describedby": error || hint ? `${id}-note` : undefined })}
      {(error || hint) && (
        <p id={`${id}-note`} className={cx("mt-1 text-sm", error ? "text-brick-ink" : "text-ink-3")}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

type FieldProps = { name: string; label: string; hint?: ReactNode; className?: string };

export function TextField({ name, label, hint, className, ...input }: FieldProps & Omit<ComponentProps<"input">, "name" | "className">) {
  return (
    <Field name={name} label={label} hint={hint} className={className}>
      {(props) => <input type="text" autoComplete="off" className="control" {...input} {...props} />}
    </Field>
  );
}

export function SelectField({ name, label, hint, className, options, ...select }: FieldProps & Omit<ComponentProps<"select">, "name" | "className"> & { options: [value: string | number, label: string][] }) {
  return (
    <Field name={name} label={label} hint={hint} className={className}>
      {(props) => (
        <select className="control" {...select} {...props}>
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

/** Pesos with the thousands marks placed while typing. */
export function MoneyField({ name, label, hint, className, defaultValue, onValue }: FieldProps & { defaultValue?: number; onValue?: (value: number) => void }) {
  const { quantity } = useI18n();
  const [value, setValue] = useState<number | null>(defaultValue || null);
  return (
    <Field name={name} label={label} hint={hint} className={className}>
      {(props) => (
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-3">$</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            className="control tnum pl-7"
            maxLength={15}
            value={value === null ? "" : quantity(value)}
            onChange={(event) => {
              const typed = event.target.value.replace(/\D/g, "");
              setValue(typed ? Number(typed) : null);
              onValue?.(Number(typed));
            }}
            {...props}
          />
        </div>
      )}
    </Field>
  );
}
