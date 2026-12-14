"use client";

import { useEffect, useState } from "react";

import { ErrorNote, Loading, PageHeader, Tabs } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { salesdesk } from "@/lib/pkg/pkg_salesdesk";

import { BuyersTab } from "./BuyersTab";
import { FollowUpTab } from "./FollowUpTab";
import { LendersTab } from "./LendersTab";
import { NsoTab } from "./NsoTab";
import { PriceOptionsTab } from "./PriceOptionsTab";
import { PricePlansTab } from "./PricePlansTab";
import { ProspectsTab } from "./ProspectsTab";
import { SpecsTab } from "./SpecsTab";

export const SALES_DESK_TABS = ["price_plans", "price_options", "SPECs", "buyers", "NSOs", "lenders", "prospects", "follow-up_stats"] as const;
export type SalesDeskTab = (typeof SALES_DESK_TABS)[number];

/** Sales desk (Buildtopia Sales + NSO parity): one community at a time, eight tabs. */
export function SalesDesk() {
  const coms = useAsync(() => salesdesk.communities(), []);
  const [cid, setCid] = useState("");
  const [tab, setTab] = useState<SalesDeskTab>("price_plans");

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get("tab") as SalesDeskTab | null;
    if (t && SALES_DESK_TABS.includes(t)) setTab(t);
    const c = sp.get("community") ?? window.localStorage.getItem("salesdesk.community");
    if (c) setCid(c);
  }, []);
  useEffect(() => {
    if (coms.data && coms.data.length && !coms.data.some((c) => c.id === cid)) setCid(coms.data[0].id);
  }, [coms.data, cid]);
  useEffect(() => {
    if (!cid) return;
    window.localStorage.setItem("salesdesk.community", cid);
    const u = new URL(window.location.href);
    u.searchParams.set("tab", tab); u.searchParams.set("community", cid);
    window.history.replaceState(null, "", u.toString());
  }, [cid, tab]);

  return (
    <>
      <PageHeader title="Sales desk" subtitle="Plan and option pricing, SPEC homes, buyers, NSO requests, lenders and follow-up — per community."
        action={coms.data && coms.data.length > 0 ? (
          <select className="input" value={cid} onChange={(e) => setCid(e.target.value)} data-testid="sd-community" aria-label="Community">
            {coms.data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        ) : undefined} />
      {coms.error && <ErrorNote message={coms.error} />}
      <Tabs tabs={SALES_DESK_TABS} active={tab} onChange={setTab} />
      {!coms.data ? <Loading /> : !cid ? <ErrorNote message="Create a community first." /> : (
        <div data-testid={`sd-panel-${tab}`}>
          {tab === "price_plans" && <PricePlansTab cid={cid} />}
          {tab === "price_options" && <PriceOptionsTab cid={cid} />}
          {tab === "SPECs" && <SpecsTab cid={cid} />}
          {tab === "buyers" && <BuyersTab cid={cid} />}
          {tab === "NSOs" && <NsoTab cid={cid} />}
          {tab === "lenders" && <LendersTab />}
          {tab === "prospects" && <ProspectsTab cid={cid} />}
          {tab === "follow-up_stats" && <FollowUpTab cid={cid} />}
        </div>
      )}
    </>
  );
}
