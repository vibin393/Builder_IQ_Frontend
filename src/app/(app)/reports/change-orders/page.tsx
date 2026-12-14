"use client";

import Link from "next/link";
import { useState } from "react";

import { ExportButton } from "@/components/shared/ExportButton";
import { PrintButton } from "@/components/shared/PrintButton";
import { Card, CheckboxField, DataTable, ErrorNote, Field, Loading, PageHeader, StatTile, money, titleCase } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { coApi } from "@/lib/pkg/pkg_changes";
import type { ReportRow } from "@/types/pkg/pkg_changes";

const JOB_STATUSES = ["", "planned", "sold", "permitting", "under_construction", "on_hold", "complete", "closed", "warranty", "cancelled"];

/** RPT-05: change order profit by job — builder cost, client price, profit. */
export default function ChangeOrderProfitReport() {
  const [pending, setPending] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [jobStatus, setJobStatus] = useState("");
  const data = useAsync(
    () => coApi.report({ include_pending: pending || undefined, date_from: from || undefined, date_to: to || undefined, job_status: jobStatus || undefined }),
    [pending, from, to, jobStatus],
  );
  const rows = data.data ?? [];
  const t = rows.reduce((a, r) => ({ cost: a.cost + Number(r.builder_cost), price: a.price + Number(r.client_price), n: a.n + r.change_orders }), { cost: 0, price: 0, n: 0 });
  const profit = t.price - t.cost;

  return (
    <>
      <PageHeader
        title="Change order profit"
        subtitle="Builder cost, client price and profit on change orders, by job."
        action={
          <div className="flex gap-2">
            <ExportButton<ReportRow>
              filename="change-order-profit"
              rows={rows}
              columns={[
                { key: "job_name", label: "Job name" },
                { key: "job_status", label: "Job status" },
                { key: "change_orders", label: "Change orders" },
                { key: "builder_cost", label: "Builder cost" },
                { key: "client_price", label: "Client price" },
                { key: "profit", label: "Profit" },
                { key: "margin_percent", label: "Margin %" },
              ]}
            />
            <PrintButton />
          </div>
        }
      />
      <div className="no-print mb-4 flex flex-wrap items-end gap-3">
        <Field label="Raised from"><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="Raised to"><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <Field label="Job status">
          <select className="input" value={jobStatus} onChange={(e) => setJobStatus(e.target.value)}>
            {JOB_STATUSES.map((s) => <option key={s} value={s}>{s ? titleCase(s) : "All"}</option>)}
          </select>
        </Field>
        <CheckboxField label="Include change orders awaiting approval" checked={pending} onChange={(e) => setPending(e.target.checked)} />
      </div>
      <div className="print-area">
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label="Change orders" value={t.n} />
          <StatTile label="Builder cost" value={money(t.cost)} />
          <StatTile label="Client price" value={money(t.price)} />
          <StatTile label="Profit" value={money(profit)} tone={profit < 0 ? "danger" : "ok"} />
        </div>
        <Card padded={false}>
          {data.loading ? (
            <Loading />
          ) : data.error ? (
            <div className="p-4"><ErrorNote message={data.error} /></div>
          ) : (
            <DataTable
              columns={[
                { key: "job", label: "Job name" },
                { key: "status", label: "Job status" },
                { key: "n", label: "COs", align: "right" },
                { key: "cost", label: "Builder cost", align: "right" },
                { key: "price", label: "Client price", align: "right" },
                { key: "profit", label: "Profit", align: "right" },
                { key: "margin", label: "Margin", align: "right" },
              ]}
              empty="No approved change orders in this range."
            >
              {rows.map((r) => (
                <tr key={r.job_id}>
                  <td><Link href={`/jobs/${r.job_id}?tab=change-orders`} style={{ color: "var(--brand)" }}>{r.job_name}</Link></td>
                  <td>{titleCase(r.job_status)}</td>
                  <td className="num">{r.change_orders}</td>
                  <td className="num">{money(r.builder_cost, 2)}</td>
                  <td className="num">{money(r.client_price, 2)}</td>
                  <td className="num" style={{ color: Number(r.profit) < 0 ? "var(--danger)" : "var(--ok)" }}>{money(r.profit, 2)}</td>
                  <td className="num">{r.margin_percent === null ? "—" : `${r.margin_percent}%`}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </Card>
      </div>
    </>
  );
}
