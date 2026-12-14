"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/Button";
import { usd } from "@/components/contracts/common";
import { GeneratePOsDialog } from "@/components/contracts/GeneratePOsDialog";
import { Card, DataTable, day, ErrorNote, Loading, StatTile, Tabs } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { contracts } from "@/lib/pkg/pkg_contracts";

const VIEWS = ["Standard", "Budget", "Variance log"] as const;
type View = (typeof VIEWS)[number];
const SRC: Record<string, string> = { budget: "Plan budget", plan: "Plan", option: "Option", lot_add: "Lot add" };

const varStyle = (v: number | null) => (v == null || Math.abs(v) < 0.005 ? {} : { color: v > 0 ? "var(--danger)" : "var(--ok)" });

/** Lot activity list (Buildtopia Lot Activity List): plan budget + options, the contract that
 *  prices each activity, its POs; Budget view and the lot Variance Log. `targetId` = job or lot id. */
export function ActivityListView({ targetId }: { targetId: string }) {
  const [view, setView] = useState<View>("Standard");
  const [gen, setGen] = useState(false);
  const al = useAsync(() => contracts.activityList(targetId), [targetId]);
  const vl = useAsync(() => (view === "Variance log" ? contracts.varianceLog(targetId) : Promise.resolve(null)), [targetId, view]);
  if (al.error) return <ErrorNote message={al.error} />;
  if (!al.data) return <Loading />;
  const { lot, lines, totals } = al.data;

  return (
    <div data-testid="activity-list">
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <StatTile label="Budget" value={usd(totals.budget)} />
        <StatTile label="Contracted" value={usd(totals.contract)} hint={`${totals.covered} of ${totals.lines} activities`} />
        <StatTile label="On purchase orders" value={usd(totals.po)} />
        <StatTile label="Contract vs budget" value={usd(totals.contract - totals.budget_covered)} hint="on contracted activities" />
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Tabs tabs={VIEWS} active={view} onChange={setView} />
        <div className="flex items-center gap-2">
          <Link className="btn btn-ghost btn-sm" href={`/trade-contracts`}>Contracts</Link>
          <Button variant="primary" disabled={!lot.job_id} onClick={() => setGen(true)} data-testid="open-generate"
            title={lot.job_id ? "" : "Start a job on this lot to raise POs"}>Generate purchase orders</Button>
        </div>
      </div>

      {view !== "Variance log" && (
        <Card padded={false} title={`${lines.length} activities`}>
          {view === "Standard" ? (
            <DataTable maxHeight={620} columns={[{ key: "a", label: "Activity" }, { key: "p", label: "Package" }, { key: "o", label: "Option" },
              { key: "s", label: "Source" }, { key: "t", label: "Trade / partner" }, { key: "q", label: "Qty", align: "right" }, { key: "po", label: "PO #" }]}>
              {lines.map((r) => (
                <tr key={r.key} data-testid="activity-row">
                  <td><span className="font-mono text-xs">{r.cost_code ?? r.scope_code ?? ""}</span> {r.description}</td>
                  <td className="text-xs">{r.package ?? "—"}</td><td>{r.option_code ?? ""}</td><td>{SRC[r.source]}</td>
                  <td>{r.vendor_name ? <>{r.vendor_name}<br /><Link className="text-xs underline" href={`/trade-contracts/${r.contract_id}`}>{r.contract_number}</Link></> : <span style={{ color: "var(--fg-subtle)" }}>no contract{r.carried ? ` (budget: ${r.carried})` : ""}</span>}</td>
                  <td className="num">{r.quantity ?? 1}{r.uom ? ` ${r.uom}` : ""}</td><td className="font-mono text-xs">{r.po_numbers.join(", ")}</td>
                </tr>
              ))}
            </DataTable>
          ) : (
            <DataTable maxHeight={620} columns={[{ key: "a", label: "Activity" }, { key: "b", label: "Budget", align: "right" }, { key: "c", label: "Contract", align: "right" },
              { key: "d", label: "Contract − budget", align: "right" }, { key: "e", label: "PO", align: "right" }, { key: "f", label: "PO − budget", align: "right" }]}>
              {lines.map((r) => (
                <tr key={r.key}>
                  <td><span className="font-mono text-xs">{r.cost_code ?? r.scope_code ?? ""}</span> {r.description}</td>
                  <td className="num">{usd(r.budget)}</td><td className="num">{usd(r.contract_amount)}</td>
                  <td className="num" style={varStyle(r.variance_budget_contract)}>{usd(r.variance_budget_contract)}</td>
                  <td className="num">{r.po_amount ? usd(r.po_amount) : "—"}</td>
                  <td className="num" style={varStyle(r.variance_budget_po)}>{usd(r.variance_budget_po)}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </Card>
      )}

      {view === "Variance log" && (vl.data ? (
        <div className="grid gap-5" data-testid="variance-log">
          <Card padded={false} title={`Variance purchase orders (${vl.data.entries.length})`}>
            <DataTable columns={[{ key: "d", label: "Date" }, { key: "v", label: "Trade partner" }, { key: "p", label: "PO #" }, { key: "a", label: "Activity" },
              { key: "c", label: "Variance code" }, { key: "m", label: "Amount", align: "right" }]} empty="No variance POs on this lot.">
              {vl.data.entries.map((e, i) => (
                <tr key={i}><td>{day(e.date)}</td><td>{e.vendor_name}</td><td className="font-mono">{e.po_number}</td><td>{e.activity}</td>
                  <td>{e.variance_code ?? "—"}</td><td className="num">{usd(e.amount, 2)}</td></tr>))}
            </DataTable>
          </Card>
          <Card padded={false} title="Budget vs contract vs PO by activity">
            <DataTable maxHeight={520} columns={[{ key: "a", label: "Activity" }, { key: "t", label: "Trade partner" }, { key: "b", label: "Budget", align: "right" },
              { key: "c", label: "Contract", align: "right" }, { key: "p", label: "PO", align: "right" }, { key: "v", label: "PO − budget", align: "right" }]}>
              {vl.data.activities.map((r) => (
                <tr key={r.key}><td>{r.description}</td><td>{r.vendor_name ?? "—"}</td><td className="num">{usd(r.budget)}</td>
                  <td className="num">{usd(r.contract_amount)}</td><td className="num">{r.po_amount ? usd(r.po_amount) : "—"}</td>
                  <td className="num" style={varStyle(r.variance_budget_po)}>{usd(r.variance_budget_po)}</td></tr>))}
            </DataTable>
          </Card>
        </div>
      ) : <Loading />)}

      {lot.job_id && gen && <GeneratePOsDialog open jobId={lot.job_id} onClose={() => setGen(false)} onDone={al.reload} />}
    </div>
  );
}
