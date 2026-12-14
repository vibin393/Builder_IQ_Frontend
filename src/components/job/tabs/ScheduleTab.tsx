"use client";

/**
 * Job → Schedule tab. The full schedule workspace (SCH-01..08): Calendar / List / Gantt,
 * predecessor links with lag, baseline, workday exceptions, publish online/offline and
 * More Actions. Template generation lives under More Actions → Import From Templates
 * (and the empty state).
 *
 * P9 (pkg_schedplus): above it, "Apply schedule template…" (templates with dependencies and
 * option lockouts) and the job's start-to-finish links — SF is stored as `ss` in the shared
 * link enum, so the workspace labels it SS while the schedule engine schedules it as SF.
 */

import { useState } from "react";

import { JobSchedule } from "@/components/pkg/pkg_schedule/JobSchedule";
import { JobScheduleExtras } from "@/components/schedplus/JobScheduleExtras";

import type { JobTabProps } from "./types";

// `reload` is deliberately not wired: the job page unmounts every tab while it reloads,
// which would reset the schedule view after each drag. The header's forecast completion
// refreshes the next time the job is opened.
export default function ScheduleTab({ job }: JobTabProps) {
  // Re-mount the workspace after a template is applied so it shows the new items.
  const [rev, setRev] = useState(0);
  return (
    <>
      <JobScheduleExtras jobId={job.id} onApplied={() => setRev((n) => n + 1)} />
      <JobSchedule key={rev} jobId={job.id} />
    </>
  );
}
