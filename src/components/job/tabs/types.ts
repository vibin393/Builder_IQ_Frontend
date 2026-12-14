import type { ComponentType } from "react";

import type { Job } from "@/types/api";

/**
 * What every job detail tab receives.
 *
 * `job` is the loaded job (custom jobs have null community_id / lot_id / plan_id -
 * read `display_name` / `display_address` rather than looking the plot up).
 * `reload` refreshes the job and the money figures in the page header; call it after
 * anything that moves the contract, budget, cost or status.
 */
export interface JobTabProps {
  job: Job;
  reload: () => void;
}

export interface JobTabDef {
  /** Stable id, also used in the URL-free tab state. */
  key: string;
  label: string;
  component: ComponentType<JobTabProps>;
  /** Only these user roles see the tab. Omit for everyone who can open the job. */
  roles?: readonly string[];
}
