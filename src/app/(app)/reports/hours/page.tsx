"use client";

/** Reports → Hours worked by employee / by job, split into regular, overtime and
 *  double overtime (RPT-13). Time Clock shifts (with the overtime rules) plus Labour
 *  timecards. */

import Link from "next/link";

import { FieldReport, type ReportView } from "@/components/pkg/pkg_field/FieldReport";
import { titleCase } from "@/components/ui";
import { fieldApi } from "@/lib/pkg/pkg_field";
import type { HoursRow } from "@/types/pkg/pkg_field";

const h = (v: string | number) => Number(v).toFixed(2);
const sum = (rows: HoursRow[], k: keyof HoursRow) => h(rows.reduce((a, r) => a + Number(r[k] ?? 0), 0));
const HOURS_COLS = [
  { key: "regular_hours", label: "Regular hours", align: "right" as const, render: (r: HoursRow) => h(r.regular_hours) },
  { key: "overtime_hours", label: "Overtime hours", align: "right" as const, render: (r: HoursRow) => h(r.overtime_hours) },
  { key: "double_overtime_hours", label: "Double overtime hours", align: "right" as const, render: (r: HoursRow) => h(r.double_overtime_hours) },
  { key: "total_hours", label: "Total hours", align: "right" as const, render: (r: HoursRow) => h(r.total_hours) },
  { key: "shift_count", label: "Shifts", align: "right" as const, defaultOn: false },
  { key: "timecard_count", label: "Timecards", align: "right" as const, defaultOn: false },
];
const totals = (rows: HoursRow[]) => ({
  regular_hours: sum(rows, "regular_hours"),
  overtime_hours: sum(rows, "overtime_hours"),
  double_overtime_hours: sum(rows, "double_overtime_hours"),
  total_hours: sum(rows, "total_hours"),
});

const BY_EMPLOYEE: ReportView<HoursRow> = {
  key: "by-employee",
  label: "Hours worked, by employee",
  load: fieldApi.hoursByEmployee,
  rowKey: (r) => `${r.user_id ?? r.employee}`,
  empty: "No hours recorded in this period.",
  columns: [{ key: "employee", label: "Employee" }, ...HOURS_COLS],
  totals,
};

const BY_JOB: ReportView<HoursRow> = {
  key: "by-job",
  label: "Hours worked, by job",
  load: fieldApi.hoursByJob,
  rowKey: (r) => `${r.job_id}`,
  empty: "No hours recorded in this period.",
  columns: [
    {
      key: "job_name",
      label: "Job name",
      render: (r) => (r.job_id ? <Link href={`/jobs/${r.job_id}`} style={{ color: "var(--brand)" }}>{r.job_name}</Link> : r.job_name),
    },
    { key: "job_status", label: "Job status", render: (r) => (r.job_status ? titleCase(r.job_status) : "—") },
    ...HOURS_COLS,
  ],
  totals,
};

const VIEWS = [BY_EMPLOYEE, BY_JOB];

export default function HoursReportsPage() {
  return (
    <FieldReport
      id="hours"
      title="Hours worked"
      subtitle="Regular, overtime and double overtime from Time Clock shifts (overtime rules applied, breaks unpaid) plus Labour timecards."
      views={VIEWS}
    />
  );
}
