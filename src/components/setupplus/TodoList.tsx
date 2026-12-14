"use client";

/**
 * #26 / #84 Buildtopia "To Do List": date range, assigned to, origin, task type, hide overdue;
 * Generate All Letters | Generate All Emails (P7 letters / outbox), auto-send email tasks
 * (sent when due via "Run due auto-sends"), dismiss. `target` scopes it to the Directory
 * to-dos (broker agents / mortgage companies & loan officers).
 */

import { useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, Modal, day } from "@/components/ui";
import { http } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { setupApi } from "@/lib/pkg/pkg_setupplus";
import type { DirContact, SendResult, SpTodo, TodoCreate, TodoFilters, TodoMeta } from "@/types/pkg/pkg_setupplus";

const RANGES: [string, string][] = [
  ["all", "All dates"], ["today", "Today"], ["yesterday", "Yesterday"], ["tomorrow", "Tomorrow"],
  ["next_7", "Next 7 days"], ["next_30", "Next 30 days"], ["custom", "Custom"],
];

type Target = "broker" | "mortgage" | undefined;

function msg(e: unknown) {
  return e instanceof Error ? e.message : undefined;
}

function sendTone(s: string | null) {
  return s === "sent" || s === "generated" ? "ok" : s === "held" || s === "queued" ? "brand" : s ? "warn" : "neutral";
}

