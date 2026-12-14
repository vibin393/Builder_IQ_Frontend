"use client";

import { useState } from "react";

import { Button } from "@/components/Button";
import { BlobImage } from "@/components/pkg/pkg_changes/common";
import { useToast } from "@/components/Toast";
import { Card, EmptyState, ErrorNote, Field, Loading, Modal, PageHeader, StatusBadge, day } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { homeFileUrl, warApi } from "@/lib/pkg/pkg_changes";
import type { HomeClaim } from "@/types/pkg/pkg_changes";

/** WAR-01: the homeowner's warranty claims, with photos — raise one and attach pictures. */
export default function MyWarrantyPage() {
  const claims = useAsync(() => warApi.homeClaims(), []);
  const home = useAsync(() => api.homeownerHome(), []);
  const [raise, setRaise] = useState(false);
  const [adding, setAdding] = useState<HomeClaim | null>(null);

  if (claims.loading && !claims.data) return <Loading label="Loading your warranty claims" />;
  if (claims.error) return <ErrorNote message={claims.error} />;
  const rows = claims.data ?? [];
  const homes = home.data?.homes ?? [];

  return (
    <>
      <PageHeader
        title="Warranty"
        subtitle="Report a problem with your home and send photos so we can fix it quickly."
        action={<Button variant="primary" onClick={() => setRaise(true)} disabled={!homes.length}>Report a problem</Button>}
      />
      {rows.length === 0 ? (
        <Card><EmptyState title="No warranty claims" hint="If something needs attention, report it here with photos." /></Card>
      ) : (
        <div className="grid gap-4">
          {rows.map((c) => (
            <Card key={c.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">{c.request_number} — {c.title}</div>
                  <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {[c.location, c.original_item, c.submitted_date ? `reported ${day(c.submitted_date)}` : null].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <StatusBadge status={c.status} />
              </div>
              {c.description && <p className="mt-2 text-sm">{c.description}</p>}
              <div className="mt-3 flex flex-wrap gap-2" aria-label={`Photos for ${c.request_number}`}>
                {c.files.map((f) =>
                  (f.content_type ?? "").startsWith("image/") ? (
                    <BlobImage key={f.id} load={() => homeFileUrl(f.id)} alt={f.name} className="h-20 w-20 rounded" />
                  ) : (
                    <span key={f.id} className="rounded border px-2 py-1 text-xs" style={{ borderColor: "var(--border)" }}>{f.name}</span>
                  ),
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdding(c)}>Add photos</button>
              </div>
              {c.notes.length > 0 && (
                <ul className="mt-3 space-y-1 border-t pt-2 text-sm" style={{ borderColor: "var(--border)" }}>
                  {c.notes.map((n, i) => (
                    <li key={i}><span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{day(n.created_at)}</span> {n.body}</li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}
      {raise && <RaiseClaim homes={homes.map((h) => ({ id: h.job_id, name: h.display_name ?? h.job_number }))} onClose={() => setRaise(false)} onDone={() => { setRaise(false); claims.reload(); }} />}
      {adding && <AddPhotos claim={adding} onClose={() => setAdding(null)} onDone={() => { setAdding(null); claims.reload(); }} />}
    </>
  );
}

function RaiseClaim({ homes, onClose, onDone }: { homes: { id: string; name: string }[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ job_id: homes[0]?.id ?? "", title: "", location: "", original_item: "", description: "", priority: "normal" });
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const claim = await warApi.homeCreate({
        job_id: f.job_id, title: f.title.trim(), location: f.location || null, original_item: f.original_item || null,
        description: f.description || null, priority: f.priority,
      });
      if (files.length) await warApi.homeUpload(claim.id, files);
      toast.success(`Claim ${claim.request_number} sent`, files.length ? `${files.length} photo${files.length === 1 ? "" : "s"} attached` : undefined);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the claim");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title="Report a problem" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {homes.length > 1 && (
          <Field label="Home">
            <select className="input" value={f.job_id} onChange={(e) => setF((x) => ({ ...x, job_id: e.target.value }))}>
              {homes.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="What is the problem?"><input className="input" value={f.title} onChange={(e) => setF((x) => ({ ...x, title: e.target.value }))} required maxLength={300} placeholder="Leaking kitchen faucet" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Where in the home?"><input className="input" value={f.location} onChange={(e) => setF((x) => ({ ...x, location: e.target.value }))} maxLength={200} placeholder="Kitchen" /></Field>
          <Field label="Item (if known)"><input className="input" value={f.original_item} onChange={(e) => setF((x) => ({ ...x, original_item: e.target.value }))} maxLength={300} placeholder="Faucet" /></Field>
        </div>
        <Field label="Details"><textarea className="input" rows={3} value={f.description} onChange={(e) => setF((x) => ({ ...x, description: e.target.value }))} maxLength={4000} /></Field>
        <Field label="How urgent?">
          <select className="input" value={f.priority} onChange={(e) => setF((x) => ({ ...x, priority: e.target.value }))}>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="emergency">Emergency (no heat, no water, active leak)</option>
          </select>
        </Field>
        <Field label="Photos (optional)" hint="Up to 10 photos, videos or PDFs.">
          <input className="input" type="file" multiple accept="image/*,video/*,application/pdf" aria-label="Photos" onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 10))} />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!f.job_id}>Send claim</Button>
        </div>
      </form>
    </Modal>
  );
}

function AddPhotos({ claim, onClose, onDone }: { claim: HomeClaim; onClose: () => void; onDone: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await warApi.homeUpload(claim.id, files);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title={`Add photos — ${claim.request_number}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <input className="input" type="file" multiple accept="image/*,video/*,application/pdf" aria-label="Photos to add" onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 10))} />
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!files.length}>Upload</Button>
        </div>
      </form>
    </Modal>
  );
}
