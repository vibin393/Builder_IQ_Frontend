"use client";

/**
 * Homeowner portal → Documents (POR-01 / PLN-02): document folders and plans & specs
 * your builder shared with you, with upload into folders that allow it.
 */

import { useState } from "react";

import { PortalFiles, PortalPlans } from "@/components/pkg/pkg_files/PortalFiles";
import { PageHeader, Tabs } from "@/components/ui";

const TABS = ["Documents", "Plans & specs"] as const;
type Tab = (typeof TABS)[number];

export default function MyHomeDocumentsPage() {
  const [tab, setTab] = useState<Tab>("Documents");
  return (
    <>
      <PageHeader
        title="Documents"
        subtitle="Contracts, plans and paperwork your builder has shared about your home. Folders marked “You can upload” accept files from you."
      />
      <div className="mb-4">
        <Tabs tabs={TABS} active={tab} onChange={setTab} />
      </div>
      {tab === "Documents" ? <PortalFiles audience="owner" kind="document" title="All folders" /> : <PortalPlans audience="owner" />}
    </>
  );
}
