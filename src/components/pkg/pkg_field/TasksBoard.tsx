"use client";

/**
 * Tasks (TSK-01/02): My tasks / All tasks / Calls plus saved tabs, filters, inline
 * "Add task…", subtasks, past-due highlighting, View deleted tasks, Export, Import
 * from file or template, and templates. `jobId` scopes it to one job (job tab).
 */

import { useCallback, useEffect, useMemo, useState } from "react";

import { useUser } from "@/components/AppShell";
import { useConfirm } from "@/components/feedback";
import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Loading, Menu } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { fieldApi } from "@/lib/pkg/pkg_field";
import type { TabFilters, Todo, TodoInput, TodoTab } from "@/types/pkg/pkg_field";

import { ImportDialog, TabEditor, TemplatesDialog } from "./TaskDialogs";
import { TaskEditor } from "./TaskEditor";
import { dateOnly, errMsg, todayISO } from "./util";

const BUILTIN: { key: string; label: string }[] = [
  { key: "mine", label: "My tasks" },
  { key: "all", label: "All tasks" },
  { key: "calls", label: "Calls" },
];

type Filters = { status: string; assignee: string; job: string; tag: string; priority: string; due: string; search: string };
const EMPTY: Filters = { status: "", assignee: "", job: "", tag: "", priority: "", due: "", search: "" };

