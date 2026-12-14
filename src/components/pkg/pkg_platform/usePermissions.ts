"use client";

/**
 * usePermissions() — SET-02 module access for nav filtering.
 *
 *   const perms = usePermissions();
 *   perms.can("leads")          // true unless the module is "none"
 *   perms.canEdit("jobs")       // true only for "edit"
 *   perms.level("estimates")    // "none" | "view" | "edit"
 *
 * Until loaded (or if the call fails) everything is allowed, so nav never flickers
 * empty; the backend middleware is what actually enforces access (403).
 *
 * Module keys: leads, sales, jobs, schedule, tasks, daily_logs, time_clock,
 * change_orders, selections, warranty, documents, messaging, estimates, purchasing,
 * bills, invoices, reports, directory, settings.  Suggested nav mapping in
 * NAV_MODULE below (href prefix -> module).
 *
 * useClientPortalPermissions() — SET-03, for the homeowner portal nav: which portal
 * modules (schedule, daily_logs, photos, documents, selections, change_orders,
 * invoices, messages, warranty, surveys, updates) this client may see.
 */

import { useEffect, useState } from "react";

import { platformApi } from "@/lib/pkg/pkg_platform";
import type { Level, MyPermissions } from "@/types/pkg/pkg_platform";

/** Nav href prefix -> module key, for filtering the sidebar. */
export const NAV_MODULE: Record<string, string> = {
  "/leads": "leads", "/appointments": "leads", "/campaigns": "leads",
  "/sales": "sales", "/proposals": "sales", "/signoff": "sales",
  "/jobs": "jobs", "/communities": "jobs", "/plans": "jobs", "/options": "jobs", "/land": "jobs", "/map": "jobs",
  "/schedule": "schedule",
  "/tasks": "tasks",
  "/field": "daily_logs", "/safety": "daily_logs",
  "/time-clock": "time_clock", "/labour": "time_clock",
  "/change-orders": "change_orders",
  "/selections": "selections",
  "/warranty": "warranty",
  "/documents": "documents", "/photos": "documents", "/videos": "documents", "/drawings": "documents",
  "/messages": "messaging", "/comments": "messaging", "/rfis": "messaging", "/submittals": "messaging",
  "/meetings": "messaging", "/surveys": "messaging", "/updates": "messaging",
  "/estimates": "estimates", "/bidding": "estimates",
  "/purchase-orders": "purchasing", "/vendors": "purchasing", "/cost-codes": "purchasing", "/compliance": "purchasing",
  "/invoices": "bills", "/cost-inbox": "bills",
  "/client-invoices": "invoices", "/accounting": "invoices",
  "/reports": "reports", "/scorecard": "reports",
  "/directory": "directory",
  "/settings": "settings",
};

export function moduleForHref(href: string): string | null {
  let best: string | null = null;
  for (const prefix of Object.keys(NAV_MODULE)) {
    if ((href === prefix || href.startsWith(prefix + "/")) && (!best || prefix.length > best.length)) best = prefix;
  }
  return best ? NAV_MODULE[best] : null;
}

let cache: { at: number; data: MyPermissions } | null = null;

export function usePermissions() {
  const [data, setData] = useState<MyPermissions | null>(cache && Date.now() - cache.at < 30_000 ? cache.data : null);
  useEffect(() => {
    let live = true;
    platformApi.myPermissions().then((d) => {
      cache = { at: Date.now(), data: d };
      if (live) setData(d);
    }).catch(() => { /* allow everything; the server still enforces */ });
    return () => { live = false; };
  }, []);
  const level = (m: string): Level => (data?.modules[m] as Level) ?? "edit";
  return {
    loaded: !!data,
    data,
    level,
    can: (m: string) => level(m) !== "none",
    canEdit: (m: string) => level(m) === "edit",
    /** For a nav href: hidden only when its module is "none". */
    canSeeHref: (href: string) => {
      const m = moduleForHref(href);
      return m ? level(m) !== "none" : true;
    },
  };
}

export function useClientPortalPermissions() {
  const [modules, setModules] = useState<Record<string, boolean> | null>(null);
  useEffect(() => {
    let live = true;
    platformApi.homeownerPermissions().then((d) => live && setModules(d.modules)).catch(() => live && setModules(null));
    return () => { live = false; };
  }, []);
  return { loaded: modules !== null, can: (m: string) => (modules ? modules[m] !== false : true), modules };
}

export default usePermissions;
