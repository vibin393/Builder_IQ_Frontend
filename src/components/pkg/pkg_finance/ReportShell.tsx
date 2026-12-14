"use client";

/**
 * <ReportShell> — the BuilderTrend report frame (RPT-14): a "Columns" chooser, a
 * "Filters" panel (date range, job, status, any select), totals row, Export (CSV) and
 * Print. Reusable by every team; each team owns its own report pages/data.
 *
 *   import { ReportShell, type ReportColumn, type ReportFilter } from "@/components/pkg/pkg_finance/ReportShell";
 *
 *   const [filters, setFilters] = useState<Record<string, string>>({});
 *   const data = useAsync(() => loadMyReport(filters), [JSON.stringify(filters)]);
 *   <ReportShell
 *     id="daily-logs"                         // stable id: column choice is saved per user under prefs "reports.<id>"
 *     title="Daily logs"
 *     description="What happened on site, by day"
 *     columns={[
 *       { key: "job_number", label: "Job" },
 *       { key: "amount", label: "Amount", align: "right", format: "money", total: true },
 *       { key: "pct", label: "% complete", align: "right", format: "percent", defaultHidden: true },
 *       { key: "x", label: "Custom", render: (row) => <b>{row.x}</b>, exportValue: (row) => row.x },
 *     ]}
 *     rows={data.data?.rows ?? []}
 *     rowKey={(r) => r.id}
 *     loading={data.loading}
 *     error={data.error}
 *     filters={[
 *       { kind: "dateRange", key: "range", label: "Date" },        // sets value.start / value.end
 *       { kind: "job", key: "job_id", label: "Job" },
 *       { kind: "select", key: "status", label: "Status", options: [{ value: "open", label: "Open" }] },
 *     ]}
 *     filterValue={filters}
 *     onFilterChange={setFilters}
 *     totals={data.data?.totals}              // optional: server totals; else summed from columns with total: true
 *     onRowClick={(r) => router.push(...)}    // optional
 *     emptyText="No logs in this range."      // optional
 *   />
 *
 * Column props: key, label, align ("right"), format ("money" | "number" | "percent" |
 * "date"), render(row), exportValue(row), total (sum in the totals row), defaultHidden.
 * Filter kinds: dateRange (start/end), job (all jobs picker), select (options).
 */

