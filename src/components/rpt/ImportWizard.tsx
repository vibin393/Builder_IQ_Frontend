"use client";

import { useState } from "react";

import { useToast } from "@/components/Toast";
import { Card, ErrorNote } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { rpt } from "@/lib/pkg/pkg_reports";
import type { ImportEntity, ImportJob, ImportValidation } from "@/types/pkg/pkg_reports";

const ENTITIES: { key: ImportEntity; label: string }[] = [
  { key: "lots", label: "Lots" }, { key: "plans", label: "Plans" }, { key: "cost_codes", label: "Activities / cost codes" },
  { key: "vendors", label: "Vendors (trade partners)" }, { key: "owners", label: "Owners (homeowners)" },
];

function Counts({ v }: { v: ImportValidation }) {
  if (!v.counts) return v.message ? <ErrorNote message={v.message} /> : null;
  return (
    <div className="flex flex-wrap gap-4 text-sm" data-testid="import-counts">
      <span>New: <b>{v.counts.create}</b></span><span>Update: <b>{v.counts.update}</b></span>
      <span style={{ color: v.counts.error ? "var(--danger)" : undefined }}>Errors: <b>{v.counts.error}</b></span>
    </div>
  );
}

/** Data upload wizard: upload → map columns → validate (preview) → import (idempotent upsert). */
export function ImportWizard() {
  const toast = useToast();
  const look = useAsync(() => rpt.lookups(), []);
  const jobs = useAsync(() => rpt.importJobs(), []);
  const [entity, setEntity] = useState<ImportEntity>("lots");
  const [community, setCommunity] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [job, setJob] = useState<ImportJob | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [val, setVal] = useState<ImportValidation | null>(null);
  const [done, setDone] = useState<ImportValidation | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const upload = async () => {
    if (!file) return;
    setErr(null); setDone(null);
    try {
      const j = await rpt.importPreview(entity, file, community || undefined);
      setJob(j); setMapping(j.mapping); setVal(j.validation);
    } catch (e) { setErr(e instanceof Error ? e.message : "Upload failed"); }
  };
  const opts = () => (community ? { community_id: community } : {});
  const validate = async () => {
    if (!job) return;
    setErr(null);
    try { setVal(await rpt.importValidate(job.id, mapping, opts())); } catch (e) { setErr(e instanceof Error ? e.message : "Failed"); }
  };
  const commit = async (skip: boolean) => {
    if (!job) return;
    setErr(null);
    try {
      const r = await rpt.importCommit(job.id, mapping, opts(), skip);
      setDone(r); jobs.reload();
      toast.success("Import complete", `${r.counts?.create ?? 0} new, ${r.counts?.update ?? 0} updated`);
    } catch (e) { setErr(e instanceof Error ? e.message : "Import failed"); }
  };

  return (
    <div className="space-y-5">
      <Card title="1. Upload a CSV or Excel file">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block"><span className="mb-1 block text-xs font-medium">Import</span>
            <select className="input" value={entity} onChange={(e) => { setEntity(e.target.value as ImportEntity); setJob(null); }} data-testid="imp-entity">
              {ENTITIES.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
            </select></label>
          {(entity === "lots" || entity === "owners") && (
            <label className="block"><span className="mb-1 block text-xs font-medium">Community (if the file has no community column)</span>
              <select className="input" value={community} onChange={(e) => setCommunity(e.target.value)} data-testid="imp-community">
                <option value="">—</option>
                {look.data?.communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>
          )}
          <input type="file" accept=".csv,.xlsx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="imp-file" />
          <button className="btn btn-primary" disabled={!file} onClick={upload} data-testid="imp-upload">Upload &amp; preview</button>
          <button className="btn btn-ghost btn-sm" onClick={() => rpt.importTemplate(entity)}>Download template</button>
        </div>
      </Card>
      {err && <ErrorNote message={err} />}
      {job && (
        <>
          <Card title={`2. Map columns — ${job.filename} (${job.row_count} rows)`}>
            <div className="grid gap-2 md:grid-cols-3" data-testid="imp-mapping">
              {job.fields.map((f) => (
                <label key={f.key} className="block text-sm"><span className="text-xs font-medium">{f.label}{f.required ? " *" : ""}</span>
                  <select className="input" value={mapping[f.key] ?? ""} data-testid={`map-${f.key}`}
                    onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value || null })}>
                    <option value="">(not imported)</option>
                    {job.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select></label>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-3">
              <button className="btn btn-ghost" onClick={validate} data-testid="imp-validate">Re-validate</button>
              {val && <Counts v={val} />}
            </div>
          </Card>
          <Card title="3. Preview (first 20 rows)" padded={false}>
            <div className="overflow-auto" style={{ maxHeight: 300 }}>
              <table className="data"><thead><tr>{job.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>{job.preview.map((r, i) => <tr key={i}>{job.headers.map((h) => <td key={h}>{String(r[h] ?? "")}</td>)}</tr>)}</tbody></table>
            </div>
          </Card>
          {val && val.errors.length > 0 && (
            <Card title={`Validation errors (${val.errors.length})`} padded={false}>
              <div className="overflow-auto" style={{ maxHeight: 260 }} data-testid="imp-errors">
                <table className="data"><thead><tr><th>Row</th><th>Record</th><th>Problem</th></tr></thead>
                  <tbody>{val.errors.map((e) => <tr key={e.row}><td>{e.row}</td><td>{e.key}</td><td>{e.errors.join("; ")}</td></tr>)}</tbody></table>
              </div>
            </Card>
          )}
          <Card title="4. Import">
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn btn-primary" onClick={() => commit(false)} data-testid="imp-commit">Import</button>
              {!!val?.counts?.error && <button className="btn btn-ghost" onClick={() => commit(true)} data-testid="imp-commit-skip">Import valid rows only</button>}
              <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>Safe to re-run: matching records are updated, not duplicated.</span>
            </div>
            {done && <div className="mt-3" data-testid="imp-done"><Counts v={done} /></div>}
          </Card>
        </>
      )}
      <Card title="Recent imports" padded={false}>
        <table className="data"><thead><tr><th>When</th><th>Type</th><th>File</th><th>Rows</th><th>Status</th></tr></thead>
          <tbody>{(jobs.data ?? []).map((j) => (
            <tr key={j.id}><td>{new Date(j.created_at).toLocaleString()}</td><td>{j.entity}</td><td>{j.filename}</td><td className="num">{j.row_count}</td><td>{j.status}</td></tr>
          ))}</tbody></table>
      </Card>
    </div>
  );
}
