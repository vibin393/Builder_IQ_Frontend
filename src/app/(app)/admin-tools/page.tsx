"use client";

import { useEffect, useState } from "react";

import {
  ApprovalLimitsPanel, BulkInvitesPanel, CopyCommunityPanel, OwnersPanel, PriorityPanel, ViewAsTradePanel, WarrantyAgingPanel,
} from "@/components/rpt/AdminPanels";
import { ImportWizard } from "@/components/rpt/ImportWizard";
import { PageHeader, Tabs } from "@/components/ui";

const TABS = ["import", "approval_limits", "priority_messages", "copy_community", "view_as_trade", "bulk_invites", "warranty_aging", "owners"] as const;
type Tab = (typeof TABS)[number];

/** Admin tools: data upload wizard, approval limits, priority messages, copy community,
 *  view-as-trade, bulk vendor invites, warranty aging and the owners list. */
export default function AdminToolsPage() {
  const [tab, setTab] = useState<Tab>("import");
  useEffect(() => {
    const h = window.location.hash.slice(1) as Tab;
    if (TABS.includes(h)) setTab(h);
  }, []);
  const go = (t: Tab) => { setTab(t); window.history.replaceState(null, "", `#${t}`); };
  return (
    <>
      <PageHeader title="Admin tools" subtitle="Company setup and service tools: imports, limits, priority messages, community copy, trade portal preview and owners." />
      <Tabs tabs={TABS} active={tab} onChange={go} />
      {tab === "import" && <ImportWizard />}
      {tab === "approval_limits" && <ApprovalLimitsPanel />}
      {tab === "priority_messages" && <PriorityPanel />}
      {tab === "copy_community" && <CopyCommunityPanel />}
      {tab === "view_as_trade" && <ViewAsTradePanel />}
      {tab === "bulk_invites" && <BulkInvitesPanel />}
      {tab === "warranty_aging" && <WarrantyAgingPanel />}
      {tab === "owners" && <OwnersPanel onImport={() => go("import")} />}
    </>
  );
}
