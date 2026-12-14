"use client";

/**
 * Job details + advanced settings (JOB-02, JOB-04, JOB-05, GLB-04).
 *
 * Settings owned by other packages are read and written through THEIR endpoints, so
 * there is one source of truth for each:
 *   - work days ............................ /jobs/{id}/schedule-info, /schedule-settings (pkg_schedule)
 *   - geofencing, Time Clock labour in budget /time-clock/jobs/{id}/settings (pkg_field)
 *   - default tax rate ..................... /finance/jobs/{id}/finance-settings (pkg_finance)
 * A section whose package is unavailable simply shows as not available.
 */

import { useEffect, useMemo, useState } from "react";

import { useUser } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, CheckboxField, ErrorNote, Field, Loading, Modal } from "@/components/ui";
import { api, http } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { SCHEDULE_COLORS, colorHex, jobsPkgApi } from "@/lib/pkg/pkg_jobs";
import { canSeeFinancials } from "@/lib/roles";
import type { JobDetails, StaffUser, TemplatePart } from "@/types/pkg/pkg_jobs";

import type { JobTabProps } from "./types";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

type Form = {
  contract_type: "fixed_price" | "open_book";
  prefix: string;
  external_ref: string;
  job_group: string;
  funded_by_loan: boolean;
  square_feet: string;
  lot_info: string;
  permit_number: string;
  notes_internal: string;
  notes_subs: string;
  schedule_color: string;
  projected_start: string;
  actual_start: string;
  projected_completion: string;
  update_actual_from_schedule: boolean;
  allow_allowances: boolean;
  markup_mode: "markup" | "margin";
  markup_pct: string;
  projection_reference: "system" | "budget" | "estimate";
  po_limit_each: string;
  po_limit_total: string;
  is_template: boolean;
  template_description: string;
  project_manager_ids: string[];
  bill_approver_ids: string[];
};

function toForm(d: JobDetails): Form {
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return {
    contract_type: d.contract_type,
    prefix: s(d.prefix),
    external_ref: s(d.external_ref),
    job_group: s(d.job_group),
    funded_by_loan: d.funded_by_loan,
    square_feet: s(d.square_feet),
    lot_info: s(d.lot_info),
    permit_number: s(d.permit_number),
    notes_internal: s(d.notes_internal),
    notes_subs: s(d.notes_subs),
    schedule_color: s(d.schedule_color),
    projected_start: s(d.projected_start),
    actual_start: s(d.actual_start),
    projected_completion: s(d.projected_completion),
    update_actual_from_schedule: d.update_actual_from_schedule,
    allow_allowances: d.allow_allowances,
    markup_mode: d.markup_mode,
    markup_pct: d.markup_pct === null ? "" : String(Number(d.markup_pct)),
    projection_reference: d.projection_reference,
    po_limit_each: d.po_limit_each === null ? "" : String(Number(d.po_limit_each)),
    po_limit_total: d.po_limit_total === null ? "" : String(Number(d.po_limit_total)),
    is_template: d.is_template,
    template_description: s(d.template_description),
    project_manager_ids: d.project_managers.map((p) => p.id),
    bill_approver_ids: d.bill_approvers.map((p) => p.id),
  };
}

