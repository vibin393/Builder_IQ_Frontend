"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { money } from "@/components/ui";

/** Whole dollars, as the workbook shows them. */
export const usd = (v: number | null | undefined, dp = 0) => money(v ?? 0, dp);
export const pct = (v: number | null | undefined, dp = 1) => `${((v ?? 0) * 100).toFixed(dp)}%`;
export const n0 = (v: number | null | undefined) => (v ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 });

/** Workbook colour convention: yellow = typed input, green = linked/formula. */
export const INPUT_BG: CSSProperties = { background: "color-mix(in srgb, #fff2cc 65%, transparent)" };
export const LINKED_FG: CSSProperties = { color: "var(--ok)" };
export const SUBTOTAL_ROW: CSSProperties = { background: "var(--surface-2)", fontWeight: 600 };
export const SECTION_ROW: CSSProperties = {
  background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 700, fontSize: "0.72rem",
  letterSpacing: "0.05em", textTransform: "uppercase",
};

export function Grid({ children, maxHeight = 640, compact = true }: { children: ReactNode; maxHeight?: number; compact?: boolean }) {
  return (
    <div className="overflow-auto" style={{ maxHeight }}>
      <table className={`data ${compact ? "bgt-compact" : ""}`}>{children}</table>
      <style>{`.bgt-compact td{padding:.35rem .55rem;white-space:nowrap}.bgt-compact th{padding:.45rem .55rem}`}</style>
    </div>
  );
}

export function CommunityBudgetNav({ cid, name, active }: { cid: string; name?: string; active: "lot-mix" | "budget" }) {
  const tab = (href: string, label: string, on: boolean) => (
    <Link href={href} className="btn btn-ghost btn-sm"
      style={on ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
      {label}
    </Link>
  );
  return (
    <div className="mb-4 flex flex-wrap items-center gap-1.5 text-sm" data-testid="budget-nav">
      <Link href="/budgets" className="btn btn-ghost btn-sm">All budgets</Link>
      <span style={{ color: "var(--fg-subtle)" }}>/</span>
      <Link href={`/communities/${cid}`} className="btn btn-ghost btn-sm">{name ?? "Community"}</Link>
      <span style={{ color: "var(--fg-subtle)" }}>/</span>
      {tab(`/communities/${cid}/lot-mix`, "Lot mix", active === "lot-mix")}
      {tab(`/communities/${cid}/budget`, "Community budget", active === "budget")}
    </div>
  );
}

export function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs" style={{ color: "var(--fg-muted)" }}>
      <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm" style={INPUT_BG} />input</span>
      <span className="inline-flex items-center gap-1"><span style={LINKED_FG}>■</span>linked / calculated</span>
    </div>
  );
}
