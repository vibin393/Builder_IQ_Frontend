"use client";

import { ActivityListView } from "@/components/contracts/ActivityListView";
import type { JobTabProps } from "@/components/job/tabs/types";

/** Job detail tab: the lot's activity list + Generate POs + variance log.
 *  Register in src/components/job/tabs/index.ts (integrator):
 *  { key: "activity-list", label: "Activity list", component: ActivityListTab, roles: FINANCE } */
export default function ActivityListTab({ job }: JobTabProps) {
  return <ActivityListView targetId={job.id} />;
}
