"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { errMsg, usd } from "@/components/contracts/common";
import { useToast } from "@/components/Toast";
import { ErrorNote, Loading, Modal } from "@/components/ui";
import { contracts } from "@/lib/pkg/pkg_contracts";
import type { Generation } from "@/types/pkg/pkg_contracts";

const ACTION: Record<string, string> = { create: "New", update: "Re-price", unchanged: "Up to date", locked: "Issued (kept)" };

/** Preview, then commit, draft POs from the lot's activity list x active contracts. */
export function GeneratePOsDialog({ jobId, open, onClose, onDone }: { jobId: string; open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [g, setG] = useState<Generation | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setG(null); setErr(null);
    contracts.generatePOs(jobId, false).then(setG).catch((e) => setErr(errMsg(e)));
  }, [open, jobId]);
  const pending = g ? g.counts.create + g.counts.update : 0;
  return (
    <Modal open={open} title="Generate purchase orders" onClose={onClose}>
      <div style={{ minWidth: 640 }} data-testid="generate-dialog">
        {err && <ErrorNote message={err} />}
        {!g && !err && <Loading variant="text" />}
        {g && (
          <>
            <p className="mb-2 text-sm" style={{ color: "var(--fg-muted)" }}>
              Lot {g.lot.lot_number ?? "—"} · plan {g.lot.plan_code ?? "—"}{g.lot.elev_code ?? ""} · one draft PO per active contract (vendor × trade).
              Re-running updates drafts in place; issued POs are never changed.
            </p>
            <div className="max-h-80 overflow-auto">
              <table className="data text-sm">
                <thead><tr><th>Trade</th><th>Trade partner</th><th>PO</th><th>Action</th><th className="num">Lines</th><th className="num">Budget</th><th className="num">PO total</th></tr></thead>
                <tbody>{g.pos.map((p) => (
                  <tr key={p.contract_id} data-testid="gen-row"><td>{p.trade_name}</td><td>{p.vendor_name}</td><td className="font-mono">{p.po_number ?? "(new)"}</td>
                    <td>{ACTION[p.action]}</td><td className="num">{p.lines.length}</td><td className="num">{usd(p.budget)}</td><td className="num">{usd(p.total, 2)}</td></tr>))}
                </tbody>
                <tfoot><tr><td colSpan={6} className="font-semibold">Total</td><td className="num font-semibold">{usd(g.total, 2)}</td></tr></tfoot>
              </table>
            </div>
            {g.uncovered.length > 0 && (
              <details className="mt-2 text-sm"><summary>{g.uncovered.length} activities have no active contract</summary>
                <ul className="ml-4 list-disc">{g.uncovered.map((u) => <li key={u.key}>{u.description} — budget {usd(u.budget)}</li>)}</ul></details>
            )}
            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm" data-testid="gen-counts">{g.counts.create} new · {g.counts.update} re-priced · {g.counts.unchanged} up to date · {g.counts.locked} issued</span>
              {g.committed ? <Button onClick={onClose}>Done</Button> : (
                <Button variant="primary" disabled={!pending} data-testid="gen-commit" onClick={async () => {
                  try { const r = await contracts.generatePOs(jobId, true); setG(r); toast.success(`${r.counts.create} created, ${r.counts.update} re-priced`); onDone(); }
                  catch (e) { toast.error("Generation failed", errMsg(e)); }
                }}>{pending ? `Create / update ${pending} PO(s)` : "Nothing to do"}</Button>)}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
