"use client";

/**
 * #69 third-party CRM import (Buildtopia "Lasso Prospect Import"): upload a .csv/.xlsx export,
 * map its columns, choose dedupe by email/phone, preview what happens to every row, commit,
 * and keep an import log.
 */

import { useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, Modal, day } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { setupApi } from "@/lib/pkg/pkg_setupplus";
import type { CrmImport, ImportPreview } from "@/types/pkg/pkg_setupplus";

const err = (e: unknown) => (e instanceof Error ? e.message : undefined);
const ACTION_TONE = { create: "ok", update: "brand", skip: "neutral", error: "danger" } as const;
const SOURCES = ["website", "walk_in", "referral", "realtor", "portal", "campaign", "signage", "social", "event", "other"];

export function CrmImportPanel() {
  const log = useAsync(() => setupApi.imports(), []);
  const [active, setActive] = useState<CrmImport | null>(null);
  const [viewLog, setViewLog] = useState<CrmImport | null>(null);
  return (
    <div className="space-y-6" data-testid="crm-import">
      {active ? (
        <Wizard imp={active} onChange={setActive} onClose={() => { setActive(null); log.reload(); }} />
      ) : (
        <Upload onUploaded={setActive} />
      )}
      <Card title="Import log" padded={false}>
        {log.loading ? <Loading /> : log.error ? <div className="p-4"><ErrorNote message={log.error} /></div> : (
          <div className="overflow-x-auto">
            <DataTable columns={[{ key: "f", label: "File" }, { key: "t", label: "Into" }, { key: "s", label: "Status" },
              { key: "r", label: "Rows", align: "right" }, { key: "c", label: "Created / updated / skipped / errors" },
              { key: "b", label: "By" }, { key: "d", label: "Date" }, { key: "a", label: "", align: "right" }]} empty="No imports yet.">
              {(log.data ?? []).map((i) => (
                <tr key={i.id} data-testid="import-log-row">
                  <td className="min-w-0"><div className="font-medium">{i.filename}</div>{i.source_system && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{i.source_system}</div>}</td>
                  <td>{i.target === "leads" ? "Leads" : "Broker agents"}</td>
                  <td><Badge tone={i.status === "committed" ? "ok" : "neutral"}>{i.status}</Badge></td>
                  <td className="num">{i.row_count}</td>
                  <td className="text-sm">{i.stats ? `${i.stats.created} / ${i.stats.updated} / ${i.stats.skip} / ${i.stats.error}` : "—"}</td>
                  <td className="text-sm">{i.created_by ?? "—"}</td>
                  <td className="text-sm">{day(i.committed_at ?? i.created_at)}</td>
                  <td className="num whitespace-nowrap">
                    {i.status === "committed"
                      ? <button className="btn btn-ghost btn-sm" onClick={async () => setViewLog(await setupApi.importDetail(i.id))}>Log</button>
                      : <button className="btn btn-ghost btn-sm" onClick={async () => setActive(await setupApi.importDetail(i.id))}>Continue</button>}
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>
      {viewLog && (
        <Modal open title={`Import log — ${viewLog.filename}`} onClose={() => setViewLog(null)}>
          <div className="space-y-1 text-sm" style={{ maxHeight: 420, overflowY: "auto" }} data-testid="import-log">
            {(viewLog.log ?? []).map((l, n) => (
              <div key={n} className="font-mono text-xs">{Object.entries(l).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(",") : String(v)}`).join(" · ")}</div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function Upload({ onUploaded }: { onUploaded: (i: CrmImport) => void }) {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState<"leads" | "realtors">("leads");
  const [source, setSource] = useState("");
  const [error, setError] = useState<string | null>(null);
  async function go() {
    if (!file) return;
    setError(null);
    try {
      onUploaded(await setupApi.uploadImport(file, target, source || undefined));
      toast.success("File read — map the columns");
    } catch (e) {
      setError(err(e) ?? "Upload failed");
    }
  }
  return (
    <Card title="Third-party CRM import — 1. Upload">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0"><Field label="Import into">
          <select className="input" name="target" value={target} onChange={(e) => setTarget(e.target.value as "leads" | "realtors")}>
            <option value="leads">Leads / prospects</option><option value="realtors">Contacts — broker agents</option>
          </select>
        </Field></div>
        <div className="min-w-0"><Field label="Source system (optional)">
          <input className="input" name="source_system" value={source} onChange={(e) => setSource(e.target.value)} placeholder="Lasso, Salesforce, HubSpot…" maxLength={60} />
        </Field></div>
        <div className="min-w-0 lg:col-span-2"><Field label="File (.csv or .xlsx, first row = headings)">
          <input className="input" type="file" name="crm_file" accept=".csv,.txt,.xlsx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field></div>
      </div>
      {error && <div className="mt-3"><ErrorNote message={error} /></div>}
      <div className="mt-4 flex justify-end"><Button variant="primary" onClick={go} disabled={!file} loadingText="Reading…">Upload &amp; map columns</Button></div>
    </Card>
  );
}

function Wizard({ imp, onChange, onClose }: { imp: CrmImport; onChange: (i: CrmImport) => void; onClose: () => void }) {
  const toast = useToast();
  const [mapping, setMapping] = useState<Record<string, string>>(imp.mapping ?? {});
  const [dedupe, setDedupe] = useState(imp.dedupe_by);
  const [onDup, setOnDup] = useState(imp.on_duplicate);
  const [defaults, setDefaults] = useState<Record<string, string>>(imp.defaults ?? {});
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const committed = imp.status === "committed";

  async function doPreview() {
    setError(null);
    try {
      const saved = await setupApi.saveMapping(imp.id, { mapping, dedupe_by: dedupe, on_duplicate: onDup, defaults });
      onChange(saved);
      setPreview(await setupApi.previewImport(imp.id));
    } catch (e) {
      setError(err(e) ?? "Could not preview");
    }
  }
  async function commit() {
    try {
      const done = await setupApi.commitImport(imp.id);
      onChange(done);
      toast.success(`Imported: ${done.stats?.created ?? 0} created, ${done.stats?.updated ?? 0} updated`);
    } catch (e) {
      toast.error("Not imported", err(e));
      throw e;
    }
  }

  return (
    <Card title={`2. Map columns — ${imp.filename} (${imp.row_count} rows)`} action={<button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>}>
      <div className="space-y-5" data-testid="import-wizard">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(imp.fields ?? []).map((fl) => (
            <div key={fl.key} className="min-w-0">
              <Field label={fl.label}>
                <select className="input" name={`map_${fl.key}`} value={mapping[fl.key] ?? ""} disabled={committed}
                  onChange={(e) => setMapping({ ...mapping, [fl.key]: e.target.value })}>
                  <option value="">— not imported —</option>
                  {imp.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </Field>
            </div>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0"><Field label="Find duplicates by">
            <select className="input" name="dedupe_by" value={dedupe} onChange={(e) => setDedupe(e.target.value as typeof dedupe)} disabled={committed}>
              <option value="email_phone">Email or phone</option><option value="email">Email</option><option value="phone">Phone</option><option value="none">Don&apos;t check</option>
            </select>
          </Field></div>
          <div className="min-w-0"><Field label="When a duplicate is found">
            <select className="input" name="on_duplicate" value={onDup} onChange={(e) => setOnDup(e.target.value as typeof onDup)} disabled={committed}>
              <option value="skip">Skip it</option><option value="update">Fill its empty fields</option><option value="create">Import anyway</option>
            </select>
          </Field></div>
          {imp.target === "leads" && (<>
            <div className="min-w-0"><Field label="Default source">
              <select className="input" value={defaults.source ?? "other"} onChange={(e) => setDefaults({ ...defaults, source: e.target.value })} disabled={committed}>
                {SOURCES.map((x) => <option key={x} value={x}>{x.replace("_", " ")}</option>)}
              </select>
            </Field></div>
            <div className="min-w-0"><Field label="Default status">
              <select className="input" value={defaults.status ?? "new"} onChange={(e) => setDefaults({ ...defaults, status: e.target.value })} disabled={committed}>
                {["new", "contacted", "qualified", "appointment", "on_hold"].map((x) => <option key={x} value={x}>{x.replace("_", " ")}</option>)}
              </select>
            </Field></div>
          </>)}
        </div>
        {error && <ErrorNote message={error} />}
        {!committed && <div className="flex justify-end"><Button variant="primary" onClick={doPreview} loadingText="Checking…">3. Preview</Button></div>}
        {preview && (
          <div className="space-y-3" data-testid="import-preview">
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge tone="ok">{preview.summary.create} new</Badge>
              <Badge tone="brand">{preview.summary.update} update</Badge>
              <Badge tone="neutral">{preview.summary.skip} skip</Badge>
              <Badge tone="danger">{preview.summary.error} error</Badge>
            </div>
            <div className="overflow-x-auto" style={{ maxHeight: 360 }}>
              <DataTable columns={[{ key: "r", label: "Row" }, { key: "a", label: "Action" }, { key: "n", label: "Name" }, { key: "e", label: "Email" },
                { key: "p", label: "Phone" }, { key: "d", label: "Detail" }]}>
                {preview.rows.map((r) => (
                  <tr key={r.row}>
                    <td className="num">{r.row}</td>
                    <td><Badge tone={ACTION_TONE[r.action]}>{r.action}</Badge></td>
                    <td>{r.record.name ?? [r.record.salutation, r.record.first_name, r.record.last_name].filter(Boolean).join(" ")}</td>
                    <td className="text-sm">{r.record.email ?? "—"}</td>
                    <td className="text-sm">{r.record.phone ?? r.record.mobile ?? "—"}</td>
                    <td className="text-xs" style={{ color: "var(--fg-muted)" }}>{r.detail ?? ""}</td>
                  </tr>
                ))}
              </DataTable>
            </div>
            {!committed && <div className="flex justify-end"><Button variant="primary" onClick={commit} loadingText="Importing…">4. Commit import</Button></div>}
          </div>
        )}
        {committed && imp.stats && (
          <p className="text-sm" data-testid="import-done" style={{ color: "var(--ok)" }}>
            Committed: {imp.stats.created} created, {imp.stats.updated} updated, {imp.stats.skip} skipped, {imp.stats.error} errors.
          </p>
        )}
      </div>
    </Card>
  );
}
