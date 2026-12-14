"use client";

import {
  Card,
  DataTable,
  ErrorNote,
  Loading,
  StatTile,
  money,
} from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { JobBudgetPanel } from "@/components/pkg/pkg_finance/JobBudgetPanel";

import type { JobTabProps } from "./types";

export default function JobCostTab({ job }: JobTabProps) {
  return (
    <div className="space-y-6">
      <JobCostTabInner jobId={job.id} />
      {/* Budget vs actual incl. Time Clock labor and vendor credits (TC-05, PO-05).
          Finance roles only; renders nothing for field roles. */}
      <JobBudgetPanel jobId={job.id} hasPlan={!!job.plan_id} mode="cost" />
    </div>
  );
}

function JobCostTabInner({ jobId }: { jobId: string }) {
  const cost = useAsync(() => api.jobCost(jobId), [jobId]);

  if (cost.loading) return <Loading />;
  if (!cost.data) return <ErrorNote message={cost.error ?? "No data"} />;

  const c = cost.data;

  const pending = Number(c.pending_change_total);
  const retained = Number(c.retainage_held);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Revised budget" value={money(c.revised_total)} />
        <StatTile label="Committed" value={money(c.committed_total)} hint="Issued POs" />
        <StatTile label="Actual" value={money(c.actual_total)} hint="Approved invoices" />
        <StatTile
          label="Variance"
          value={money(c.variance_total)}
          tone={c.over_budget ? "danger" : "ok"}
          hint={c.over_budget ? "Over budget" : "Within budget"}
        />
      </div>

      {/* The early warning: inside budget today, outside it if everything raised lands. */}
      {c.will_go_over && (
        <div
          className="reveal rounded-lg px-4 py-3 text-sm"
          style={{
            background: "var(--warn-soft)",
            color: "var(--warn)",
            borderLeft: "3px solid var(--warn)",
          }}
          role="status"
        >
          <strong>This home is inside budget today, but will not be.</strong>{" "}
          {money(pending)} of change orders are raised and awaiting approval. Approving them
          takes the forecast to {money(c.forecast_total)} against a budget of{" "}
          {money(c.revised_total)}.
        </div>
      )}

      {(pending > 0 || retained > 0) && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatTile
            label="Pending change"
            value={money(pending)}
            tone={pending ? "warn" : "default"}
            hint="Raised, not yet approved"
          />
          <StatTile
            label="Forecast"
            value={money(c.forecast_total)}
            tone={c.forecast_over_budget ? "danger" : "ok"}
            hint="Exposure plus what is in flight"
          />
          <StatTile
            label="Retainage held"
            value={money(retained)}
            hint="Costed, not yet paid out"
          />
        </div>
      )}

      <Card title="By cost code" padded={false}>
        <DataTable
          columns={[
            { key: "code", label: "Cost code" },
            { key: "budget", label: "Budget", align: "right" },
            { key: "com", label: "Committed", align: "right" },
            { key: "act", label: "Actual", align: "right" },
            { key: "pend", label: "Pending", align: "right" },
            { key: "fcst", label: "Forecast", align: "right" },
            { key: "left", label: "Remaining", align: "right" },
          ]}
          empty="No budget or purchase orders on this home yet."
        >
          {c.lines.map((line) => {
            const pend = Number(line.pending_change);
            const forecastOver = Number(line.forecast_variance) < 0;
            return (
              <tr key={line.cost_code_id}>
                <td>
                  <div className="font-medium">{line.code}</div>
                  <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {line.name}
                  </div>
                </td>
                <td className="num">{money(line.revised_amount)}</td>
                <td className="num">{money(line.committed_amount)}</td>
                <td className="num">{money(line.actual_amount)}</td>
                <td className="num">
                  {pend > 0 ? (
                    <span style={{ color: "var(--warn)" }}>{money(pend)}</span>
                  ) : (
                    <span style={{ color: "var(--fg-subtle)" }}>—</span>
                  )}
                </td>
                <td className="num">
                  <span style={{ color: forecastOver ? "var(--danger)" : "var(--fg)" }}>
                    {money(line.forecast)}
                  </span>
                </td>
                <td className="num">
                  <span
                    style={{ color: Number(line.uncommitted) < 0 ? "var(--danger)" : "var(--fg)" }}
                  >
                    {money(line.uncommitted)}
                  </span>
                </td>
              </tr>
            );
          })}
        </DataTable>
      </Card>
    </div>
  );
}
