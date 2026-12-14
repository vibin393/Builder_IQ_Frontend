"use client";

/**
 * Financial reports (RPT-01..04) on the <ReportShell>: Work in progress, Cash flow,
 * Invoicing, and Budgeted vs projected — each with Columns, Filters, Export, Print.
 */

import { useState } from "react";

import { StatTile } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import type { BudgetProjRow, CashFlowRow, InvoicingRow, WipRow } from "@/types/pkg/pkg_finance";

import { usd } from "./common";
import { ReportShell, type ReportColumn, type ReportFilter } from "./ReportShell";

export type FinancialReportKind = "wip" | "cashflow" | "invoicing" | "budget-projected";

export const FINANCIAL_REPORTS: { id: FinancialReportKind; label: string }[] = [
  { id: "wip", label: "Work in progress" },
  { id: "cashflow", label: "Cash flow" },
  { id: "invoicing", label: "Invoicing" },
  { id: "budget-projected", label: "Budgeted vs projected" },
];

const JOB_STATUS: ReportFilter = {
  kind: "select", key: "status", label: "Job status",
  options: [
    { value: "sold", label: "Sold" }, { value: "permitting", label: "Permitting" }, { value: "under_construction", label: "Under construction" },
    { value: "on_hold", label: "On hold" }, { value: "complete", label: "Complete" }, { value: "closed", label: "Closed" },
  ],
};
const JOB: ReportFilter = { kind: "job", key: "job_id", label: "Job" };
const jobCols = <R extends { job_number: string; job_name: string }>(): ReportColumn<R>[] => [
  { key: "job_number", label: "Job" },
  { key: "job_name", label: "Name", render: (r) => r.job_name },
];

