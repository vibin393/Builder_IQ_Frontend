"use client";

/**
 * Reports → Schedule (RPT-06 / RPT-07).
 *  - Schedule percent complete by job: duration-weighted % complete + projected completion
 *  - Baseline vs. actual duration by job: workdays behind schedule against the baseline
 */

import Link from "next/link";
import { useMemo, useState } from "react";

import { usDate } from "@/components/pkg/pkg_schedule/fmt";
import { ExportButton, type ExportColumn } from "@/components/shared/ExportButton";
import { PrintButton } from "@/components/shared/PrintButton";
import { Badge, Card, DataTable, ErrorNote, Loading, PageHeader, titleCase } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { jobTypesApi } from "@/lib/pkg/found_jobs";
import { scheduleApi } from "@/lib/pkg/pkg_schedule";
import type { ScheduleReportRow } from "@/types/pkg/pkg_schedule";

type View = "percent" | "baseline";
const STATUSES = ["planned", "sold", "permitting", "under_construction", "on_hold", "complete", "closed", "warranty", "cancelled"];

const behind = (n: number | null) =>
  n === null ? "—" : n === 0 ? "On schedule" : n > 0 ? `${n} behind` : `${-n} ahead`;

export default function ScheduleReportsPage() {
  const [view, setView] = useState<View>("percent");
  const [jobStatus, setJobStatus] = useState("");
  const [jobType, setJobType] = useState("");
  const [published, setPublished] = useState("");
  const [search, setSearch] = useState("");
  const types = useAsync(() => jobTypesApi.list(), []);
  const data = useAsync(
    () =>
      scheduleApi.report({
        job_status: jobStatus || undefined,
        job_type_id: jobType || undefined,
        published: published === "" ? undefined : published === "yes",
      }),
    [jobStatus, jobType, published],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    let r = (data.data ?? []).filter((x) => !q || x.job_name.toLowerCase().includes(q) || x.job_number.toLowerCase().includes(q));
    if (view === "baseline") r = [...r].sort((a, b) => (b.workdays_behind ?? -1e9) - (a.workdays_behind ?? -1e9));
    return r;
  }, [data.data, search, view]);

  const percentCols: ExportColumn<ScheduleReportRow>[] = [
    { key: "job_name", label: "Job name" },
    { key: "job_status", label: "Job status", value: (r) => titleCase(r.job_status) },
    { key: "project_type", label: "Project type" },
    { key: "percent_complete", label: "% complete of job" },
    { key: "projected_completion", label: "Projected completion date", value: (r) => usDate(r.projected_completion) },
    { key: "item_count", label: "Schedule items" },
    { key: "is_published", label: "Schedule status", value: (r) => (r.is_published ? "Online" : "Offline") },
  ];
  const baselineCols: ExportColumn<ScheduleReportRow>[] = [
    { key: "job_name", label: "Job name" },
    { key: "job_status", label: "Job status", value: (r) => titleCase(r.job_status) },
    { key: "workdays_behind", label: "Workdays behind schedule" },
    { key: "baseline_completion", label: "Baseline end date", value: (r) => usDate(r.baseline_completion) },
    { key: "projected_completion", label: "Projected end date", value: (r) => usDate(r.projected_completion) },
    { key: "actual_end_date", label: "Actual end date", value: (r) => usDate(r.actual_end_date) },
    { key: "baseline_duration", label: "Baseline duration (workdays)" },
    { key: "current_duration", label: "Actual/current duration (workdays)" },
    { key: "project_type", label: "Project type" },
  ];

  return (
    <div className="print-area">
      <PageHeader
        title="Schedule reports"
        subtitle="Progress and slippage across every job with a schedule. Durations are workdays."
        action={
          <>
            <ExportButton filename={view === "percent" ? "schedule-percent-complete" : "schedule-baseline-vs-actual"} rows={rows} columns={view === "percent" ? percentCols : baselineCols} />
            <PrintButton />
          </>
        }
      />
      <div className="no-print mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Report">
        {(
          [
            ["percent", "Schedule percent complete by job"],
            ["baseline", "Baseline vs. actual duration by job"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={view === k}
            className="btn btn-ghost btn-sm"
            onClick={() => setView(k)}
            style={view === k ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <input style={{ width: "auto" }} className="input min-w-[10rem]" placeholder="Search jobs" aria-label="Search jobs" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select style={{ width: "auto" }} className="input" aria-label="Job status" value={jobStatus} onChange={(e) => setJobStatus(e.target.value)}>
          <option value="">Any job status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {titleCase(s)}
            </option>
          ))}
        </select>
        <select style={{ width: "auto" }} className="input" aria-label="Project type" value={jobType} onChange={(e) => setJobType(e.target.value)}>
          <option value="">Any project type</option>
          {(types.data ?? []).map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select style={{ width: "auto" }} className="input" aria-label="Schedule status" value={published} onChange={(e) => setPublished(e.target.value)}>
          <option value="">Online or offline</option>
          <option value="yes">Online</option>
          <option value="no">Offline</option>
        </select>
      </div>
      {data.error && <ErrorNote message={data.error} />}
      <Card padded={false}>
        {data.loading && !data.data ? (
          <Loading />
        ) : view === "percent" ? (
          <DataTable
            columns={[
              { key: "n", label: "Job name" },
              { key: "s", label: "Job status" },
              { key: "t", label: "Project type" },
              { key: "p", label: "% complete of job" },
              { key: "d", label: "Projected completion date", align: "right" },
              { key: "o", label: "Schedule" },
            ]}
            empty="No jobs with a schedule match these filters."
          >
            {rows.map((r) => (
              <tr key={r.job_id} data-testid="report-row">
                <td>
                  <Link href={`/schedule?job=${r.job_id}`} className="font-medium" style={{ color: "var(--brand)" }}>
                    {r.job_name}
                  </Link>
                  <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{r.item_count} items</div>
                </td>
                <td className="text-sm">{titleCase(r.job_status)}</td>
                <td className="text-sm">{r.project_type ?? "—"}</td>
                <td className="min-w-[9rem]">
                  <div className="flex items-center gap-2">
                    <span className="block h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "var(--neutral-soft)" }}>
                      <span className="block h-full" style={{ width: `${r.percent_complete}%`, background: "var(--brand)" }} />
                    </span>
                    <span className="tnum text-sm">{r.percent_complete}%</span>
                  </div>
                </td>
                <td className="num text-sm">{usDate(r.projected_completion)}</td>
                <td>
                  <Badge tone={r.is_published ? "brand" : "neutral"}>{r.is_published ? "Online" : "Offline"}</Badge>
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <DataTable
            columns={[
              { key: "n", label: "Job name" },
              { key: "s", label: "Job status" },
              { key: "w", label: "Workdays behind schedule", align: "right" },
              { key: "b", label: "Baseline end", align: "right" },
              { key: "p", label: "Projected end", align: "right" },
              { key: "a", label: "Actual end date", align: "right" },
              { key: "d", label: "Duration (baseline → actual)", align: "right" },
              { key: "t", label: "Project type" },
            ]}
            empty="No jobs with a schedule match these filters."
          >
            {rows.map((r) => (
              <tr key={r.job_id} data-testid="report-row">
                <td>
                  <Link href={`/schedule?job=${r.job_id}`} className="font-medium" style={{ color: "var(--brand)" }}>
                    {r.job_name}
                  </Link>
                </td>
                <td className="text-sm">{titleCase(r.job_status)}</td>
                <td className="num text-sm" style={r.workdays_behind && r.workdays_behind > 0 ? { color: "var(--danger)", fontWeight: 600 } : undefined}>
                  {r.baseline_completion ? behind(r.workdays_behind) : <span style={{ color: "var(--fg-subtle)" }}>No baseline</span>}
                </td>
                <td className="num text-sm">{usDate(r.baseline_completion)}</td>
                <td className="num text-sm">{usDate(r.projected_completion)}</td>
                <td className="num text-sm">{usDate(r.actual_end_date)}</td>
                <td className="num text-sm">
                  {r.baseline_duration ?? "—"} → {r.current_duration ?? "—"}
                </td>
                <td className="text-sm">{r.project_type ?? "—"}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>
    </div>
  );
}
