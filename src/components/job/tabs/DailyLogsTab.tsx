"use client";

/** Job → Daily logs (DL-01..06): the job's logs with photos, sharing and weather. */

import { DailyLogsPanel } from "@/components/pkg/pkg_field/DailyLogsPanel";

import type { JobTabProps } from "./types";

export default function DailyLogsTab({ job }: JobTabProps) {
  return <DailyLogsPanel jobId={job.id} />;
}
