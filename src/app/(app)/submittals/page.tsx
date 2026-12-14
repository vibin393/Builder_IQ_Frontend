"use client";

/**
 * Submittals: the submittal log, and packages (SUB-01) that group submittals and send
 * them for review together. ?tab=packages opens the packages tab.
 */

import { useEffect, useState } from "react";

import { SubmittalPackages } from "@/components/pkg/pkg_files/SubmittalPackages";
import { Tabs } from "@/components/ui";

import { SubmittalLog } from "./SubmittalLog";

const TABS = ["Submittal log", "Packages"] as const;
type Tab = (typeof TABS)[number];

export default function SubmittalsPage() {
  const [tab, setTab] = useState<Tab | null>(null);
  useEffect(() => {
    setTab(new URLSearchParams(window.location.search).get("tab") === "packages" ? "Packages" : "Submittal log");
  }, []);
  const change = (t: Tab) => {
    setTab(t);
    window.history.replaceState(null, "", t === "Packages" ? `${window.location.pathname}?tab=packages` : window.location.pathname);
  };
  if (!tab) return null;
  return (
    <>
      <div className="mb-4">
        <Tabs tabs={TABS} active={tab} onChange={change} />
      </div>
      {tab === "Submittal log" ? <SubmittalLog /> : <SubmittalPackages />}
    </>
  );
}
