"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { ActivityListView } from "@/components/contracts/ActivityListView";
import { PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { contracts } from "@/lib/pkg/pkg_contracts";

/** Lot activity list. The id may be a job id or a lot id. */
export default function ActivityListPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const al = useAsync(() => contracts.activityList(jobId), [jobId]);
  const lot = al.data?.lot;
  return (
    <>
      <PageHeader title={`Activity list${lot?.lot_number ? ` — Lot ${lot.lot_number}` : lot?.job_number ? ` — ${lot.job_number}` : ""}`}
        subtitle={lot ? `${lot.community_name ?? ""}${lot.phase_name ? ` · ${lot.phase_name}` : ""} · plan ${lot.plan_code ?? "—"}${lot.elev_code ?? ""}${lot.address ? ` · ${lot.address}` : ""}` : undefined}
        action={lot?.job_id ? <Link className="btn btn-ghost" href={`/jobs/${lot.job_id}`}>Open job</Link> : undefined} />
      <ActivityListView targetId={jobId} />
    </>
  );
}
