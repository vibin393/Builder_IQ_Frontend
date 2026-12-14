"use client";

/** Task dialogs: saved tab editor, import from file / template (TSK-02), and
 *  save-as-template / manage templates. */

import { useState } from "react";

import { useToast } from "@/components/Toast";
import { CheckboxField, ErrorNote, Field, Modal } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fieldApi } from "@/lib/pkg/pkg_field";
import type { FieldUser, ImportResult, TabFilters, TodoTab } from "@/types/pkg/pkg_field";

import { errMsg, parseTags, todayISO } from "./util";

type JobOpt = { id: string; job_number: string; name?: string | null };
const jobLabel = (j: JobOpt) => (j.name ? `${j.job_number} · ${j.name}` : j.job_number);

/* -------------------------------------------------------------- tab editor */

export function TabEditor({
  tab,
  initial,
  users,
  jobs,
  onClose,
  onSaved,
}: {
  tab: TodoTab | null;
  initial: TabFilters;
  users: FieldUser[];
  jobs: JobOpt[];
  onClose: () => void;
  onSaved: (t: TodoTab) => void;
}) {
  const toast = useToast();
  const f0 = tab?.filters ?? initial;
  const [name, setName] = useState(tab?.name ?? "");
  const [shared, setShared] = useState(tab?.is_shared ?? true);
  const [assignee, setAssignee] = useState(f0.assignee ?? "any");
  const [status, setStatus] = useState(f0.status ?? "open");
  const [jobId, setJobId] = useState(f0.job_id ?? "");
  const [tags, setTags] = useState((f0.tags ?? []).join(", "));
  const [priority, setPriority] = useState(f0.priority ?? "");
  const [type, setType] = useState(f0.task_type ?? "");
  const [due, setDue] = useState(f0.due ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const filters: TabFilters = {
      assignee: assignee || null,
      status: (status || null) as TabFilters["status"],
      job_id: jobId || null,
      tags: parseTags(tags),
      priority: (priority || null) as TabFilters["priority"],
      task_type: (type || null) as TabFilters["task_type"],
      due: (due || null) as TabFilters["due"],
    };
    try {
      const saved = tab
        ? await fieldApi.updateTab(tab.id, { name: name.trim(), filters, is_shared: shared })
        : await fieldApi.createTab({ name: name.trim(), filters, is_shared: shared });
      toast.success(tab ? "Tab updated" : "Tab added");
      onSaved(saved);
    } catch (err) {
      setError(errMsg(err) ?? "Could not save the tab.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={tab ? "Manage tab" : "Add tab"} onClose={onClose}>
      <form className="max-h-[72vh] space-y-3 overflow-y-auto pr-1" onSubmit={save} aria-label="Tab form">
        <Field label="Tab name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required aria-label="Tab name" />
        </Field>
        <CheckboxField label="Shared with all internal users" checked={shared} onChange={() => setShared((v) => !v)} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Assignee">
            <select className="input" value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Tab assignee">
              <option value="any">Anyone</option>
              <option value="me">Me (whoever is viewing)</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value as "open")} aria-label="Tab status">
              <option value="open">Not completed</option>
              <option value="done">Completed</option>
              <option value="all">All</option>
            </select>
          </Field>
          <Field label="Job">
            <select className="input" value={jobId} onChange={(e) => setJobId(e.target.value)} aria-label="Tab job">
              <option value="">Any job</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {jobLabel(j)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tags" hint="Comma separated; any match.">
            <input className="input" value={tags} onChange={(e) => setTags(e.target.value)} aria-label="Tab tags" />
          </Field>
          <Field label="Priority">
            <select className="input" value={priority} onChange={(e) => setPriority(e.target.value as "high")} aria-label="Tab priority">
              <option value="">Any</option>
              <option value="high">High</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </select>
          </Field>
          <Field label="Type">
            <select className="input" value={type} onChange={(e) => setType(e.target.value as "task")} aria-label="Tab type">
              <option value="">Tasks and calls</option>
              <option value="task">Tasks</option>
              <option value="call">Calls</option>
            </select>
          </Field>
          <Field label="Due">
            <select className="input" value={due} onChange={(e) => setDue(e.target.value as "week")} aria-label="Tab due">
              <option value="">Any time</option>
              <option value="overdue">Past due</option>
              <option value="today">Due today</option>
              <option value="week">Next 7 days</option>
              <option value="none">No due date</option>
            </select>
          </Field>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save tab"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ import */

export function ImportDialog({
  mode,
  jobs,
  users,
  fixedJobId,
  onClose,
  onDone,
}: {
  mode: "file" | "template";
  jobs: JobOpt[];
  users: FieldUser[];
  fixedJobId?: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const templates = useAsync(() => fieldApi.templates(), []);
  const [jobId, setJobId] = useState(fixedJobId ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [tplId, setTplId] = useState("");
  const [start, setStart] = useState(todayISO());
  const [assignees, setAssignees] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      if (mode === "file") {
        if (!file) throw new Error("Choose a CSV file.");
        const r = await fieldApi.importTodos(file, jobId || null);
        setResult(r);
        toast.success(`${r.created} task${r.created === 1 ? "" : "s"} imported`, r.errors.length ? `${r.errors.length} row(s) skipped` : undefined);
        onDone();
      } else {
        if (!tplId) throw new Error("Choose a template.");
        const made = await fieldApi.applyTemplate(tplId, { job_id: jobId || null, start_date: start, assignee_ids: assignees });
        toast.success(`${made.length} task${made.length === 1 ? "" : "s"} added from the template`);
        onDone();
        onClose();
      }
    } catch (err) {
      setError(errMsg(err) ?? "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  const tpl = (templates.data ?? []).find((t) => t.id === tplId);

  return (
    <Modal open title={mode === "file" ? "Import tasks from file" : "Import tasks from template"} onClose={onClose}>
      <div className="max-h-[72vh] space-y-3 overflow-y-auto pr-1">
        {!fixedJobId && (
          <Field label="Job" hint="Optional — leave empty for company tasks.">
            <select className="input" value={jobId} onChange={(e) => setJobId(e.target.value)} aria-label="Import job">
              <option value="">No job</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {jobLabel(j)}
                </option>
              ))}
            </select>
          </Field>
        )}
        {mode === "file" ? (
          <>
            <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
              A CSV with the columns <strong>Title</strong>, Description, Due date (MM/DD/YYYY), Assignee email
              (several separated by ;) and Tags (separated by ;).
            </p>
            <Field label="CSV file">
              <input type="file" accept=".csv,text/csv" className="input" aria-label="CSV file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
            {result && (
              <div className="rounded-lg p-3 text-sm" style={{ background: "var(--neutral-soft)" }} data-testid="import-result">
                <p>
                  <strong>{result.created}</strong> imported, <strong>{result.errors.length}</strong> skipped.
                </p>
                {result.errors.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-xs" style={{ color: "var(--danger)" }}>
                    {result.errors.slice(0, 20).map((e) => (
                      <li key={`${e.row}-${e.error}`}>
                        Row {e.row}: {e.error}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <Field label="Template">
              <select className="input" value={tplId} onChange={(e) => setTplId(e.target.value)} aria-label="Template">
                <option value="">Choose…</option>
                {(templates.data ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.items.length})
                  </option>
                ))}
              </select>
            </Field>
            {tpl && (
              <ul className="list-disc pl-5 text-xs" style={{ color: "var(--fg-muted)" }}>
                {tpl.items.map((i, n) => (
                  <li key={`${i.title}-${n}`}>
                    {i.title}
                    {i.offset_days != null ? ` — day ${i.offset_days}` : ""}
                  </li>
                ))}
              </ul>
            )}
            <Field label="Start date" hint="Each task is due this many days after it, as set in the template.">
              <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} aria-label="Start date" />
            </Field>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">Assign to</legend>
              <div className="grid max-h-32 gap-1 overflow-y-auto sm:grid-cols-2">
                {users.map((u) => (
                  <label key={u.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      aria-label={`Assign ${u.full_name}`}
                      checked={assignees.includes(u.id)}
                      onChange={() => setAssignees((a) => (a.includes(u.id) ? a.filter((x) => x !== u.id) : [...a, u.id]))}
                    />
                    {u.full_name}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        )}
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>
            {result ? "Close" : "Cancel"}
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={run}>
            {busy ? "Importing…" : "Import"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* --------------------------------------------------------------- templates */

export function TemplatesDialog({
  selectedIds,
  onClose,
}: {
  selectedIds: string[];
  onClose: () => void;
}) {
  const toast = useToast();
  const templates = useAsync(() => fieldApi.templates(), []);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await fieldApi.createTemplate({ name: name.trim(), description: description.trim() || null, todo_ids: selectedIds });
      toast.success("Template saved", `${selectedIds.length} task${selectedIds.length === 1 ? "" : "s"}`);
      setName("");
      setDescription("");
      templates.reload();
    } catch (err) {
      setError(errMsg(err) ?? "Could not save the template.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      await fieldApi.deleteTemplate(id);
      templates.reload();
    } catch (err) {
      toast.error("Could not delete", errMsg(err));
    }
  }

  return (
    <Modal open title="Task templates" onClose={onClose}>
      <div className="max-h-[72vh] space-y-4 overflow-y-auto pr-1">
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Save selected tasks as a template</h3>
          {selectedIds.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
              Tick tasks in the list first. Due dates are kept as days after the earliest one.
            </p>
          ) : (
            <>
              <Field label="Template name">
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} aria-label="Template name" />
              </Field>
              <Field label="Description">
                <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} aria-label="Template description" />
              </Field>
              <button className="btn btn-primary btn-sm" disabled={busy || !name.trim()} onClick={save}>
                {busy ? "Saving…" : `Save ${selectedIds.length} task${selectedIds.length === 1 ? "" : "s"} as template`}
              </button>
            </>
          )}
          {error && <ErrorNote message={error} />}
        </section>
        <section>
          <h3 className="mb-1 text-sm font-semibold">Templates</h3>
          {(templates.data ?? []).length === 0 ? (
            <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>
              No templates yet.
            </p>
          ) : (
            <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
              {(templates.data ?? []).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span>
                    <strong>{t.name}</strong> · {t.items.length} task{t.items.length === 1 ? "" : "s"}
                  </span>
                  <button className="btn btn-ghost btn-sm" aria-label={`Delete template ${t.name}`} onClick={() => remove(t.id)}>
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="flex justify-end">
          <button className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
