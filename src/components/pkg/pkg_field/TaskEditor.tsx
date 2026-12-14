"use client";

/** Create / edit a task (TSK-01): title, description, due date, job, type, priority,
 *  status, several assignees, tags, a subtask checklist, files and comments. */

import { useState } from "react";

import { Attachments } from "@/components/files/Attachments";
import { RecordComments } from "@/components/shared/RecordComments";
import { useToast } from "@/components/Toast";
import { ErrorNote, Field, Modal } from "@/components/ui";
import { fieldApi } from "@/lib/pkg/pkg_field";
import type { FieldUser, Todo, TodoInput, TodoPriority, TodoStatus, TodoType } from "@/types/pkg/pkg_field";

import { errMsg, parseTags } from "./util";

export function TaskEditor({
  task,
  users,
  jobs,
  defaults,
  onClose,
  onSaved,
}: {
  task: Todo | null;
  users: FieldUser[];
  jobs: { id: string; job_number: string; name?: string | null }[];
  defaults?: TodoInput;
  onClose: () => void;
  onSaved: (t: Todo) => void;
}) {
  const toast = useToast();
  const [cur, setCur] = useState<Todo | null>(task);
  const editing = !!cur;
  const [title, setTitle] = useState(task?.title ?? defaults?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [due, setDue] = useState(task?.due_date ?? defaults?.due_date ?? "");
  const [jobId, setJobId] = useState(task?.job_id ?? defaults?.job_id ?? "");
  const [type, setType] = useState<TodoType>(task?.task_type ?? defaults?.task_type ?? "task");
  const [priority, setPriority] = useState<TodoPriority>(task?.priority ?? "normal");
  const [status, setStatus] = useState<TodoStatus>(task?.status ?? "open");
  const [assignees, setAssignees] = useState<string[]>(task?.assignees.map((a) => a.id) ?? defaults?.assignee_ids ?? []);
  const [tags, setTags] = useState((task?.tags ?? []).join(", "));
  const [newSubs, setNewSubs] = useState<string[]>([]);
  const [subDraft, setSubDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleUser = (id: string) =>
    setAssignees((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("A task needs a title.");
      return;
    }
    setBusy(true);
    setError(null);
    const body: TodoInput = {
      title: title.trim(),
      description: description.trim() || null,
      due_date: due || null,
      job_id: jobId || null,
      task_type: type,
      priority,
      status,
      assignee_ids: assignees,
      tags: parseTags(tags),
    };
    try {
      const saved = cur
        ? await fieldApi.updateTodo(cur.id, body)
        : await fieldApi.createTodo({ ...body, subtasks: newSubs });
      toast.success(cur ? "Task saved" : "Task added");
      onSaved(saved);
    } catch (err) {
      setError(errMsg(err) ?? "Could not save the task.");
    } finally {
      setBusy(false);
    }
  }

  async function subAction(fn: () => Promise<Todo>) {
    try {
      setCur(await fn());
    } catch (err) {
      toast.error("Could not update the subtask", errMsg(err));
    }
  }

  function addSub() {
    const t = subDraft.trim();
    if (!t) return;
    setSubDraft("");
    if (cur) void subAction(() => fieldApi.addSubtask(cur.id, t));
    else setNewSubs((s) => [...s, t]);
  }

  return (
    <Modal open title={editing ? "Edit task" : "New task"} onClose={onClose}>
      <div className="max-h-[74vh] space-y-4 overflow-y-auto pr-1">
        <form id="task-form" className="space-y-4" onSubmit={save} aria-label="Task form">
          <Field label="Title">
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} required aria-label="Title" autoFocus />
          </Field>
          <Field label="Description">
            <textarea className="input" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Description" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Due date">
              <input type="date" className="input" value={due ?? ""} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
            </Field>
            <Field label="Job" hint="Optional.">
              <select className="input" value={jobId ?? ""} onChange={(e) => setJobId(e.target.value)} aria-label="Job">
                <option value="">No job (company task)</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name ? `${j.job_number} · ${j.name}` : j.job_number}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Type">
              <select className="input" value={type} onChange={(e) => setType(e.target.value as TodoType)} aria-label="Type">
                <option value="task">Task</option>
                <option value="call">Call</option>
              </select>
            </Field>
            <Field label="Priority">
              <select className="input" value={priority} onChange={(e) => setPriority(e.target.value as TodoPriority)} aria-label="Priority">
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </select>
            </Field>
            <Field label="Status">
              <select className="input" value={status} onChange={(e) => setStatus(e.target.value as TodoStatus)} aria-label="Status">
                <option value="open">Open</option>
                <option value="done">Completed</option>
              </select>
            </Field>
          </div>
          <Field label="Tags" hint="Comma separated.">
            <input className="input" value={tags} onChange={(e) => setTags(e.target.value)} aria-label="Tags" />
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Assignees</legend>
            <div className="grid max-h-40 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2" style={{ borderColor: "var(--border)" }}>
              {users.map((u) => (
                <label key={u.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={assignees.includes(u.id)} onChange={() => toggleUser(u.id)} aria-label={`Assign ${u.full_name}`} />
                  {u.full_name}
                </label>
              ))}
            </div>
          </fieldset>
        </form>

        <section aria-label="Subtasks">
          <h3 className="mb-1.5 text-sm font-medium">Subtasks</h3>
          <ul className="space-y-1">
            {cur
              ? cur.subtasks.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={s.is_done}
                      aria-label={`Done: ${s.title}`}
                      onChange={() => subAction(() => fieldApi.updateSubtask(s.id, { is_done: !s.is_done }))}
                    />
                    <span className="flex-1" style={s.is_done ? { textDecoration: "line-through", color: "var(--fg-subtle)" } : undefined}>
                      {s.title}
                    </span>
                    <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove subtask ${s.title}`} onClick={() => subAction(() => fieldApi.deleteSubtask(s.id))}>
                      ✕
                    </button>
                  </li>
                ))
              : newSubs.map((s, i) => (
                  <li key={`${s}-${i}`} className="flex items-center gap-2 text-sm">
                    <span className="flex-1">☐ {s}</span>
                    <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove subtask ${s}`} onClick={() => setNewSubs((x) => x.filter((_, j) => j !== i))}>
                      ✕
                    </button>
                  </li>
                ))}
          </ul>
          <div className="mt-1.5 flex gap-2">
            <input
              className="input"
              placeholder="Add a subtask…"
              value={subDraft}
              aria-label="New subtask"
              maxLength={300}
              onChange={(e) => setSubDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSub();
                }
              }}
            />
            <button type="button" className="btn btn-ghost btn-sm" onClick={addSub}>
              Add
            </button>
          </div>
        </section>

        {cur && (
          <>
            <Attachments entityType="todo" entityId={cur.id} jobId={cur.job_id} title="Files" />
            <RecordComments entityType="todo" entityId={cur.id} jobId={cur.job_id} />
          </>
        )}

        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {cur && !task ? "Done" : "Cancel"}
          </button>
          <button type="submit" form="task-form" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : editing ? "Save task" : "Add task"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default TaskEditor;
