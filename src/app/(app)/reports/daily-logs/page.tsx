"use client";

/** Reports → Daily logs: count by user (RPT-08) and creation by job (RPT-09). */

import Link from "next/link";

import { FieldReport, type ReportView } from "@/components/pkg/pkg_field/FieldReport";
import { dateOnly } from "@/components/pkg/pkg_field/util";
import { Badge, titleCase } from "@/components/ui";
import { fieldApi } from "@/lib/pkg/pkg_field";
import type { DailyLogByJobRow, DailyLogByUserRow } from "@/types/pkg/pkg_field";

const BY_USER: ReportView<DailyLogByUserRow> = {
  key: "by-user",
  label: "Daily log count by user",
  load: fieldApi.logsByUser,
  rowKey: (r) => `${r.user_id}-${r.job_id}`,
  empty: "No daily logs in this period.",
  columns: [
    { key: "user_name", label: "User" },
    { key: "job_name", label: "Job name", render: (r) => <Link href={`/jobs/${r.job_id}`} style={{ color: "var(--brand)" }}>{r.job_name}</Link> },
    { key: "job_status", label: "Job status", render: (r) => (r.job_status ? titleCase(r.job_status) : "—") },
    { key: "daily_log_count", label: "Daily log count", align: "right" },
    { key: "last_log_date", label: "Last log date", render: (r) => dateOnly(r.last_log_date) },
  ],
  totals: (rows) => ({ daily_log_count: rows.reduce((a, r) => a + r.daily_log_count, 0) }),
};

const BY_JOB: ReportView<DailyLogByJobRow> = {
  key: "by-job",
  label: "Daily log creation by job",
  load: fieldApi.logsByJob,
  rowKey: (r) => r.job_id,
  empty: "No jobs.",
  columns: [
    { key: "job_name", label: "Job name", render: (r) => <Link href={`/jobs/${r.job_id}`} style={{ color: "var(--brand)" }}>{r.job_name}</Link> },
    { key: "job_status", label: "Job status", render: (r) => (r.job_status ? titleCase(r.job_status) : "—") },
    { key: "project_manager", label: "Project manager", render: (r) => r.project_manager ?? "—" },
    { key: "last_log_date", label: "Last daily log", render: (r) => dateOnly(r.last_log_date) },
    {
      key: "work_days_since_last_log",
      label: "Work days since last log",
      align: "right",
      render: (r) =>
        r.work_days_since_last_log == null ? (
          <Badge tone="warn">No logs</Badge>
        ) : r.work_days_since_last_log > 5 ? (
          <Badge tone="danger">{r.work_days_since_last_log}</Badge>
        ) : (
          r.work_days_since_last_log
        ),
      value: (r) => r.work_days_since_last_log,
    },
    { key: "total_logs", label: "Total logs", align: "right" },
    { key: "total_work_days", label: "Total work days", align: "right" },
  ],
  totals: (rows) => ({ total_logs: rows.reduce((a, r) => a + r.total_logs, 0) }),
};

const VIEWS = [BY_USER, BY_JOB];

export default function DailyLogReportsPage() {
  return (
    <FieldReport
      id="daily-logs"
      title="Daily log reports"
      subtitle="Who is filing daily logs, and which jobs have gone quiet. Work days are Monday–Friday."
      views={VIEWS}
    />
  );
}
