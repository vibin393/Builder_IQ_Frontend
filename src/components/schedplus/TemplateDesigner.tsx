"use client";

/**
 * Schedule templates with dependencies (Buildtopia #80 Schedule Templates).
 *
 *  - TemplateLibrary: the template list with Name, Created, Modified, Type, Update Type,
 *    Status, task / link / option-lockout counts; Save template from job; Import template
 *    (MS Project XML, PCP .schedule.json, Excel).
 *  - TemplateDesigner: one template's tasks with predecessors (row numbers, MS Project style:
 *    `2`, `3SS+1`, `4FF`, `5SF`), outline level, stage, computed start/finish day and the
 *    critical path; option lockouts (task skipped / added when an option is selected on the
 *    job); export; apply to a job.
 *  - ApplyTemplateDialog: preview (dry run) and apply a template to a job; used here and on
 *    the job's Schedule tab.
 */

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { WideModal } from "@/components/pkg/pkg_schedule/WideModal";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorNote, Field, Loading } from "@/components/ui";
import { http } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { schedplusApi } from "@/lib/pkg/pkg_schedplus";
import type { SpApplyResult, SpFilters, SpTemplateDetail, SpTemplateRow } from "@/types/pkg/pkg_schedplus";

const TYPES = ["production", "spec", "custom", "land", "warranty"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const when = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/* ================================================================== library */
export function TemplateLibrary({
  filters,
  admin,
  onChanged,
}: {
  filters: SpFilters | null;
  admin: boolean;
  /** Called after a template is created/changed so the page's own template cards reload. */
  onChanged?: () => void;
}) {
  const list = useAsync(() => schedplusApi.templates(), []);
  const [open, setOpen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"fromJob" | "import" | null>(null);

  const changed = () => {
    list.reload();
    onChanged?.();
  };

  return (
    <Card
      title="Schedule templates — dependencies, option lockouts, import / export"
      padded={false}
      action={
        admin ? (
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-ghost btn-sm" onClick={() => setDialog("fromJob")}>
              Save template from job
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setDialog("import")}>
              Import template
            </button>
          </div>
        ) : undefined
      }
    >
      {list.loading ? (
        <Loading />
      ) : list.error ? (
        <ErrorNote message={list.error} />
      ) : (
        <div className="overflow-x-auto">
          <table className="data text-sm" data-testid="sp-template-list">
            <thead>
              <tr>
                <th>Name</th>
                <th>Created</th>
                <th>Modified</th>
                <th>Type</th>
                <th>Update type</th>
                <th>Status</th>
                <th className="num">Tasks</th>
                <th className="num">Links</th>
                <th className="num">Option lockouts</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(list.data ?? []).length === 0 && (
                <tr>
                  <td colSpan={10} className="py-6 text-center" style={{ color: "var(--fg-subtle)" }}>
                    No schedule templates yet.
                  </td>
                </tr>
              )}
              {(list.data ?? []).map((t: SpTemplateRow) => (
                <tr key={t.id} data-template={t.code}>
                  <td style={{ minWidth: "16rem" }}>
                    <span className="font-medium">{t.name}</span>
                    <div className="font-mono text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {t.code}
                      {t.imported_from ? ` · imported from ${t.imported_from}` : t.source_job_id ? " · saved from a job" : ""}
                    </div>
                  </td>
                  <td className="text-xs whitespace-nowrap">{when(t.created_at)}</td>
                  <td className="text-xs whitespace-nowrap">{when(t.updated_at)}</td>
                  <td className="text-xs">{cap(t.template_type)}</td>
                  <td className="text-xs">{cap(t.update_type)}</td>
                  <td>
                    <Badge tone={t.is_active ? "success" : "neutral"}>{t.status}</Badge>
                  </td>
                  <td className="num tnum" style={{ minWidth: "4rem" }}>{t.task_count}</td>
                  <td className="num tnum" style={{ minWidth: "4rem" }}>{t.link_count}</td>
                  <td className="num tnum" style={{ minWidth: "4rem" }}>{t.lockout_count}</td>
                  <td className="num w-px whitespace-nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => setOpen(t.id)}>
                      Dependencies &amp; lockouts
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <TemplateDesigner templateId={open} filters={filters} admin={admin} onClose={() => setOpen(null)} onChanged={changed} />}
      {dialog === "fromJob" && (
        <FromJobDialog
          filters={filters}
          onClose={() => setDialog(null)}
          onDone={(id) => {
            setDialog(null);
            changed();
            setOpen(id);
          }}
        />
      )}
      {dialog === "import" && (
        <ImportDialog
          onClose={() => setDialog(null)}
          onDone={(id) => {
            setDialog(null);
            changed();
            setOpen(id);
          }}
        />
      )}
    </Card>
  );
}

/* ================================================================== designer */
type OptionRow = { id: string; code: string; name: string };

export function TemplateDesigner({
  templateId,
  filters,
  admin,
  onClose,
  onChanged,
}: {
  templateId: string;
  filters: SpFilters | null;
  admin: boolean;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const toast = useToast();
  const [tpl, setTpl] = useState<SpTemplateDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [predDraft, setPredDraft] = useState<Record<string, string>>({});
  const [options, setOptions] = useState<OptionRow[]>([]);
  const [lo, setLo] = useState({ option_id: "", task_id: "", mode: "skip" as "skip" | "add" });
  const [applying, setApplying] = useState(false);
  const [desc, setDesc] = useState("");

  useEffect(() => {
    schedplusApi
      .template(templateId)
      .then((t) => {
        setTpl(t);
        setDesc(t.description ?? "");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load"));
    http
      .get<OptionRow[] | { items: OptionRow[] }>("/options")
      .then((r) => setOptions(Array.isArray(r) ? r : r.items))
      .catch(() => setOptions([]));
  }, [templateId]);

  const run = async (fn: () => Promise<SpTemplateDetail>, done?: string) => {
    setError(null);
    try {
      const t = await fn();
      setTpl(t);
      setPredDraft({});
      onChanged?.();
      if (done) toast.success(done);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work");
    }
  };

  const savePred = (taskId: string, current: string) => {
    const v = predDraft[taskId];
    if (v === undefined || v.trim() === current) return;
    void run(() => schedplusApi.setPredText(taskId, v.trim()));
  };

  if (!tpl)
    return (
      <WideModal title="Schedule template" onClose={onClose} maxWidth="76rem">
        {error ? <ErrorNote message={error} /> : <Loading />}
      </WideModal>
    );

  return (
    <WideModal title={`${tpl.code} — ${tpl.name}`} onClose={onClose} maxWidth="76rem">
      <div className="space-y-4" data-testid="sp-designer">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label="Type">
            <select className="input" aria-label="Template type" value={tpl.template_type} disabled={!admin} onChange={(e) => run(() => schedplusApi.patchTemplate(tpl.id, { template_type: e.target.value }), "Type saved")}>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {cap(t)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Update type">
            <select className="input" aria-label="Update type" value={tpl.update_type} disabled={!admin} onChange={(e) => run(() => schedplusApi.patchTemplate(tpl.id, { update_type: e.target.value }), "Update type saved")}>
              <option value="manual">Manual</option>
              <option value="linked">Linked</option>
            </select>
          </Field>
          <Field label="Status">
            <select className="input" aria-label="Template status" value={tpl.is_active ? "1" : "0"} disabled={!admin} onChange={(e) => run(() => schedplusApi.patchTemplate(tpl.id, { is_active: e.target.value === "1" }), "Status saved")}>
              <option value="1">Active</option>
              <option value="0">Inactive</option>
            </select>
          </Field>
          <Field label="Programme" hint="Working days, from the computed network.">
            <div className="input tnum" style={{ background: "var(--neutral-soft)" }} data-testid="sp-span">
              {tpl.span_days} days · {tpl.tasks.filter((t) => t.is_critical).length} critical
            </div>
          </Field>
        </div>
        <Field label="Description">
          <input className="input" value={desc} disabled={!admin} onChange={(e) => setDesc(e.target.value)} onBlur={() => desc !== (tpl.description ?? "") && run(() => schedplusApi.patchTemplate(tpl.id, { description: desc || null }), "Description saved")} />
        </Field>

        <div className="flex flex-wrap items-center gap-2">
          {admin && (
            <Button variant="ghost" size="sm" onClick={() => run(() => schedplusApi.chain(tpl.id), "Linked in order")}>
              Link unlinked tasks in order
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => schedplusApi.exportXml(tpl.id)}>
            Export MS Project XML
          </Button>
          <Button variant="ghost" size="sm" onClick={() => schedplusApi.exportXlsx(tpl.id)}>
            Export Excel
          </Button>
          <Button variant="primary" size="sm" className="ml-auto" onClick={() => setApplying(true)}>
            Apply to a job…
          </Button>
        </div>
        {tpl.network_error && <ErrorNote message={tpl.network_error} />}
        {error && <ErrorNote message={error} />}

        <div className="overflow-x-auto rounded border" style={{ borderColor: "var(--border)" }}>
          <table className="data text-sm" data-testid="sp-tasks">
            <thead>
              <tr>
                <th>#</th>
                <th>Task</th>
                <th className="num">Dur</th>
                <th>Predecessors</th>
                <th className="num">Offset</th>
                <th>Outline</th>
                <th>Stage</th>
                <th className="num">Start day</th>
                <th className="num">Finish day</th>
              </tr>
            </thead>
            <tbody>
              {tpl.tasks.map((t) => (
                <tr key={t.id} data-row={t.row} style={t.is_critical ? { boxShadow: "inset 3px 0 0 0 var(--danger)" } : undefined}>
                  <td className="tnum text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {t.row}
                  </td>
                  <td className="min-w-[12rem]" style={{ paddingLeft: `${0.75 + (t.outline_level - 1) * 1.1}rem`, fontWeight: t.is_summary ? 600 : undefined, color: t.is_critical ? "var(--danger)" : undefined }}>
                    {t.is_milestone ? "◆ " : ""}
                    {t.name}
                  </td>
                  <td className="num tnum">{t.duration_days}d</td>
                  <td className="min-w-[9rem]">
                    <input
                      className="input py-1 font-mono text-xs"
                      aria-label={`Predecessors of row ${t.row}`}
                      placeholder="e.g. 2, 3SS+1"
                      disabled={!admin}
                      value={predDraft[t.id] ?? t.pred_text}
                      onChange={(e) => setPredDraft({ ...predDraft, [t.id]: e.target.value })}
                      onBlur={() => savePred(t.id, t.pred_text)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") savePred(t.id, t.pred_text);
                      }}
                    />
                  </td>
                  <td className="num tnum text-xs" title="Used when the task has no predecessors">
                    {t.preds.length ? <span style={{ color: "var(--fg-subtle)" }}>({t.offset_days})</span> : t.offset_days}
                  </td>
                  <td>
                    <select className="input w-auto py-1 text-xs" aria-label={`Outline level of row ${t.row}`} disabled={!admin} value={t.outline_level} onChange={(e) => run(() => schedplusApi.patchTask(t.id, { outline_level: Number(e.target.value) }))}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="min-w-[8rem]">
                    <select className="input py-1 text-xs" aria-label={`Stage of row ${t.row}`} disabled={!admin} value={t.phase_id ?? ""} onChange={(e) => run(() => schedplusApi.patchTask(t.id, { phase_id: e.target.value || null }))}>
                      <option value="">—</option>
                      {(filters?.phases ?? []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="num tnum text-xs">{t.start_day ?? "—"}</td>
                  <td className="num tnum text-xs">{t.finish_day ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
          Predecessors use row numbers with an optional type and lag in working days: <code>2</code> (finish-to-start), <code>3SS+1</code>, <code>4FF</code>, <code>5SF</code>, <code>6FS-2</code>. A task with no predecessors starts on its offset. Red rows are the critical path. Loops are refused.
        </p>

        <Card title={`Option lockouts (${tpl.lockouts.length})`}>
          <p className="mb-3 text-xs" style={{ color: "var(--fg-muted)" }}>
            <b>Skip</b>: the task is left out when the option is selected on the job. <b>Add</b>: the task is only scheduled when the option is selected. Successors of a left-out task are re-linked to its predecessors.
          </p>
          {tpl.lockouts.length > 0 && (
            <div className="mb-3 overflow-x-auto">
              <table className="data text-sm" data-testid="sp-lockouts">
                <thead>
                  <tr>
                    <th>Option</th>
                    <th>Task</th>
                    <th>When selected</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {tpl.lockouts.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <span className="font-mono text-xs">{l.option_code}</span> {l.option_name}
                      </td>
                      <td>
                        {l.task_row}. {l.task_name}
                      </td>
                      <td>{l.mode === "skip" ? <Badge tone="warn">Skip task</Badge> : <Badge tone="brand">Add task</Badge>}</td>
                      <td className="num">
                        {admin && (
                          <button className="btn btn-ghost btn-sm" onClick={() => run(() => schedplusApi.deleteLockout(l.id), "Lockout removed")}>
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {admin && (
            <div className="grid items-end gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,0.8fr)_auto]">
              <Field label="Option">
                <select className="input" aria-label="Lockout option" value={lo.option_id} onChange={(e) => setLo({ ...lo, option_id: e.target.value })}>
                  <option value="">Choose an option…</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code} — {o.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Task">
                <select className="input" aria-label="Lockout task" value={lo.task_id} onChange={(e) => setLo({ ...lo, task_id: e.target.value })}>
                  <option value="">Choose a task…</option>
                  {tpl.tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.row}. {t.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="When selected">
                <select className="input" aria-label="Lockout mode" value={lo.mode} onChange={(e) => setLo({ ...lo, mode: e.target.value as "skip" | "add" })}>
                  <option value="skip">Skip the task</option>
                  <option value="add">Add the task</option>
                </select>
              </Field>
              <Button
                variant="primary"
                disabled={!lo.option_id || !lo.task_id}
                onClick={() => run(() => schedplusApi.addLockout(tpl.id, lo), "Lockout added")}
              >
                Add lockout
              </Button>
            </div>
          )}
        </Card>
      </div>
      {applying && <ApplyTemplateDialog templateId={tpl.id} filters={filters} onClose={() => setApplying(false)} onDone={() => setApplying(false)} />}
    </WideModal>
  );
}

/* ================================================================== apply */
export function ApplyTemplateDialog({
  templateId,
  jobId,
  filters,
  hasSchedule,
  onClose,
  onDone,
}: {
  templateId?: string;
  jobId?: string;
  filters: SpFilters | null;
  hasSchedule?: boolean;
  onClose: () => void;
  onDone: (r: SpApplyResult) => void;
}) {
  const toast = useToast();
  const [tid, setTid] = useState(templateId ?? "");
  const [jid, setJid] = useState(jobId ?? "");
  const [start, setStart] = useState("");
  const [replace, setReplace] = useState(false);
  const [preview, setPreview] = useState<SpApplyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setPreview(null), [tid, jid, start]);

  const go = async (dry: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const r = await schedplusApi.apply(tid, { job_id: jid, start: start || undefined, replace, dry_run: dry });
      if (dry) setPreview(r);
      else {
        toast.success(`${r.created} schedule items created`, `${r.links} links · finishes ${r.finish ?? "—"}${r.skipped.length ? ` · ${r.skipped.length} left out by options` : ""}`);
        onDone(r);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not apply the template");
    } finally {
      setBusy(false);
    }
  };

  return (
    <WideModal title="Apply a schedule template" onClose={onClose} maxWidth="56rem">
      <div className="space-y-4" data-testid="sp-apply">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Template">
            <select className="input" aria-label="Apply template" value={tid} onChange={(e) => setTid(e.target.value)} disabled={!!templateId}>
              <option value="">Choose…</option>
              {(filters?.templates ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Job">
            <select className="input" aria-label="Apply job" value={jid} onChange={(e) => setJid(e.target.value)} disabled={!!jobId}>
              <option value="">Choose…</option>
              {(filters?.jobs ?? []).map((j) => (
                <option key={j.id} value={j.id}>
                  {j.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Build starts" hint="Blank = the job's start date.">
            <input type="date" className="input" aria-label="Apply start" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          <span>
            Replace the job&apos;s current schedule{hasSchedule ? " (it already has one)" : ""}.{" "}
            <span style={{ color: "var(--fg-muted)" }}>Without this, a job that already has a schedule is refused.</span>
          </span>
        </label>
        <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
          Option lockouts use the options selected on the job. Dependencies are created on the job and the dates are computed by the critical-path engine.
        </p>
        {error && <ErrorNote message={error} />}
        {preview && (
          <div className="space-y-2 text-sm" data-testid="sp-apply-preview">
            <p>
              <b>{preview.tasks.length}</b> items, <b>{preview.links}</b> links, finishing <b>{preview.finish ?? "—"}</b>
              {preview.selected_options.length > 0 && <> · options: {preview.selected_options.map((o) => o.name ?? o.id).join(", ")}</>}
            </p>
            {preview.skipped.length > 0 && (
              <p style={{ color: "var(--warn)" }}>
                Left out: {preview.skipped.map((s) => s.name).join(", ")}
                {preview.bridged ? ` (${preview.bridged} link${preview.bridged === 1 ? "" : "s"} re-joined around them)` : ""}
              </p>
            )}
            {preview.added.length > 0 && <p style={{ color: "var(--brand)" }}>Added by options: {preview.added.map((s) => s.name).join(", ")}</p>}
            <div className="max-h-64 overflow-auto rounded border" style={{ borderColor: "var(--border)" }}>
              <table className="data text-xs">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Start</th>
                    <th>Finish</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.tasks.map((t) => (
                    <tr key={t.template_task_id} style={t.critical ? { color: "var(--danger)", fontWeight: 600 } : undefined}>
                      <td>{t.name}</td>
                      <td>{t.start}</td>
                      <td>{t.finish}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="ghost" disabled={!tid || !jid || busy} onClick={() => go(true)}>
            Preview
          </Button>
          <Button variant="primary" disabled={!tid || !jid || busy} onClick={() => go(false)}>
            {busy ? "Working…" : "Apply"}
          </Button>
        </div>
      </div>
    </WideModal>
  );
}

/* ================================================================== save from job / import */
function FromJobDialog({ filters, onClose, onDone }: { filters: SpFilters | null; onClose: () => void; onDone: (id: string) => void }) {
  const toast = useToast();
  const [jobId, setJobId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <WideModal title="Save template from job" onClose={onClose} maxWidth="36rem">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            const r = await schedplusApi.fromJob({ job_id: jobId, code, name });
            toast.success(`${r.code} saved`, `${r.saved?.tasks ?? 0} tasks, ${r.saved?.links ?? 0} links`);
            onDone(r.id);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not save");
          }
        }}
      >
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          Copies the job&apos;s schedule — items, durations, trades, cost codes, stages, outline and every dependency with its type and lag — into a new template. Offsets are working days from the job&apos;s first start.
        </p>
        <Field label="Job">
          <select className="input" aria-label="Source job" value={jobId} onChange={(e) => setJobId(e.target.value)} required>
            <option value="">Choose…</option>
            {(filters?.jobs ?? []).map((j) => (
              <option key={j.id} value={j.id}>
                {j.label}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Code">
            <input className="input font-mono" aria-label="New template code" value={code} onChange={(e) => setCode(e.target.value)} required maxLength={32} />
          </Field>
          <Field label="Name">
            <input className="input" aria-label="New template name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} />
          </Field>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Save template
          </Button>
        </div>
      </form>
    </WideModal>
  );
}

function ImportDialog({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <WideModal title="Import a schedule template" onClose={onClose} maxWidth="36rem">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!file) return;
          setError(null);
          try {
            const r = await schedplusApi.importFile(file, code || undefined, name || undefined);
            toast.success(`${r.code} imported`, `${r.imported?.tasks ?? 0} tasks, ${r.imported?.links ?? 0} links`);
            onDone(r.id);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not import");
          }
        }}
      >
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          MS Project XML (.xml), a ProjectCriticalPath .schedule.json, or an Excel sheet with the columns of an exported template (Task, Duration, Predecessors, Offset, Outline level, Stage, Cost code, Trade, Milestone; optional &quot;Option lockouts&quot; sheet).
        </p>
        <Field label="File">
          <input type="file" className="input" aria-label="Template file" accept=".xml,.json,.xlsx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} required />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Code" hint="Blank = the file name.">
            <input className="input font-mono" aria-label="Import code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={32} />
          </Field>
          <Field label="Name" hint="Blank = the file name.">
            <input className="input" aria-label="Import name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
          </Field>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={!file}>
            Import
          </Button>
        </div>
      </form>
    </WideModal>
  );
}
