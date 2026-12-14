"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import { DataTable, ErrorNote, Field, Loading, Modal, PageHeader, StatusBadge, day, money } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { salesProposalsApi } from "@/lib/pkg/pkg_sales";

export default function ProposalsPage() {
  const toast = useToast();
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const [open, setOpen] = useState(false);
  const proposals = useAsync(() => salesProposalsApi.list(), []);
  const leads = useAsync(() => api.listLeads({ size: 200 } as never).then((p) => p.items), []);

  const [form, setForm] = useState({ lead_id: "", title: "", amount: "", valid_until: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function create() {
    if (!form.lead_id || !form.title) return toast.error("Pick a lead and give the proposal a title");
    try {
      const p = await salesProposalsApi.create({
        lead_id: form.lead_id,
        title: form.title,
        amount: form.amount ? Number(form.amount) : 0,
        valid_until: form.valid_until || null,
      });
      toast.success("Proposal created");
      router.push(`/proposals/${p.id}`);
    } catch (e) {
      toast.error("Could not create", e instanceof Error ? e.message : undefined);
    }
  }

  function remove(id: string, title: string) {
    confirm({
      title: `Delete "${title}"?`,
      body: "This removes the proposal permanently.",
      onConfirm: async () => {
        try { await salesProposalsApi.remove(id); toast.success("Deleted"); proposals.reload(); }
        catch (e) { toast.error("Could not delete", e instanceof Error ? e.message : undefined); }
      },
    });
  }

  return (
    <>
      <PageHeader
        title="Lead proposals"
        subtitle="Client-facing proposals sent to leads for online acceptance — the step between an enquiry and a job."
        action={
          <div className="flex gap-2">
            <ExportButton
              filename="lead-proposals"
              rows={proposals.data ?? []}
              columns={[
                { key: "lead_name", label: "Lead" },
                { key: "title", label: "Proposal" },
                { key: "total", label: "Amount" },
                { key: "status", label: "Status" },
                { key: "last_viewed_at", label: "Last viewed" },
                { key: "valid_until", label: "Valid until" },
              ]}
            />
            <Button variant="primary" onClick={() => setOpen(true)}>New proposal</Button>
          </div>
        }
      />
      {proposals.error && <ErrorNote message={proposals.error} />}
      {proposals.loading ? (
        <Loading label="Loading proposals" />
      ) : (
        <DataTable
          columns={[
            { key: "lead", label: "Lead" },
            { key: "title", label: "Proposal" },
            { key: "amount", label: "Amount", align: "right" },
            { key: "valid", label: "Valid until" },
            { key: "viewed", label: "Last viewed" },
            { key: "status", label: "Status" },
            { key: "actions", label: "" },
          ]}
          empty="No proposals yet. Create one to quote a lead before they sign."
        >
          {(proposals.data ?? []).map((p) => (
            <tr key={p.id}>
              <td className="text-sm font-medium">{p.lead_name}</td>
              <td className="text-sm"><Link href={`/proposals/${p.id}`} style={{ color: "var(--brand)" }}>{p.title}</Link></td>
              <td className="num text-sm">{money(p.total || p.amount)}</td>
              <td className="text-sm">{p.valid_until ? day(p.valid_until) : "—"}</td>
              <td className="text-sm">{p.last_viewed_at ? new Date(p.last_viewed_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "—"}</td>
              <td><StatusBadge status={p.is_expired ? "expired" : p.status} /></td>
              <td className="num">
                <div className="flex justify-end gap-1.5">
                  <Link className="btn btn-ghost btn-sm" href={`/proposals/${p.id}`}>Open</Link>
                  <button className="btn btn-ghost btn-sm" onClick={() => remove(p.id, p.title)}>Delete</button>
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      )}

      {open && (
        <Modal open title="New proposal" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-3">
            <Field label="Lead">
              <select className="input" value={form.lead_id} onChange={set("lead_id")}>
                <option value="">Select a lead…</option>
                {(leads.data ?? []).map((l) => (
                  <option key={l.id} value={l.id}>{l.full_name}</option>
                ))}
              </select>
            </Field>
            <Field label="Title">
              <input className="input" value={form.title} onChange={set("title")} placeholder="e.g. ADU & addition — budget proposal" />
            </Field>
            <Field label="Flat amount (optional — line items replace it)">
              <input className="input" value={form.amount} onChange={set("amount")} placeholder="0.00" inputMode="decimal" />
            </Field>
            <Field label="Valid until">
              <input className="input" type="date" value={form.valid_until} onChange={set("valid_until")} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button variant="primary" onClick={create}>Create proposal</Button>
            </div>
          </div>
        </Modal>
      )}
      {dialog}
    </>
  );
}
