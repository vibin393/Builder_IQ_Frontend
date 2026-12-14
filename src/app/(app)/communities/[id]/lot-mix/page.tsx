"use client";

import { useParams } from "next/navigation";

import { CommunityBudgetNav } from "@/components/budget/common";
import { LotMixView } from "@/components/budget/LotMixView";
import { LotDetailsPicker } from "@/components/lotplus/LotDetailsPicker";
import { PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";

/** P1 lot plotting: plan / elevation / handing / scheme / model per lot, plus the product mix. */
export default function LotMixPage() {
  const { id } = useParams<{ id: string }>();
  const c = useAsync(() => api.getCommunity(id), [id]);
  return (
    <>
      <PageHeader title={`Lot mix${c.data ? ` — ${c.data.name}` : ""}`}
        subtitle="Plot plans and elevations onto lots (tick lots, then plot them in bulk) and check the product mix by release." />
      <CommunityBudgetNav cid={id} name={c.data?.name} active="lot-mix" />
      <LotMixView cid={id} />
      <div className="mt-6">
        <LotDetailsPicker communityId={id} />
      </div>
    </>
  );
}
