"use client";

/**
 * Across-project scheduler (Buildtopia #22 Day / Week Across-Project Scheduler and #23 Month
 * Schedule Calendar). Every lot's schedule items for a day, a week or a month, from all jobs
 * and communities at once, with filters for community, trade partner, cost code, stage and
 * status; "Highlight critical path" colours the P3 CPM critical tasks red; "Show stages"
 * prints each item's stage (schedule phase / outline parent). Clicking an item opens the job.
 */

import Link from "next/link";
import { useMemo, useState } from "react";

import { Card, EmptyState, ErrorNote, Loading } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { schedplusApi } from "@/lib/pkg/pkg_schedplus";
import type { SpAcrossTask, SpFilters, SpView } from "@/types/pkg/pkg_schedplus";

const DAY = 86400000;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function iso(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function parse(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function addDays(s: string, n: number): string {
  return iso(new Date(parse(s).getTime() + n * DAY + 3600000));
}
function shortDate(s: string): string {
  const d = parse(s);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
function longDate(s: string): string {
  return parse(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}
function daysBetween(a: string, b: string): number {
  return Math.round((parse(b).getTime() - parse(a).getTime()) / DAY);
}

export function AcrossProjects({ filters }: { filters: SpFilters | null }) {
  const [view, setView] = useState<SpView>("week");
  const [anchor, setAnchor] = useState(iso(new Date()));
  const [community, setCommunity] = useState("");
  const [vendor, setVendor] = useState("");
  const [costCode, setCostCode] = useState("");
  const [phase, setPhase] = useState("");
  const [status, setStatus] = useState("");
  const [highlight, setHighlight] = useState(true);
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [showStages, setShowStages] = useState(true);
  const [includeCompleted, setIncludeCompleted] = useState(true);

  const data = useAsync(
    () =>
      schedplusApi.across({
        view,
        date: anchor,
        community_id: community || undefined,
        vendor_id: vendor || undefined,
        cost_code_id: costCode || undefined,
        phase_id: phase || undefined,
        status: status || undefined,
        critical_only: criticalOnly,
        include_completed: includeCompleted,
      }),
    [view, anchor, community, vendor, costCode, phase, status, criticalOnly, includeCompleted],
  );

  const step = (dir: number) => {
    if (view === "day") setAnchor(addDays(anchor, dir));
    else if (view === "week") setAnchor(addDays(anchor, 7 * dir));
    else {
      const d = parse(anchor);
      setAnchor(iso(new Date(d.getFullYear(), d.getMonth() + dir, 1)));
    }
  };

  const r = data.data;
  const title = r
    ? view === "day"
      ? longDate(r.start)
      : view === "week"
        ? `Week of ${longDate(r.start)}`
        : parse(r.start).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : "";

  return (
    <div className="space-y-4" data-testid="across-projects">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[var(--radius)] p-0.5" style={{ background: "var(--neutral-soft)" }} role="tablist" aria-label="Range">
            {(["day", "week", "month"] as const).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                className="btn btn-sm"
                onClick={() => setView(v)}
                style={view === v ? { background: "var(--surface)", boxShadow: "var(--shadow-sm)", fontWeight: 600 } : { background: "transparent", color: "var(--fg-muted)" }}
              >
                {v === "day" ? "Day" : v === "week" ? "Week" : "Month"}
              </button>
            ))}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => step(-1)} aria-label="Previous">
            ‹ Prev
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => setAnchor(iso(new Date()))}>
            Today
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => step(1)} aria-label="Next">
            Next ›
          </button>
          <input type="date" className="input" style={{ width: "11rem" }} aria-label="Go to date" value={anchor} onChange={(e) => e.target.value && setAnchor(e.target.value)} />
          <h2 className="ml-auto text-base font-semibold" data-testid="across-title">
            {title}
          </h2>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium">Community</span>
            <select className="input" aria-label="Community" value={community} onChange={(e) => setCommunity(e.target.value)}>
              <option value="">All communities</option>
              {(filters?.communities ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium">Trade partner</span>
            <select className="input" aria-label="Trade partner" value={vendor} onChange={(e) => setVendor(e.target.value)}>
              <option value="">All trade partners</option>
              {(filters?.vendors ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium">Trade (cost code)</span>
            <select className="input" aria-label="Cost code" value={costCode} onChange={(e) => setCostCode(e.target.value)}>
              <option value="">All trades</option>
              {(filters?.cost_codes ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium">Stage</span>
            <select className="input" aria-label="Stage" value={phase} onChange={(e) => setPhase(e.target.value)}>
              <option value="">All stages</option>
              {(filters?.phases ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium">Status</span>
            <select className="input" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Any status</option>
              <option value="open">Open (not finished)</option>
              <option value="overdue">Overdue</option>
              <option value="not_started">Not started</option>
              <option value="ready">Ready</option>
              <option value="in_progress">In progress</option>
              <option value="blocked">Blocked</option>
              <option value="complete">Complete</option>
              <option value="skipped">Skipped</option>
            </select>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={highlight} onChange={(e) => setHighlight(e.target.checked)} /> Highlight critical path tasks
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={criticalOnly} onChange={(e) => setCriticalOnly(e.target.checked)} /> Critical only
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={showStages} onChange={(e) => setShowStages(e.target.checked)} /> Show stages
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={includeCompleted} onChange={(e) => setIncludeCompleted(e.target.checked)} /> Include completed
          </label>
          <span className="ml-auto flex flex-wrap items-center gap-3 text-xs" style={{ color: "var(--fg-muted)" }} data-testid="across-legend">
            <Swatch bg="var(--danger-soft)" border="var(--danger)" /> Critical path
            <Swatch bg="var(--brand-soft)" border="var(--brand)" /> Other task
            <Swatch bg="var(--warn-soft)" border="var(--warn)" /> Overdue
            <Swatch bg="var(--neutral-soft)" border="var(--fg-subtle)" /> Complete
            {r && (
              <span className="tnum" data-testid="across-counts">
                {r.count} tasks · {r.job_count} lots · {r.critical_count} critical
              </span>
            )}
          </span>
        </div>
      </Card>

      {data.loading ? (
        <Loading label="Loading schedules" />
      ) : data.error ? (
        <ErrorNote message={data.error} />
      ) : !r || r.tasks.length === 0 ? (
        <EmptyState title="Nothing scheduled in this range" hint="Change the range or clear a filter." />
      ) : view === "month" ? (
        <MonthGrid start={r.start} end={r.end} tasks={r.tasks} highlight={highlight} showStages={showStages} onDay={(d) => { setAnchor(d); setView("day"); }} />
      ) : view === "week" ? (
        <WeekGrid start={r.start} tasks={r.tasks} highlight={highlight} showStages={showStages} />
      ) : (
        <DayList tasks={r.tasks} highlight={highlight} showStages={showStages} />
      )}
    </div>
  );
}

function Swatch({ bg, border }: { bg: string; border: string }) {
  return <span className="inline-block h-3 w-3 rounded-sm" style={{ background: bg, border: `1px solid ${border}` }} />;
}

function tone(t: SpAcrossTask, highlight: boolean): { bg: string; border: string; fg?: string } {
  if (highlight && t.is_critical) return { bg: "var(--danger-soft)", border: "var(--danger)", fg: "var(--danger)" };
  if (t.status === "complete") return { bg: "var(--neutral-soft)", border: "var(--fg-subtle)" };
  if (t.is_overdue) return { bg: "var(--warn-soft)", border: "var(--warn)" };
  return { bg: "var(--brand-soft)", border: "var(--brand)" };
}

function groupByJob(tasks: SpAcrossTask[]) {
  const m = new Map<string, { job_id: string; label: string; community: string | null; tasks: SpAcrossTask[] }>();
  for (const t of tasks) {
    const g = m.get(t.job_id) ?? { job_id: t.job_id, label: t.job_label, community: t.community, tasks: [] };
    g.tasks.push(t);
    m.set(t.job_id, g);
  }
  return [...m.values()].sort((a, b) => (a.community ?? "").localeCompare(b.community ?? "") || a.label.localeCompare(b.label));
}

function TaskMeta({ t, showStages }: { t: SpAcrossTask; showStages: boolean }) {
  return (
    <>
      {showStages && t.stage && (
        <span className="mr-1 rounded px-1 text-[0.65rem] font-semibold uppercase" style={{ background: t.stage_color ?? "var(--neutral-soft)", color: t.stage_color ? "#fff" : "var(--fg-muted)" }}>
          {t.stage}
        </span>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ day */
function DayList({ tasks, highlight, showStages }: { tasks: SpAcrossTask[]; highlight: boolean; showStages: boolean }) {
  const groups = groupByJob(tasks);
  return (
    <Card padded={false}>
      <div className="overflow-x-auto">
        <table className="data text-sm" data-testid="across-day">
          <thead>
            <tr>
              <th>Lot / job</th>
              <th>Task</th>
              {showStages && <th>Stage</th>}
              <th>Trade partner</th>
              <th>Cost code</th>
              <th className="num">Dates</th>
              <th>Status</th>
              <th className="num">Slack</th>
            </tr>
          </thead>
          <tbody>
            {groups.flatMap((g) =>
              g.tasks.map((t, i) => {
                const c = tone(t, highlight);
                return (
                  <tr key={t.id} data-critical={t.is_critical ? "1" : "0"} style={{ boxShadow: `inset 3px 0 0 0 ${c.border}` }}>
                    <td className="min-w-0">
                      {i === 0 ? (
                        <Link href={`/jobs/${t.job_id}`} className="font-medium" style={{ color: "var(--brand)" }}>
                          {g.label}
                        </Link>
                      ) : null}
                      {i === 0 && g.community && (
                        <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                          {g.community}
                        </div>
                      )}
                    </td>
                    <td style={{ color: c.fg, fontWeight: highlight && t.is_critical ? 600 : undefined }}>
                      <Link href={`/jobs/${t.job_id}`}>{t.is_milestone ? "◆ " : ""}{t.name}</Link>
                    </td>
                    {showStages && <td className="text-xs">{t.stage ?? "—"}</td>}
                    <td className="text-xs">{t.vendors.join(", ") || "—"}</td>
                    <td className="text-xs">{t.cost_code ?? "—"}</td>
                    <td className="num tnum text-xs">
                      {shortDate(t.start)} – {shortDate(t.finish)}
                    </td>
                    <td className="text-xs">{t.status.replace(/_/g, " ")}</td>
                    <td className="num tnum text-xs">{t.total_slack ?? "—"}</td>
                  </tr>
                );
              }),
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ week */
function WeekGrid({ start, tasks, highlight, showStages }: { start: string; tasks: SpAcrossTask[]; highlight: boolean; showStages: boolean }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const today = iso(new Date());
  const groups = groupByJob(tasks);
  const cols = "minmax(9rem, 13rem) repeat(7, minmax(0, 1fr))";
  return (
    <Card padded={false}>
      <div className="overflow-x-auto">
        <div className="min-w-[56rem] text-xs" data-testid="across-week">
          <div className="grid border-b" style={{ gridTemplateColumns: cols, borderColor: "var(--border)" }}>
            <div className="px-3 py-2 font-semibold">Lot / task</div>
            {days.map((d, i) => (
              <div key={d} className="px-2 py-2 text-center font-semibold" style={d === today ? { background: "var(--brand-soft)" } : i >= 5 ? { color: "var(--fg-subtle)" } : undefined}>
                {WEEKDAYS[i]} {shortDate(d)}
              </div>
            ))}
          </div>
          {groups.map((g) => (
            <div key={g.job_id} className="border-b" style={{ borderColor: "var(--border)" }}>
              <div className="grid" style={{ gridTemplateColumns: cols, background: "var(--neutral-soft)" }}>
                <div className="col-span-8 truncate px-3 py-1.5 font-semibold">
                  <Link href={`/jobs/${g.job_id}`} style={{ color: "var(--brand)" }}>
                    {g.label}
                  </Link>
                  {g.community && <span className="ml-2 font-normal" style={{ color: "var(--fg-subtle)" }}>{g.community}</span>}
                </div>
              </div>
              {g.tasks.map((t) => {
                const s = Math.max(0, daysBetween(start, t.start));
                const e = Math.min(6, daysBetween(start, t.finish));
                const c = tone(t, highlight);
                return (
                  <div key={t.id} className="grid items-center" style={{ gridTemplateColumns: cols }} data-critical={t.is_critical ? "1" : "0"}>
                    <div className="min-w-0 truncate px-3 py-1" title={t.name}>
                      <TaskMeta t={t} showStages={showStages} />
                      {t.name}
                    </div>
                    <Link
                      href={`/jobs/${t.job_id}`}
                      className="my-0.5 block truncate rounded px-1.5 py-0.5"
                      title={`${t.name} · ${shortDate(t.start)}–${shortDate(t.finish)}${t.vendors.length ? " · " + t.vendors.join(", ") : ""}${t.is_critical ? " · critical" : ""}`}
                      style={{ gridColumn: `${2 + s} / ${3 + Math.max(s, e)}`, background: c.bg, border: `1px solid ${c.border}`, color: c.fg, fontWeight: highlight && t.is_critical ? 600 : undefined }}
                    >
                      {t.is_milestone ? "◆ " : ""}
                      {t.vendors[0] ?? t.name}
                    </Link>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ month */
function MonthGrid({
  start,
  end,
  tasks,
  highlight,
  showStages,
  onDay,
}: {
  start: string;
  end: string;
  tasks: SpAcrossTask[];
  highlight: boolean;
  showStages: boolean;
  onDay: (d: string) => void;
}) {
  const first = parse(start);
  const lead = (first.getDay() + 6) % 7; // Monday-first
  const total = daysBetween(start, end) + 1;
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => addDays(start, i))];
  while (cells.length % 7) cells.push(null);
  const today = iso(new Date());
  const byStart = useMemo(() => {
    const m = new Map<string, SpAcrossTask[]>();
    for (const t of tasks) {
      const k = t.start < start ? start : t.start;
      m.set(k, [...(m.get(k) ?? []), t]);
    }
    return m;
  }, [tasks, start]);
  const running = (d: string) => tasks.filter((t) => t.start < d && t.finish >= d).length;
  return (
    <Card padded={false}>
      <div className="overflow-x-auto">
        <div className="grid min-w-[56rem] text-xs" style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }} data-testid="across-month">
          {WEEKDAYS.map((w) => (
            <div key={w} className="border-b px-2 py-2 font-semibold" style={{ borderColor: "var(--border)" }}>
              {w}
            </div>
          ))}
          {cells.map((d, i) => {
            const list = d ? (byStart.get(d) ?? []) : [];
            const shown = list.slice(0, 4);
            return (
              <div key={i} className="min-h-[7.5rem] min-w-0 border-b border-r p-1.5" style={{ borderColor: "var(--border)", background: d === today ? "var(--brand-soft)" : d ? undefined : "var(--neutral-soft)" }}>
                {d && (
                  <>
                    <button type="button" className="mb-1 text-xs font-semibold" onClick={() => onDay(d)} title="Open this day">
                      {parse(d).getDate()}
                    </button>
                    {running(d) > 0 && (
                      <span className="ml-1 text-[0.65rem]" style={{ color: "var(--fg-subtle)" }}>
                        +{running(d)} running
                      </span>
                    )}
                    {shown.map((t) => {
                      const c = tone(t, highlight);
                      return (
                        <Link
                          key={t.id}
                          href={`/jobs/${t.job_id}`}
                          data-critical={t.is_critical ? "1" : "0"}
                          className="mb-0.5 block truncate rounded px-1 py-0.5"
                          title={`${t.job_label} · ${t.name} · ${shortDate(t.start)}–${shortDate(t.finish)}${t.stage ? " · " + t.stage : ""}`}
                          style={{ background: c.bg, borderLeft: `3px solid ${c.border}`, color: c.fg, fontWeight: highlight && t.is_critical ? 600 : undefined }}
                        >
                          <TaskMeta t={t} showStages={showStages} />
                          {t.lot_number ? `L${t.lot_number} ` : `${t.job_number} `}
                          {t.name}
                        </Link>
                      );
                    })}
                    {list.length > shown.length && (
                      <button type="button" className="text-[0.7rem] font-medium" style={{ color: "var(--brand)" }} onClick={() => onDay(d)}>
                        +{list.length - shown.length} more
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
