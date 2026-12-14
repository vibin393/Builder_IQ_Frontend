"use client";

/** Tasks (to-dos) for the team — BuilderTrend "Tasks" (TSK-01, TSK-02) plus the
 *  Buildtopia "To Do List" view (origin, task type, auto-send emails, letters) — pkg_setupplus #26. */

import { useState } from "react";

import { TasksBoard } from "@/components/pkg/pkg_field/TasksBoard";
import { TodoList } from "@/components/setupplus/TodoList";
import { PageHeader, Tabs } from "@/components/ui";

export default function TasksPage() {
  const [tab, setTab] = useState<"board" | "to_do_list">("board");
  return (
    <div>
      <PageHeader
        title="Tasks"
        subtitle="To-dos and calls for your team — assign several people, add subtasks, tag them and track what is past due."
      />
      <Tabs tabs={["board", "to_do_list"] as const} active={tab} onChange={setTab} />
      {tab === "board" ? <TasksBoard /> : <TodoList />}
    </div>
  );
}
