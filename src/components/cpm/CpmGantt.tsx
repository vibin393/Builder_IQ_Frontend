"use client";

/**
 * SVG Gantt for the CPM workspace: task bars with % shading, summary brackets, milestone
 * diamonds, link arrows (FS/SS/FF/SF), red critical bars, baseline ghosts, today line.
 * Rows line up with the grid (same ROW_H / HEADER_H).
 */

import type { CpmTask } from "@/types/pkg/pkg_cpm";

export const ROW_H = 30;
export const HEADER_H = 44;

const DAY = 86_400_000;
const toDay = (iso: string) => Math.round(Date.parse(iso + "T00:00:00Z") / DAY);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function CpmGantt({
  rows,
  all,
  ppd,
  showCritical,
  showBaseline,
  selected,
  onSelect,
  onOpen,
}: {
  rows: CpmTask[];
  all: CpmTask[];
  ppd: number;
  showCritical: boolean;
  showBaseline: boolean;
  selected: Set<string>;
  onSelect: (id: string, e: React.MouseEvent) => void;
  onOpen: (id: string) => void;
}) {
  if (!rows.length) return null;
  let d0 = Infinity;
  let d1 = -Infinity;
  for (const t of all) {
    d0 = Math.min(d0, toDay(t.start));
    d1 = Math.max(d1, toDay(t.finish));
    if (showBaseline && t.baseline_start && t.baseline_finish) {
      d0 = Math.min(d0, toDay(t.baseline_start));
      d1 = Math.max(d1, toDay(t.baseline_finish));
    }
  }
  d0 -= 3;
  d1 += 10;
  const width = Math.max(400, (d1 - d0 + 1) * ppd);
  const height = HEADER_H + rows.length * ROW_H;
  const x = (day: number) => (day - d0) * ppd;
  const pos = new Map(rows.map((t, i) => [t.id, i]));
  const yMid = (i: number) => HEADER_H + i * ROW_H + ROW_H / 2;

  // timescale: months on top, weeks (or days when zoomed in) below
  const months: { x: number; w: number; label: string }[] = [];
  const ticks: { x: number; label: string }[] = [];
  for (let d = d0; d <= d1; d++) {
    const dt = new Date(d * DAY);
    if (dt.getUTCDate() === 1 || d === d0) {
      const next = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1) / DAY;
      months.push({ x: x(d), w: (Math.min(next, d1 + 1) - d) * ppd, label: `${MON[dt.getUTCMonth()]} ${dt.getUTCFullYear()}` });
    }
    const dow = dt.getUTCDay();
    if (ppd >= 18 || dow === 1) ticks.push({ x: x(d), label: String(dt.getUTCDate()) });
  }
  const now = new Date();
  const today = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY);

  const crit = (t: CpmTask) => showCritical && t.is_critical;
  const bar = (t: CpmTask) => ({ x0: x(toDay(t.start)), x1: x(toDay(t.finish) + 1) });

  const arrows: React.ReactNode[] = [];
  for (const t of rows) {
    const j = pos.get(t.id)!;
    for (const l of t.preds) {
      const i = pos.get(l.pred_id);
      if (i === undefined) continue;
      const p = rows[i];
      const pb = bar(p);
      const sb = bar(t);
      const fromX = l.type === "SS" || l.type === "SF" ? pb.x0 : pb.x1;
      const toX = l.type === "FF" || l.type === "SF" ? sb.x1 : sb.x0;
      const into = l.type === "FF" || l.type === "SF" ? 1 : -1; // arrow enters from right for *F
      const y1 = yMid(i);
      const y2 = yMid(j);
      const midX = fromX + (l.type === "SS" || l.type === "SF" ? -6 : 6);
      const endX = toX + into * 6;
      const path = `M${fromX},${y1} H${midX} V${y2} H${endX} L${toX},${y2}`;
      const red = showCritical && p.is_critical && t.is_critical;
      arrows.push(
        <path
          key={`${l.link_id}`}
          d={path}
          fill="none"
          stroke={red ? "var(--danger)" : "#7a8699"}
          strokeWidth={1}
          markerEnd={red ? "url(#cpm-arrow-red)" : "url(#cpm-arrow)"}
          data-link-type={l.type}
        />,
      );
    }
  }

  return (
    <svg width={width} height={height} className="block select-none" role="img" aria-label="Gantt chart">
      <defs>
        <marker id="cpm-arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0 L6,3 L0,6 z" fill="#7a8699" />
        </marker>
        <marker id="cpm-arrow-red" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0 L6,3 L0,6 z" fill="var(--danger)" />
        </marker>
      </defs>
      {/* header */}
      <rect x={0} y={0} width={width} height={HEADER_H} fill="var(--surface-2)" />
      {months.map((m) => (
        <g key={m.x}>
          <line x1={m.x} x2={m.x} y1={0} y2={height} stroke="var(--border)" />
          <text x={m.x + 4} y={16} fontSize={11} fontWeight={600} fill="var(--fg-muted)">
            {m.w > 40 ? m.label : ""}
          </text>
        </g>
      ))}
      {ticks.map((t) => (
        <g key={t.x}>
          <line x1={t.x} x2={t.x} y1={24} y2={HEADER_H} stroke="var(--border)" />
          <text x={t.x + 2} y={38} fontSize={10} fill="var(--fg-subtle)">
            {t.label}
          </text>
        </g>
      ))}
      {/* zebra rows */}
      {rows.map((t, i) => (
        <rect
          key={t.id}
          x={0}
          y={HEADER_H + i * ROW_H}
          width={width}
          height={ROW_H}
          fill={selected.has(t.id) ? "var(--brand-soft)" : i % 2 ? "var(--surface-2)" : "transparent"}
          opacity={selected.has(t.id) ? 1 : 0.5}
        />
      ))}
      {today >= d0 && today <= d1 && (
        <line x1={x(today)} x2={x(today)} y1={HEADER_H} y2={height} stroke="#2e9e5b" strokeDasharray="4 3" />
      )}
      {arrows}
      {rows.map((t, i) => {
        const top = HEADER_H + i * ROW_H;
        const { x0, x1 } = bar(t);
        const red = crit(t);
        const tip = `${t.name}\n${t.start} → ${t.finish}  (${t.duration} d)\nTotal slack ${t.total_slack} d · free ${t.free_slack} d · ${Math.round(t.pct)}%`;
        const common = {
          onClick: (e: React.MouseEvent) => onSelect(t.id, e),
          onDoubleClick: () => onOpen(t.id),
          style: { cursor: "pointer" },
          "data-task": t.name,
          "data-critical": t.is_critical ? "1" : "0",
        };
        const ghost =
          showBaseline && t.baseline_start && t.baseline_finish ? (
            <rect
              x={x(toDay(t.baseline_start))}
              y={top + ROW_H - 8}
              width={Math.max(2, x(toDay(t.baseline_finish) + 1) - x(toDay(t.baseline_start)))}
              height={4}
              fill="#9aa5b5"
              className="cpm-baseline"
            />
          ) : null;
        if (t.is_summary) {
          const c = red ? "var(--danger)" : "#1d2433";
          return (
            <g key={t.id} {...common} className="cpm-bar cpm-summary">
              <title>{tip}</title>
              <rect x={x0} y={top + 9} width={Math.max(2, x1 - x0)} height={6} fill={c} />
              <path d={`M${x0},${top + 9} v12 l6,-6 z`} fill={c} />
              <path d={`M${x1},${top + 9} v12 l-6,-6 z`} fill={c} />
              {ghost}
            </g>
          );
        }
        if (t.is_milestone) {
          const cx = x(toDay(t.start) + 1);
          const cy = top + ROW_H / 2;
          return (
            <g key={t.id} {...common} className="cpm-bar cpm-milestone">
              <title>{tip}</title>
              <path d={`M${cx},${cy - 7} l7,7 l-7,7 l-7,-7 z`} fill={red ? "var(--danger)" : "#1d2433"} />
              <text x={cx + 10} y={cy + 4} fontSize={10} fill="var(--fg-muted)">
                {t.start.slice(5)}
              </text>
            </g>
          );
        }
        const w = Math.max(3, x1 - x0);
        return (
          <g key={t.id} {...common} className={`cpm-bar ${red ? "cpm-critical" : ""}`}>
            <title>{tip}</title>
            <rect x={x0} y={top + 7} width={w} height={14} rx={3} fill={red ? "#e05656" : "#4f8fdc"} />
            <rect x={x0} y={top + 7} width={(w * Math.min(100, t.pct)) / 100} height={14} rx={3}
              fill={red ? "#a52222" : "#1f5ca8"} />
            {t.total_slack > 0 && !t.is_actual && (
              <rect x={x0 + w} y={top + 13} height={2} fill="#b9c3d1"
                width={Math.max(0, x(toDay(t.late_finish) + 1) - x1)} className="cpm-slack" />
            )}
            {ghost}
          </g>
        );
      })}
    </svg>
  );
}
