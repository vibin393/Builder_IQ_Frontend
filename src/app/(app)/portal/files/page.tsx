"use client";

/**
 * Trade portal → Files (POR-02 / PLN-02): documents, photos, videos and plans the
 * builder shared with subs on the jobs you work on. Upload into folders that allow it.
 */

import { useEffect, useState } from "react";

import { PortalFiles, PortalPlans } from "@/components/pkg/pkg_files/PortalFiles";
import { PageHeader, Tabs } from "@/components/ui";

const TABS = ["Documents", "Photos", "Videos", "Plans & specs"] as const;
type Tab = (typeof TABS)[number];

export default function PortalFilesPage() {
  const [tab, setTab] = useState<Tab>("Documents");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "plans") setTab("Plans & specs");
  }, []);
  return (
    <>
      <PageHeader title="Files" subtitle="Documents, photos, videos and plans shared with you on the jobs you work on." />
      <div className="mb-4">
        <Tabs tabs={TABS} active={tab} onChange={setTab} />
      </div>
      {tab === "Documents" && <PortalFiles key="d" audience="trade" kind="document" />}
      {tab === "Photos" && <PortalFiles key="p" audience="trade" kind="photo" />}
      {tab === "Videos" && <PortalFiles key="v" audience="trade" kind="video" />}
      {tab === "Plans & specs" && <PortalPlans audience="trade" />}
    </>
  );
}
