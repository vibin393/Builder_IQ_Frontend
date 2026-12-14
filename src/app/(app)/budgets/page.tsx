"use client";

import Link from "next/link";

import { usd } from "@/components/budget/common";
import { Card, DataTable, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { budget } from "@/lib/pkg/pkg_budget";

/** Community budgets: every community with its lot mix and budget headline numbers. */
export default function BudgetsPage() {
  const rows = useAsync(() => budget.communities(), []);
  return (
    <>
      <PageHeader title="Community budgets"
        subtitle="Lot mix, bid selection, per-lot construction budget, fees and the project budget by cost code — per community." />
      {rows.error && <ErrorNote message={rows.error} />}
      {!rows.data ? <Loading /> : (
        <Card padded={false}>
          <DataTable empty="No communities yet." columns={[
            { key: "n", label: "Community" }, { key: "l", label: "Lots", align: "right" }, { key: "p", label: "Plotted", align: "right" },
            { key: "s", label: "Scopes", align: "right" }, { key: "c", label: "Construction", align: "right" },
            { key: "f", label: "Fees (gross)", align: "right" }, { key: "t", label: "Project total", align: "right" }, { key: "a", label: "" },
          ]}>
            {rows.data.map((c) => (
              <tr key={c.id} data-testid={`budget-row-${c.code}`}>
                <td><div className="font-medium">{c.name}</div><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{c.code}{c.city ? ` · ${c.city}` : ""}</div></td>
                <td className="num">{c.lots}</td><td className="num">{c.plotted}</td><td className="num">{c.scopes}</td>
                <td className="num">{c.has_budget ? usd(c.construction_total) : "—"}</td>
                <td className="num">{c.has_budget ? usd(c.fees_gross) : "—"}</td>
                <td className="num font-semibold">{c.has_budget ? usd(c.project_total) : "—"}</td>
                <td className="whitespace-nowrap">
                  <Link className="btn btn-ghost btn-sm" href={`/communities/${c.id}/lot-mix`}>Lot mix</Link>
                  <Link className="btn btn-ghost btn-sm" href={`/communities/${c.id}/budget`}>Budget</Link>
                </td>
              </tr>
            ))}
          </DataTable>
        </Card>
      )}
    </>
  );
}
