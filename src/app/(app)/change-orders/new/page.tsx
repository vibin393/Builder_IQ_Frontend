"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ChangeOrderForm } from "@/components/pkg/pkg_changes/ChangeOrderForm";
import { Card, Field, Loading, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";

/** New change order. `?job=<id>` preselects the job (read in an effect — no Suspense needed). */
export default function NewChangeOrderPage() {
  const router = useRouter();
  const [jobId, setJobId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const jobs = useAsync(() => api.jobOptions(), []);

  useEffect(() => {
    setJobId(new URLSearchParams(window.location.search).get("job"));
    setReady(true);
  }, []);

  const job = (jobs.data ?? []).find((j) => j.id === jobId);
  return (
    <>
      <PageHeader
        title="New change order"
        subtitle={job ? job.display_name ?? job.job_number : "Raise a change order on a job"}
        action={<Link href={jobId ? `/jobs/${jobId}?tab=change-orders` : "/change-orders"} className="btn btn-ghost">Back</Link>}
      />
      {!ready || jobs.loading ? (
        <Loading variant="text" />
      ) : !jobId ? (
        <Card>
          <Field label="Job">
            <select className="input" value="" onChange={(e) => setJobId(e.target.value || null)} aria-label="Job">
              <option value="">Choose a job…</option>
              {(jobs.data ?? []).map((j) => (
                <option key={j.id} value={j.id}>{j.display_name ?? j.job_number}</option>
              ))}
            </select>
          </Field>
        </Card>
      ) : (
        <ChangeOrderForm
          jobId={jobId}
          onSaved={(co) => router.replace(`/change-orders/${co.id}`)}
          onCancel={() => router.back()}
        />
      )}
    </>
  );
}
