// Formatting helpers for the pro forma screens (TractFormaIQ conventions: negatives in brackets, blank at 0).
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function n(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const x = parseFloat(String(v ?? "").replace(/[,$\s%]/g, ""));
  return Number.isFinite(x) ? x : 0;
}
export function fm(v: number | null | undefined, blankZero = true): string {
  if (v == null || !Number.isFinite(v)) return "";
  const r = Math.round(v);
  if (r === 0) return blankZero ? "" : "0";
  const s = Math.abs(r).toLocaleString("en-US");
  return r < 0 ? `(${s})` : s;
}
export const usd = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : (v < 0 ? "-$" : "$") + Math.abs(Math.round(v)).toLocaleString("en-US"));
export const usdShort = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M` : a >= 1e3 ? `${(a / 1e3).toFixed(0)}k` : a.toFixed(0);
  return (v < 0 ? "-$" : "$") + s;
};
export const pct = (v: number | null | undefined, dp = 2) => (v == null || !Number.isFinite(v) ? "—" : `${(v * 100).toFixed(dp)}%`);
export const int = (v: number | null | undefined) => (v == null || !Number.isFinite(v) || Math.round(v * 1000) === 0 ? "" : (Math.round(v * 100) / 100).toLocaleString("en-US"));
export function cell(v: number | null | undefined, kind: "money" | "int" | "pct" | "ratio"): string {
  if (v == null || !Number.isFinite(v) || v === 0) return "";
  if (kind === "pct") return `${(v * 100).toFixed(2)}%`;
  if (kind === "ratio") return v.toFixed(2);
  if (kind === "int") return int(v);
  return fm(v);
}
export function monthLabel(startYear: number, startMonth: number, i: number): string {
  const t = startMonth + i;
  const y = startYear + Math.floor(t / 12);
  return `${MONTHS[((t % 12) + 12) % 12]} ${String(y).slice(2)}`;
}
