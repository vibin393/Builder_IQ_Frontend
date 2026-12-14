"use client";

import type { ReactNode } from "react";

import { money } from "@/components/ui";

export const usd = (v: number | null | undefined, dp = 0) => (v === null || v === undefined ? "—" : money(v, dp));
export const label = (s: string | null | undefined) => (s ? s.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase()) : "—");
export const today = () => new Date().toISOString().slice(0, 10);
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

/** Small pill tab strip with counts (Buildtopia sub-tabs: Current / Settled / Terminated ...). */
export function SubTabs<T extends string>({ tabs, active, onChange, counts, testid }: {
  tabs: readonly { key: T; label: string }[]; active: T; onChange: (t: T) => void;
  counts?: Partial<Record<T, number>>; testid?: string;
}) {
  return (
    <div className="mb-3 flex flex-wrap gap-1" role="tablist" data-testid={testid}>
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={active === t.key} data-testid={`${testid ?? "sub"}-${t.key}`}
          className="btn btn-ghost btn-sm" onClick={() => onChange(t.key)}
          style={active === t.key ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
          {t.label}
          {counts && counts[t.key] !== undefined ? <span className="ml-1 text-xs opacity-70">({counts[t.key]})</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="mb-3 flex flex-wrap items-end gap-2">{children}</div>;
}

export function Mini({ label: l, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col text-xs" style={{ color: "var(--fg-muted)" }}>
      <span className="mb-0.5">{l}</span>
      {children}
    </label>
  );
}

export function NumInput({ value, onChange, width = 120, testid, step }: {
  value: number | string | null | undefined; onChange: (v: string) => void; width?: number; testid?: string; step?: string;
}) {
  return (
    <input className="input" type="number" step={step ?? "any"} style={{ width }} data-testid={testid}
      value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{children}</span>;
}