export function TodoList({ target, title }: { target?: Target; title?: string }) {
  const toast = useToast();
  const meta = useAsync(() => setupApi.todoMeta(), []);
  const [f, setF] = useState<TodoFilters>({ range: "all", status: "open" });
  const filters = useMemo(() => ({ ...f, target, range: f.range === "all" ? undefined : f.range }), [f, target]);
  const rows = useAsync(() => setupApi.todos(filters), [JSON.stringify(filters)]);
  const [editing, setEditing] = useState<SpTodo | "new" | null>(null);
  const [generating, setGenerating] = useState<"letters" | "emails" | null>(null);
  const [result, setResult] = useState<SendResult | null>(null);
  const set = (k: keyof TodoFilters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value || undefined });
  const list = rows.data ?? [];
  const letters = list.filter((t) => t.task_type === "letter").length;
  const emails = list.filter((t) => t.task_type === "email" || t.task_type === "email_auto").length;

  async function act(p: Promise<unknown>, ok: string) {
    try {
      await p;
      toast.success(ok);
      rows.reload();
    } catch (e) {
      toast.error("Not done", msg(e));
    }
  }
  async function runDue() {
    try {
      const r = await setupApi.runDue();
      setResult(r);
      toast.success(r.total ? `${r.total} auto-send task(s) processed` : "No auto-send email is due");
      rows.reload();
    } catch (e) {
      toast.error("Not sent", msg(e));
    }
  }

  const m = meta.data;
  return (
    <div className="space-y-4" data-testid={target ? `dir-todos-${target}` : "todo-list"}>
      <Card title={title ?? "To do list"} action={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setGenerating("letters")}>Generate all letters ({letters})</Button>
          <Button size="sm" onClick={() => setGenerating("emails")}>Generate all emails ({emails})</Button>
          {!target && <Button size="sm" onClick={runDue}>Run due auto-sends</Button>}
          <Button size="sm" variant="primary" onClick={() => setEditing("new")}>Add to-do</Button>
        </div>
      }>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="todo-filters">
          <div className="min-w-0"><Field label="Date range">
            <select className="input" name="range" value={f.range ?? "all"} onChange={set("range")}>
              {RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field></div>
          {f.range === "custom" && (<>
            <div className="min-w-0"><Field label="Start date"><input className="input" type="date" value={f.start ?? ""} onChange={set("start")} /></Field></div>
            <div className="min-w-0"><Field label="End date"><input className="input" type="date" value={f.end ?? ""} onChange={set("end")} /></Field></div>
          </>)}
          <div className="min-w-0"><Field label="Assigned to">
            <select className="input" name="assignee" value={f.assignee ?? ""} onChange={set("assignee")}>
              <option value="">— All —</option>
              {m?.users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
            </select>
          </Field></div>
          <div className="min-w-0"><Field label="Origin">
            <select className="input" name="origin" value={f.origin ?? ""} onChange={set("origin")}>
              <option value="">— All —</option>
              {m?.origins.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field></div>
          <div className="min-w-0"><Field label="Task type">
            <select className="input" name="task_type" value={f.task_type ?? ""} onChange={set("task_type")}>
              <option value="">— All —</option>
              {m?.task_types.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field></div>
          <div className="min-w-0"><Field label="Status">
            <select className="input" name="status" value={f.status ?? "open"} onChange={set("status")}>
              <option value="open">Open</option><option value="done">Completed</option><option value="all">All</option>
            </select>
          </Field></div>
          <div className="min-w-0"><Field label="Search">
            <input className="input" name="search" value={f.search ?? ""} onChange={set("search")} placeholder="Task title…" />
          </Field></div>
          <div className="flex min-w-0 items-end gap-4 pb-2 text-sm">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={!!f.hide_overdue} onChange={set("hide_overdue")} /> Hide overdue</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={!!f.include_dismissed} onChange={set("include_dismissed")} /> Show dismissed</label>
          </div>
        </div>
      </Card>

      {result && (
        <div className="card p-4 text-sm" data-testid="send-result">
          {result.generated !== undefined
            ? <>Generated {result.generated} letter(s){result.pages ? ` · ${result.pages} page(s)` : ""}.{" "}
              {result.send_id && <button className="btn btn-ghost btn-sm" onClick={() => http.openInTab(`/mktg/sends/${result.send_id}/letters.pdf`)}>Open PDF</button>}</>
            : <>Emails: {result.total} · held in outbox {result.held ?? 0} · sent {result.sent ?? 0} · skipped {typeof result.skipped === "number" ? result.skipped : 0}
              {" "}<span style={{ color: "var(--fg-subtle)" }}>(delivery is off unless SMTP is configured — messages wait in the outbox)</span></>}
          <button className="btn btn-ghost btn-sm ml-2" onClick={() => setResult(null)}>Dismiss</button>
        </div>
      )}

      <Card padded={false}>
        {rows.loading ? <Loading /> : rows.error ? <div className="p-4"><ErrorNote message={rows.error} /></div> : (
          <div className="overflow-x-auto">
            <DataTable columns={[
              { key: "d", label: "Dismiss?" }, { key: "t", label: "Task" },
              { key: "c", label: target === "mortgage" ? "Loan officer / company" : target === "broker" ? "Agent name" : "Contact" },
              { key: "o", label: "Origin" }, { key: "due", label: "Due date" }, { key: "s", label: "Email / letter" }, { key: "a", label: "Actions", align: "right" },
            ]} empty="No tasks listed.">
              {list.map((t) => (
                <tr key={t.id} data-testid="todo-row" style={t.dismissed || t.status === "done" ? { opacity: 0.65 } : undefined}>
                  <td><input type="checkbox" aria-label={`Dismiss ${t.title}`} checked={t.dismissed}
                    onChange={() => act(setupApi.dismiss(t.id, !t.dismissed), t.dismissed ? "Restored" : "Dismissed")} /></td>
                  <td className="min-w-0">
                    <div className="font-medium">{t.title}</div>
                    <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {m?.task_types.find((x) => x.value === t.task_type)?.label ?? t.task_type}
                      {t.assignees.length ? ` · ${t.assignees.map((a) => a.full_name).join(", ")}` : ""}
                    </div>
                  </td>
                  <td className="text-sm">{t.target_name ?? t.recipient_email ?? "—"}</td>
                  <td><Badge tone="neutral">{t.origin_label}</Badge></td>
                  <td className="text-sm" style={{ color: t.overdue ? "var(--danger)" : undefined }}>{t.due_date ? day(t.due_date) : "—"}{t.overdue ? " · overdue" : ""}</td>
                  <td className="text-sm">
                    {t.template_name ? <div className="truncate" style={{ maxWidth: 180 }}>{t.template_name}</div> : "—"}
                    {t.auto_send && <Badge tone="brand">Auto send</Badge>}{" "}
                    {t.send_status && <Badge tone={sendTone(t.send_status)}>{t.send_status}</Badge>}
                  </td>
                  <td className="num whitespace-nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(t)}>Edit</button>
                    {t.template_id && t.template_kind === "email" && !t.sent_at && t.status === "open" && (
                      <button className="btn btn-ghost btn-sm" onClick={() => act(setupApi.sendNow(t.id), "Email sent to the outbox")}>Send now</button>
                    )}
                    <button className="btn btn-ghost btn-sm" onClick={() => act(setupApi.complete(t.id), t.status === "done" ? "Reopened" : "Completed")}>
                      {t.status === "done" ? "Reopen" : "Complete"}
                    </button>
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>

      {editing && m && (
        <TodoDialog meta={m} todo={editing === "new" ? null : editing} target={target} onClose={() => setEditing(null)}
          onDone={() => { setEditing(null); rows.reload(); }} />
      )}
      {generating && m && (
        <GenerateDialog kind={generating} meta={m} count={generating === "letters" ? letters : emails}
          ids={list.filter((t) => (generating === "letters" ? t.task_type === "letter" : t.task_type === "email" || t.task_type === "email_auto")).map((t) => t.id)}
          onClose={() => setGenerating(null)}
          onDone={(r) => { setGenerating(null); setResult(r); rows.reload(); }} />
      )}
    </div>
  );
}

function GenerateDialog({ kind, meta, count, ids, onClose, onDone }: {
  kind: "letters" | "emails"; meta: TodoMeta; count: number; ids: string[]; onClose: () => void; onDone: (r: SendResult) => void;
}) {
  const toast = useToast();
  const [tpl, setTpl] = useState("");
  const [complete, setComplete] = useState(true);
  const tpls = meta.templates.filter((t) => kind === "letters" || t.kind === "email");
  async function go() {
    try {
      onDone(await setupApi.generate({ kind, todo_ids: ids, template_id: tpl || null, complete }));
      toast.success(kind === "letters" ? "Letters generated" : "Emails generated");
    } catch (e) {
      toast.error("Nothing generated", msg(e));
      throw e;
    }
  }
  return (
    <Modal open title={kind === "letters" ? "Generate all letters" : "Generate all emails"} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm">{count} {kind === "letters" ? "letter" : "email"} task(s) in the current list.</p>
        <Field label="Template" hint="Leave as 'each task's own template' to use the template set on every task.">
          <select className="input" value={tpl} onChange={(e) => setTpl(e.target.value)} name="gen_template">
            <option value="">Each task&apos;s own template</option>
            {tpls.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.kind})</option>)}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={complete} onChange={(e) => setComplete(e.target.checked)} /> Mark the tasks complete</label>
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button variant="primary" onClick={go} disabled={!count} loadingText="Generating…">Generate</Button>
        </div>
      </div>
    </Modal>
  );
}

function TodoDialog({ meta, todo, target, onClose, onDone }: {
  meta: TodoMeta; todo: SpTodo | null; target?: Target; onClose: () => void; onDone: () => void;
}) {
  const toast = useToast();
  const defaultType = target === "broker" ? "realtor" : target === "mortgage" ? "loan_officer" : "";
  const [f, setF] = useState({
    title: todo?.title ?? "", due_date: todo?.due_date ?? "", origin: todo?.origin ?? "manual",
    task_type: todo?.task_type ?? "other", target_type: todo?.target_type ?? defaultType, target_id: todo?.target_id ?? "",
    template_id: todo?.template_id ?? "", recipient_email: todo?.recipient_email ?? "", assignee: todo?.assignees[0]?.id ?? "",
  });
  const [search, setSearch] = useState("");
  const kind = f.target_type === "realtor" ? "broker" : f.target_type === "loan_officer" || f.target_type === "mortgage_company" ? "mortgage" : f.target_type === "lead" ? "lead" : null;
  const contacts = useAsync(() => (kind ? setupApi.contacts(kind, search || undefined) : Promise.resolve([] as DirContact[])), [kind, search]);
  const [error, setError] = useState<string | null>(null);
  const auto = f.task_type === "email_auto";
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const targetOpts = meta.target_types.filter((t) => ["lead", "realtor", "mortgage_company", "loan_officer"].includes(t.value));

  async function save() {
    setError(null);
    const ext = {
      origin: f.origin, task_type: f.task_type, target_type: f.target_type && f.target_id ? f.target_type : null,
      target_id: f.target_type && f.target_id ? f.target_id : null, template_id: f.template_id || null,
      recipient_email: f.recipient_email.trim() || null, auto_send: auto,
    };
    try {
      if (todo) await setupApi.saveTodoExt(todo.id, ext);
      else {
        const body: TodoCreate = { ...ext, title: f.title, due_date: f.due_date || null, assignee_ids: f.assignee ? [f.assignee] : [] };
        await setupApi.createTodo(body);
      }
      toast.success(todo ? "To-do updated" : "To-do added");
      onDone();
    } catch (e) {
      setError(msg(e) ?? "Could not save");
      throw e;
    }
  }

  return (
    <Modal open title={todo ? `Edit — ${todo.title}` : "Add a to-do"} onClose={onClose}>
      <div className="space-y-3" data-testid="todo-dialog">
        {!todo && (<>
          <Field label="Task"><input className="input" name="title" value={f.title} onChange={set("title")} maxLength={300} required /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0"><Field label="Due date"><input className="input" type="date" name="due_date" value={f.due_date} onChange={set("due_date")} /></Field></div>
            <div className="min-w-0"><Field label="Assigned to">
              <select className="input" name="assignee" value={f.assignee} onChange={set("assignee")}>
                <option value="">Nobody</option>
                {meta.users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
              </select>
            </Field></div>
          </div>
        </>)}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0"><Field label="Origin">
            <select className="input" name="origin" value={f.origin} onChange={set("origin")}>
              {meta.origins.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field></div>
          <div className="min-w-0"><Field label="Task type">
            <select className="input" name="task_type" value={f.task_type} onChange={set("task_type")}>
              {meta.task_types.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0"><Field label="Contact type">
            <select className="input" name="target_type" value={f.target_type} onChange={(e) => setF({ ...f, target_type: e.target.value, target_id: "" })}>
              <option value="">None</option>
              {targetOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field></div>
          <div className="min-w-0"><Field label="Find contact">
            <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name…" disabled={!kind} />
          </Field></div>
        </div>
        {kind && (
          <Field label="Contact">
            <select className="input" name="target_id" value={f.target_id} onChange={set("target_id")}>
              <option value="">Choose…</option>
              {(contacts.data ?? []).filter((c) => c.target_type === f.target_type).map((c) => (
                <option key={c.id} value={c.id}>{c.name}{c.company ? ` (${c.company})` : ""}{c.email ? ` — ${c.email}` : ""}</option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0"><Field label="Email / letter template">
            <select className="input" name="template_id" value={f.template_id} onChange={set("template_id")}>
              <option value="">None</option>
              {meta.templates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.kind})</option>)}
            </select>
          </Field></div>
          <div className="min-w-0"><Field label="Recipient email (optional)" hint="Overrides the contact's email.">
            <input className="input" type="email" name="recipient_email" value={f.recipient_email} onChange={set("recipient_email")} />
          </Field></div>
        </div>
        {auto && (
          <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
            Email (auto send): sent through the marketing outbox on the due date. Needs an email template, a recipient and a due date.
          </p>
        )}
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-1">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button variant="primary" onClick={save} loadingText="Saving…">{todo ? "Save" : "Add to-do"}</Button>
        </div>
      </div>
    </Modal>
  );
}