export default function SettingsTab({ job, reload }: JobTabProps) {
  const user = useUser();
  const fin = canSeeFinancials(user?.role);
  const admin = user?.role === "owner" || user?.role === "admin";
  const toast = useToast();
  const details = useAsync(() => jobsPkgApi.details(job.id), [job.id]);
  const staff = useAsync(() => jobsPkgApi.staff().catch(() => [] as StaffUser[]), []);
  // Other packages' settings - each optional.
  const sched = useAsync(
    () => http.get<{ work_days: number[] }>(`/jobs/${job.id}/schedule-info`).catch(() => null),
    [job.id],
  );
  const tc = useAsync(
    () =>
      http
        .get<{ geofence_enabled: boolean; geofence_override: boolean | null; include_labor_in_budget: boolean; include_labor_override?: boolean | null }>(
          `/time-clock/jobs/${job.id}/settings`,
        )
        .catch(() => null),
    [job.id],
  );
  const tax = useAsync(
    () =>
      fin
        ? Promise.all([
            http.get<{ default_tax_group_id: string | null }>(`/finance/jobs/${job.id}/finance-settings`),
            http.get<{ id: string; name: string; rate_percent: number; is_active: boolean }[]>("/finance/tax-groups"),
          ]).catch(() => null)
        : Promise.resolve(null),
    [job.id, fin],
  );

  const [form, setForm] = useState<Form | null>(null);
  const [workDays, setWorkDays] = useState<number[] | null>(null);
  const [geofence, setGeofence] = useState<boolean | null>(null);
  const [labor, setLabor] = useState<boolean | null>(null);
  const [taxGroup, setTaxGroup] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (details.data) setForm(toForm(details.data));
  }, [details.data]);
  useEffect(() => {
    if (sched.data) setWorkDays(sched.data.work_days);
  }, [sched.data]);
  useEffect(() => {
    if (tc.data) {
      setGeofence(tc.data.geofence_enabled);
      setLabor(tc.data.include_labor_in_budget);
    }
  }, [tc.data]);
  useEffect(() => {
    if (tax.data) setTaxGroup(tax.data[0].default_tax_group_id ?? "");
  }, [tax.data]);

  const staffList = staff.data ?? [];
  const pmNames = useMemo(() => new Map(staffList.map((u) => [u.id, u.full_name])), [staffList]);

  if (details.loading || !form) return details.error ? <ErrorNote message={details.error} /> : <Loading label="Loading job details" />;
  const d = details.data!;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const txt = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    set(k, e.target.value as never);
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        prefix: form.prefix || null,
        external_ref: form.external_ref || null,
        job_group: form.job_group || null,
        funded_by_loan: form.funded_by_loan,
        square_feet: num(form.square_feet),
        lot_info: form.lot_info || null,
        notes_internal: form.notes_internal || null,
        notes_subs: form.notes_subs || null,
        schedule_color: form.schedule_color || null,
        projected_start: form.projected_start || null,
        actual_start: form.actual_start || null,
        update_actual_from_schedule: form.update_actual_from_schedule,
        is_template: form.is_template,
        template_description: form.template_description || null,
        project_manager_ids: form.project_manager_ids,
      };
      if (form.projected_completion) body.projected_completion = form.projected_completion;
      if (fin) {
        Object.assign(body, {
          contract_type: form.contract_type,
          allow_allowances: form.allow_allowances,
          markup_mode: form.markup_mode,
          markup_pct: num(form.markup_pct),
          projection_reference: form.projection_reference,
          po_limit_each: num(form.po_limit_each),
          po_limit_total: num(form.po_limit_total),
          bill_approver_ids: form.bill_approver_ids,
        });
      }
      if (!admin) delete body.is_template;
      await jobsPkgApi.saveDetails(job.id, body);
      if (form.permit_number !== (d.permit_number ?? "")) {
        await api.updateJob(job.id, { permit_number: form.permit_number || null });
      }
      // Other packages' settings, through their own endpoints.
      if (workDays && sched.data && workDays.join() !== sched.data.work_days.join()) {
        await http.patch(`/jobs/${job.id}/schedule-settings`, { work_days: workDays });
      }
      if (admin && tc.data && (geofence !== tc.data.geofence_enabled || labor !== tc.data.include_labor_in_budget)) {
        await http.put(`/time-clock/jobs/${job.id}/settings`, { geofence_enabled: geofence, include_labor_in_budget: labor });
      }
      if (fin && tax.data && taxGroup && taxGroup !== (tax.data[0].default_tax_group_id ?? "")) {
        await http.put(`/finance/jobs/${job.id}/finance-settings`, { default_tax_group_id: taxGroup });
      }
      toast.success("Job details saved");
      details.reload();
      sched.reload();
      tc.reload();
      tax.reload();
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the job details");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-5" data-testid="job-details-form">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <Card title="Job information">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Prefix" hint="Shown in front of record numbers for this job.">
                <input className="input" name="prefix" value={form.prefix} onChange={txt("prefix")} maxLength={16} />
              </Field>
              <Field label="External reference" hint="Your accounting or CRM id for this job.">
                <input className="input" name="external_ref" value={form.external_ref} onChange={txt("external_ref")} maxLength={64} />
              </Field>
            </div>
            <fieldset className="mt-4" disabled={!fin}>
              <legend className="mb-1.5 text-sm font-medium">Contract type</legend>
              <label className="flex items-start gap-2 text-sm">
                <input type="radio" name="contract_type" className="mt-1" checked={form.contract_type === "fixed_price"} onChange={() => set("contract_type", "fixed_price")} />
                <span>
                  <strong>Fixed price</strong>
                  <span className="block text-xs" style={{ color: "var(--fg-muted)" }}>You will set the contract price for the client.</span>
                </span>
              </label>
              <label className="mt-2 flex items-start gap-2 text-sm">
                <input type="radio" name="contract_type" className="mt-1" checked={form.contract_type === "open_book"} onChange={() => set("contract_type", "open_book")} />
                <span>
                  <strong>Open book</strong>
                  <span className="block text-xs" style={{ color: "var(--fg-muted)" }}>
                    Price = costs + markup. &ldquo;Cost plus&rdquo; and &ldquo;time and materials&rdquo; contracts are open book.
                  </span>
                </span>
              </label>
            </fieldset>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Field label="Square feet">
                <input className="input" name="square_feet" type="number" min={0} value={form.square_feet} onChange={txt("square_feet")} />
              </Field>
              <Field label="Permit number">
                <input className="input" name="permit_number" value={form.permit_number} onChange={txt("permit_number")} maxLength={64} />
              </Field>
              <Field label="Job group">
                <input className="input" name="job_group" value={form.job_group} onChange={txt("job_group")} maxLength={120} placeholder="e.g. 2026 remodels" />
              </Field>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Lot info">
                <input className="input" name="lot_info" value={form.lot_info} onChange={txt("lot_info")} maxLength={500} placeholder="Lot 12, Tract 5521, APN …" />
              </Field>
              <div className="pt-6">
                <CheckboxField label="Funded by construction loan" name="funded_by_loan" checked={form.funded_by_loan} onChange={(e) => set("funded_by_loan", e.target.checked)} />
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Notes for internal users">
                <textarea className="input" rows={3} name="notes_internal" value={form.notes_internal} onChange={txt("notes_internal")} />
              </Field>
              <Field label="Notes for subs/vendors">
                <textarea className="input" rows={3} name="notes_subs" value={form.notes_subs} onChange={txt("notes_subs")} />
              </Field>
            </div>
          </Card>

          <Card title="Advanced settings">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-sm font-medium">Time Clock</p>
                  {tc.data ? (
                    <>
                      <CheckboxField label="Enable geofencing on Time Clock shifts" name="geofence" checked={!!geofence} disabled={!admin} onChange={(e) => setGeofence(e.target.checked)} />
                      <CheckboxField label="Include Time Clock labor in the Job Costing Budget" name="labor_in_budget" checked={!!labor} disabled={!admin} onChange={(e) => setLabor(e.target.checked)} />
                    </>
                  ) : (
                    <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>Time Clock settings are not available.</p>
                  )}
                </div>
                {fin && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Selections</p>
                    <CheckboxField label="Allow creation of allowances" name="allow_allowances" checked={form.allow_allowances} onChange={(e) => set("allow_allowances", e.target.checked)} />
                  </div>
                )}
              </div>
              {fin && (
                <>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Margin and markup">
                      <select className="input" name="markup_mode" value={form.markup_mode} onChange={txt("markup_mode")}>
                        <option value="markup">Markup %</option>
                        <option value="margin">Margin %</option>
                      </select>
                    </Field>
                    <Field label={form.markup_mode === "margin" ? "Default margin %" : "Default markup %"} hint={form.contract_type === "open_book" ? "Open book price = cost + this." : undefined}>
                      <input className="input" name="markup_pct" type="number" min={0} step="0.01" value={form.markup_pct} onChange={txt("markup_pct")} />
                    </Field>
                    <Field label="Default tax rate">
                      {tax.data ? (
                        <select className="input" name="tax_group" value={taxGroup} onChange={(e) => setTaxGroup(e.target.value)}>
                          <option value="">No tax</option>
                          {tax.data[1].filter((g) => g.is_active).map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name} ({Number(g.rate_percent)}%)
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input className="input" disabled value="Not available" />
                      )}
                    </Field>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Projection reference">
                      <select className="input" name="projection_reference" value={form.projection_reference} onChange={txt("projection_reference")}>
                        <option value="system">System projection</option>
                        <option value="budget">Revised budget</option>
                        <option value="estimate">Estimate</option>
                      </select>
                    </Field>
                    <Field label="Individual purchase order limit" hint="Blank = no limit.">
                      <input className="input" name="po_limit_each" type="number" min={0} step="0.01" value={form.po_limit_each} onChange={txt("po_limit_each")} />
                    </Field>
                    <Field label="Total job purchase order limit" hint="Blank = no limit.">
                      <input className="input" name="po_limit_total" type="number" min={0} step="0.01" value={form.po_limit_total} onChange={txt("po_limit_total")} />
                    </Field>
                  </div>
                  <PeoplePicker
                    label="Additional default bill approvers"
                    staff={staffList}
                    value={form.bill_approver_ids}
                    onChange={(v) => set("bill_approver_ids", v)}
                  />
                </>
              )}
              <div className="pt-2" style={{ borderTop: "1px solid var(--border)" }}>
                <p className="mb-2 mt-2 text-sm font-medium">Template options</p>
                <CheckboxField
                  label="Make this job a working template"
                  name="is_template"
                  checked={form.is_template}
                  disabled={!admin}
                  onChange={(e) => set("is_template", e.target.checked)}
                />
                {form.is_template && (
                  <Field label="Template description">
                    <input className="input" name="template_description" value={form.template_description} onChange={txt("template_description")} maxLength={500} />
                  </Field>
                )}
                <div className="mt-3">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setImportOpen(true)}>
                    Import from template…
                  </Button>
                  {d.created_from_template && (
                    <span className="ml-2 text-xs" style={{ color: "var(--fg-subtle)" }}>
                      Created from a template
                    </span>
                  )}
                </div>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Schedule">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2">
              <Field label="Projected start">
                <input type="date" className="input" name="projected_start" value={form.projected_start} onChange={txt("projected_start")} />
              </Field>
              <Field label="Actual start">
                <input type="date" className="input" name="actual_start" value={form.actual_start} onChange={txt("actual_start")} />
              </Field>
              <Field label="Projected completion">
                <input type="date" className="input" name="projected_completion" value={form.projected_completion} onChange={txt("projected_completion")} />
              </Field>
              <Field label="Actual completion">
                <input type="date" className="input" value={d.actual_completion ?? ""} disabled />
              </Field>
            </div>
            <div className="mt-3">
              <CheckboxField
                label="Update actual dates based on Schedule"
                name="update_actual_from_schedule"
                checked={form.update_actual_from_schedule}
                onChange={(e) => set("update_actual_from_schedule", e.target.checked)}
              />
            </div>
            <div className="mt-3">
              <Field label="Schedule color">
                <div className="flex items-center gap-2">
                  <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: colorHex(form.schedule_color) ?? "var(--border)" }} />
                  <select className="input" name="schedule_color" value={form.schedule_color} onChange={txt("schedule_color")}>
                    <option value="">None</option>
                    {SCHEDULE_COLORS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </Field>
            </div>
            <div className="mt-3">
              <p className="mb-1.5 text-sm font-medium">Work days</p>
              {workDays ? (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Work days">
                  {DAYS.map((name, i) => {
                    const on = workDays.includes(i);
                    return (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={on}
                        className="chip"
                        style={on ? { background: "var(--brand-soft)", color: "var(--brand-fg)" } : undefined}
                        onClick={() =>
                          setWorkDays((w) => {
                            const cur = w ?? [];
                            const next = on ? cur.filter((x) => x !== i) : [...cur, i].sort();
                            return next.length ? next : cur;
                          })
                        }
                      >
                        {name.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>Work days are managed on the schedule.</p>
              )}
            </div>
          </Card>

          <Card title="Additional information">
            <PeoplePicker
              label="Project managers"
              staff={staffList}
              value={form.project_manager_ids}
              onChange={(v) => set("project_manager_ids", v)}
            />
            {form.project_manager_ids.length > 0 && (
              <p className="mt-2 text-xs" style={{ color: "var(--fg-muted)" }}>
                {form.project_manager_ids.map((id) => pmNames.get(id) ?? "Someone").join(", ")}
              </p>
            )}
          </Card>
        </div>
      </div>

      {error && <ErrorNote message={error} />}
      <div className="sticky bottom-0 flex justify-end gap-2 py-3" style={{ background: "var(--bg)" }}>
        <Button type="button" variant="ghost" onClick={() => {
            if (details.data) setForm(toForm(details.data));
          }}>
          Reset
        </Button>
        <Button type="submit" variant="primary" disabled={saving} loadingText="Saving…">
          {saving ? "Saving…" : "Save job details"}
        </Button>
      </div>

      {importOpen && (
        <ImportTemplateDialog
          jobId={job.id}
          canBudget={fin}
          onClose={() => setImportOpen(false)}
          onDone={() => {
            setImportOpen(false);
            details.reload();
            reload();
          }}
        />
      )}
    </form>
  );
}

export function PeoplePicker({
  label,
  staff,
  value,
  onChange,
}: {
  label: string;
  staff: StaffUser[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const [q, setQ] = useState("");
  const shown = staff.filter((u) => !q || u.full_name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium">{label}</p>
      <input className="input mb-2" placeholder="Filter people…" value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Filter ${label}`} />
      <div className="max-h-44 space-y-1 overflow-auto rounded-[var(--radius)] p-2" style={{ border: "1px solid var(--border)" }}>
        {shown.map((u) => (
          <CheckboxField
            key={u.id}
            label={
              <span>
                {u.full_name} <span style={{ color: "var(--fg-subtle)" }}>· {u.role}</span>
              </span>
            }
            aria-label={`${label}: ${u.full_name}`}
            checked={value.includes(u.id)}
            onChange={(e) => onChange(e.target.checked ? [...value, u.id] : value.filter((x) => x !== u.id))}
          />
        ))}
        {shown.length === 0 && <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>Nobody matches.</p>}
      </div>
    </div>
  );
}

const PARTS: { key: TemplatePart; label: string }[] = [
  { key: "schedule", label: "Schedule items (with dependencies)" },
  { key: "selections", label: "Selections" },
  { key: "budget", label: "Budget lines" },
  { key: "tasks", label: "Tasks" },
  { key: "folders", label: "Photo & document folders" },
];

export function ImportTemplateDialog({
  jobId,
  canBudget,
  onClose,
  onDone,
}: {
  jobId: string;
  canBudget: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const list = useAsync(() => jobsPkgApi.templates(), []);
  const [key, setKey] = useState("");
  const [start, setStart] = useState("");
  const [parts, setParts] = useState<TemplatePart[]>(PARTS.map((p) => p.key).filter((k) => canBudget || k !== "budget"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const all = list.data ? [...list.data.mine.filter((t) => t.job_id !== jobId), ...list.data.recommended] : [];

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const r = await jobsPkgApi.importTemplate(jobId, { key, start_date: start || undefined, parts });
      toast.success(
        "Template imported",
        `${r.schedule_items} schedule items, ${r.selections} selections, ${r.budget_lines} budget lines, ${r.tasks} tasks, ${r.folders} folders`,
      );
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import the template");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="Import from template" onClose={onClose}>
      {list.loading ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          <Field label="Template">
            <select className="input" aria-label="Template" value={key} onChange={(e) => setKey(e.target.value)}>
              <option value="">Choose…</option>
              {all.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.kind === "recommended" ? "Recommended: " : ""}
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Start the schedule on" hint="Defaults to the job's start date, else today.">
            <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <div className="space-y-1">
            {PARTS.filter((p) => canBudget || p.key !== "budget").map((p) => (
              <CheckboxField
                key={p.key}
                label={p.label}
                checked={parts.includes(p.key)}
                onChange={(e) => setParts((cur) => (e.target.checked ? [...cur, p.key] : cur.filter((x) => x !== p.key)))}
              />
            ))}
          </div>
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" variant="primary" disabled={!key || !parts.length || busy} onClick={go}>
              {busy ? "Importing…" : "Import"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