export function TasksBoard({ jobId }: { jobId?: string }) {
  const me = useUser();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const users = useAsync(() => fieldApi.users(), []);
  const jobs = useAsync(() => api.jobOptions(), []);
  const tabs = useAsync(() => fieldApi.tabs(), []);
  const [view, setView] = useState<string | null>(null);
  const [f, setF] = useState<Filters>(EMPTY);
  const [term, setTerm] = useState("");
  const [deleted, setDeleted] = useState(false);
  const [expandAll, setExpandAll] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Todo | "new" | null>(null);
  const [tabDialog, setTabDialog] = useState<TodoTab | "new" | null>(null);
  const [importMode, setImportMode] = useState<"file" | "template" | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);

  // Open the user's default tab once the tabs load.
  useEffect(() => {
    if (view === null && tabs.data) setView(tabs.data.default_tab);
  }, [tabs.data, view]);
  useEffect(() => {
    const t = setTimeout(() => setTerm(f.search.trim()), 300);
    return () => clearTimeout(t);
  }, [f.search]);
  // A deep link (/tasks?task=<id>) opens that task — read once on mount.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("task");
    if (id) fieldApi.todo(id).then((t) => setEditing(t)).catch(() => {});
  }, []);

  const activeView = view ?? "mine";
  const todos = useAsync(
    () =>
      view === null && !deleted
        ? Promise.resolve([] as Todo[])
        : fieldApi.todos({
            view: deleted ? undefined : activeView,
            deleted: deleted || undefined,
            job_id: jobId || f.job || undefined,
            status: f.status || undefined,
            assignee: f.assignee || undefined,
            tag: f.tag.trim() || undefined,
            priority: f.priority || undefined,
            due: f.due || undefined,
            search: term || undefined,
          }),
    [view, deleted, jobId, f.job, f.status, f.assignee, f.tag, f.priority, f.due, term],
  );
  const rows = useMemo(() => todos.data ?? [], [todos.data]);
  const reload = useCallback(() => {
    todos.reload();
  }, [todos]);
  const customTab = (tabs.data?.tabs ?? []).find((t) => t.id === activeView) ?? null;
  const isDefault = tabs.data?.default_tab === activeView;

  async function quickAdd() {
    const title = draft.trim();
    if (!title || adding) return;
    setAdding(true);
    const body: TodoInput = { title, job_id: jobId ?? (f.job || null) };
    if (activeView === "mine" && me) body.assignee_ids = [me.id];
    if (activeView === "calls") body.task_type = "call";
    try {
      await fieldApi.createTodo(body);
      setDraft("");
      reload();
    } catch (err) {
      toast.error("Could not add the task", errMsg(err));
    } finally {
      setAdding(false);
    }
  }

  async function toggleDone(t: Todo) {
    try {
      await fieldApi.updateTodo(t.id, { status: t.status === "done" ? "open" : "done" });
      toast.success(t.status === "done" ? "Task reopened" : "Task completed");
      reload();
    } catch (err) {
      toast.error("Could not update", errMsg(err));
    }
  }

  async function toggleSub(subId: string, done: boolean) {
    try {
      await fieldApi.updateSubtask(subId, { is_done: !done });
      reload();
    } catch (err) {
      toast.error("Could not update the subtask", errMsg(err));
    }
  }

  function remove(t: Todo) {
    confirm({
      title: "Delete this task?",
      body: "It moves to deleted tasks and can be restored.",
      confirmLabel: "Delete",
      tone: "danger",
      onConfirm: async () => {
        try {
          await fieldApi.deleteTodo(t.id);
          toast.success("Task deleted");
          reload();
        } catch (err) {
          toast.error("Could not delete", errMsg(err));
        }
      },
    });
  }

  async function restore(t: Todo) {
    try {
      await fieldApi.restoreTodo(t.id);
      toast.success("Task restored");
      reload();
    } catch (err) {
      toast.error("Could not restore", errMsg(err));
    }
  }

  async function share(t: Todo) {
    try {
      const r = await fieldApi.shareTodo(t.id);
      toast.success("Shared with assigned users", `${r.notified} notified`);
    } catch (err) {
      toast.error("Could not share", errMsg(err));
    }
  }

  async function setDefault() {
    try {
      await fieldApi.setDefaultTab(activeView);
      toast.success("Default tab set");
      tabs.reload();
    } catch (err) {
      toast.error("Could not set default", errMsg(err));
    }
  }

  function deleteTab(t: TodoTab) {
    confirm({
      title: `Delete the "${t.name}" tab?`,
      body: "Tasks are not affected — only the saved filter is removed.",
      confirmLabel: "Delete tab",
      tone: "danger",
      onConfirm: async () => {
        try {
          await fieldApi.deleteTab(t.id);
          setView("mine");
          tabs.reload();
        } catch (err) {
          toast.error("Could not delete the tab", errMsg(err));
        }
      },
    });
  }

  const currentFilters: TabFilters = {
    assignee: f.assignee || (activeView === "mine" ? "me" : "any"),
    status: (f.status || "open") as TabFilters["status"],
    job_id: jobId ?? (f.job || null),
    tags: f.tag ? [f.tag] : [],
    priority: (f.priority || null) as TabFilters["priority"],
    task_type: activeView === "calls" ? "call" : null,
    due: (f.due || null) as TabFilters["due"],
  };

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const showSubs = (t: Todo) => expandAll || expanded.has(t.id);
  const today = todayISO();

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5 border-b pb-2" style={{ borderColor: "var(--border)" }} role="tablist" aria-label="Task views">
        {[...BUILTIN, ...(tabs.data?.tabs ?? []).map((t) => ({ key: t.id, label: t.name }))].map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={!deleted && activeView === t.key}
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setDeleted(false);
              setView(t.key);
              setSelected(new Set());
            }}
            style={!deleted && activeView === t.key ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}
          >
            {t.label}
            {tabs.data?.default_tab === t.key && <span className="ml-1 text-[10px] opacity-70">★</span>}
          </button>
        ))}
        <button className="btn btn-ghost btn-sm" onClick={() => setTabDialog("new")} aria-label="Add tab" title="Save the current filters as a tab">
          + Add tab
        </button>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Menu
            label="Manage tab"
            items={[
              ...(isDefault ? [] : [{ label: "Set as my default tab", run: setDefault }]),
              ...(customTab
                ? [
                    { label: "Edit tab", run: () => setTabDialog(customTab) },
                    { label: "Delete tab", run: () => deleteTab(customTab), tone: "danger" as const },
                  ]
                : []),
            ]}
          />
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input className="input min-w-[8rem] flex-1" placeholder="Search tasks…" aria-label="Search tasks" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} />
        <select className="input w-auto" aria-label="Status filter" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
          <option value="">Status: tab default</option>
          <option value="open">Not completed</option>
          <option value="done">Completed</option>
          <option value="all">All statuses</option>
        </select>
        <select className="input w-auto max-w-[11rem]" aria-label="Assignee filter" value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })}>
          <option value="">Assignee: tab default</option>
          <option value="any">Anyone</option>
          <option value="me">Me</option>
          {(users.data ?? []).map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name}
            </option>
          ))}
        </select>
        {!jobId && (
          <select className="input w-auto max-w-[12rem]" aria-label="Job filter" value={f.job} onChange={(e) => setF({ ...f, job: e.target.value })}>
            <option value="">All jobs</option>
            {(jobs.data ?? []).map((j) => (
              <option key={j.id} value={j.id}>
                {j.name ? `${j.job_number} · ${j.name}` : j.job_number}
              </option>
            ))}
          </select>
        )}
        <select className="input w-auto" aria-label="Due filter" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })}>
          <option value="">Any due date</option>
          <option value="overdue">Past due</option>
          <option value="today">Due today</option>
          <option value="week">Next 7 days</option>
          <option value="none">No due date</option>
        </select>
        <select className="input w-auto" aria-label="Priority filter" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
          <option value="">Any priority</option>
          <option value="high">High</option>
          <option value="normal">Normal</option>
          <option value="low">Low</option>
        </select>
        <input className="input w-20" placeholder="Tag" aria-label="Tag filter" value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} />
        {JSON.stringify(f) !== JSON.stringify(EMPTY) && (
          <button className="btn btn-ghost btn-sm" onClick={() => setF(EMPTY)}>
            Clear all
          </button>
        )}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className="btn btn-ghost btn-sm" onClick={() => setExpandAll((v) => !v)} aria-pressed={expandAll}>
          {expandAll ? "Collapse subtasks" : "Expand subtasks"}
        </button>
        <button className={`btn btn-sm ${deleted ? "btn-primary" : "btn-ghost"}`} onClick={() => { setDeleted((v) => !v); setSelected(new Set()); }} aria-pressed={deleted}>
          {deleted ? "Back to tasks" : "View deleted tasks"}
        </button>
        <div className="ml-auto flex flex-wrap gap-2">
          <ExportButton
            filename="tasks"
            rows={rows}
            columns={[
              { key: "title", label: "Task" },
              { key: "description", label: "Description" },
              { key: "due_date", label: "Due date" },
              { key: "assignees", label: "Assignees", value: (t: Todo) => t.assignees.map((a) => a.full_name) },
              { key: "tags", label: "Tags" },
              { key: "status", label: "Status" },
              { key: "priority", label: "Priority" },
              { key: "task_type", label: "Type" },
              { key: "job_number", label: "Job" },
              { key: "subtasks", label: "Subtasks", value: (t: Todo) => `${t.subtasks_done}/${t.subtasks.length}` },
            ]}
          />
          <Menu
            label="Import"
            items={[
              { label: "Import from file", run: () => setImportMode("file") },
              { label: "Import from template", run: () => setImportMode("template") },
            ]}
          />
          <button className="btn btn-ghost btn-sm" onClick={() => setTemplatesOpen(true)}>
            Templates{selected.size ? ` (${selected.size} selected)` : ""}
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => setEditing("new")}>
            New task
          </button>
        </div>
      </div>

      {todos.error && <ErrorNote message={todos.error} />}
      <Card padded={false}>
        {todos.loading && !todos.data ? (
          <Loading />
        ) : (
          <DataTable
            columns={[
              {
                key: "sel",
                label: (
                  <input
                    type="checkbox"
                    aria-label="Select all tasks"
                    checked={allSelected}
                    onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))}
                  />
                ),
              },
              { key: "task", label: "Task" },
              { key: "desc", label: "Description" },
              { key: "due", label: "Due date" },
              { key: "who", label: "Assignees" },
              { key: "tags", label: "Tags" },
              ...(jobId ? [] : [{ key: "job", label: "Job" }]),
              { key: "act", label: "" },
            ]}
            empty={deleted ? "No deleted tasks." : "No tasks here. Add one below."}
          >
            {rows.map((t) => (
              <TaskRow
                key={t.id}
                t={t}
                showJob={!jobId}
                deleted={deleted}
                selected={selected.has(t.id)}
                subsOpen={showSubs(t)}
                today={today}
                onSelect={() =>
                  setSelected((s) => {
                    const n = new Set(s);
                    if (n.has(t.id)) n.delete(t.id);
                    else n.add(t.id);
                    return n;
                  })
                }
                onToggleSubs={() =>
                  setExpanded((s) => {
                    const n = new Set(s);
                    if (n.has(t.id)) n.delete(t.id);
                    else n.add(t.id);
                    return n;
                  })
                }
                onDone={() => toggleDone(t)}
                onSub={toggleSub}
                onEdit={() => setEditing(t)}
                onDelete={() => remove(t)}
                onRestore={() => restore(t)}
                onShare={() => share(t)}
              />
            ))}
          </DataTable>
        )}
        {!deleted && (
          <div className="flex items-center gap-2 border-t px-4 py-2.5" style={{ borderColor: "var(--border)" }}>
            <span aria-hidden style={{ color: "var(--fg-subtle)" }}>
              +
            </span>
            <input
              className="w-full bg-transparent text-sm outline-none"
              placeholder={activeView === "calls" ? "Add call…" : "Add task…"}
              aria-label="Add task"
              value={draft}
              maxLength={300}
              disabled={adding}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void quickAdd();
                }
              }}
            />
          </div>
        )}
      </Card>

      {editing && (
        <TaskEditor
          task={editing === "new" ? null : editing}
          users={users.data ?? []}
          jobs={jobs.data ?? []}
          defaults={{
            job_id: jobId ?? (f.job || null),
            task_type: activeView === "calls" ? "call" : "task",
            assignee_ids: activeView === "mine" && me ? [me.id] : [],
          }}
          onClose={() => {
            setEditing(null);
            reload();
          }}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {tabDialog && (
        <TabEditor
          tab={tabDialog === "new" ? null : tabDialog}
          initial={currentFilters}
          users={users.data ?? []}
          jobs={jobs.data ?? []}
          onClose={() => setTabDialog(null)}
          onSaved={(t) => {
            setTabDialog(null);
            tabs.reload();
            setF(EMPTY);
            setDeleted(false);
            setView(t.id);
          }}
        />
      )}
      {importMode && (
        <ImportDialog
          mode={importMode}
          jobs={jobs.data ?? []}
          users={users.data ?? []}
          fixedJobId={jobId}
          onClose={() => setImportMode(null)}
          onDone={reload}
        />
      )}
      {templatesOpen && <TemplatesDialog selectedIds={[...selected]} onClose={() => setTemplatesOpen(false)} />}
      {dialog}
    </div>
  );
}

