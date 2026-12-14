"use client";

/**
 * Lead reports (RPT-10/11/12), as BuilderTrend's:
 *  - Lead activities by salesperson (phone calls / emails / follow-ups / meetings /
 *    website forms / total)
 *  - Lead count by salesperson, by status (open / in progress / on hold / pending /
 *    lost / sold / no opportunity / total)
 *  - Lead status by source
 * With a date filter, a column chooser and Export on each.
 */

import Link from "next/link";
import { useState } from "react";

import { ColumnChooser } from "@/components/pkg/pkg_sales/SalesAdmin";
import { ExportButton } from "@/components/shared/ExportButton";
import { Card, DataTable, ErrorNote, Field, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { salesLeadsApi } from "@/lib/pkg/pkg_sales";
import type { SalespersonActivityRow, StatusCountRow } from "@/types/pkg/pkg_sales";

type ActKey = "phone_calls" | "emails" | "follow_ups" | "meetings" | "website_forms" | "other" | "total";
const ACT_COLS: { key: ActKey; label: string }[] = [
  { key: "phone_calls", label: "Phone calls" },
  { key: "emails", label: "Emails" },
  { key: "follow_ups", label: "Follow-ups" },
  { key: "meetings", label: "Meetings" },
  { key: "website_forms", label: "Website forms" },
  { key: "other", label: "Other" },
  { key: "total", label: "Total activities" },
];
type StKey = "open" | "in_progress" | "on_hold" | "pending" | "lost" | "sold" | "no_opportunity" | "total";
const ST_COLS: { key: StKey; label: string }[] = [
  { key: "open", label: "Open" },
  { key: "in_progress", label: "In progress" },
  { key: "on_hold", label: "On hold" },
  { key: "pending", label: "Pending" },
  { key: "lost", label: "Lost" },
  { key: "sold", label: "Sold" },
  { key: "no_opportunity", label: "No opportunity" },
  { key: "total", label: "Total" },
];

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const PRESETS: { label: string; range: () => [string, string] }[] = [
  { label: "All time", range: () => ["", ""] },
  { label: "This month", range: () => { const d = new Date(); return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), iso(d)]; } },
  { label: "Last 30 days", range: () => { const d = new Date(); return [iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 30)), iso(d)]; } },
  { label: "This year", range: () => { const d = new Date(); return [iso(new Date(d.getFullYear(), 0, 1)), iso(d)]; } },
];

function sum<T>(rows: T[], key: keyof T) {
  return rows.reduce((s, r) => s + Number(r[key] ?? 0), 0);
}

export default function LeadReportsPage() {
  const [range, setRange] = useState<{ start: string; end: string }>({ start: "", end: "" });
  const [actCols, setActCols] = useState<ActKey[]>(ACT_COLS.map((c) => c.key));
  const [stCols, setStCols] = useState<StKey[]>(ST_COLS.map((c) => c.key));
  const bad = range.start && range.end && range.end < range.start;
  const rep = useAsync(
    () => (bad ? Promise.resolve(null) : salesLeadsApi.reports({ start: range.start || undefined, end: range.end || undefined })),
    [range.start, range.end],
  );
  const acts = ACT_COLS.filter((c) => actCols.includes(c.key));
  const sts = ST_COLS.filter((c) => stCols.includes(c.key));

  const statusTable = (title: string, first: string, rows: StatusCountRow[], file: string) => (
    <Card
      title={title}
      padded={false}
      action={
        <div className="flex gap-2">
          <ColumnChooser all={ST_COLS} visible={stCols} onChange={setStCols} />
          <ExportButton filename={file} rows={rows} columns={[{ key: "label", label: first }, ...sts.map((c) => ({ key: c.key, label: c.label }))]} />
        </div>
      }
    >
      <DataTable columns={[{ key: "l", label: first }, ...sts.map((c) => ({ key: c.key, label: c.label, align: "right" as const }))]} empty="No leads in this period.">
        {rows.map((r) => (
          <tr key={r.key}>
            <td className="font-medium">{r.label}</td>
            {sts.map((c) => (
              <td key={c.key} className="num tnum" style={c.key === "total" ? { fontWeight: 600 } : undefined}>
                {r[c.key]}
              </td>
            ))}
          </tr>
        ))}
        {rows.length > 0 && (
          <tr style={{ borderTop: "2px solid var(--border)" }}>
            <td className="font-semibold">Total</td>
            {sts.map((c) => (
              <td key={c.key} className="num tnum font-semibold">
                {sum(rows, c.key)}
              </td>
            ))}
          </tr>
        )}
      </DataTable>
    </Card>
  );

  return (
    <>
      <PageHeader
        title="Lead reports"
        subtitle="Who is working the pipeline, where it stands by salesperson, and which sources produce sold jobs."
        action={
          <div className="flex gap-2">
            <Link href="/reports" className="btn btn-ghost">
              All reports
            </Link>
            <Link href="/leads" className="btn btn-ghost">
              Leads
            </Link>
          </div>
        }
      />
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <Field label="From">
          <input type="date" className="input" value={range.start} onChange={(e) => setRange({ ...range, start: e.target.value })} aria-label="Report from date" />
        </Field>
        <Field label="To">
          <input type="date" className="input" value={range.end} onChange={(e) => setRange({ ...range, end: e.target.value })} aria-label="Report to date" />
        </Field>
        <div className="flex flex-wrap gap-1.5 pb-0.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const [start, end] = p.range();
                setRange({ start, end });
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {bad && <ErrorNote message="The end date is before the start date." />}
      {rep.error && <ErrorNote message={rep.error} />}
      {rep.loading && !rep.data ? (
        <Loading />
      ) : rep.data ? (
        <div className="space-y-6">
          <Card
            title="Lead activities by salesperson"
            padded={false}
            action={
              <div className="flex gap-2">
                <ColumnChooser all={ACT_COLS} visible={actCols} onChange={setActCols} />
                <ExportButton
                  filename="lead-activities-by-salesperson"
                  rows={rep.data.activities_by_salesperson}
                  columns={[{ key: "salesperson", label: "Salesperson" }, ...acts.map((c) => ({ key: c.key, label: c.label }))]}
                />
              </div>
            }
          >
            <DataTable
              columns={[{ key: "s", label: "Salesperson" }, ...acts.map((c) => ({ key: c.key, label: c.label, align: "right" as const }))]}
              empty="No completed lead activities in this period."
            >
              {rep.data.activities_by_salesperson.map((r: SalespersonActivityRow) => (
                <tr key={r.salesperson_id ?? "none"}>
                  <td className="font-medium">{r.salesperson}</td>
                  {acts.map((c) => (
                    <td key={c.key} className="num tnum" style={c.key === "total" ? { fontWeight: 600 } : undefined}>
                      {r[c.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </DataTable>
          </Card>
          {statusTable("Lead count by salesperson", "Salesperson", rep.data.count_by_salesperson, "lead-count-by-salesperson")}
          {statusTable("Lead status by source", "Lead source", rep.data.status_by_source, "lead-status-by-source")}
        </div>
      ) : null}
    </>
  );
}
