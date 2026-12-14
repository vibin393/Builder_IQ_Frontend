"use client";

/**
 * Client portal permissions (SET-03): which portal modules a client sees by default,
 * and per-job overrides.
 */

import { useEffect, useState } from "react";

import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";

function Toggles({ labels, value, onChange, base }: { labels: Record<string, string>; value: Record<string, boolean>; onChange: (k: string, v: boolean) => void; base?: Record<string, boolean> }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {Object.entries(labels).map(([k, label]) => (
        <label key={k} className="flex items-center justify-between gap-3 rounded-md px-3 py-2" style={{ border: "1px solid var(--border)" }}>
          <span className="text-sm">{label}{base && base[k] !== value[k] && <span className="ml-2"><Badge tone="warn">Overridden</Badge></span>}</span>
          <input type="checkbox" aria-label={`Clients see ${label}`} checked={!!value[k]} onChange={(e) => onChange(k, e.target.checked)} />
        </label>
      ))}
    </div>
  );
}

export default function ClientPortalSettingsPage() {
  const toast = useToast();
  const me = useAsync(() => api.me(), []);
  const company = useAsync(() => platformApi.clientPortal(), []);
  const jobs = useAsync(() => api.jobOptions(), []);
  const [jobId, setJobId] = useState("");
  const job = useAsync(() => (jobId ? platformApi.jobClientPortal(jobId) : Promise.resolve(null)), [jobId]);
  const [mods, setMods] = useState<Record<string, boolean>>({});
  const [jobMods, setJobMods] = useState<Record<string, boolean>>({});
  useEffect(() => { if (company.data) setMods(company.data.modules); }, [company.data]);
  useEffect(() => { if (job.data) setJobMods(job.data.modules); }, [job.data]);
  const admin = me.data?.role === "owner" || me.data?.role === "admin";

  async function saveCompany() {
    try { const r = await platformApi.saveClientPortal(mods); setMods(r.modules); toast.success("Default client permissions saved"); }
    catch (e) { toast.error("Could not save", e instanceof Error ? e.message : undefined); }
  }
  async function saveJob() {
    try { await platformApi.saveJobClientPortal(jobId, jobMods); toast.success("Job override saved"); job.reload(); }
    catch (e) { toast.error("Could not save", e instanceof Error ? e.message : undefined); }
  }
  async function clearJob() {
    try { await platformApi.clearJobClientPortal(jobId); toast.success("This job now follows the company default"); job.reload(); }
    catch (e) { toast.error("Could not reset", e instanceof Error ? e.message : undefined); }
  }

  if (company.loading && !company.data) return <Loading />;
  if (company.error) return <ErrorNote message={company.error} />;
  const labels = company.data?.labels ?? {};
  return (
    <div>
      <PageHeader title="Client portal permissions" subtitle="Choose what homeowners see in their portal. Set the company default, then override it for a particular job." />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card title="Default job permissions" action={admin ? <button className="btn btn-primary btn-sm" onClick={saveCompany}>Save default</button> : <Badge>View only</Badge>}>
          <fieldset disabled={!admin}><Toggles labels={labels} value={mods} onChange={(k, v) => setMods({ ...mods, [k]: v })} /></fieldset>
        </Card>
        <Card title="Override for one job" action={admin && jobId ? (
          <div className="flex gap-1">
            {job.data?.overridden && <button className="btn btn-ghost btn-sm" onClick={clearJob}>Use default</button>}
            <button className="btn btn-primary btn-sm" onClick={saveJob}>Save override</button>
          </div>
        ) : undefined}>
          <select className="input mb-3" aria-label="Job" value={jobId} onChange={(e) => setJobId(e.target.value)}>
            <option value="">Choose a job…</option>
            {(jobs.data ?? []).map((j) => <option key={j.id} value={j.id}>{j.job_number}{j.name ? ` · ${j.name}` : ""}</option>)}
          </select>
          {jobId && (job.loading && !job.data ? <Loading variant="text" /> : job.error ? <ErrorNote message={job.error} /> : job.data && (
            <fieldset disabled={!admin}>
              <p className="mb-2 text-xs" style={{ color: "var(--fg-subtle)" }}>{job.data.overridden ? "This job has its own settings." : "This job follows the company default."}</p>
              <Toggles labels={labels} value={jobMods} base={job.data.company} onChange={(k, v) => setJobMods({ ...jobMods, [k]: v })} />
            </fieldset>
          ))}
        </Card>
      </div>
    </div>
  );
}