function TaskRow({
  t,
  showJob,
  deleted,
  selected,
  subsOpen,
  today,
  onSelect,
  onToggleSubs,
  onDone,
  onSub,
  onEdit,
  onDelete,
  onRestore,
  onShare,
}: {
  t: Todo;
  showJob: boolean;
  deleted: boolean;
  selected: boolean;
  subsOpen: boolean;
  today: string;
  onSelect: () => void;
  onToggleSubs: () => void;
  onDone: () => void;
  onSub: (id: string, done: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
  onRestore: () => void;
  onShare: () => void;
}) {
  const done = t.status === "done";
  return (
    <>
      <tr data-testid="task-row" aria-label={`Task ${t.title}`} style={t.is_past_due ? { background: "var(--danger-soft)" } : undefined}>
        <td>
          <input type="checkbox" checked={selected} onChange={onSelect} aria-label={`Select ${t.title}`} />
        </td>
        <td className="min-w-[12rem]">
          <div className="flex items-start gap-2">
            {!deleted && (
              <input type="checkbox" checked={done} onChange={onDone} aria-label={`Complete ${t.title}`} title={done ? "Reopen" : "Mark complete"} className="mt-1" />
            )}
            <div>
              <button className="text-left font-medium hover:underline" onClick={onEdit} disabled={deleted} style={done ? { textDecoration: "line-through", color: "var(--fg-subtle)" } : undefined}>
                {t.task_type === "call" && <span aria-label="Call">📞 </span>}
                {t.title}
              </button>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs" style={{ color: "var(--fg-subtle)" }}>
                {t.priority === "high" && <Badge tone="danger">High</Badge>}
                {t.subtasks.length > 0 && (
                  <button className="underline" onClick={onToggleSubs} aria-expanded={subsOpen}>
                    {t.subtasks_done}/{t.subtasks.length} subtasks
                  </button>
                )}
              </div>
            </div>
          </div>
        </td>
        <td className="max-w-[18rem] text-sm" style={{ color: "var(--fg-muted)" }}>
          <span className="line-clamp-2">{t.description ?? ""}</span>
        </td>
        <td className="text-sm whitespace-nowrap" style={t.is_past_due ? { color: "var(--danger)", fontWeight: 600 } : undefined}>
          {dateOnly(t.due_date)}
          {t.is_past_due && <span className="ml-1 text-xs">past due</span>}
          {!t.is_past_due && t.due_date === today && !done && <span className="ml-1 text-xs">today</span>}
        </td>
        <td className="text-sm">{t.assignees.map((a) => a.full_name).join(", ") || "—"}</td>
        <td>
          <div className="flex flex-wrap gap-1">
            {t.tags.map((x) => (
              <Badge key={x}>{x}</Badge>
            ))}
          </div>
        </td>
        {showJob && <td className="text-sm">{t.job_number ?? "—"}</td>}
        <td className="num">
          {deleted ? (
            <button className="btn btn-sm btn-ghost" onClick={onRestore}>
              Restore
            </button>
          ) : (
            <Menu
              label="⋯"
              items={[
                { label: "Edit", run: onEdit },
                { label: "Share to assigned users", run: onShare },
                { label: "Delete", run: onDelete, tone: "danger" },
              ]}
            />
          )}
        </td>
      </tr>
      {subsOpen &&
        t.subtasks.map((s) => (
          <tr key={s.id} data-testid="subtask-row">
            <td />
            <td colSpan={showJob ? 7 : 6} className="text-sm">
              <label className="flex items-center gap-2 pl-6">
                <input type="checkbox" checked={s.is_done} disabled={deleted} onChange={() => onSub(s.id, s.is_done)} aria-label={`Subtask ${s.title}`} />
                <span style={s.is_done ? { textDecoration: "line-through", color: "var(--fg-subtle)" } : undefined}>{s.title}</span>
              </label>
            </td>
          </tr>
        ))}
    </>
  );
}

export default TasksBoard;
