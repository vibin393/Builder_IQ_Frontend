"use client";

/**
 * Job templates (GLB-04): Selected / My templates / Recommended. Start a new job from
 * any of them - its schedule (with dependencies), selections, budget lines, tasks and
 * folders are copied in, dated from the start you pick.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useUser } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, EmptyState, ErrorNote, Field, Loading, Modal, PageHeader, Tabs } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { jobTypesApi } from "@/lib/pkg/found_jobs";
import { US_STATES, jobsPkgApi } from "@/lib/pkg/pkg_jobs";
import type { JobTemplate } from "@/types/pkg/pkg_jobs";

type Tab = "Selected" | "My templates" | "Recommended";

export default function TemplatesPage() {
  const user = useUser();
  const admin = user?.role === "owner" || user?.role === "admin";
  const toast = useToast();
  const lists = useAsync(() => jobsPkgApi.templates(), []);
  const [tab, setTab] = useState<Tab>("Recommended");
  const [using, setUsing] = useState<JobTemplate | null>(null);

  if (lists.loading) return <Loading label="Loading templates" />;
  if (lists.error) return <ErrorNote message={lists.error} />;
  const data = lists.data!;
  const shown = tab === "Selected" ? data.selected : tab === "My templates" ? data.mine : data.recommended;

  return (
    <>
      <PageHeader
        title="Job templates"
        subtitle="Start a job with its schedule, selections, budget, tasks and folders already in place."
        action={
          <>
            {/* P9 #80: schedule templates with dependencies / option lockouts live on the Schedule page */}
            <Link href="/schedule?tab=templates" className="btn btn-ghost">
              Schedule templates
            </Link>
            <Link href="/jobs" className="btn btn-ghost">
              Jobs
            </Link>
          </>
        }
      />
      <Tabs
        tabs={["Selected", "My templates", "Recommended"] as Tab[]}
        active={tab}
        onChange={setTab}
        counts={{ Selected: data.selected.length, "My templates": data.mine.length } as Partial<Record<Tab, number>>}
      />
      {shown.length === 0 ? (
        <EmptyState
          title={tab === "My templates" ? "No templates of your own yet" : "Nothing selected yet"}
          hint={
            tab === "My templates"
              ? "Open a job, go to Job details and tick “Make this job a working template”."
              : "Star a template to keep it here for quick use."
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((t) => (
            <section key={t.key} className="card flex flex-col p-5" data-template={t.name}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{t.name}</h2>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge tone={t.kind === "recommended" ? "neutral" : "brand"}>{t.kind === "recommended" ? "Recommended" : "My template"}</Badge>
                    {t.job_type && <Badge tone="neutral">{t.job_type}</Badge>}
                  </div>
                </div>
                {admin && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    aria-pressed={t.selected}
                    title={t.selected ? "Remove from Selected" : "Add to Selected"}
                    onClick={async () => {
                      try {
                        await jobsPkgApi.selectTemplate(t.key, !t.selected);
                        lists.reload();
                      } catch (err) {
                        toast.error("Could not update", err instanceof Error ? err.message : undefined);
                      }
                    }}
                  >
                    {t.selected ? "★ Selected" : "☆ Select"}
                  </button>
                )}
              </div>
              {t.description && (
                <p className="mt-2 text-sm" style={{ color: "var(--fg-muted)" }}>
                  {t.description}
                </p>
              )}
              <ul className="mt-3 grid grid-cols-2 gap-1 text-xs" style={{ color: "var(--fg-muted)" }}>
                <li>{t.counts.schedule_items} schedule items</li>
                <li>{t.counts.selections} selections</li>
                <li>{t.counts.budget_lines} budget lines</li>
                <li>{t.counts.tasks} tasks</li>
                <li>{t.counts.folders} folders</li>
              </ul>
              <div className="mt-auto flex gap-2 pt-4">
                {admin && (
                  <Button variant="primary" size="sm" onClick={() => setUsing(t)}>
                    New job from template
                  </Button>
                )}
                {t.job_id && (
                  <Link href={`/jobs/${t.job_id}`} className="btn btn-ghost btn-sm">
                    Open job
                  </Link>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
      {using && <NewFromTemplate template={using} onClose={() => setUsing(null)} />}
    </>
  );
}

function NewFromTemplate({ template, onClose }: { template: JobTemplate; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const types = useAsync(() => jobTypesApi.list(false), []);
  const [f, setF] = useState({ name: "", street: "", city: "", state: "", zip: "", job_type_id: "", start_date: new Date().toISOString().slice(0, 10) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const opt = (v: string) => v.trim() || undefined;
      const r = await jobsPkgApi.newJobFromTemplate({
        key: template.key,
        name: f.name.trim(),
        street: opt(f.street),
        city: opt(f.city),
        state: opt(f.state),
        zip: opt(f.zip),
        job_type_id: opt(f.job_type_id),
        start_date: opt(f.start_date),
      });
      toast.success(
        `${r.job.job_number} created from ${template.name}`,
        `${r.copied.schedule_items} schedule items, ${r.copied.selections} selections, ${r.copied.budget_lines} budget lines, ${r.copied.tasks} tasks`,
      );
      router.push(`/jobs/${r.job.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the job");
      setBusy(false);
    }
  }

  return (
    <Modal open title={`New job from “${template.name}”`} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <Field label="Job name">
          <input className="input" name="template_job_name" value={f.name} onChange={set("name")} required maxLength={200} />
        </Field>
        <Field label="Street address">
          <input className="input" name="street" value={f.street} onChange={set("street")} maxLength={300} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
          <Field label="City">
            <input className="input" name="city" value={f.city} onChange={set("city")} />
          </Field>
          <Field label="State">
            <select className="input" name="state" value={f.state} onChange={set("state")}>
              <option value="">—</option>
              {US_STATES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="ZIP">
            <input className="input" name="zip" value={f.zip} onChange={set("zip")} maxLength={10} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Job type" hint="Defaults to the template's type.">
            <select className="input" name="job_type_id" value={f.job_type_id} onChange={set("job_type_id")}>
              <option value="">From the template</option>
              {(types.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Schedule starts">
            <input type="date" className="input" name="start_date" value={f.start_date} onChange={set("start_date")} />
          </Field>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? "Creating…" : "Create job"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
