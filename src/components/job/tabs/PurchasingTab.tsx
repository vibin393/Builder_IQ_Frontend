"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/Button";
import { useIssuePurchaseOrder } from "@/components/IssuePurchaseOrder";
import {
  Card,
  DataTable,
  ErrorNote,
  Field,
  Loading,
  Modal,
  StatusBadge,
  day,
  money,
} from "@/components/ui";
import { api } from "@/lib/api";
import { byId, useAsync } from "@/lib/hooks";

import type { JobTabProps } from "./types";

export default function PurchasingTab({ job, reload }: JobTabProps) {
  return <Purchasing jobId={job.id} onChange={reload} />;
}

function Purchasing({ jobId, onChange }: { jobId: string; onChange: () => void }) {
  const pos = useAsync(() => api.listPurchaseOrders({ job_id: jobId }), [jobId]);
  const vendors = useAsync(() => api.listVendors(), []);
  const codes = useAsync(() => api.listCostCodes(), []);
  const [open, setOpen] = useState(false);
  // Shared with the Purchase orders screen: it reads which gate refused (compliance
  // or budget) and asks for the matching override, with a reason.
  const { issue, dialog } = useIssuePurchaseOrder(() => {
    pos.reload();
    onChange();
  });

  const vendor = byId(vendors.data);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="primary" icon="purchaseOrders" onClick={() => setOpen(true)}>
          New purchase order
        </Button>
      </div>

      <Card padded={false}>
        {pos.loading ? (
          <Loading />
        ) : (
          <DataTable
            columns={[
              { key: "po", label: "PO" },
              { key: "vendor", label: "Trade" },
              { key: "status", label: "Status" },
              { key: "issued", label: "Issued", align: "right" },
              { key: "total", label: "Total", align: "right" },
              { key: "act", label: "", align: "right" },
            ]}
            empty="No purchase orders on this home."
          >
            {(pos.data ?? []).map((po) => (
              <tr key={po.id}>
                <td className="font-medium">
                  <Link href={`/purchase-orders/${po.id}`} className="hover:underline">
                    {po.po_number}
                  </Link>
                </td>
                <td>{vendor.get(po.vendor_id)?.name ?? "—"}</td>
                <td>
                  <StatusBadge status={po.status} />
                </td>
                <td className="num text-sm">{day(po.issued_date)}</td>
                <td className="num">{money(po.total)}</td>
                <td className="num">
                  {po.status === "draft" && (
                    <Button variant="primary" size="sm" loadingText="Issuing…" onClick={() => issue(po)}>
                      Issue
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>

      <NewPO
        jobId={jobId}
        vendors={vendors.data ?? []}
        codes={codes.data ?? []}
        open={open}
        onClose={() => setOpen(false)}
        onDone={() => {
          setOpen(false);
          pos.reload();
        }}
      />
      {dialog}
    </div>
  );
}

function NewPO({
  jobId,
  vendors,
  codes,
  open,
  onClose,
  onDone,
}: {
  jobId: string;
  vendors: { id: string; name: string }[];
  codes: { id: string; code: string; name: string }[];
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [vendorId, setVendorId] = useState("");
  const [costCodeId, setCostCodeId] = useState("");
  const [amount, setAmount] = useState("");
  const [retainage, setRetainage] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.createPurchaseOrder({
        job_id: jobId,
        vendor_id: vendorId,
        lines: [{ cost_code_id: costCodeId, amount }],
        retainage_percent: retainage || "0",
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the purchase order");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="New purchase order" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Trade">
          <select className="input" value={vendorId} onChange={(e) => setVendorId(e.target.value)} required>
            <option value="">Select…</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Cost code">
          <select className="input" value={costCodeId} onChange={(e) => setCostCodeId(e.target.value)} required>
            <option value="">Select…</option>
            {codes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Amount">
          <input className="input" value={amount} onChange={(e) => setAmount(e.target.value)} required placeholder="20000.00" />
        </Field>
        <Field
          label="Retainage %"
          hint={
            Number(retainage) > 0 && Number(amount) > 0
              ? `${money((Number(amount) * Number(retainage)) / 100)} withheld until the scope is signed off.`
              : "Held back from every payment until the scope completes. Leave at 0 for materials."
          }
        >
          <input
            className="input"
            value={retainage}
            onChange={(e) => setRetainage(e.target.value)}
            inputMode="decimal"
            placeholder="0"
          />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Creating…" : "Create draft"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
