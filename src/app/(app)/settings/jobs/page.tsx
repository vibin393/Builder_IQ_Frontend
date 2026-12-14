"use client";

/**
 * Company "Jobs" settings (JOB-08): job types, contract type default, numbering,
 * default cost setting, the client invitation email (+ "Email me a sample"), and
 * "Update existing jobs" to push the defaults onto live jobs.
 */

import Link from "next/link";
import { useEffect, useState } from "react";

import { useUser } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { JobTypesDialog } from "@/components/job/JobTypesDialog";
import { useToast } from "@/components/Toast";
import { Badge, Card, CheckboxField, ErrorNote, Field, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { jobTypesApi } from "@/lib/pkg/found_jobs";
import { jobsPkgApi } from "@/lib/pkg/pkg_jobs";
import type { CompanyJobSettings } from "@/types/pkg/pkg_jobs";

export default function JobsSettingsPage() {
  const user = useUser();
  const admin = user?.role === "owner" || user?.role === "admin";
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const settings = useAsync(() => jobsPkgApi.jobSettings(), []);
  const types = useAsync(() => jobTypesApi.list(true), []);
  const [form, setForm] = useState<CompanyJobSettings | null>(null);
  const [markup, setMarkup] = useState("");
  const [typesOpen, setTypesOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sample, setSample] = useState<{ subject: string; body: string; sent_to: string } | null>(null);

  useEffect(() => {
    if (settings.data) {
      setForm(settings.data);
      setMarkup(settings.data.default_markup_pct === null ? "" : String(Number(settings.data.default_markup_pct)));
    }
  }, [settings.data]);

  if (settings.loading || (!form && !settings.error)) return <Loading label="Loading job settings" />;
  if (settings.error) return <ErrorNote message={settings.error} />;
  const f = form!;
  const set = <K extends keyof CompanyJobSettings>(k: K, v: CompanyJobSettings[K]) => setForm((cur) => (cur ? { ...cur, [k]: v } : cur));

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await jobsPkgApi.saveJobSettings({
        default_contract_type: f.default_contract_type,
        default_markup_pct: markup.trim() === "" ? undefined : Number(markup),
        clear_default_markup: markup.trim() === "",
        continuous_numbering: f.continuous_numbering,
        job_number_prefix: f.job_number_prefix,
        default_cost_setting: f.default_cost_setting,
        client_invite_subject: f.client_invite_subject ?? "",
        client_invite_body: f.client_invite_body ?? "",
      });
      toast.success("Job settings saved");
      settings.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Jobs settings"
        subtitle="Defaults for new jobs, job numbering and the invitation your clients receive."
        action={
          <Link href="/settings/company" className="btn btn-ghost">
            Company information
          </Link>
        }
      />
      <form onSubmit={save} className="grid items-start gap-5 lg:grid-cols-2">
        <Card
          title="Job types"
          action={
            admin ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => setTypesOpen(true)}>
                Manage
              </Button>
            ) : undefined
          }
        >
          <div className="flex flex-wrap gap-1.5" data-testid="job-type-list">
            {(types.data ?? []).map((t) => (
              <Badge key={t.id} tone={t.is_active ? "brand" : "neutral"}>
                {t.name}
                {t.is_active ? "" : " (inactive)"}
              </Badge>
            ))}
          </div>
        </Card>

        <Card title="Contract type">
          <fieldset disabled={!admin} className="space-y-2 text-sm">
            <label className="flex items-start gap-2">
              <input type="radio" name="default_contract_type" className="mt-1" checked={f.default_contract_type === "fixed_price"} onChange={() => set("default_contract_type", "fixed_price")} />
              <span>
                <strong>Fixed price</strong>
                <span className="block text-xs" style={{ color: "var(--fg-muted)" }}>You will set the contract price for the client.</span>
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input type="radio" name="default_contract_type" className="mt-1" checked={f.default_contract_type === "open_book"} onChange={() => set("default_contract_type", "open_book")} />
              <span>
                <strong>Open book</strong>
                <span className="block text-xs" style={{ color: "var(--fg-muted)" }}>Price = projected costs + markup (cost plus, time and materials).</span>
              </span>
            </label>
            <Field label="Default markup %" hint="Used for open-book pricing on new jobs.">
              <input className="input max-w-[10rem]" name="default_markup_pct" type="number" min={0} step="0.01" value={markup} onChange={(e) => setMarkup(e.target.value)} />
            </Field>
            {admin && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  confirm({
                    title: "Update existing jobs?",
                    body: "Every live job gets the saved default contract type and markup. Jobs you have set by hand are overwritten.",
                    confirmLabel: "Update existing jobs",
                    onConfirm: async () => {
                      await save();
                      const r = await jobsPkgApi.applyDefaults({ contract_type: true, markup: true });
                      toast.success(`Updated ${r.updated} job${r.updated === 1 ? "" : "s"}`);
                    },
                  })
                }
              >
                Update existing jobs
              </Button>
            )}
          </fieldset>
        </Card>

        <Card title="Other settings">
          <fieldset disabled={!admin} className="space-y-4">
            <Field label="Default cost setting" hint="How new estimates, bills and POs start out.">
              <select className="input" name="default_cost_setting" value={f.default_cost_setting} onChange={(e) => set("default_cost_setting", e.target.value as "line_items" | "flat")}>
                <option value="line_items">Line items</option>
                <option value="flat">Flat fee</option>
              </select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Job number prefix">
                <input className="input" name="job_number_prefix" value={f.job_number_prefix} onChange={(e) => set("job_number_prefix", e.target.value.toUpperCase())} maxLength={8} pattern="[A-Za-z0-9]+" required />
              </Field>
              <div className="pt-6">
                <CheckboxField
                  label="Continuous ID / number across all jobs"
                  name="continuous_numbering"
                  checked={f.continuous_numbering}
                  onChange={(e) => set("continuous_numbering", e.target.checked)}
                />
              </div>
            </div>
            <p className="text-xs" style={{ color: "var(--fg-muted)" }} data-testid="next-number">
              {f.continuous_numbering ? "One sequence across every job" : "The sequence restarts each year"} — the next job will be{" "}
              <strong>{settings.data?.next_job_number}</strong>
              {form && settings.data && (form.continuous_numbering !== settings.data.continuous_numbering || form.job_number_prefix !== settings.data.job_number_prefix)
                ? " (before saving)"
                : ""}
              .
            </p>
          </fieldset>
        </Card>

        <Card title="Client invitation email">
          <fieldset disabled={!admin} className="space-y-3">
            <Field label="Subject">
              <input className="input" name="client_invite_subject" value={f.client_invite_subject ?? ""} onChange={(e) => set("client_invite_subject", e.target.value)} maxLength={200} />
            </Field>
            <Field label="Message" hint="Placeholders: {client_name}, {company}, {job_name}">
              <textarea className="input" rows={7} name="client_invite_body" value={f.client_invite_body ?? ""} onChange={(e) => set("client_invite_body", e.target.value)} maxLength={5000} />
            </Field>
            {admin && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={async () => {
                  try {
                    await save();
                    const r = await jobsPkgApi.sampleInvite();
                    setSample(r);
                    toast.success("Sample sent", r.sent_to);
                  } catch (err) {
                    toast.error("Could not send the sample", err instanceof Error ? err.message : undefined);
                  }
                }}
              >
                Email me a sample
              </Button>
            )}
            {sample && (
              <div className="rounded-[var(--radius)] p-3 text-sm" style={{ background: "var(--neutral-soft)" }} data-testid="invite-sample">
                <p className="font-semibold">{sample.subject}</p>
                <p className="mt-1 whitespace-pre-line" style={{ color: "var(--fg-muted)" }}>
                  {sample.body}
                </p>
              </div>
            )}
          </fieldset>
        </Card>

        <div className="lg:col-span-2">
          {error && <ErrorNote message={error} />}
          {admin && (
            <div className="flex justify-end">
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving…" : "Save job settings"}
              </Button>
            </div>
          )}
        </div>
      </form>
      {typesOpen && <JobTypesDialog onClose={() => setTypesOpen(false)} onChanged={() => types.reload()} />}
      {dialog}
    </>
  );
}
