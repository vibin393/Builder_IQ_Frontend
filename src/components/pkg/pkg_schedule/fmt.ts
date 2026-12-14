// Date helpers for the schedule views. ISO "YYYY-MM-DD" strings are treated as LOCAL
// calendar days (new Date("2026-11-24") is UTC midnight, which shows as the 23rd in the
// US — the bug these helpers avoid). US formats throughout (GLB-03).

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Python weekday numbering used by the API: Mon=0 … Sun=6. */
export const PY_WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function todayISO(): string {
  return toISO(new Date());
}

export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** Whole calendar days from a to b. */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86_400_000);
}

/** "Nov 24, 2026" */
export function usDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = parseISO(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** "Nov 24" */
export function usShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = parseISO(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** "Mon, Nov 24" */
export function usDay(iso: string): string {
  const d = parseISO(iso);
  return `${WEEKDAYS[d.getDay()].slice(0, 3)}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** "2:30 PM" from "14:30:00" */
export function usTime(t: string | null | undefined): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${ap}`;
}

/** Date-time stamp "Nov 24, 2026, 3:05 PM" from an ISO timestamp. */
export function usStamp(ts: string | null | undefined): string {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function workdays(n: number): string {
  return `${n} workday${Math.abs(n) === 1 ? "" : "s"}`;
}

/** Signed variance label: "+3 workdays" / "−2 workdays" / "On baseline". */
export function variance(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  if (n === 0) return "On baseline";
  return `${n > 0 ? "+" : "−"}${workdays(Math.abs(n))}`;
}

/** Client-side mirror of the job's working calendar (for shading and drag previews). */
export type WorkCal = {
  isWorkday: (iso: string) => boolean;
  /** Finish date of a `days`-long item starting `start` (inclusive). */
  addWorkdays: (start: string, days: number) => string;
  /** Workdays in [a, b] inclusive. */
  count: (a: string, b: string) => number;
  /** Signed workdays from a to b (Fri → Mon = 1). */
  diff: (a: string, b: string) => number;
};

export function makeCal(info?: {
  work_days: number[];
  non_workdays: string[];
  extra_workdays: string[];
} | null): WorkCal {
  const work = new Set(info?.work_days?.length ? info.work_days : [0, 1, 2, 3, 4]);
  const off = new Set(info?.non_workdays ?? []);
  const on = new Set(info?.extra_workdays ?? []);
  const isWorkday = (iso: string) => {
    if (on.has(iso)) return true;
    const js = parseISO(iso).getDay(); // Sun=0
    const py = (js + 6) % 7; // Mon=0
    return work.has(py) && !off.has(iso);
  };
  const next = (iso: string) => {
    let d = iso;
    for (let i = 0; i < 3660 && !isWorkday(d); i++) d = addDays(d, 1);
    return d;
  };
  const count = (a: string, b: string) => {
    if (b < a) return 0;
    let n = 0;
    for (let d = a, i = 0; d <= b && i < 3660; d = addDays(d, 1), i++) if (isWorkday(d)) n++;
    return n;
  };
  return {
    isWorkday,
    count,
    diff: (a, b) => (a === b ? 0 : b > a ? count(addDays(a, 1), b) : -count(addDays(b, 1), a)),
    addWorkdays: (start, days) => {
      let d = next(start);
      for (let left = Math.max(days, 1) - 1; left > 0; left--) d = next(addDays(d, 1));
      return d;
    },
  };
}

export const LINK_LABELS: Record<string, string> = {
  fs: "Finish-to-Start",
  ss: "Start-to-Start",
  ff: "Finish-to-Finish",
};
