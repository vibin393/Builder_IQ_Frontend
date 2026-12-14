"use client";

import { useState } from "react";

import { Button } from "@/components/Button";
import { Card, DataTable, ErrorNote, Loading, StatusBadge, day } from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useAsync } from "@/lib/hooks";
import { salesdesk } from "@/lib/pkg/pkg_salesdesk";

import { SubTabs, Toolbar, errMsg, usd } from "./common";

const TABS = [{ key: "current", label: "Current" }, { key: "settled", label: "Settled" }, { key: "terminated", label: "Terminated" }] as const;
type Tab = (typeof TABS)[number]["key"];

/** Buildtopia "Buyers": current / settled / terminated with projected settlement date. */
export function BuyersTab({ cid }: { cid: string }) {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("current");
  const [q, setQ] = useState("");
  const list = useAsync(() => salesdesk.buyers(tab, cid, q || undefined), [tab, cid, q]);
  async function act(p: Promise<unknown>, msg: string) {
    try { await p; toast.success(msg); list.reload(); } catch (e) { toast.error("Failed", errMsg(e)); }
  }
  return (
    <Card title="Buyers" padded={false}>
      <div className="px-4 pt-3">
        <SubTabs testid="buyer-tab" tabs={TABS} active={tab} onChange={setTab} counts={list.data?.counts} />
        <Toolbar><input className="input" placeholder="Search buyer, lot, address" value={q} onChange={(e) => setQ(e.target.value)} data-testid="buyer-q" /></Toolbar>
      </div>
      {list.error && <ErrorNote message={list.error} />}
      {!list.data ? <Loading /> : (
        <DataTable empty="No buyers listed." columns={[
          { key: "b", label: "Buyer" }, { key: "l", label: "Lot" }, { key: "a", label: "Address" }, { key: "p", label: "Plan" },
          { key: "s", label: "Sales status" }, { key: "c", label: "Construction" }, { key: "t", label: "Total price", align: "right" },
          { key: "cd", label: "Completion" }, { key: "ps", label: tab === "terminated" ? "Terminated" : tab === "settled" ? "Settled" : "Projected settlement" },
          { key: "x", label: "Actions" },
        ]}>
          {[...list.data.rows.map((r) => (
            <tr key={r.contract_id} data-testid={`buyer-row-${r.lot_number ?? r.job_number}`}>
              <td className="font-medium">{r.buyer}<div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{r.email ?? ""}</div></td>
              <td>{r.lot_number ?? "—"}</td><td>{r.address ?? "—"}</td><td>{r.plan ?? "—"}</td>
              <td><StatusBadge status={r.sales_status} /></td><td><StatusBadge status={r.construction_status} /></td>
              <td className="num">{usd(r.total_price)}</td><td>{day(r.completion_date)}</td>
              <td>
                {tab === "current" ? (
                  <input type="date" className="input" value={r.projected_settlement_on ?? ""} data-testid={`buyer-settle-${r.lot_number ?? r.job_number}`}
                    onChange={(e) => act(salesdesk.patchBuyer(r.contract_id, { projected_settlement_on: e.target.value || null }), "Projected settlement saved")} />
                ) : tab === "terminated" ? <>{day(r.terminated_on)} <span className="text-xs">{r.termination_reason}</span></> : day(r.settled_on)}
              </td>
              <td className="whitespace-nowrap">
                {tab === "current" && (
                  <>
                    <Button size="sm" onClick={() => act(salesdesk.settleBuyer(r.contract_id), "Marked settled")}>Settle</Button>
                    <Button size="sm" variant="ghost" data-testid={`buyer-term-${r.lot_number ?? r.job_number}`} onClick={() => {
                      const why = prompt("Reason for terminating the purchase agreement?");
                      if (why) act(salesdesk.terminateBuyer(r.contract_id, why), "Agreement terminated; lot back on the market");
                    }}>Terminate</Button>
                  </>
                )}
              </td>
            </tr>
          )), list.data.rows.length ? (
            <tr key="tot" style={{ background: "var(--surface-2)", fontWeight: 600 }}>
              <td colSpan={6}>Total amount</td><td className="num">{usd(list.data.total_amount)}</td><td colSpan={3} />
            </tr>
          ) : null]}
        </DataTable>
      )}
    </Card>
  );
}
