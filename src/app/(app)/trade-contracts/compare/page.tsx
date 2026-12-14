"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { Button } from "@/components/Button";
import { ContractsNav, StatusPill, usd } from "@/components/contracts/common";
import { Card, EmptyState, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { contracts } from "@/lib/pkg/pkg_contracts";

function CompareInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const ids = (sp.get("ids") ?? "").split(",").filter(Boolean);
  const all = useAsync(() => contracts.list(), []);
  const [pick, setPick] = useState<string[]>(ids);
  const cmp = useAsync(() => (ids.length ? contracts.compare(ids) : Promise.resolve(null)), [ids.join(",")]);

  return (
    <>
      <PageHeader title="Compare contracts" subtitle="Up to four turnkey or UOM contracts side by side, per plan × elevation × activity; the lowest price is highlighted." />
      <ContractsNav active="compare" />
      <Card title="Choose contracts (max 4)">
        {all.data ? (
          <div className="grid items-center gap-2 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
            {[0, 1, 2, 3].map((i) => (
              <select key={i} className="input" aria-label={`Contract ${i + 1}`} value={pick[i] ?? ""} data-testid={`cmp-pick-${i}`}
                onChange={(e) => { const n = [...pick]; n[i] = e.target.value; setPick(n.filter(Boolean)); }}>
                <option value="">—</option>
                {(all.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.contract_number} · {c.trade_name} · {c.vendor_name}</option>)}
              </select>
            ))}
            <Button variant="primary" disabled={!pick.length} data-testid="cmp-go" onClick={() => router.push(`/trade-contracts/compare?ids=${pick.join(",")}`)}>Compare</Button>
          </div>
        ) : <Loading variant="text" />}
      </Card>
      <div className="mt-5">
        {cmp.error && <ErrorNote message={cmp.error} />}
        {!ids.length ? <EmptyState title="Pick contracts to compare" /> : !cmp.data ? <Loading /> : (
          <Card padded={false} title="Side by side">
            <div className="overflow-auto" style={{ maxHeight: 640 }}>
              <table className="data" data-testid="compare-table">
                <thead>
                  <tr><th>Plan</th><th>Elev.</th><th>Activity</th>
                    {cmp.data.contracts.map((c) => (
                      <th key={c.id} className="num"><Link className="underline" href={`/trade-contracts/${c.id}`}>{c.contract_number}</Link><br />
                        <span className="font-normal">{c.vendor_name}</span><br /><StatusPill status={c.status} active={c.is_active} /></th>))}
                    <th className="num">Spread</th></tr>
                </thead>
                <tbody>
                  {cmp.data.rows.map((r, i) => (
                    <tr key={i}><td>{r.plan}</td><td>{r.elevation}</td><td>{r.activity}</td>
                      {r.values.map((v, j) => (
                        <td key={j} className="num" style={v !== null && v === r.low && r.values.filter((x) => x !== null).length > 1 ? { color: "var(--ok)", fontWeight: 600 } : {}}>{usd(v, 2)}</td>))}
                      <td className="num">{usd(r.spread, 2)}</td></tr>
                  ))}
                </tbody>
                <tfoot><tr><td colSpan={3} className="font-semibold">Total</td>
                  {cmp.data.totals.map((t, i) => <td key={i} className="num font-semibold">{usd(t, 2)}</td>)}<td /></tr></tfoot>
              </table>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}

export default function ComparePage() {
  return <Suspense fallback={<Loading />}><CompareInner /></Suspense>;
}
