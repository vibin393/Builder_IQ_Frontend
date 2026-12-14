"use client";

/**
 * Job Costing Budget tab (EST-02): Original / Revised / Committed / Actual / Projected,
 * manual line add/edit/remove on a draft budget, "send your estimate to the budget",
 * and Time Clock labor in actual cost (TC-05). See JobBudgetPanel.
 */

import { JobBudgetPanel } from "@/components/pkg/pkg_finance/JobBudgetPanel";

import type { JobTabProps } from "./types";

export default function BudgetTab({ job, reload }: JobTabProps) {
  return <JobBudgetPanel jobId={job.id} hasPlan={!!job.plan_id} onChange={reload} />;
}
