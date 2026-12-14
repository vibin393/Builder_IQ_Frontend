"use client";

/**
 * The change order list (CO-07): company-wide or for one job. CO #, title, job,
 * builder cost, client price, profit, status, status change date, related POs,
 * approvals, RFIs/comments/files, with filters and Export.
 */

import Link from "next/link";
import { useMemo, useState } from "react";

import { ExportButton } from "@/components/shared/ExportButton";
import { Badge, Card, DataTable, ErrorNote, Loading, StatusBadge, day, money } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { coApi } from "@/lib/pkg/pkg_changes";
import type { COStatus, CORow } from "@/types/pkg/pkg_changes";

const STATUSES: { v: COStatus | ""; label: string }[] = [
  { v: "", label: "All statuses" },
  { v: "draft", label: "Draft" },
  { v: "pending_approval", label: "Pending approval" },
  { v: "approved", label: "Approved" },
  { v: "rejected", label: "Declined" },
  { v: "void", label: "Void" },
];

export function ChangeOrderList({
  jobId,
  jobs,
  toolbar,
}: {
  jobId?: string;
  jobs?: { id: string; name: string }[];
  toolbar?: React.ReactNode;
}) {
  const [job, setJob] = useState(jobId ?? "");
  const [status, setStatus] = useState<COStatus | "">("");
  const [q, setQ] = useState("");
  const rows = useAsync(() => coApi.list({ job_id: job || undefined, status }), [job, status]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (rows.data ?? []).filter(
      (r) => !term || `${r.co_number} ${r.title ?? ""} ${r.description} ${r.job_name}`.toLowerCase().includes(term),
    );
  }, [rows.data, q]);
  const totals = shown.reduce(
    (t, r) => ({ cost: t.cost + Number(r.builder_cost), price: t.price + Number(r.client_price) }),
    { cost: 0, price: 0 },
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {jobs && (
            <select className="input" style={{ width: 260 }} value={job} onChange={(e) => setJob(e.target.value)} aria-label="Job filter">
              <option value="">All {jobs.length} jobs</option>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
            </select>
          )}
          <select className="input" style={{ width: 180 }} value={status} onChange={(e) => setStatus(e.target.value as COStatus | "")} aria-label="Status filter">
            {STATUSES.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}
          </select>
          <input className="input" style={{ width: 220 }} placeholder="Search change orders" aria-label="Search change orders" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportButton<CORow>
            filename="change-orders"
            rows={shown}
            columns={[
              { key: "co_number", label: "CO ID#" },
              { key: "title", label: "Title", value: (r) => r.title ?? r.description },
              { key: "job_name", label: "Job" },
              { key: "builder_cost", label: "Builder cost" },
              { key: "client_price", label: "Client price" },
              { key: "profit", label: "Profit" },
              { key: "status", label: "Status" },
              { key: "status_changed_at", label: "Status change date", value: (r) => r.status_changed_at?.slice(0, 10) },
              { key: "approval_deadline", label: "Approval deadline" },
              { key: "related_pos", label: "Related POs" },
              { key: "rfis", label: "RFIs" },
              { key: "comments", label: "Comments" },
              { key: "files", label: "Files" },
            ]}
          />
          {toolbar}
        </div>
      </div>
      <Card padded={false}>
        {rows.loading ? (
          <Loading />
        ) : rows.error ? (
          <div className="p-4"><ErrorNote message={rows.error} /></div>
        ) : (
          <DataTable
            columns={[
              { key: "no", label: "CO ID#" },
              { key: "title", label: "Title" },
              ...(jobId ? [] : [{ key: "job", label: "Job" }]),
              { key: "cost", label: "Builder cost", align: "right" as const },
              { key: "price", label: "Client price", align: "right" as const },
              { key: "status", label: "Status" },
              { key: "changed", label: "Status change date" },
              { key: "pos", label: "Related POs" },
              { key: "meta", label: <span style={{ whiteSpace: "normal" }}>RFIs · Comments · Files</span> },
            ]}
            empty={jobId ? "No change orders on this job." : "No change orders match."}
          >
            {shown.map((r) => (
              <tr key={r.id}>
                <td className="font-medium whitespace-nowrap">
                  <Link href={`/change-orders/${r.id}`} style={{ color: "var(--brand)" }}>{r.co_number}</Link>
                </td>
                <td style={{ minWidth: "14rem" }}>
                  <div>{r.title ?? r.description}</div>
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {r.approval_deadline && r.status === "pending_approval" && (
                      <Badge tone={r.approval_overdue ? "danger" : "neutral"}>{r.approval_overdue ? "Overdue " : "Due "}{day(r.approval_deadline)}</Badge>
                    )}
                    {r.approvers_total > 0 && (
                      <Badge tone={r.approvers_approved === r.approvers_total ? "ok" : "neutral"}>
                        {r.approvers_approved}/{r.approvers_total} approved
                      </Badge>
                    )}
                  </div>
                </td>
                {!jobId && <td style={{ minWidth: "13rem" }}><Link href={`/jobs/${r.job_id}?tab=change-orders`}>{r.job_name}</Link></td>}
                <td className="num whitespace-nowrap">{money(r.builder_cost, 2)}</td>
                <td className="num whitespace-nowrap">{money(r.client_price, 2)}</td>
                <td><StatusBadge status={r.status} /></td>
                <td className="text-sm whitespace-nowrap">{day(r.status_changed_at)}</td>
                <td className="text-sm">{r.related_pos.join(", ") || "—"}</td>
                <td className="text-sm whitespace-nowrap">{r.rfis} · {r.comments} · {r.files}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>
      {shown.length > 0 && (
        <div className="flex flex-wrap justify-end gap-5 text-sm">
          <span>Builder cost <strong className="tnum">{money(totals.cost, 2)}</strong></span>
          <span>Client price <strong className="tnum">{money(totals.price, 2)}</strong></span>
          <span>Profit <strong className="tnum">{money(totals.price - totals.cost, 2)}</strong></span>
        </div>
      )}
    </div>
  );
}
