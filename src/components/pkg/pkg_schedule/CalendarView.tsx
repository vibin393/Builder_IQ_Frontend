"use client";

/**
 * Calendar view (SCH-01): a month grid (Sunday-first, like BuilderTrend) or a single
 * week, with non-workdays shaded and labelled. Items show on every workday they span;
 * click one to edit it, click an empty day to add an item starting that day.
 */

import { useMemo } from "react";

import type { ScheduleItem } from "@/types/pkg/pkg_schedule";

import { MONTHS_LONG, WEEKDAYS, type WorkCal, addDays, parseISO, toISO, todayISO, usShort, usTime } from "./fmt";

export type CalMode = "month" | "week";
export type CalItem = Pick<
  ScheduleItem,
  "id" | "title" | "start_date" | "end_date" | "display_color" | "status" | "is_hourly" | "start_time"
>;

export function CalendarView<T extends CalItem>({
  items,
  cal,
  mode,
  anchor,
  onAnchor,
  onMode,
  onEdit,
  onNew,
}: {
  items: T[];
  cal: WorkCal;
  mode: CalMode;
  /** Any ISO date inside the month/week being shown. */
  anchor: string;
  onAnchor: (iso: string) => void;
  onMode: (m: CalMode) => void;
  onEdit: (item: T) => void;
  onNew?: (startIso: string) => void;
}) {
  const today = todayISO();
  const a = parseISO(anchor);

  const days = useMemo(() => {
    let first: string;
    let count: number;
    if (mode === "week") {
      first = addDays(anchor, -a.getDay());
      count = 7;
    } else {
      const m1 = toISO(new Date(a.getFullYear(), a.getMonth(), 1));
      first = addDays(m1, -parseISO(m1).getDay());
      const last = toISO(new Date(a.getFullYear(), a.getMonth() + 1, 0));
      const lastSat = addDays(last, 6 - parseISO(last).getDay());
      count = Math.round((parseISO(lastSat).getTime() - parseISO(first).getTime()) / 86_400_000) + 1;
    }
    return Array.from({ length: count }, (_, i) => addDays(first, i));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor, mode]);

  const byDay = useMemo(() => {
    const m = new Map<string, T[]>();
    const lo = days[0];
    const hi = days[days.length - 1];
    for (const it of items) {
      if (!it.start_date || !it.end_date || it.end_date < lo || it.start_date > hi) continue;
      for (let d = it.start_date < lo ? lo : it.start_date; d <= it.end_date && d <= hi; d = addDays(d, 1)) {
        if (!cal.isWorkday(d) && d !== it.start_date) continue;
        const list = m.get(d) ?? [];
        list.push(it);
        m.set(d, list);
      }
    }
    return m;
  }, [items, days, cal]);

  const step = (dir: number) => {
    if (mode === "week") onAnchor(addDays(anchor, 7 * dir));
    else onAnchor(toISO(new Date(a.getFullYear(), a.getMonth() + dir, 1)));
  };

  const title =
    mode === "week"
      ? `${usShort(days[0])} – ${usShort(days[6])}, ${parseISO(days[6]).getFullYear()}`
      : `${MONTHS_LONG[a.getMonth()]} ${a.getFullYear()}`;
  const limit = mode === "week" ? 12 : 3;

  return (
    <div data-testid="calendar">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select style={{ width: "auto" }} className="input" aria-label="Calendar range" value={mode} onChange={(e) => onMode(e.target.value as CalMode)}>
          <option value="month">Month</option>
          <option value="week">Week</option>
        </select>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onAnchor(today)}>
          Today
        </button>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" className="btn btn-ghost btn-sm" aria-label={mode === "week" ? "Previous week" : "Previous month"} onClick={() => step(-1)}>
            ‹
          </button>
          <span className="min-w-[11rem] text-center text-sm font-semibold" data-testid="calendar-title">
            {title}
          </span>
          <button type="button" className="btn btn-ghost btn-sm" aria-label={mode === "week" ? "Next week" : "Next month"} onClick={() => step(1)}>
            ›
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="grid min-w-[42rem] grid-cols-7 overflow-hidden rounded-[var(--radius)]" style={{ border: "1px solid var(--border)" }}>
          {WEEKDAYS.map((w) => (
            <div key={w} className="px-2 py-2 text-center text-xs font-semibold" style={{ borderBottom: "1px solid var(--border)", background: "var(--surface)" }}>
              {w}
            </div>
          ))}
          {days.map((d) => {
            const off = !cal.isWorkday(d);
            const inMonth = mode === "week" || parseISO(d).getMonth() === a.getMonth();
            const list = byDay.get(d) ?? [];
            return (
              <div
                key={d}
                data-testid="calendar-day"
                data-date={d}
                className="group relative p-1.5"
                style={{
                  minHeight: mode === "week" ? "16rem" : "7rem",
                  borderRight: "1px solid var(--border)",
                  borderBottom: "1px solid var(--border)",
                  background: off ? "var(--neutral-soft)" : "var(--surface)",
                  opacity: inMonth ? 1 : 0.55,
                }}
                onClick={(e) => {
                  if (e.target === e.currentTarget && onNew) onNew(d);
                }}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs"
                    style={d === today ? { background: "var(--brand)", color: "#fff", fontWeight: 600 } : undefined}
                  >
                    {parseISO(d).getDate()}
                  </span>
                  {off && (
                    <span className="text-[0.65rem]" style={{ color: "var(--fg-subtle)" }}>
                      Non-workday
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  {list.slice(0, limit).map((it) => (
                    <button
                      type="button"
                      key={it.id}
                      onClick={() => onEdit(it)}
                      className="block w-full truncate rounded px-1.5 py-0.5 text-left text-[0.7rem] font-medium"
                      style={{ background: it.display_color, color: "#fff", opacity: it.status === "complete" ? 0.6 : 1 }}
                      title={`${it.title} (${usShort(it.start_date)} – ${usShort(it.end_date)})`}
                    >
                      {it.is_hourly && it.start_time ? `${usTime(it.start_time)} ` : ""}
                      {it.title}
                    </button>
                  ))}
                  {list.length > limit && (
                    <span className="block px-1 text-[0.7rem]" style={{ color: "var(--fg-muted)" }}>
                      +{list.length - limit} more
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
