"use client";

import Link from "next/link";

import {
  Badge,
  Card,
  DataTable,
  Loading,
  StatusBadge,
  day,
  titleCase,
} from "@/components/ui";
import { ExportButton } from "@/components/shared/ExportButton";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { WarrantyRequest } from "@/types/api";

import type { JobTabProps } from "./types";

export default function WarrantyTab({ job }: JobTabProps) {
  return <WarrantyTabInner jobId={job.id} />;
}

function WarrantyTabInner({ jobId }: { jobId: string }) {
  const requests = useAsync(() => api.listWarrantyRequests({ job_id: jobId }), [jobId]);

  if (requests.loading) return <Loading />;

  return (
    <div className="space-y-3">
    <div className="flex justify-end">
      <ExportButton<WarrantyRequest>
        filename="warranty-claims"
        rows={requests.data ?? []}
        columns={[
          { key: "request_number", label: "Request" },
          { key: "title", label: "Issue" },
          { key: "location", label: "Location" },
          { key: "priority", label: "Priority" },
          { key: "status", label: "Status" },
          { key: "submitted_date", label: "Submitted" },
          { key: "due_date", label: "SLA due" },
        ]}
      />
    </div>
    <Card padded={false}>
      <DataTable
        columns={[
          { key: "no", label: "Request" },
          { key: "title", label: "Issue" },
          { key: "priority", label: "Priority" },
          { key: "status", label: "Status" },
          { key: "date", label: "Submitted", align: "right" },
        ]}
        empty="No warranty claims on this home."
      >
        {(requests.data ?? []).map((r) => (
          <tr key={r.id}>
            <td>
              <Link href={`/warranty/${r.id}`} className="font-medium" style={{ color: "var(--brand)" }}>
                {r.request_number}
              </Link>
            </td>
            <td>
              <div>{r.title}</div>
              {r.location && (
                <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                  {r.location}
                </div>
              )}
            </td>
            <td>
              <Badge tone={r.priority === "emergency" ? "danger" : r.priority === "high" ? "warn" : "neutral"}>
                {titleCase(r.priority)}
              </Badge>
            </td>
            <td>
              <StatusBadge status={r.status} />
            </td>
            <td className="num text-sm">{day(r.submitted_date)}</td>
          </tr>
        ))}
      </DataTable>
    </Card>
    </div>
  );
}
