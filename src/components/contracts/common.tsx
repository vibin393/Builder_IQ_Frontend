"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { Badge, money } from "@/components/ui";

export const usd = (v: number | null | undefined, dp = 0) => (v === null || v === undefined ? "—" : money(v, dp));
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function StatusPill({ status, active }: { status: string; active?: boolean }) {
  const tone = status === "accepted" ? (active === false ? "warn" : "ok") : status === "terminated" ? "danger" : status === "sent" ? "brand" : "neutral";
  return <Badge tone={tone}>{status === "accepted" && active === false ? "accepted (not in effect)" : status}</Badge>;
}

export function ContractsNav({ active }: { active: "contracts" | "accounting" | "compare" }) {
  const tab = (href: string, label: string, on: boolean) => (
    <Link href={href} className="btn btn-ghost btn-sm" data-testid={`ctr-nav-${label.toLowerCase().replace(/\s+/g, "-")}`}
      style={on ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>{label}</Link>
  );
  return (
    <div className="mb-4 flex flex-wrap gap-1.5">
      {tab("/trade-contracts", "Trade contracts", active === "contracts")}
      {tab("/trade-contracts/compare", "Compare", active === "compare")}
      {tab("/trade-contracts/accounting", "Accounting export", active === "accounting")}
    </div>
  );
}

export function Select({ value, onChange, children, label, width = 220, testid }: {
  value: string; onChange: (v: string) => void; children: ReactNode; label: string; width?: number; testid?: string;
}) {
  return (
    <select className="input" style={{ width }} aria-label={label} value={value} data-testid={testid}
      onChange={(e) => onChange(e.target.value)}>{children}</select>
  );
}

export const thRight = { textAlign: "right" as const };
export const num = "num tnum";
