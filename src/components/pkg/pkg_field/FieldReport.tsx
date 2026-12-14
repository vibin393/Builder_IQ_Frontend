"use client";

/**
 * A report screen: two views (tabs), a date range with presets, a column chooser
 * (remembered per browser), Export to CSV and Print. Used by the Daily Log and
 * Hours Worked reports (RPT-08, RPT-09, RPT-13).
 */

import { useEffect, useMemo, useState, type ReactNode } from "react";

import { ExportButton } from "@/components/shared/ExportButton";
import { PrintButton } from "@/components/shared/PrintButton";
import { Card, DataTable, ErrorNote, Loading, PageHeader, Popover } from "@/components/ui";
import { useAsync } from "@/lib/hooks";

import { todayISO } from "./util";

export interface ReportColumn<T> {
  key: string;
  label: string;
  align?: "right";
  render?: (row: T) => ReactNode;
  value?: (row: T) => unknown;
  /** Shown unless the user hides it. */
  defaultOn?: boolean;
}

export interface ReportView<T> {
  key: string;
  label: string;
  load: (start?: string, end?: string) => Promise<T[]>;
  columns: ReportColumn<T>[];
  rowKey: (row: T) => string;
  empty: string;
  /** Totals row values by column key. */
  totals?: (rows: T[]) => Record<string, ReactNode>;
}

const PRESETS = [
  { key: "30", label: "Last 30 days", days: 30 },
  { key: "90", label: "Last 90 days", days: 90 },
  { key: "365", label: "Last 12 months", days: 365 },
  { key: "all", label: "All time", days: null },
  { key: "custom", label: "Custom", days: null },
] as const;

function storageGet(key: string): string[] | null {
  try {
    const v = window.localStorage.getItem(key);
    return v ? (JSON.parse(v) as string[]) : null;
  } catch {
    return null;
  }
}
function storageSet(key: string, v: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode — the choice just is not remembered */
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function FieldReport({ id, title, subtitle, views }: { id: string; title: string; subtitle: string; views: ReportView<any>[] }) {
  const [viewKey, setViewKey] = useState(views[0].key);
  const view = views.find((v) => v.key === viewKey) ?? views[0];
  const [preset, setPreset] = useState<string>("90");
  const [start, setStart] = useState(todayISO(-90));
  const [end, setEnd] = useState(todayISO());
  const [hidden, setHidden] = useState<Record<string, string[]>>({});

  useEffect(() => {
    const h: Record<string, string[]> = {};
    views.forEach((v) => {
      const saved = storageGet(`report-cols:${id}:${v.key}`);
      h[v.key] = saved ?? v.columns.filter((c) => c.defaultOn === false).map((c) => c.key);
    });
    setHidden(h);
  }, [id, views]);

  function choosePreset(k: string) {
    setPreset(k);
    const p = PRESETS.find((x) => x.key === k);
    if (p && p.days != null) {
      setStart(todayISO(-p.days));
      setEnd(todayISO());
    } else if (k === "all") {
      setStart("");
      setEnd("");
    }
  }

  const badRange = !!(start && end && end < start);
  const data = useAsync(
    () => (badRange ? Promise.resolve([]) : view.load(start || undefined, end || undefined)),
    [viewKey, start, end],
  );
  const rows = useMemo(() => data.data ?? [], [data.data]);
  const off = hidden[view.key] ?? [];
  const cols = view.columns.filter((c) => !off.includes(c.key));
  const totals = view.totals && rows.length ? view.totals(rows) : null;

  function toggleCol(k: string) {
    const next = off.includes(k) ? off.filter((x) => x !== k) : [...off, k];
    if (next.length >= view.columns.length) return; // keep at least one column
    setHidden({ ...hidden, [view.key]: next });
    storageSet(`report-cols:${id}:${view.key}`, next);
  }

  return (
    <div className="print-area">
      <PageHeader title={title} subtitle={subtitle} />
      <div className="no-print mb-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[var(--radius)] p-0.5" style={{ background: "var(--neutral-soft)" }} role="tablist">
            {views.map((v) => (
              <button
                key={v.key}
                role="tab"
                aria-selected={v.key === viewKey}
                className="btn btn-sm"
                onClick={() => setViewKey(v.key)}
                style={v.key === viewKey ? { background: "var(--surface)", boxShadow: "var(--shadow-sm)", fontWeight: 600 } : { background: "transparent", color: "var(--fg-muted)" }}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Popover label="Columns" width={240}>
                <div className="space-y-1 p-2">
                  {view.columns.map((c) => (
                    <label key={c.key} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={!off.includes(c.key)} onChange={() => toggleCol(c.key)} aria-label={`Show column ${c.label}`} />
                      {c.label}
                    </label>
                  ))}
                </div>
            </Popover>
            <ExportButton
              filename={`${id}-${view.key}`}
              rows={rows}
              columns={cols.map((c) => ({ key: c.key, label: c.label, value: c.value }))}
            />
            <PrintButton />
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <select className="input w-auto" value={preset} onChange={(e) => choosePreset(e.target.value)} aria-label="Date range">
            {PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
          <input type="date" className="input w-auto" value={start} onChange={(e) => { setPreset("custom"); setStart(e.target.value); }} aria-label="From date" />
          <span className="self-center text-sm" style={{ color: "var(--fg-subtle)" }}>
            to
          </span>
          <input type="date" className="input w-auto" value={end} onChange={(e) => { setPreset("custom"); setEnd(e.target.value); }} aria-label="To date" />
        </div>
      </div>
      {badRange && <ErrorNote message="The end date is before the start date." />}
      {data.error && <ErrorNote message={data.error} />}
      <Card padded={false}>
        {data.loading ? (
          <Loading />
        ) : (
          <DataTable columns={cols.map((c) => ({ key: c.key, label: c.label, align: c.align }))} empty={view.empty}>
            {rows.map((r) => (
              <tr key={view.rowKey(r)}>
                {cols.map((c) => (
                  <td key={c.key} className={c.align === "right" ? "num tnum" : "text-sm"}>
                    {c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? "—")}
                  </td>
                ))}
              </tr>
            ))}
            {totals && (
              <tr key="__totals" style={{ fontWeight: 600, background: "var(--neutral-soft)" }}>
                {cols.map((c, i) => (
                  <td key={c.key} className={c.align === "right" ? "num tnum" : "text-sm"}>
                    {totals[c.key] ?? (i === 0 ? "Total" : "")}
                  </td>
                ))}
              </tr>
            )}
          </DataTable>
        )}
      </Card>
      <p className="mt-2 text-xs" style={{ color: "var(--fg-subtle)" }}>
        {rows.length} row{rows.length === 1 ? "" : "s"}
        {start || end ? ` · ${start || "start"} to ${end || "today"}` : " · all time"}
      </p>
    </div>
  );
}

export default FieldReport;
