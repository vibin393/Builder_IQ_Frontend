"use client";

/** Job → Tasks (TSK-01): the team's to-dos and calls for this job. */

import { TasksBoard } from "@/components/pkg/pkg_field/TasksBoard";

import type { JobTabProps } from "./types";

export default function TasksTab({ job }: JobTabProps) {
  return <TasksBoard jobId={job.id} />;
}
