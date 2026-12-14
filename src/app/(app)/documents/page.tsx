"use client";

/**
 * Documents (FIL-01 / FIL-02): two tabs.
 *   Files     — per-home and company-wide (global) document folders: upload, preview,
 *               download, "New doc", sharing with the client / subs, activity, trash.
 *   Register  — the expiring-paperwork register (permits, contracts, insurance…).
 * ?tab=register opens the register; ?job=&folder= deep-link into Files.
 */

import { useEffect, useState } from "react";

import { MediaLibrary } from "@/components/MediaLibrary";
import { Tabs } from "@/components/ui";

import { RegisterView } from "./RegisterView";

const TABS = ["Files", "Register"] as const;
type Tab = (typeof TABS)[number];

export default function DocumentsPage() {
  const [tab, setTab] = useState<Tab | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setTab(p.get("tab") === "register" ? "Register" : "Files");
  }, []);

  const change = (t: Tab) => {
    setTab(t);
    const url = t === "Register" ? `${window.location.pathname}?tab=register` : window.location.pathname;
    window.history.replaceState(null, "", url);
  };

  if (!tab) return null;
  // Tabs sit under the page title and subtitle, as on the rest of the app.
  const tabs = <Tabs tabs={TABS} active={tab} onChange={change} />;
  return tab === "Files" ? <MediaLibrary kind="document" belowHeader={tabs} /> : <RegisterView belowHeader={tabs} />;
}
