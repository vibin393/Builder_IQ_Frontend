"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { ContractsNav, Select, StatusPill, usd } from "@/components/contracts/common";
import { NewContractDialog, SeedDialog } from "@/components/contracts/ContractDialogs";
import { SetupPanel } from "@/components/contracts/SetupPanel";
import { Card, DataTable, day, ErrorNote, Loading, PageHeader, Tabs } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { contracts } from "@/lib/pkg/pkg_contracts";

const TABS = ["Contracts", "Trade list", "Purchase orders", "Setup"] as const;
type Tab = (typeof TABS)[number];

/** P5 trade contracts (Buildtopia Turnkey / UOM Contracts), per community. */
export default function TradeContractsPage() {
  const router = useRouter();
  const lk = useAsync(() => contracts.lookups(), []);
  const [cid, setCid] = useState("");
  const [tab, setTab] = useState<Tab>("Contracts");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [newOpen, setNewOpen] = useState(false);
  const [seedOpen, setSeedOpen] = useState(false);
  useEffect(() => {
    if (!cid && lk.data?.communities.length) {
      const saved = typeof window !== "undefined" ? localStorage.getItem("ctr.community") : null;
      setCid(lk.data.communities.find((c) => c.id === saved)?.id ?? lk.data.communities[lk.data.communities.length - 1].id);
    }
  }, [lk.data, cid]);
  useEffect(() => { if (cid) localStorage.setItem("ctr.community", cid); }, [cid]);
  const list = useAsync(() => (cid ? contracts.list({ community_id: cid, status: status || undefined, kind: kind || undefined }) : Promise.resolve([])), [cid, status, kind]);
  const trades = useAsync(() => (cid && tab === "Trade list" ? contracts.tradeList(cid) : Promise.resolve([])), [cid, tab]);
  const pos = useAsync(() => (cid && tab === "Purchase orders" ? contracts.purchaseOrders({ community_id: cid }) : Promise.resolve([])), [cid, tab]);

  return (
    <>
      <PageHeader title="Trade contracts"
        subtitle="Turnkey and unit-of-measure contracts per community: prices per plan × elevation × activity, primary/secondary source, terms — the source for generated purchase orders."
        action={<>
          {cid && lk.data && <Select label="Community" value={cid} onChange={(v) => { setCid(v); setSel([]); }} testid="ctr-community">
            {lk.data.communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}
          <Button onClick={() => setSeedOpen(true)} disabled={!cid} data-testid="open-seed">From carried bids</Button>
          <Button variant="primary" onClick={() => setNewOpen(true)} disabled={!cid} data-testid="open-new">New contract</Button>
        </>} />
      <ContractsNav active="contracts" />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      {(lk.error || list.error) && <ErrorNote message={(lk.error || list.error)!} />}

      {tab === "Contracts" && (
        <Card title={`Contracts (${list.data?.length ?? 0})`} padded={false} action={
          <div className="flex items-center gap-2">
            <Select label="Status" value={status} onChange={setStatus} width={140}>
              <option value="">All statuses</option>{["draft", "sent", "accepted", "terminated"].map((s) => <option key={s}>{s}</option>)}</Select>
            <Select label="Kind" value={kind} onChange={setKind} width={140}>
              <option value="">Turnkey + UOM</option><option value="turnkey">Turnkey</option><option value="uom">UOM</option></Select>
            <Button size="sm" disabled={sel.length < 2} data-testid="compare-selected"
              onClick={() => router.push(`/trade-contracts/compare?ids=${sel.join(",")}`)}>Compare ({sel.length}/4)</Button>
          </div>}>
          {list.data ? (
            <DataTable columns={[{ key: "s", label: "" }, { key: "n", label: "#" }, { key: "v", label: "Trade partner" }, { key: "t", label: "Trade" },
              { key: "p", label: "Phase" }, { key: "k", label: "Kind" }, { key: "st", label: "Status" }, { key: "e", label: "Effective" },
              { key: "x", label: "Expires" }, { key: "o", label: "Order" }, { key: "c", label: "Prices", align: "right" }]}
              empty="No contracts yet — create one or seed them from the community budget's carried bids.">
              {list.data.map((c) => (
                <tr key={c.id} data-testid="contract-row">
                  <td><input type="checkbox" aria-label={`select ${c.contract_number}`} checked={sel.includes(c.id)}
                    disabled={!sel.includes(c.id) && sel.length >= 4}
                    onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} /></td>
                  <td><Link href={`/trade-contracts/${c.id}`} className="font-mono underline">{c.contract_number}</Link></td>
                  <td>{c.vendor_name}</td><td>{c.trade_name ?? c.scope_name}</td><td>{c.phase_name ?? "All"}</td>
                  <td>{c.kind === "uom" ? "UOM" : "Turnkey"}</td><td><StatusPill status={c.status} active={c.is_active} /></td>
                  <td>{day(c.effective_on)}</td><td>{day(c.expires_on)}</td><td>{c.order_label}</td><td className="num">{c.price_count}</td>
                </tr>
              ))}
            </DataTable>
          ) : <Loading />}
        </Card>
      )}

      {tab === "Trade list" && (
        <Card title="Project trades" padded={false}>
          {trades.data ? (
            <DataTable columns={[{ key: "t", label: "Trade" }, { key: "a", label: "Turnkey finalized", align: "right" }, { key: "b", label: "Turnkey open", align: "right" },
              { key: "c", label: "UOM finalized", align: "right" }, { key: "d", label: "UOM open", align: "right" }, { key: "e", label: "Terminated", align: "right" }]}>
              {trades.data.map((t) => (
                <tr key={t.trade}><td>{t.trade}</td><td className="num">{t.turnkey_final}</td><td className="num">{t.turnkey_open}</td>
                  <td className="num">{t.uom_final}</td><td className="num">{t.uom_open}</td><td className="num">{t.terminated}</td></tr>
              ))}
            </DataTable>
          ) : <Loading />}
        </Card>
      )}

      {tab === "Purchase orders" && (
        <Card title={`Purchase orders (${pos.data?.length ?? 0})`} padded={false}>
          {pos.data ? (
            <DataTable maxHeight={640} columns={[{ key: "n", label: "PO #" }, { key: "l", label: "Lot" }, { key: "v", label: "Trade partner" }, { key: "k", label: "Kind" },
              { key: "s", label: "Status" }, { key: "c", label: "Contract" }, { key: "w", label: "Viewed" }, { key: "x", label: "Exported" }, { key: "t", label: "Total", align: "right" }]}
              empty="No purchase orders for this community yet. Generate them from a lot's activity list.">
              {pos.data.map((p) => (
                <tr key={p.id}><td className="font-mono">{p.po_number}</td>
                  <td>{p.lot_number ? <Link className="underline" href={`/activity-list/${p.job_id}`}>Lot {p.lot_number}</Link> : p.job_number}</td>
                  <td>{p.vendor_name}</td><td>{p.kind}</td><td><StatusPill status={p.status} /></td><td>{p.contract_number ?? "—"}</td>
                  <td>{p.viewed_at ? day(p.viewed_at) : "—"}</td><td>{p.exported ? "yes" : ""}</td><td className="num">{usd(p.total)}</td></tr>
              ))}
            </DataTable>
          ) : <Loading />}
        </Card>
      )}

      {tab === "Setup" && cid && <SetupPanel communityId={cid} />}

      {lk.data && cid && newOpen && <NewContractDialog open lookups={lk.data} communityId={cid} onClose={() => setNewOpen(false)}
        onCreated={(c) => router.push(`/trade-contracts/${c.id}`)} />}
      {lk.data && cid && seedOpen && <SeedDialog open lookups={lk.data} communityId={cid} onClose={() => setSeedOpen(false)} onDone={list.reload} />}
    </>
  );
}
