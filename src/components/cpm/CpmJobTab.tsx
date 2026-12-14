"use client";

/**
 * Job → "Critical path" tab (P3). Register it in the job tab list (integrator):
 *   { key: "cpm", label: "Critical path", component: dynamic(() => import("@/components/cpm/CpmJobTab")) }
 */

import type { JobTabProps } from "@/components/job/tabs/types";

import { CpmWorkspace } from "./CpmWorkspace";

export default function CpmJobTab({ job }: JobTabProps) {
  return <CpmWorkspace jobId={job.id} />;
}
