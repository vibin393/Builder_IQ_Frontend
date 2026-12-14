"use client";

import { useEffect, useState } from "react";

import { CompareView } from "@/components/planbudget/CompareView";
import { PbNav } from "@/components/planbudget/common";
import { PageHeader } from "@/components/ui";

export default function CompareBudgetsPage() {
  const [planId, setPlanId] = useState<string | null>(null);
  useEffect(() => { setPlanId(new URLSearchParams(window.location.search).get("plan_id") ?? ""); }, []);
  return (
    <>
      <PageHeader title="Compare budgets against bids / contracts"
        subtitle="Per community and plan: the proforma budget (current and revised) side by side with the carried bid selection and the active trade contracts, with variance in dollars and percent." />
      <PbNav active="compare" />
      {planId !== null && <CompareView initialPlanId={planId || undefined} />}
    </>
  );
}
