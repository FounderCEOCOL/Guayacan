import { Search } from "lucide-react";

/** A plain GET form: it works without JavaScript and the address can be shared. */
export function SearchBox({ placeholder, value, keep = {} }: { placeholder: string; value: string; keep?: Record<string, string> }) {
  return (
    <form className="relative w-full sm:w-64" role="search">
      {Object.entries(keep).map(([name, kept]) => (
        <input key={name} type="hidden" name={name} value={kept} />
      ))}
      <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" aria-hidden />
      <input type="search" name="buscar" defaultValue={value} placeholder={placeholder} aria-label={placeholder} className="control pl-9" maxLength={60} />
    </form>
  );
}
