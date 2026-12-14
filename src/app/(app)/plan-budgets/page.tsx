"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/Button";
import { PbNav, errMsg, usd } from "@/components/planbudget/common";
import { useToast } from "@/components/Toast";
import { Card, DataTable, ErrorNote, Loading, PageHeader, StatTile } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { planbudget } from "@/lib/pkg/pkg_planbudget";
import type { SeedResult } from "@/types/pkg/pkg_planbudget";

/** Plan proforma budgets overview (Buildtopia #11 / #73) and the explicit "build from existing data" seed. */
export default function PlanBudgetsPage() {
  const toast = useToast();
  const plans = useAsync(() => planbudget.plans(), []);
  const [seed, setSeed] = useState<SeedResult | null>(null);
  const rows = plans.data ?? [];
  const withBudget = rows.filter((p) => p.budget_lines > 0);
  return (
    <>
      <PageHeader title="Plan budgets"
        subtitle="Proforma budget and activity list per plan. Open a plan to edit its activities (quantity / UOM) and its proforma (current vs revised, base / option / UOM)."
        action={<Button variant="primary" data-testid="pb-seed" onClick={async () => {
          try { const r = await planbudget.seed({}); setSeed(r); toast.success("Built from existing data"); plans.reload(); }
          catch (e) { toast.error("Not built", errMsg(e)); }
        }}>Build from existing data</Button>} />
      <PbNav active="overview" />
      {seed && (
        <Card title="Build result">
          <p className="text-sm" data-testid="pb-seed-result">
            {seed.activities_created ?? 0} activity codes created ({seed.trade_level_activities ?? 0} trade-level) · {seed.plan_activities_created ?? 0} plan activities
            · {seed.templates_created ?? 0} templates ({seed.template_lines_created ?? 0} lines){seed.community ? ` from ${seed.community}` : ""}
            · {seed.proforma?.lines_created ?? 0} proforma lines on {seed.proforma?.plans ?? 0} plans. Nothing that already existed was changed.
            {seed.note ? ` ${seed.note}` : ""}
          </p>
        </Card>
      )}
      <div className="my-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Plans" value={rows.length} />
        <StatTile label="With a proforma" value={withBudget.length} tone={withBudget.length ? "ok" : "warn"} />
        <StatTile label="Average revised / plan" value={withBudget.length ? usd(withBudget.reduce((s, p) => s + p.revised, 0) / withBudget.length) : "—"} />
        <StatTile label="Activities on plans" value={rows.reduce((s, p) => s + p.activities, 0)} />
      </div>
      <Card padded={false}>
        {plans.error ? <div className="p-4"><ErrorNote message={plans.error} /></div> : plans.loading && !plans.data ? <Loading /> : (
          <div className="overflow-x-auto">
            <DataTable empty="No plans yet." columns={[{ key: "p", label: "Plan" }, { key: "sf", label: "SF", align: "right" },
              { key: "a", label: "Activities", align: "right" }, { key: "l", label: "Budget lines", align: "right" },
              { key: "c", label: "Current", align: "right" }, { key: "r", label: "Revised", align: "right" }, { key: "psf", label: "$ / SF", align: "right" },
              { key: "x", label: "" }]}>
              {rows.map((p) => (
                <tr key={p.id} data-testid="pb-plan-row" style={p.is_active ? undefined : { opacity: 0.55 }}>
                  <td><span className="font-mono text-xs">{p.code}</span> {p.name}</td>
                  <td className="num tnum">{p.square_feet ?? "—"}</td>
                  <td className="num">{p.activities}</td>
                  <td className="num">{p.budget_lines}</td>
                  <td className="num tnum">{p.budget_lines ? usd(p.current) : "—"}</td>
                  <td className="num tnum">{p.budget_lines ? usd(p.revised) : "—"}</td>
                  <td className="num tnum">{p.per_sf != null && p.budget_lines ? usd(p.per_sf, 2) : "—"}</td>
                  <td className="whitespace-nowrap">
                    <Link className="btn btn-ghost btn-sm" href={`/plans/${p.id}?tab=proforma`}>Proforma</Link>
                    <Link className="btn btn-ghost btn-sm" href={`/plans/${p.id}?tab=activities`}>Activities</Link>
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>
    </>
  );
}
