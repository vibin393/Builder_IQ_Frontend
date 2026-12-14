"use client";

/**
 * Gantt view (SCH-01): bars over a day/week/month timeline, today line, dependency
 * arrows, baseline ghost bars, progress fill and per-item colour. Click a bar to edit;
 * drag it to move, drag its right edge to change the duration. Moves go to the API,
 * which snaps to workdays and re-derives linked items (SCH-02) — dragging a linked item
 * re-states its lag. Pure React + SVG, no chart library.
 */

import { useEffect, useMemo, useRef, useState } from "react";

import type { ScheduleItem } from "@/types/pkg/pkg_schedule";

import { MONTHS, type WorkCal, addDays, daysBetween, parseISO, todayISO, usShort } from "./fmt";

export type Zoom = "day" | "week" | "month";
const PX: Record<Zoom, number> = { day: 30, week: 11, month: 3.5 };
const ROW = 34;
const BAR = 18;
const HEAD = 44;

type Drag = { id: string; mode: "move" | "resize"; x0: number; dx: number };

export function GanttView({
  items,
  cal,
  zoom,
  onEdit,
  onMove,
  showBaseline = true,
}: {
  items: ScheduleItem[];
  cal: WorkCal;
  zoom: Zoom;
  onEdit: (item: ScheduleItem) => void;
  onMove?: (item: ScheduleItem, start: string, duration?: number) => Promise<void> | void;
  showBaseline?: boolean;
}) {
  const px = PX[zoom];
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;

  const rows = useMemo(() => items.filter((i) => i.start_date && i.end_date), [items]);
  const today = todayISO();

  const [from, to] = useMemo(() => {
    const ds: string[] = [];
    for (const i of rows) {
      ds.push(i.start_date!, i.end_date!);
      if (showBaseline && i.baseline_start) ds.push(i.baseline_start);
      if (showBaseline && i.baseline_finish) ds.push(i.baseline_finish);
    }
    if (!ds.length) ds.push(addDays(today, -14), addDays(today, 30));
    ds.sort();
    let a = addDays(ds[0], -3);
    let b = addDays(ds[ds.length - 1], 10);
    // Align to whole weeks / months so the header reads cleanly.
    if (zoom === "month") {
      a = `${a.slice(0, 8)}01`;
      const e = parseISO(addDays(b, 31));
      b = addDays(`${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-01`, -1);
    } else {
      a = addDays(a, -parseISO(a).getDay());
      b = addDays(b, 6 - parseISO(b).getDay());
    }
    return [a, b];
  }, [rows, showBaseline, zoom, today]);

  const days = daysBetween(from, to) + 1;
  const width = Math.max(days * px, 320);
  const height = HEAD + rows.length * ROW + 8;
  const x = (iso: string) => daysBetween(from, iso) * px;
  const rowOf = useMemo(() => new Map(rows.map((r, i) => [r.id, i])), [rows]);

  // Scroll so today (or the first bar) is in view on open / zoom change.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Today when the work is running; otherwise the first bar (a finished or future
    // schedule would otherwise open on an empty stretch of timeline).
    const starts = rows.map((r) => r.start_date!).sort();
    const ends = rows.map((r) => r.end_date!).sort();
    const running = starts.length && today >= starts[0] && today <= ends[ends.length - 1];
    const target = running ? today : (starts[0] ?? from);
    el.scrollLeft = Math.max(0, daysBetween(from, target) * px - 120);
  }, [from, to, px, today, rows]);

  // Pointer tracking for drag/resize.
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (d) setDrag({ ...d, dx: e.clientX - d.x0 });
    };
    const up = () => {
      const d = dragRef.current;
      setDrag(null);
      if (!d) return;
      const item = rows.find((r) => r.id === d.id);
      if (!item) return;
      const delta = Math.round(d.dx / px);
      if (Math.abs(d.dx) < 4) {
        if (d.mode === "move") onEdit(item);
        return;
      }
      if (!delta || !onMove) return;
      if (d.mode === "move") {
        void onMove(item, addDays(item.start_date!, delta));
      } else {
        const end = addDays(item.end_date!, delta);
        if (end < item.start_date!) return;
        void onMove(item, item.start_date!, Math.max(1, cal.count(item.start_date!, end)));
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.id, drag?.mode]);

  // ------------------------------------------------------------------ header
  const header: React.ReactNode[] = [];
  const shading: React.ReactNode[] = [];
  const grid: React.ReactNode[] = [];
  let lastMonth = -1;
  for (let i = 0; i < days; i++) {
    const iso = addDays(from, i);
    const d = parseISO(iso);
    const xx = i * px;
    // Skip the partial first month's label when the next one starts too close to fit both.
    const daysLeft = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() + 1;
    const fits = i > 0 || daysLeft * px >= 72;
    if (d.getMonth() !== lastMonth && (zoom !== "month" || d.getDate() === 1 || i === 0)) {
      lastMonth = d.getMonth();
      if (fits) header.push(
        <text key={`m${i}`} x={xx + 4} y={15} fontSize={11} fontWeight={600} fill="var(--fg-muted)">
          {`${MONTHS[d.getMonth()]} ${d.getFullYear()}`}
        </text>,
      );
      grid.push(<line key={`g${i}`} x1={xx} x2={xx} y1={0} y2={height} stroke="var(--border)" />);
    }
    if (zoom === "day") {
      header.push(
        <text key={`d${i}`} x={xx + px / 2} y={36} fontSize={10} textAnchor="middle" fill="var(--fg-subtle)">
          {d.getDate()}
        </text>,
      );
    } else if (zoom === "week" && d.getDay() === 0) {
      header.push(
        <text key={`w${i}`} x={xx + 2} y={36} fontSize={10} fill="var(--fg-subtle)">
          {usShort(iso)}
        </text>,
      );
      grid.push(<line key={`wg${i}`} x1={xx} x2={xx} y1={HEAD} y2={height} stroke="var(--border)" strokeOpacity={0.5} />);
    }
    if (zoom === "day" && d.getDay() === 0) {
      grid.push(<line key={`dg${i}`} x1={xx} x2={xx} y1={HEAD} y2={height} stroke="var(--border)" strokeOpacity={0.6} />);
    }
    if (zoom !== "month" && !cal.isWorkday(iso)) {
      shading.push(
        <rect key={`s${i}`} x={xx} y={HEAD} width={px} height={height - HEAD} fill="var(--neutral-soft)" opacity={0.8}>
          <title>Non-workday</title>
        </rect>,
      );
    }
  }

  // ------------------------------------------------------------------ arrows
  const arrows: React.ReactNode[] = [];
  for (const it of rows) {
    const ri = rowOf.get(it.id)!;
    for (const p of it.predecessors) {
      const pi = rowOf.get(p.predecessor_id);
      if (pi === undefined) continue;
      const pred = rows[pi];
      const x1 = p.link_type === "ss" ? x(pred.start_date!) : x(pred.end_date!) + px;
      const x2 = p.link_type === "ff" ? x(it.end_date!) + px : x(it.start_date!);
      const y1 = HEAD + pi * ROW + ROW / 2;
      const y2 = HEAD + ri * ROW + ROW / 2;
      const d =
        x2 - 8 >= x1 + 6
          ? `M${x1},${y1} H${x1 + 6} V${y2} H${x2}`
          : `M${x1},${y1} h6 V${y1 + (y2 > y1 ? ROW / 2 : -ROW / 2)} H${x2 - 8} V${y2} H${x2}`;
      arrows.push(
        <path key={`${p.id}`} d={d} fill="none" stroke="var(--fg-muted)" strokeWidth={1.2} markerEnd="url(#gantt-arrow)" data-testid="gantt-link" />,
      );
    }
  }

  return (
    <div className="flex overflow-y-auto rounded-[var(--radius)]" style={{ maxHeight: "70vh", border: "1px solid var(--border)" }} data-testid="gantt">
      <div className="shrink-0" style={{ width: "min(14rem, 38vw)", borderRight: "1px solid var(--border)", background: "var(--surface)" }}>
        <div className="flex items-end px-3 pb-2 text-xs font-semibold uppercase tracking-wider" style={{ height: HEAD, color: "var(--fg-subtle)", borderBottom: "1px solid var(--border)" }}>
          Item
        </div>
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => onEdit(r)}
            className="block w-full truncate px-3 text-left text-sm hover:underline"
            style={{ height: ROW, lineHeight: `${ROW}px`, borderBottom: "1px solid var(--border)" }}
            title={r.title}
          >
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: r.display_color }} />
            {r.title}
          </button>
        ))}
      </div>
      <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto">
        <svg width={width} height={height} style={{ display: "block", userSelect: "none", touchAction: "pan-y" }}>
          <defs>
            <marker id="gantt-arrow" viewBox="0 0 8 8" refX={7} refY={4} markerWidth={7} markerHeight={7} orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill="var(--fg-muted)" />
            </marker>
          </defs>
          {shading}
          {grid}
          <line x1={0} x2={width} y1={HEAD} y2={HEAD} stroke="var(--border)" />
          {header}
          {rows.map((_, i) => (
            <line key={`r${i}`} x1={0} x2={width} y1={HEAD + (i + 1) * ROW} y2={HEAD + (i + 1) * ROW} stroke="var(--border)" strokeOpacity={0.5} />
          ))}
          {today >= from && today <= to && (
            <g data-testid="gantt-today">
              <line x1={x(today) + px / 2} x2={x(today) + px / 2} y1={HEAD - 6} y2={height} stroke="var(--danger)" strokeWidth={1.5} />
              <text x={x(today) + px / 2 + 3} y={HEAD - 8} fontSize={9} fill="var(--danger)">Today</text>
            </g>
          )}
          {arrows}
          {rows.map((r, i) => {
            const y = HEAD + i * ROW + (ROW - BAR) / 2;
            const active = drag?.id === r.id ? drag : null;
            const snap = active ? Math.round(active.dx / px) * px : 0;
            const bx = x(r.start_date!) + (active?.mode === "move" ? snap : 0);
            const bw = Math.max(px, x(r.end_date!) - x(r.start_date!) + px + (active?.mode === "resize" ? snap : 0));
            const frozen = r.status === "complete" || r.status === "skipped" || !onMove;
            const pct = Math.max(0, Math.min(100, r.progress_pct));
            const label = `${r.title}, ${usShort(r.start_date)} – ${usShort(r.end_date)}, ${pct}% complete`;
            const milestone = r.is_milestone && r.duration_days <= 1;
            return (
              <g key={r.id}>
                {showBaseline && r.baseline_start && r.baseline_finish && (
                  <rect
                    data-testid="gantt-baseline"
                    x={x(r.baseline_start)}
                    y={y + BAR + 2}
                    width={Math.max(px, x(r.baseline_finish) - x(r.baseline_start) + px)}
                    height={4}
                    rx={2}
                    fill="var(--fg-subtle)"
                    opacity={0.55}
                  >
                    <title>Baseline {usShort(r.baseline_start)} – {usShort(r.baseline_finish)}</title>
                  </rect>
                )}
                <g
                  role="button"
                  tabIndex={0}
                  aria-label={label}
                  data-testid="gantt-bar"
                  style={{ cursor: frozen ? "pointer" : active ? "grabbing" : "grab", outline: "none" }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onEdit(r);
                    }
                  }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    if (frozen) {
                      onEdit(r);
                      return;
                    }
                    e.preventDefault();
                    setDrag({ id: r.id, mode: "move", x0: e.clientX, dx: 0 });
                  }}
                >
                  <title>{label}</title>
                  {milestone ? (
                    <path
                      d={`M${bx + px / 2},${y - 1} l${BAR / 2 + 1},${BAR / 2 + 1} l${-(BAR / 2 + 1)},${BAR / 2 + 1} l${-(BAR / 2 + 1)},${-(BAR / 2 + 1)} z`}
                      fill={r.display_color}
                    />
                  ) : (
                    <>
                      <rect x={bx} y={y} width={bw} height={BAR} rx={4} fill={r.display_color} opacity={0.35} />
                      <rect x={bx} y={y} width={(bw * pct) / 100} height={BAR} rx={4} fill={r.display_color} data-testid="gantt-progress" />
                      <rect x={bx} y={y} width={bw} height={BAR} rx={4} fill="none" stroke={r.display_color} />
                      {bw > 60 && (
                        <text x={bx + 6} y={y + 13} fontSize={10.5} fill="var(--fg)" style={{ pointerEvents: "none" }}>
                          {pct > 0 ? `${pct}% · ` : ""}
                          {r.title.length > bw / 7 ? `${r.title.slice(0, Math.max(3, Math.floor(bw / 7) - 1))}…` : r.title}
                        </text>
                      )}
                    </>
                  )}
                </g>
                {!frozen && !milestone && (
                  <rect
                    data-testid="gantt-resize"
                    aria-label={`Change duration of ${r.title}`}
                    x={bx + bw - 5}
                    y={y}
                    width={8}
                    height={BAR}
                    fill="transparent"
                    style={{ cursor: "ew-resize" }}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setDrag({ id: r.id, mode: "resize", x0: e.clientX, dx: 0 });
                    }}
                  />
                )}
                {bw <= 60 && !milestone && (
                  <text x={bx + bw + 4} y={y + 13} fontSize={10.5} fill="var(--fg-muted)" style={{ pointerEvents: "none" }}>
                    {r.title}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
