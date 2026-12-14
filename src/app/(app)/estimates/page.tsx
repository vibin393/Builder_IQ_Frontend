"use client";

/**
 * Estimates — the proposal builder (EST-01..04).
 *
 * The budget is the builder's internal cost. An estimate is the same work priced
 * for the customer: grouped line items, each cost marked up to a price, adding up
 * to what the owner is asked to sign. "Create proposal" issues it; "Send to budget"
 * turns its builder cost into the job costing budget.
 */

import Link from "next/link";
import { useEffect, useState } from "react";

import { useConfirm } from "@/components/feedback";
import { EstimateWorkspace } from "@/components/pkg/pkg_finance/EstimateWorkspace";
import { jobLabel } from "@/components/pkg/pkg_finance/common";
import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, ErrorNote, Field, Loading, Modal, PageHeader, Tone, money } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { EstimateStatus } from "@/types/api";

function statusTone(s: EstimateStatus): Tone {
  return s === "accepted" ? "ok" : s === "declined" ? "danger" : s === "sent" ? "brand" : "neutral";
}

export default function EstimatesPage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const jobs = useAsync(() => api.jobOptions(), []);
  const [jobId, setJobId] = useState("");
  useEffect(() => {
    if (jobId || !jobs.data?.length) return;
    const wanted = new URLSearchParams(window.location.search).get("job");
    setJobId(wanted && jobs.data.some((j) => j.id === wanted) ? wanted : jobs.data[0].id);
  }, [jobs.data, jobId]);

  const list = useAsync(() => (jobId ? api.listEstimates(jobId) : Promise.resolve([])), [jobId]);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => { if (!openId && list.data?.length) setOpenId(list.data[0].id); }, [list.data, openId]);
  const open = (list.data ?? []).find((r) => r.id === openId);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ title: "", tax_percent: "", default_markup_percent: "" });
  const [busy, setBusy] = useState(false);

  async function createEstimate() {
    if (!jobId || !form.title.trim()) { toast.error("A title is required."); return; }
    setBusy(true);
    try {
      const est = await api.createEstimate({ job_id: jobId, title: form.title.trim(), tax_percent: Number(form.tax_percent) || 0, default_markup_percent: Number(form.default_markup_percent) || 0 });
      setCreateOpen(false); setForm({ title: "", tax_percent: "", default_markup_percent: "" });
      list.reload(); setOpenId(est.id);
    } catch (e) { toast.error("Could not create", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }
  async function act(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); toast.success(ok); list.reload(); }
    catch (e) { toast.error("That did not go through", e instanceof Error ? e.message : undefined); }
  }
  function removeEstimate(id: string) {
    confirm({ title: "Delete estimate?", body: "This estimate and its line items will be removed.", confirmLabel: "Delete", tone: "danger",
      onConfirm: async () => { try { await api.deleteEstimate(id); if (openId === id) setOpenId(null); list.reload(); toast.success("Deleted"); } catch (e) { toast.error("Could not delete", e instanceof Error ? e.message : undefined); } } });
  }

  return (
    <div>
      <PageHeader
        title="Estimates"
        subtitle="Price the work line by line, issue it as a proposal, and send it to the job costing budget."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select className="input w-auto max-w-[16rem]" value={jobId} onChange={(e) => { setJobId(e.target.value); setOpenId(null); }} aria-label="Job">
              {(jobs.data ?? []).map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}
            </select>
            <Link className="btn btn-ghost" href="/estimates/catalog">Cost catalog</Link>
            <ExportButton filename="estimates" rows={list.data ?? []} columns={[
              { key: "title", label: "Title" }, { key: "status", label: "Status" }, { key: "issued_on", label: "Issued" },
              { key: "subtotal", label: "Subtotal" }, { key: "total_price", label: "Total" },
            ]} />
            <button className="btn btn-primary" disabled={!jobId} onClick={() => setCreateOpen(true)}>New estimate</button>
          </div>
        }
      />
      {jobs.error && <ErrorNote message={jobs.error} />}

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <Card padded={false}>
          {list.loading ? <Loading variant="text" /> : (
            <div className="divide-y" style={{ borderColor: "var(--border)" }}>
              {(list.data ?? []).length === 0 && <p className="p-5 text-sm" style={{ color: "var(--fg-subtle)" }}>No estimates yet.</p>}
              {(list.data ?? []).map((r) => (
                <button key={r.id} onClick={() => setOpenId(r.id)} className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-[var(--neutral-soft)]" style={openId === r.id ? { background: "var(--brand-soft)" } : {}}>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{r.title}</div>
                    <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{money(r.total_price)}</div>
                  </div>
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                </button>
              ))}
            </div>
          )}
        </Card>

        <div className="min-w-0 space-y-3">
          {!openId || !open ? (
            <Card><EmptyState title="Select an estimate" hint="Or create a new one to start building a proposal." /></Card>
          ) : (
            <>
              <div className="flex flex-wrap justify-end gap-1.5">
                {open.status === "draft" && <button className="btn btn-sm btn-primary" onClick={() => act(() => api.sendEstimate(open.id), "Proposal sent")}>Create proposal</button>}
                {open.status === "sent" && <>
                  <button className="btn btn-sm btn-primary" onClick={() => act(() => api.acceptEstimate(open.id), "Accepted")}>Mark accepted</button>
                  <button className="btn btn-sm btn-ghost" onClick={() => act(() => api.declineEstimate(open.id), "Declined")}>Decline</button>
                </>}
                <button className="btn btn-sm btn-ghost" onClick={() => removeEstimate(open.id)}>Delete</button>
              </div>
              <EstimateWorkspace key={`${open.id}-${open.status}`} estimateId={open.id} onChanged={() => list.reload()} />
            </>
          )}
        </div>
      </div>

      <Modal open={createOpen} title="New estimate" onClose={() => setCreateOpen(false)}>
        <div className="space-y-3">
          <Field label="Title"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Default markup %"><input className="input" type="number" value={form.default_markup_percent} onChange={(e) => setForm({ ...form, default_markup_percent: e.target.value })} /></Field>
            <Field label="Tax %"><input className="input" type="number" value={form.tax_percent} onChange={(e) => setForm({ ...form, tax_percent: e.target.value })} /></Field>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setCreateOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={busy} onClick={createEstimate}>{busy ? "Creating…" : "Create"}</button>
        </div>
      </Modal>
      {dialog}
    </div>
  );
}
