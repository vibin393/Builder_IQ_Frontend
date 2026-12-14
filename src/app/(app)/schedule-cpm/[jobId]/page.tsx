"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { CpmWorkspace } from "@/components/cpm/CpmWorkspace";
import { PageHeader } from "@/components/ui";
import { api } from "@/lib/api";

export default function ScheduleCpmJob() {
  const { jobId } = useParams<{ jobId: string }>();
  const [title, setTitle] = useState("Critical path schedule");
  useEffect(() => {
    api.getJob(jobId).then((j) => {
      const n = (j as typeof j & { display_name?: string }).display_name || j.name || j.job_number;
      setTitle(`Critical path — ${n}`);
    }).catch(() => undefined);
  }, [jobId]);
  return (
    <div>
      <PageHeader title={title} action={<Link className="btn btn-ghost btn-sm" href="/schedule-cpm">All jobs</Link>} />
      <CpmWorkspace jobId={jobId} />
    </div>
  );
}
