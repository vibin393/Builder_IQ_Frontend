"use client";

import { useState } from "react";

import {
  Card,
  DataTable,
  ErrorNote,
  Loading,
  PageHeader,
  StatusBadge,
  day,
  money,
} from "@/components/ui";
import { PortalPOSheet } from "@/components/pkg/pkg_finance/PortalParts";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";

export default function PortalPurchaseOrders() {
  const pos = useAsync(() => api.portalPurchaseOrders(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  async function acknowledge(id: string) {
    setBusy(true);
    setError(null);
    try {
      await api.portalAcknowledge(id);
      pos.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not acknowledge");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="My purchase orders"
        subtitle="Work the builder has committed to you. Acknowledge it, submit your invoices and lien waivers to request payment, and mark the work complete."
      />

      {error && (
        <div className="mb-4">
          <ErrorNote message={error} />
        </div>
      )}

      <Card padded={false}>
        {pos.loading ? (
          <Loading />
        ) : (
          <DataTable
            columns={[
              { key: "po", label: "PO" },
              { key: "status", label: "Status" },
              { key: "issued", label: "Issued", align: "right" },
              { key: "total", label: "Amount", align: "right" },
              { key: "act", label: "", align: "right" },
            ]}
            empty="No purchase orders issued to you yet."
          >
            {(pos.data ?? []).map((po) => (
              <tr key={po.id}>
                <td className="font-medium"><button className="hover:underline" onClick={() => setOpenId(po.id)}>{po.po_number}</button></td>
                <td>
                  <StatusBadge status={po.status} />
                </td>
                <td className="num text-sm">{day(po.issued_date)}</td>
                <td className="num">{money(po.total)}</td>
                <td className="num">
                  <button className="btn btn-ghost btn-sm" onClick={() => setOpenId(po.id)}>Open</button>
                  {po.status === "issued" && (
                    <button className="btn btn-primary btn-sm" onClick={() => acknowledge(po.id)} disabled={busy}>
                      Acknowledge
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>
      {openId && <PortalPOSheet id={openId} onClose={() => setOpenId(null)} onChanged={() => pos.reload()} />}
    </>
  );
}
