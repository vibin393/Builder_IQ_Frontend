"use client";

import Link from "next/link";
import { type ReactNode, useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { Modal, money } from "@/components/ui";
import type { Mode, PbLookups } from "@/types/pkg/pkg_planbudget";

export const usd = (v: number | null | undefined, dp = 0) => (v === null || v === undefined ? "—" : money(v, dp));
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const pctText = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`);
export const varColor = (v: number | null | undefined) =>
  v === null || v === undefined || Math.abs(v) < 0.005 ? undefined : v > 0 ? "var(--danger)" : "var(--ok)";
/** Input cells are yellow, as in the client's workbook. */
export const inputCell = { background: "var(--warn-soft)" } as const;

type Plan = PbLookups["plans"][number];

export function PbNav({ active }: { active: "overview" | "templates" | "compare" | "library" }) {
  const tab = (href: string, label: string, key: string) => (
    <Link key={key} href={href} className="btn btn-ghost btn-sm" data-testid={`pb-nav-${key}`}
      style={active === key ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>{label}</Link>
  );
  return (
    <div className="mb-4 flex flex-wrap gap-1.5">
      {tab("/plan-budgets", "Plan budgets", "overview")}
      {tab("/plan-budgets/templates", "Template budgets", "templates")}
      {tab("/plan-budgets/compare", "Compare budgets", "compare")}
      {tab("/cost-codes?view=library", "Activity library", "library")}
    </div>
  );
}

const MODE_HELP: Record<Mode, string> = {
  merge: "Merge — add what the plan lacks, keep its existing lines",
  update: "Update — also overwrite matching lines",
  overwrite: "Overwrite — replace the plan's lines at that level",
};

/** Pick one or many plans (and optionally a merge / overwrite mode). */
export function PlanPickDialog({
  title, plans, exclude, withMode, defaultMode = "merge", confirmLabel = "Apply", note, extra, onConfirm, onClose,
}: {
  title: string; plans: Plan[]; exclude?: string[]; withMode?: boolean; defaultMode?: Mode; confirmLabel?: string;
  note?: string; extra?: ReactNode; onConfirm: (ids: string[], mode: Mode) => Promise<unknown> | void; onClose: () => void;
}) {
  const list = useMemo(() => plans.filter((p) => !(exclude ?? []).includes(p.id)), [plans, exclude]);
  const [sel, setSel] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>(defaultMode);
  const all = sel.length === list.length && list.length > 0;
  return (
    <Modal open title={title} onClose={onClose}>
      {note && <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>{note}</p>}
      <label className="mb-2 flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={all} onChange={(e) => setSel(e.target.checked ? list.map((p) => p.id) : [])} /> All plans ({list.length})
      </label>
      <div className="mb-4 max-h-64 overflow-auto rounded border p-2" style={{ borderColor: "var(--border)" }} data-testid="plan-pick-list">
        {list.map((p) => (
          <label key={p.id} className="flex items-center gap-2 py-0.5 text-sm">
            <input type="checkbox" checked={sel.includes(p.id)}
              onChange={(e) => setSel(e.target.checked ? [...sel, p.id] : sel.filter((x) => x !== p.id))} />
            <span className="font-mono text-xs">{p.code}</span> {p.name}
          </label>
        ))}
        {!list.length && <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No other plans.</p>}
      </div>
      {extra}
      {withMode && (
        <div className="mb-4 space-y-1">
          {(Object.keys(MODE_HELP) as Mode[]).map((m) => (
            <label key={m} className="flex items-center gap-2 text-sm">
              <input type="radio" name="pb-mode" checked={mode === m} onChange={() => setMode(m)} /> {MODE_HELP[m]}
            </label>
          ))}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <Button variant="primary" disabled={!sel.length} data-testid="plan-pick-confirm"
          onClick={async () => { await onConfirm(sel, mode); }}>{confirmLabel} ({sel.length})</Button>
      </div>
    </Modal>
  );
}

export function copySummary(r: Record<string, { created?: number; updated?: number; removed?: number; skipped?: string }>) {
  const v = Object.values(r);
  const c = v.reduce((s, x) => s + (x.created ?? 0), 0);
  const u = v.reduce((s, x) => s + (x.updated ?? 0), 0);
  const d = v.reduce((s, x) => s + (x.removed ?? 0), 0);
  const sk = v.filter((x) => x.skipped).length;
  return `${v.length} plan${v.length === 1 ? "" : "s"}: ${c} added, ${u} updated${d ? `, ${d} removed` : ""}${sk ? `, ${sk} skipped (no matching elevation)` : ""}`;
}
