import { notFound } from "next/navigation";
import { type Period, isPeriod } from "@/domain/dates";

type Param = string | string[] | undefined;

export const one = (value: Param): string => (Array.isArray(value) ? value[0] : value) ?? "";

export function idParam(value: string): number {
  return /^\d{1,9}$/.test(value) ? Number(value) : notFound();
}

export function periodParam(value: Param, fallback: Period, min: Period, max: Period): Period {
  const period = one(value);
  return isPeriod(period) && period >= min && period <= max ? period : fallback;
}

/** Case and accent insensitive: "gomez" finds "Gómez". */
export const fold = (text: string): string => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
