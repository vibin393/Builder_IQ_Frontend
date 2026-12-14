"use client";

import { useParams } from "next/navigation";
import { useState } from "react";

import { BidDataTab, BidSelectionTab } from "@/components/budget/BidTabs";
import { CommunityBudgetNav, Legend } from "@/components/budget/common";
import { PlanBudgetsTab, ReleasesTab, SummaryTab } from "@/components/budget/ConstructionTabs";
import { FeesTab } from "@/components/budget/FeesTab";
import { ProjectBudgetTab } from "@/components/budget/ProjectBudgetTab";
import { SetupTab } from "@/components/budget/SetupTab";
import { ErrorNote, Loading, PageHeader, Tabs } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { budget } from "@/lib/pkg/pkg_budget";

const TABS = ["Summary", "Bid selection", "Bid data", "Plan budgets", "Releases", "Fees", "Project budget", "Setup"] as const;
type Tab = (typeof TABS)[number];

/** P2 community budget in the client's workbook layout. */
export default function CommunityBudgetPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>("Summary");
  const c = useAsync(() => api.getCommunity(id), [id]);
  const cb = useAsync(() => budget.construction(id), [id]);
  const bids = useAsync(() => budget.bids(id), [id]);
  const fees = useAsync(() => budget.fees(id), [id]);
  const pb = useAsync(() => budget.projectBudget(id), [id]);
  const reload = () => { cb.reload(); bids.reload(); fees.reload(); pb.reload(); };
  const err = cb.error || bids.error || fees.error || pb.error;

  return (
    <>
      <PageHeader title={`Community budget${c.data ? ` — ${c.data.name}` : ""}`}
        subtitle="Bids per plan-elevation → carried bidder → plan, lot and release budgets → fees → project budget by cost code."
        action={<Legend />} />
      <CommunityBudgetNav cid={id} name={c.data?.name} active="budget" />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      {err && <ErrorNote message={err} />}
      {(cb.loading || bids.loading || fees.loading || pb.loading) && (cb.data || bids.data) && (
        <p className="mb-2 text-xs" style={{ color: "var(--fg-subtle)" }} data-testid="recalculating">Recalculating…</p>
      )}
      {tab === "Summary" && (cb.data ? <SummaryTab cb={cb.data} /> : <Loading />)}
      {tab === "Bid selection" && (bids.data ? <BidSelectionTab cid={id} bids={bids.data} onChange={reload} busy={bids.loading} /> : <Loading />)}
      {tab === "Bid data" && (bids.data ? <BidDataTab cid={id} bids={bids.data} onChange={reload} /> : <Loading />)}
      {tab === "Plan budgets" && (cb.data ? <PlanBudgetsTab cb={cb.data} /> : <Loading />)}
      {tab === "Releases" && (cb.data ? <ReleasesTab cb={cb.data} cid={id} /> : <Loading />)}
      {tab === "Fees" && (fees.data ? <FeesTab cid={id} fees={fees.data} onChange={reload} /> : <Loading />)}
      {tab === "Project budget" && (pb.data ? <ProjectBudgetTab cid={id} pb={pb.data} onChange={reload} /> : <Loading />)}
      {tab === "Setup" && <SetupTab cid={id} onChange={reload} />}
    </>
  );
}
