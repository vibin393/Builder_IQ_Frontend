"use client";

/**
 * Company setup (Buildtopia Admin > Company Setup / BTService Setup) — pkg_setupplus.
 *   General   #68 salutations (+ merge tags)
 *   Sales     #69 company questions, answer them for a lead, third-party CRM import
 *   Service   #71 warranty categories, packages, package per community
 * `?tab=general|sales|crm_import|service` deep-links a tab.
 */

import { useEffect, useState } from "react";

import { CrmImportPanel } from "@/components/setupplus/CrmImport";
import { LeadSetupPanel, QuestionsAdmin } from "@/components/setupplus/Questions";
import { SalutationsAdmin } from "@/components/setupplus/Salutations";
import { WarrantySetup } from "@/components/setupplus/WarrantySetup";
import { Card, Field, PageHeader, Tabs } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { setupApi } from "@/lib/pkg/pkg_setupplus";

const TABS = ["general", "sales", "crm_import", "service"] as const;
type Tab = (typeof TABS)[number];

export default function CompanySetupPage() {
  const [tab, setTab] = useState<Tab>("general");
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    if (t && TABS.includes(t)) setTab(t);
  }, []);
  return (
    <div>
      <PageHeader title="Company setup"
        subtitle="Salutations, sales questions, CRM imports and warranty (service) setup — the lists the whole company works from." />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      {tab === "general" && <SalutationsAdmin />}
      {tab === "sales" && (
        <div className="space-y-6">
          <QuestionsAdmin />
          <AnswerForLead />
        </div>
      )}
      {tab === "crm_import" && <CrmImportPanel />}
      {tab === "service" && <WarrantySetup />}
    </div>
  );
}

function AnswerForLead() {
  const [search, setSearch] = useState("");
  const [leadId, setLeadId] = useState("");
  const leads = useAsync(() => setupApi.contacts("lead", search || undefined), [search]);
  return (
    <div className="space-y-4">
      <Card title="Answer the questions for a lead">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0"><Field label="Find lead"><input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or email…" /></Field></div>
          <div className="min-w-0"><Field label="Lead">
            <select className="input" name="answer_lead" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
              <option value="">Choose…</option>
              {(leads.data ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}{l.email ? ` — ${l.email}` : ""}</option>)}
            </select>
          </Field></div>
        </div>
      </Card>
      {leadId && <LeadSetupPanel key={leadId} leadId={leadId} />}
    </div>
  );
}