export function FinancialReport({ kind }: { kind: FinancialReportKind }) {
  const [f, setF] = useState<Record<string, string>>({});
  const key = JSON.stringify(f);

  const wip = useAsync(() => (kind === "wip" ? fin.wip({ job_id: f.job_id, status: f.status }) : Promise.resolve(null)), [kind, key]);
  const cash = useAsync(() => (kind === "cashflow" ? fin.cashFlow({ job_id: f.job_id, start: f.start, end: f.end, interval: (f.interval as "week" | "month") || "week" }) : Promise.resolve(null)), [kind, key]);
  const inv = useAsync(() => (kind === "invoicing" ? fin.invoicing({ job_id: f.job_id, status: f.status, start: f.start, end: f.end }) : Promise.resolve(null)), [kind, key]);
  const bvp = useAsync(() => (kind === "budget-projected" ? fin.budgetVsProjected({ job_id: f.job_id, status: f.status }) : Promise.resolve(null)), [kind, key]);

  if (kind === "wip") {
    const t = wip.data?.totals ?? {};
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <StatTile label="Earned revenue" value={usd(t.earned_revenue)} />
          <StatTile label="Billed to date" value={usd(t.billed_to_date)} />
          <StatTile label="Over billing" value={usd(t.over_billing)} tone={t.over_billing ? "warn" : "default"} />
          <StatTile label="Under billing" value={usd(t.under_billing)} tone={t.under_billing ? "warn" : "default"} />
        </div>
        <ReportShell<WipRow>
          id="wip" title="Work in progress" description="Measure progress, recognize revenue (cost-to-cost % complete), and flag over/under-billing across jobs."
          rows={wip.data?.rows ?? []} rowKey={(r) => r.job_id} loading={wip.loading} error={wip.error} totals={wip.data?.totals}
          filters={[JOB, JOB_STATUS]} filterValue={f} onFilterChange={setF} emptyText="No jobs with a contract or costs yet."
          columns={[
            ...jobCols<WipRow>(),
            { key: "contract_amount", label: "Contract", align: "right", format: "money", total: true },
            { key: "estimated_cost", label: "Est. cost", align: "right", format: "money", total: true },
            { key: "actual_cost", label: "Cost to date", align: "right", format: "money", total: true },
            { key: "percent_complete", label: "% complete", align: "right", format: "percent" },
            { key: "earned_revenue", label: "Earned revenue", align: "right", format: "money", total: true },
            { key: "billed_to_date", label: "Billed to date", align: "right", format: "money", total: true },
            { key: "over_billing", label: "Over billing", align: "right", format: "money", total: true },
            { key: "under_billing", label: "Under billing", align: "right", format: "money", total: true },
            { key: "estimated_gross_profit", label: "Est. gross profit", align: "right", format: "money", total: true, defaultHidden: true },
            { key: "cost_to_complete", label: "Cost to complete", align: "right", format: "money", total: true, defaultHidden: true },
          ]}
        />
      </div>
    );
  }
  if (kind === "cashflow") {
    const t = cash.data?.totals ?? {};
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <StatTile label="Expected in" value={usd(t.inflow)} tone="ok" />
          <StatTile label="Expected out" value={usd(t.outflow)} tone="warn" />
          <StatTile label="Net" value={usd(t.net)} tone={(t.net ?? 0) < 0 ? "danger" : "ok"} />
        </div>
        <ReportShell<CashFlowRow>
          id="cash-flow" title="Cash flow" description={`Forecast inflows (invoices and deposits due) and outflows (bills and open PO commitments), by ${f.interval === "month" ? "month" : "week"}. Overdue items land in the first period.`}
          rows={cash.data?.rows ?? []} rowKey={(r) => r.period_start} loading={cash.loading} error={cash.error} totals={cash.data?.totals}
          filters={[{ kind: "dateRange", key: "range", label: "Period" }, JOB, { kind: "select", key: "interval", label: "Group by", options: [{ value: "week", label: "Week" }, { value: "month", label: "Month" }] }]}
          filterValue={f} onFilterChange={setF} emptyText="Nothing due in this period."
          columns={[
            { key: "period_start", label: f.interval === "month" ? "Month" : "Week of", format: "date" },
            { key: "invoices_in", label: "Invoices due", align: "right", format: "money", total: true },
            { key: "deposits_in", label: "Deposits due", align: "right", format: "money", total: true },
            { key: "inflow", label: "Inflow", align: "right", format: "money", total: true },
            { key: "bills_out", label: "Bills due", align: "right", format: "money", total: true },
            { key: "po_out", label: "PO commitments", align: "right", format: "money", total: true },
            { key: "outflow", label: "Outflow", align: "right", format: "money", total: true },
            { key: "net", label: "Net", align: "right", format: "money", total: true },
            { key: "cumulative", label: "Cumulative", align: "right", format: "money" },
          ]}
        />
      </div>
    );
  }
  if (kind === "invoicing") {
    return (
      <ReportShell<InvoicingRow>
        id="invoicing" title="Invoicing" description="Track billing against contract and budget, what is outstanding and overdue, and close invoicing gaps (unbilled) across jobs."
        rows={inv.data?.rows ?? []} rowKey={(r) => r.job_id} loading={inv.loading} error={inv.error} totals={inv.data?.totals}
        filters={[{ kind: "dateRange", key: "range", label: "Invoice date" }, JOB, JOB_STATUS]} filterValue={f} onFilterChange={setF}
        emptyText="No jobs have been invoiced yet."
        columns={[
          ...jobCols<InvoicingRow>(),
          { key: "contract_amount", label: "Contract", align: "right", format: "money", total: true },
          { key: "budget", label: "Budget", align: "right", format: "money", total: true, defaultHidden: true },
          { key: "invoiced", label: "Invoiced", align: "right", format: "money", total: true },
          { key: "percent_billed", label: "% billed", align: "right", format: "percent" },
          { key: "paid", label: "Paid", align: "right", format: "money", total: true },
          { key: "outstanding", label: "Outstanding", align: "right", format: "money", total: true },
          { key: "overdue", label: "Overdue", align: "right", format: "money", total: true },
          { key: "draft", label: "Draft", align: "right", format: "money", total: true, defaultHidden: true },
          { key: "unbilled", label: "Unbilled", align: "right", format: "money", total: true },
          { key: "invoices", label: "# invoices", align: "right", format: "number", defaultHidden: true },
        ]}
      />
    );
  }
  return (
    <ReportShell<BudgetProjRow>
      id="budget-vs-projected" title="Budgeted vs. projected" description="Forecast costs, spot risks, and stay on budget: revised budget against projected cost (the larger of budget, committed and actual per cost code)."
      rows={bvp.data?.rows ?? []} rowKey={(r) => r.job_id} loading={bvp.loading} error={bvp.error} totals={bvp.data?.totals}
      filters={[JOB, JOB_STATUS]} filterValue={f} onFilterChange={setF} emptyText="No jobs have been sent to budget."
      columns={[
        ...jobCols<BudgetProjRow>(),
        { key: "original_budget", label: "Original budget", align: "right", format: "money", total: true },
        { key: "revised_budget", label: "Revised budget", align: "right", format: "money", total: true },
        { key: "committed", label: "Committed", align: "right", format: "money", total: true },
        { key: "actual", label: "Actual", align: "right", format: "money", total: true },
        { key: "time_clock", label: "Time Clock labor", align: "right", format: "money", total: true, defaultHidden: true },
        { key: "projected", label: "Projected", align: "right", format: "money", total: true },
        { key: "variance", label: "Variance", align: "right", format: "money", total: true },
        { key: "variance_percent", label: "Variance %", align: "right", format: "percent" },
        { key: "over_budget_lines", label: "Lines over", align: "right", format: "number" },
      ]}
    />
  );
}

export default FinancialReport;
