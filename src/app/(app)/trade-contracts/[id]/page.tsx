"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Button } from "@/components/Button";
import { ContractsNav, errMsg, StatusPill, usd } from "@/components/contracts/common";
import { PricingGrid } from "@/components/contracts/PricingGrid";
import { useToast } from "@/components/Toast";
import { Card, day, ErrorNote, Field, Loading, Modal, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { contracts } from "@/lib/pkg/pkg_contracts";
import type { Contract, WizardResult } from "@/types/pkg/pkg_contracts";

export default function TradeContractPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const cq = useAsync(() => contracts.get(id), [id]);
  const [c, setC] = useState<Contract | null>(null);
  const cur = c ?? cq.data;
  const lk = useAsync(() => (cq.data ? contracts.lookups(cq.data.community_id) : Promise.resolve(null)), [cq.data?.community_id]);
  const [term, setTerm] = useState(false);
  const [reason, setReason] = useState("");
  const [wiz, setWiz] = useState<WizardResult | null>(null);
  const [wizOpts, setWizOpts] = useState({ reprice_pos: true, update_budget: true });
  const fileRef = useRef<HTMLInputElement>(null);
  const [notes, setNotes] = useState<string | null>(null);

  if (cq.error) return <ErrorNote message={cq.error} />;
  if (!cur || !lk.data) return <Loading />;
  const act = async (fn: () => Promise<Contract>, msg: string) => {
    try { setC(await fn()); toast.success(msg); } catch (e) { toast.error("Failed", errMsg(e)); }
  };

  return (
    <>
      <PageHeader title={`${cur.contract_number} — ${cur.trade_name ?? "Trade contract"}`}
        subtitle={`${cur.vendor_name} · ${cur.community_name}${cur.phase_name ? ` · ${cur.phase_name}` : ""} · ${cur.kind === "uom" ? "Unit of measure" : "Turnkey"} · ${cur.order_label}`}
        action={<>
          <StatusPill status={cur.status} active={cur.is_active} />
          {cur.status === "draft" && <Button onClick={() => act(() => contracts.setStatus(id, "sent"), "Marked sent")} data-testid="mark-sent">Mark sent</Button>}
          {(cur.status === "draft" || cur.status === "sent") && <Button variant="primary" data-testid="accept"
            onClick={() => act(() => contracts.setStatus(id, "accepted"), "Contract accepted")}>Accept</Button>}
          {cur.status !== "terminated" && <Button data-testid="open-wizard" onClick={async () => {
            try { setWiz(await contracts.wizardPreview(id)); } catch (e) { toast.error("Failed", errMsg(e)); } }}>Update wizard</Button>}
          {cur.status !== "terminated" && <Button variant="danger" onClick={() => setTerm(true)} data-testid="open-terminate">Terminate</Button>}
          {cur.status === "draft" && <Button variant="danger" onClick={async () => {
            if (!confirm("Delete this draft contract?")) return;
            await contracts.remove(id); router.push("/trade-contracts"); }}>Delete</Button>}
        </>} />
      <ContractsNav active="contracts" />
      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Card title="Terms">
          <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
            <dt style={{ color: "var(--fg-subtle)" }}>Effective</dt><dd>{day(cur.effective_on)}</dd>
            <dt style={{ color: "var(--fg-subtle)" }}>Expires</dt><dd>{day(cur.expires_on)}</dd>
            <dt style={{ color: "var(--fg-subtle)" }}>Activity / trade</dt><dd>{cur.cost_code ?? "—"}</dd>
            <dt style={{ color: "var(--fg-subtle)" }}>Budget scope</dt><dd>{cur.scope_name ?? "—"}</dd>
            <dt style={{ color: "var(--fg-subtle)" }}>Source</dt><dd>{cur.source_quote_id ? "Carried bid (community budget)" : cur.source_bid_id ? "Awarded bid" : "Manual"}</dd>
            {cur.terminated_reason && <><dt style={{ color: "var(--fg-subtle)" }}>Terminated</dt><dd>{day(cur.terminated_at)} — {cur.terminated_reason}</dd></>}
          </dl>
          <Field label="Notes / terms">
            <textarea className="input" rows={3} value={notes ?? cur.notes ?? ""} disabled={cur.status === "terminated"} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          {notes !== null && <Button size="sm" onClick={() => act(() => contracts.update(id, { notes }), "Saved")}>Save notes</Button>}
        </Card>
        <Card title="Pricing file">
          <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>Columns: Plan, Elevation, Activity Code, Activity, UOM, Quantity, Unit Price, Amount, Description.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => contracts.exportPricing(id, "xlsx")} data-testid="export-xlsx">Export .xlsx</Button>
            <Button size="sm" onClick={() => contracts.exportPricing(id, "csv")}>Export .csv</Button>
            {cur.status !== "terminated" && <Button size="sm" onClick={() => fileRef.current?.click()} data-testid="import-pricing">Import…</Button>}
            <input ref={fileRef} type="file" accept=".xlsx,.csv" hidden data-testid="import-file" onChange={async (e) => {
              const f = e.target.files?.[0]; if (!f) return;
              try { const r = await contracts.importPricing(id, f); toast.success(`Imported ${r.rows} rows (${r.updated} updated)`); setC(await contracts.get(id)); }
              catch (er) { toast.error("Import failed", errMsg(er)); }
              e.target.value = "";
            }} />
          </div>
        </Card>
        <Card title="History">
          <ul className="max-h-48 space-y-1 overflow-auto text-sm" data-testid="contract-log">
            {(cur.log ?? []).map((l, i) => <li key={i}><span style={{ color: "var(--fg-subtle)" }}>{day(l.at)}</span> {l.action.replace(/_/g, " ")}</li>)}
          </ul>
        </Card>
      </div>
      <PricingGrid c={cur} lookups={lk.data} onSaved={setC} />

      <Modal open={term} title="Terminate contract" onClose={() => setTerm(false)}>
        <Field label="Reason"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" /></Field>
        <div className="mt-4 flex justify-end"><Button variant="danger" disabled={reason.length < 2} data-testid="confirm-terminate"
          onClick={async () => { await act(() => contracts.terminate(id, reason), "Terminated"); setTerm(false); }}>Terminate</Button></div>
      </Modal>

      <Modal open={!!wiz} title="Contract update wizard" onClose={() => setWiz(null)}>
        {wiz && (
          <div className="text-sm" data-testid="wizard">
            <p className="mb-2 font-medium">Open purchase orders from this contract</p>
            {wiz.po_changes.length ? (
              <table className="data mb-3"><thead><tr><th>PO</th><th>Lot</th><th>Change</th><th className="num">Was</th><th className="num">New</th></tr></thead>
                <tbody>{wiz.po_changes.map((p, i) => (
                  <tr key={i}><td>{p.po_number ?? "(new)"}</td><td>{p.lot_number ?? p.job_number ?? ""}</td><td>{p.action}</td>
                    <td className="num">{usd(p.old_total, 2)}</td><td className="num">{usd(p.new_total, 2)}</td></tr>))}</tbody></table>
            ) : <p className="mb-3" style={{ color: "var(--fg-muted)" }}>No purchase orders generated from this contract yet.</p>}
            <p className="mb-2 font-medium">Community budget {wiz.budget_quote ? `(carried: ${wiz.budget_quote.bidder})` : ""}</p>
            <p className="mb-3" style={{ color: "var(--fg-muted)" }}>
              {wiz.budget_quote ? `${wiz.budget_changes.length} plan-elevation price(s) differ from the contract.` : "No linked budget quote."}</p>
            <label className="flex items-center gap-2"><input type="checkbox" checked={wizOpts.reprice_pos} onChange={(e) => setWizOpts({ ...wizOpts, reprice_pos: e.target.checked })} /> Re-price draft POs</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={wizOpts.update_budget} onChange={(e) => setWizOpts({ ...wizOpts, update_budget: e.target.checked })} /> Update budget prices with contract</label>
            <div className="mt-4 flex justify-end"><Button variant="primary" data-testid="wizard-apply" onClick={async () => {
              try { const r = await contracts.wizardCommit(id, wizOpts); toast.success(`Applied: ${r.po_changes.filter((x) => x.action === "update").length} PO(s), ${wizOpts.update_budget ? r.budget_changes.length : 0} budget cell(s)`); setWiz(null); }
              catch (e) { toast.error("Failed", errMsg(e)); } }}>Apply</Button></div>
            <p className="mt-2 text-xs"><Link className="underline" href={`/communities/${cur.community_id}/budget`}>Open community budget</Link></p>
          </div>
        )}
      </Modal>
    </>
  );
}
