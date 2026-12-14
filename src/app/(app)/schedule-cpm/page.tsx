"use client";

/** Critical-path scheduling (P3): pick a job, then work its CPM schedule. */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { ErrorNote, Loading, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { cpmApi } from "@/lib/pkg/pkg_cpm";
import type { Job } from "@/types/api";
import type { CpmPortfolioRow } from "@/types/pkg/pkg_cpm";

const jobLabel = (j: Job) => (j as Job & { display_name?: string }).display_name || j.name || j.job_number;

export default function ScheduleCpmIndex() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [calc, setCalc] = useState<CpmPortfolioRow[]>([]);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.jobOptions(), cpmApi.portfolio()])
      .then(([j, p]) => { setJobs(j); setCalc(p); })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const byJob = useMemo(() => new Map(calc.map((c) => [c.job_id, c])), [calc]);
  const shown = (jobs ?? []).filter((j) => jobLabel(j).toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <PageHeader title="Critical path schedules"
        subtitle="CPM over each job's schedule: total & free slack, critical path, FS/SS/FF/SF links with lag, constraints, outline, baselines and MS Project XML." />
      {error && <ErrorNote message={error} />}
      {!jobs && !error && <Loading />}
      {jobs && (
        <div className="card">
          <div className="p-3"><input className="input max-w-sm" placeholder="Filter jobs" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <table className="w-full text-sm" data-testid="cpm-jobs">
            <thead><tr className="text-left text-xs" style={{ color: "var(--fg-subtle)" }}>
              <th className="px-4 py-2">Job</th><th className="px-4 py-2">CPM finish</th>
              <th className="px-4 py-2">Working days</th><th className="px-4 py-2">Critical tasks</th></tr></thead>
            <tbody>
              {shown.map((j) => {
                const c = byJob.get(j.id);
                return (
                  <tr key={j.id} style={{ borderTop: "1px solid var(--border)" }}>
                    <td className="px-4 py-2"><Link className="underline" href={`/schedule-cpm/${j.id}`}>{jobLabel(j)}</Link></td>
                    <td className="px-4 py-2">{c?.project_finish ?? "—"}</td>
                    <td className="px-4 py-2">{c?.working_days ?? "—"}</td>
                    <td className="px-4 py-2">{c?.critical_count ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