import { useEffect, useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/Button";
import { downloadCsv } from "@/components/shared/ExportButton";
import { EmptyState, ErrorNote, Loading, day } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";

import { jobLabel, usd } from "./common";

export type ReportColumn<R> = {
  key: string;
  label: string;
  align?: "right";
  format?: "money" | "number" | "percent" | "date";
  render?: (row: R) => ReactNode;
  exportValue?: (row: R) => unknown;
  total?: boolean;
  defaultHidden?: boolean;
};

export type ReportFilter =
  | { kind: "dateRange"; key: string; label?: string }
  | { kind: "job"; key: string; label?: string }
  | { kind: "select"; key: string; label: string; options: { value: string; label: string }[] };

export type ReportShellProps<R> = {
  id: string;
  title: string;
  description?: string;
  columns: ReportColumn<R>[];
  rows: R[];
  rowKey: (row: R, index: number) => string;
  loading?: boolean;
  error?: string | null;
  filters?: ReportFilter[];
  filterValue?: Record<string, string>;
  onFilterChange?: (v: Record<string, string>) => void;
  totals?: Record<string, number> | null;
  onRowClick?: (row: R) => void;
  emptyText?: string;
  headerExtra?: ReactNode;
};

function fmt<R>(c: ReportColumn<R>, row: R): ReactNode {
  if (c.render) return c.render(row);
  const v = (row as Record<string, unknown>)[c.key];
  if (v === null || v === undefined || v === "") return "—";
  switch (c.format) {
    case "money": return usd(Number(v));
    case "number": return Number(v).toLocaleString("en-US");
    case "percent": return `${Number(v).toFixed(1)}%`;
    case "date": return day(String(v));
    default: return String(v);
  }
}

export function ReportShell<R>({
  id, title, description, columns, rows, rowKey, loading, error, filters = [], filterValue = {}, onFilterChange,
  totals, onRowClick, emptyText = "No data for these filters.", headerExtra,
}: ReportShellProps<R>) {
  const [panel, setPanel] = useState<"" | "columns" | "filters">("");
  const [visible, setVisible] = useState<string[]>(() => columns.filter((c) => !c.defaultHidden).map((c) => c.key));
  const needsJobs = filters.some((f) => f.kind === "job");
  const jobs = useAsync(() => (needsJobs ? api.jobOptions() : Promise.resolve([])), [needsJobs]);

  // Saved column choice (per user).
  useEffect(() => {
    let alive = true;
    fin.getPref<string[]>(`reports.${id}`).then((p) => {
      if (alive && Array.isArray(p.value) && p.value.length) setVisible(p.value.filter((k) => columns.some((c) => c.key === k)));
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const cols = columns.filter((c) => visible.includes(c.key));

  function toggleCol(key: string) {
    const next = visible.includes(key) ? visible.filter((k) => k !== key) : columns.map((c) => c.key).filter((k) => k === key || visible.includes(k));
    if (!next.length) return;
    setVisible(next);
    fin.setPref(`reports.${id}`, next).catch(() => {});
  }

  const computedTotals = useMemo(() => {
    const out: Record<string, number> = {};
    for (const c of columns) if (c.total) out[c.key] = totals?.[c.key] ?? rows.reduce((s, r) => s + Number((r as Record<string, unknown>)[c.key] ?? 0), 0);
    return out;
  }, [columns, rows, totals]);
  const hasTotals = cols.some((c) => c.total);

  function set(key: string, value: string) {
    onFilterChange?.({ ...filterValue, [key]: value });
  }
  const activeFilters = Object.values(filterValue).filter(Boolean).length;

  function exportCsv() {
    downloadCsv(id, rows, cols.map((c) => ({
      key: c.key, label: c.label,
      value: (r: R) => (c.exportValue ? c.exportValue(r) : (r as Record<string, unknown>)[c.key]),
    })));
  }

  return (
    <section className="card" aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4" style={{ borderBottom: "1px solid var(--border)" }}>
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          {description && <p className="text-sm" style={{ color: "var(--fg-muted)" }}>{description}</p>}
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          {headerExtra}
          <Button size="sm" variant={panel === "columns" ? "subtle" : "ghost"} onClick={() => setPanel(panel === "columns" ? "" : "columns")} aria-expanded={panel === "columns"}>Columns</Button>
          {filters.length > 0 && (
            <Button size="sm" variant={panel === "filters" ? "subtle" : "ghost"} onClick={() => setPanel(panel === "filters" ? "" : "filters")} aria-expanded={panel === "filters"}>
              Filters{activeFilters ? ` (${activeFilters})` : ""}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={exportCsv} disabled={!rows.length}>Export</Button>
          <Button size="sm" variant="ghost" onClick={() => window.print()}>Print</Button>
        </div>
      </div>

      {panel === "columns" && (
        <div className="no-print flex flex-wrap gap-x-4 gap-y-2 px-5 py-3" style={{ borderBottom: "1px solid var(--border)" }} role="group" aria-label="Columns">
          {columns.map((c) => (
            <label key={c.key} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={visible.includes(c.key)} onChange={() => toggleCol(c.key)} /> {c.label}
            </label>
          ))}
        </div>
      )}

      {panel === "filters" && (
        <div className="no-print grid gap-3 px-5 py-3 sm:grid-cols-2 lg:grid-cols-4" style={{ borderBottom: "1px solid var(--border)" }} role="group" aria-label="Filters">
          {filters.map((f) => {
            if (f.kind === "dateRange") return (
              <div key={f.key} className="grid grid-cols-2 gap-2 sm:col-span-2">
                <label className="text-sm">{f.label ?? "Date"} from<input className="input mt-1" type="date" aria-label={`${f.label ?? "Date"} from`} value={filterValue.start ?? ""} onChange={(e) => set("start", e.target.value)} /></label>
                <label className="text-sm">to<input className="input mt-1" type="date" aria-label={`${f.label ?? "Date"} to`} value={filterValue.end ?? ""} onChange={(e) => set("end", e.target.value)} /></label>
              </div>
            );
            if (f.kind === "job") return (
              <label key={f.key} className="text-sm">{f.label ?? "Job"}
                <select className="input mt-1" aria-label={f.label ?? "Job"} value={filterValue[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)}>
                  <option value="">All jobs</option>
                  {(jobs.data ?? []).map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}
                </select>
              </label>
            );
            return (
              <label key={f.key} className="text-sm">{f.label}
                <select className="input mt-1" aria-label={f.label} value={filterValue[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)}>
                  <option value="">All</option>
                  {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            );
          })}
          {activeFilters > 0 && (
            <div className="flex items-end"><Button size="sm" variant="ghost" onClick={() => onFilterChange?.({})}>Clear filters</Button></div>
          )}
        </div>
      )}

      {error && <div className="p-4"><ErrorNote message={error} /></div>}
      {loading ? <Loading /> : rows.length === 0 ? (
        <div className="p-6"><EmptyState title={emptyText} /></div>
      ) : (
        <div className="overflow-auto">
          <table className="data">
            <thead><tr>{cols.map((c) => <th key={c.key} className={c.align === "right" ? "num" : undefined}>{c.label}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={rowKey(r, i)} onClick={onRowClick ? () => onRowClick(r) : undefined} style={onRowClick ? { cursor: "pointer" } : undefined}>
                  {cols.map((c) => <td key={c.key} className={c.align === "right" ? "num tnum" : undefined}>{fmt(c, r)}</td>)}
                </tr>
              ))}
              {hasTotals && (
                <tr style={{ fontWeight: 600, background: "var(--neutral-soft)" }}>
                  {cols.map((c, i) => (
                    <td key={c.key} className={c.align === "right" ? "num tnum" : undefined}>
                      {c.total ? fmt({ ...c, render: undefined }, { [c.key]: computedTotals[c.key] } as R) : i === 0 ? "Total" : ""}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default ReportShell;
