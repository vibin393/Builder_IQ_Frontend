"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Loading } from "@/components/ui";
import { lotplus } from "@/lib/pkg/pkg_lotplus";
import type { LpPaymentPrompt } from "@/types/pkg/pkg_lotplus";

import { Muted, WideModal, errMsg, usd } from "./common";

/**
 * Project Settings "Prompt for payment approval upon completion of scheduling tasks" (screen 61).
 *
 * Mount it right after a schedule task is completed: `<PaymentApprovalPrompt taskId={id} onClose={...} />`.
 *  - mode off: renders nothing and closes itself;
 *  - mode auto: approves every eligible PO, shows a toast, closes;
 *  - mode prompt: shows the POs (linked to the task, or all of the task's trade on the job) to tick.
 */
export function PaymentApprovalPrompt({ taskId, onClose, onApproved }: {
  taskId: string; onClose: () => void; onApproved?: () => void;
}) {
  const toast = useToast();
  const [data, setData] = useState<LpPaymentPrompt | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  useEffect(() => {
    let off = false;
    lotplus.paymentPrompt(taskId).then(async (p) => {
      if (off) return;
      if (!p.show) { onClose(); return; }
      if (p.mode === "auto") {
        try {
          const r = await lotplus.approvePayments(taskId, { auto: true });
          toast.success(`${r.approved} PO${r.approved === 1 ? "" : "s"} approved for payment`, r.po_numbers.join(", "));
          onApproved?.();
        } catch (e) { toast.error("Payment approval failed", errMsg(e)); }
        onClose();
        return;
      }
      setData(p);
      setSel(new Set(p.pos.map((x) => x.id)));
    }).catch(() => onClose());
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  async function approve() {
    try {
      const r = await lotplus.approvePayments(taskId, { po_ids: [...sel] });
      toast.success(`${r.approved} PO${r.approved === 1 ? "" : "s"} approved for payment`, r.po_numbers.join(", "));
      onApproved?.();
      onClose();
    } catch (e) { toast.error("Not approved", errMsg(e)); }
  }
  if (!data) return null;
  return (
    <WideModal open title={`Approve payment — ${data.task_name}`} onClose={onClose} testid="pay-prompt">
      {!data.pos ? <Loading /> : (
        <>
          <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
            This task is complete. Approve the related purchase orders for payment
            ({data.scope === "trade" ? "all open POs for the task's trade on this home" : "POs linked to this task"}).
          </p>
          <div className="overflow-x-auto">
            <table className="data">
              <thead><tr><th /><th>PO</th><th>Trade partner</th><th>Status</th><th className="num">Total</th><th>Trade reported done</th></tr></thead>
              <tbody>
                {data.pos.map((p) => (
                  <tr key={p.id}>
                    <td><input type="checkbox" checked={sel.has(p.id)} data-testid={`pay-sel-${p.po_number}`}
                      onChange={() => setSel((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} /></td>
                    <td className="font-medium">{p.po_number}{p.title && <div className="text-xs"><Muted>{p.title}</Muted></div>}</td>
                    <td>{p.vendor ?? "—"}</td><td>{p.status}</td><td className="num">{usd(p.total, 2)}</td>
                    <td>{p.work_complete_reported_on ?? <Muted>—</Muted>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={onClose} data-testid="pay-later">Later</Button>
            <Button variant="primary" disabled={!sel.size} onClick={approve} data-testid="pay-approve">Approve {sel.size} for payment</Button>
          </div>
        </>
      )}
    </WideModal>
  );
}
