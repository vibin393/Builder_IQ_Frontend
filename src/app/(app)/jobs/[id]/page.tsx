"use client";

/**
 * One job: the header, the money tiles, and the tabs.
 *
 * A thin shell. Each tab is its own component under src/components/job/tabs and is
 * listed, in order, in the `JOB_TABS` registry there - add or own a tab by editing
 * that folder, not this page.
 */

import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useUser } from "@/components/AppShell";
import { tabsFor } from "@/components/job/tabs";
import { AnimatedNumber } from "@/components/feedback";
import { ErrorNote, Loading, PageHeader, StatTile, StatusBadge, money } from "@/components/ui";
import { api } from "@/lib/api";
import { byId, useAsync } from "@/lib/hooks";

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const user = useUser();
  const tabs = tabsFor(user?.role);
  // The first registered tab (the Summary dashboard) unless the URL asks for one
  // (#tab=schedule), so links into a job can land on the right tab.
  const [tabKey, setTabKey] = useState<string>("");

  useEffect(() => {
    const fromHash = () => {
      const m = /tab=([\w-]+)/.exec(window.location.hash);
      if (m) setTabKey(m[1]);
    };
    fromHash();
    // Tabs (e.g. the Summary dashboard's links) switch tab with a "job-tab" event.
    const onTab = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      if (typeof key === "string") setTabKey(key);
    };
    window.addEventListener("hashchange", fromHash);
    window.addEventListener("job-tab", onTab);
    return () => {
      window.removeEventListener("hashchange", fromHash);
      window.removeEventListener("job-tab", onTab);
    };
  }, []);

  const job = useAsync(() => api.getJob(id), [id]);
  const contract = useAsync(() => api.getContract(id).catch(() => null), [id]);
  const cost = useAsync(() => api.jobCost(id), [id]);
  const communities = useAsync(() => api.listCommunities(), []);
  const plans = useAsync(() => api.listPlans(), []);

  // Keep the active tab visible in the single-row, horizontally scrolling tab strip.
  const stripRef = useRef<HTMLDivElement>(null);
  const activeKey = (tabs.find((t) => t.key === tabKey) ?? tabs[0])?.key;
  const loaded = !!job.data;
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || !activeKey) return;
    const btn = strip.querySelector<HTMLElement>(`[data-tab="${activeKey}"]`);
    if (!btn) return;
    const left = btn.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
    const right = left + btn.offsetWidth;
    if (left < strip.scrollLeft || right > strip.scrollLeft + strip.clientWidth) {
      strip.scrollTo({ left: Math.max(0, left - 24), behavior: "smooth" });
    }
  }, [activeKey, loaded]);

  if (job.loading) return <Loading label="Loading home" />;
  if (job.error) return <ErrorNote message={job.error} />;
  if (!job.data) return null;

  const j = job.data;
  // A custom job has no community or plan; its name and address are on the job.
  const community = j.community_id ? byId(communities.data).get(j.community_id) : undefined;
  const plan = j.plan_id ? byId(plans.data).get(j.plan_id) : undefined;

  function refreshMoney() {
    contract.reload();
    cost.reload();
    job.reload();
  }

  const active = tabs.find((t) => t.key === tabKey) ?? tabs[0];
  const ActiveTab = active?.component;

  return (
    <>
      <PageHeader
        title={j.display_name}
        subtitle={[`Home ${j.job_number}`, j.display_address, community?.name, plan?.name, j.job_type_name]
          .filter(Boolean)
          .join(" · ")}
        action={<StatusBadge status={j.status} />}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Contract price"
          value={contract.data ? money(contract.data.total_price) : "No contract"}
          hint={
            contract.data
              ? `Options ${money(contract.data.options_total)}`
              : j.is_custom
                ? "Create the contract on Overview"
                : "Sell this home to create one"
          }
        />
        <StatTile
          label="Budget"
          value={<AnimatedNumber value={Number(cost.data?.revised_total ?? 0)} format={(v) => money(v)} />}
          hint="Revised, after selections"
        />
        <StatTile
          label="Committed"
          value={<AnimatedNumber value={Number(cost.data?.committed_total ?? 0)} format={(v) => money(v)} />}
          hint="Issued purchase orders"
        />
        <StatTile
          label="Margin"
          value={
            contract.data
              ? money(Number(contract.data.total_price) - Number(cost.data?.exposure_total ?? 0))
              : "—"
          }
          tone={
            contract.data &&
            Number(contract.data.total_price) - Number(cost.data?.exposure_total ?? 0) < 0
              ? "danger"
              : "ok"
          }
          hint="Revenue less exposure"
        />
      </div>

      <div
        ref={stripRef}
        className="mb-5 flex gap-1"
        role="tablist"
        style={{ overflowX: "auto", flexWrap: "nowrap", scrollbarWidth: "thin", paddingBottom: 2 }}
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={active?.key === t.key}
            data-tab={t.key}
            onClick={() => setTabKey(t.key)}
            className="btn btn-ghost btn-sm"
            style={{
              flex: "0 0 auto",
              whiteSpace: "nowrap",
              paddingLeft: 10,
              paddingRight: 10,
              ...(active?.key === t.key
                ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 }
                : {}),
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {ActiveTab && <ActiveTab key={`${active.key}:${id}`} job={j} reload={refreshMoney} />}
    </>
  );
}
