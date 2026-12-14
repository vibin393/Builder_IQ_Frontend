// Small helpers shared by the pkg_field screens (US formats — GLB-03).
import type { WeatherData } from "@/types/pkg/pkg_field";

/** A date-only "YYYY-MM-DD" shown as "Nov 24, 2026" without a time-zone shift. */
export function dateOnly(value: string | null | undefined): string {
  if (!value) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return value;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
}

/** Today in the browser's local time as YYYY-MM-DD. */
export function todayISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** A local datetime-local input value from an ISO timestamp. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  return new Date(v).toISOString();
}

/** Hours as "8.50" or, with the HH:MM setting, "8:30". */
export function hoursLabel(hours: string | number | null | undefined, hhmm = false): string {
  const n = Number(hours ?? 0);
  if (!hhmm) return n.toFixed(2);
  const total = Math.round(n * 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function minutesLabel(m: number, hhmm = false): string {
  return hoursLabel(m / 60, hhmm);
}

export function weatherLine(w: WeatherData | null | undefined): string | null {
  if (!w) return null;
  const parts: string[] = [];
  if (w.conditions) parts.push(w.conditions);
  if (w.temp_high_f != null && w.temp_low_f != null)
    parts.push(`High ${Math.round(w.temp_high_f)}°F / Low ${Math.round(w.temp_low_f)}°F`);
  if (w.wind_mph != null) parts.push(`Wind ${Math.round(w.wind_mph)} mph`);
  if (w.precip_in != null) parts.push(`Precip ${Number(w.precip_in).toFixed(2)} in`);
  return parts.join(" · ");
}

export function parseTags(v: string): string[] {
  return v
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .filter((t, i, a) => a.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i);
}

export function errMsg(err: unknown): string | undefined {
  return err instanceof Error ? err.message : undefined;
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
