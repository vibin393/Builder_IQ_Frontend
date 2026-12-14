"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { ProformaWorkspace } from "@/components/proforma/ProformaWorkspace";
import { PageHeader } from "@/components/ui";
import { proformaApi } from "@/lib/pkg/pkg_proforma";
import type { Proforma } from "@/types/pkg/pkg_proforma";

function Inner() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const [pf, setPf] = useState<Proforma | null>(null);
  useEffect(() => { proformaApi.get(id).then(setPf).catch(() => undefined); }, [id]);
  return (
    <div>
      <PageHeader title={pf?.name ?? "Pro forma"} subtitle={pf ? [pf.community_name, pf.land_project_name, pf.status].filter(Boolean).join(" · ") : undefined}
        action={<Link className="btn btn-ghost" href="/proformas">All pro formas</Link>} />
      <ProformaWorkspace proformaId={id} initialScenario={sp.get("scenario")} />
    </div>
  );
}

export default function ProformaPage() {
  return <Suspense fallback={<div className="card p-6 text-sm">Loading…</div>}><Inner /></Suspense>;
}
