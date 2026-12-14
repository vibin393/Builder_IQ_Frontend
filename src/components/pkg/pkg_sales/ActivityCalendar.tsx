"use client";

/**
 * The lead Activity calendar (SAL-05): a week or day time grid, 12am-11pm, like
 * BuilderTrend's. Timed activities sit in their slot (overlaps side by side);
 * untimed ones sit in the all-day row. Clicking an empty slot schedules there.
 */

import { useEffect, useMemo, useRef } from "react";

import type { ActivityRow } from "@/types/pkg/pkg_sales";
import { ActivityIcon } from "./Activities";

const HOUR = 44;

export function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function startOfWeek(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - x.getDay());
  return x;
}
export function calendarRange(view: "week" | "day", anchor: Date): { start: Date; days: Date[] } {
  const start = view === "week" ? startOfWeek(anchor) : new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  const n = view === "week" ? 7 : 1;
  const days = Array.from({ length: n }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  return { start, days };
}

function minutes(t: string | null) {
  if (!t) return 0;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

type Placed = { a: ActivityRow; top: number; height: number; lane: number; lanes: number };

function layout(rows: ActivityRow[]): Placed[] {
  const timed = rows
    .filter((r) => r.start_time)
    .map((a) => {
      const s = minutes(a.start_time);
      const e = Math.max(s + 30, a.end_time ? minutes(a.end_time) : s + 60);
      return { a, s, e };
    })
    .sort((x, y) => x.s - y.s || x.e - y.e);
  const out: Placed[] = [];
  let cluster: { a: ActivityRow; s: number; e: number; lane: number }[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster) out.push({ a: c.a, top: (c.s / 60) * HOUR, height: Math.max(18, ((c.e - c.s) / 60) * HOUR - 2), lane: c.lane, lanes });
    cluster = [];
  };
  for (const t of timed) {
    if (t.s >= clusterEnd && cluster.length) flush();
    const used = new Set(cluster.filter((c) => c.e > t.s).map((c) => c.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    cluster.push({ ...t, lane });
    clusterEnd = Math.max(clusterEnd, t.e);
  }
  if (cluster.length) flush();
  return out;
}

export function ActivityCalendar({
  view,
  anchor,
  rows,
  onSelect,
  onSlot,
}: {
  view: "week" | "day";
  anchor: Date;
  rows: ActivityRow[];
  onSelect: (a: ActivityRow) => void;
  onSlot: (date: string, time: string) => void;
}) {
  const { days } = calendarRange(view, anchor);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = HOUR * 7;
  }, [view]);
  const byDay = useMemo(() => {
    const m = new Map<string, ActivityRow[]>();
    for (const r of rows) if (r.occurred_on) m.set(r.occurred_on, [...(m.get(r.occurred_on) ?? []), r]);
    return m;
  }, [rows]);
  const today = iso(new Date());
  const cols = `56px repeat(${days.length}, minmax(${view === "week" ? 92 : 200}px, 1fr))`;

  return (
    <div className="overflow-x-auto" role="grid" aria-label={`Activity calendar, ${view} view`}>
      <div style={{ minWidth: view === "week" ? 720 : 280 }}>
        {/* day headers */}
        <div className="grid border-b" style={{ gridTemplateColumns: cols, borderColor: "var(--border)" }}>
          <div />
          {days.map((d) => (
            <div key={iso(d)} className="px-2 py-2 text-center text-xs font-semibold" style={iso(d) === today ? { color: "var(--brand)" } : { color: "var(--fg-muted)" }}>
              {d.toLocaleDateString("en-US", { weekday: "short" })} {d.getMonth() + 1}/{d.getDate()}
            </div>
          ))}
        </div>
        {/* all-day row */}
        <div className="grid border-b" style={{ gridTemplateColumns: cols, borderColor: "var(--border)" }}>
          <div className="px-1 py-1 text-right text-[0.65rem]" style={{ color: "var(--fg-subtle)" }}>
            all day
          </div>
          {days.map((d) => (
            <div key={iso(d)} className="min-h-[28px] max-h-32 space-y-0.5 overflow-y-auto border-l p-0.5" style={{ borderColor: "var(--border)" }}>
              {(byDay.get(iso(d)) ?? [])
                .filter((r) => !r.start_time)
                .map((r) => (
                  <Chip key={r.id} a={r} onClick={() => onSelect(r)} />
                ))}
            </div>
          ))}
        </div>
        {/* time grid */}
        <div ref={scroller} className="overflow-y-auto" style={{ maxHeight: 560 }}>
          <div className="grid" style={{ gridTemplateColumns: cols }}>
            <div>
              {Array.from({ length: 24 }, (_, h) => (
                <div key={h} className="pr-1 text-right text-[0.65rem]" style={{ height: HOUR, color: "var(--fg-subtle)" }}>
                  {h === 0 ? "12am" : h < 12 ? `${h}am` : h === 12 ? "12pm" : `${h - 12}pm`}
                </div>
              ))}
            </div>
            {days.map((d) => {
              const placed = layout(byDay.get(iso(d)) ?? []);
              return (
                <div key={iso(d)} className="relative border-l" style={{ borderColor: "var(--border)", height: HOUR * 24 }}>
                  {Array.from({ length: 24 }, (_, h) => (
                    <button
                      key={h}
                      type="button"
                      aria-label={`Schedule on ${iso(d)} at ${String(h).padStart(2, "0")}:00`}
                      className="block w-full border-b"
                      style={{ height: HOUR, borderColor: "var(--border)", background: "transparent", cursor: "copy" }}
                      onClick={() => onSlot(iso(d), `${String(h).padStart(2, "0")}:00`)}
                    />
                  ))}
                  {placed.map((p) => (
                    <div
                      key={p.a.id}
                      className="absolute px-0.5"
                      style={{ top: p.top, height: p.height, left: `${(p.lane / p.lanes) * 100}%`, width: `${100 / p.lanes}%` }}
                    >
                      <Chip a={p.a} onClick={() => onSelect(p.a)} tall />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function Chip({ a, onClick, tall }: { a: ActivityRow; onClick: () => void; tall?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${a.type_name}: ${a.summary} — ${a.lead_name}`}
      className="flex w-full items-start gap-1 overflow-hidden rounded px-1 py-0.5 text-left text-[0.7rem] leading-tight"
      style={{
        height: tall ? "100%" : undefined,
        background: `${a.type_color}22`,
        borderLeft: `3px solid ${a.type_color}`,
        color: "var(--fg)",
        opacity: a.is_completed ? 0.6 : 1,
        textDecoration: a.is_completed ? "line-through" : undefined,
      }}
    >
      <span className="mt-px shrink-0">
        <ActivityIcon icon={a.type_icon} color={a.type_color} size={11} />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium">{a.summary}</span>
        <span className="block truncate" style={{ color: "var(--fg-muted)" }}>
          {a.lead_name}
        </span>
      </span>
    </button>
  );
}
