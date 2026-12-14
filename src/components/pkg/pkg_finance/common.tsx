"use client";

/**
 * Shared bits for the finance screens: a wide side sheet (the UI kit's Modal is
 * narrow), picker data (cost codes, vendors, jobs), money/number inputs and a few
 * formatters. Kept inside pkg_finance so other packages are not coupled to it.
 */

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { CostCode, Job, Vendor } from "@/types/api";
import { COST_TYPES, type CostType } from "@/types/pkg/pkg_finance";

export const usd = (n: number | string | null | undefined) =>
  n === null || n === undefined || n === ""
    ? "—"
    : Number(n).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const pct = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${Number(n).toFixed(1)}%`);

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

/** `.input` is width:100%, which lets table cells squeeze inline editors to nothing;
 *  honour a Tailwind w-N class as a minimum width. */
export function minW(className: string): CSSProperties | undefined {
  const m = /w-(\d+)/.exec(className);
  return m ? { minWidth: Number(m[1]) * 4, width: Number(m[1]) * 4 } : undefined;
}

export function jobLabel(j: Pick<Job, "job_number" | "display_name"> | undefined | null) {
  if (!j) return "—";
  return j.display_name && j.display_name !== `Home ${j.job_number}` ? `${j.job_number} · ${j.display_name}` : j.job_number;
}

/** Cost codes, vendors and jobs for pickers — loaded once per screen. */
export function useFinOptions() {
  const codes = useAsync<CostCode[]>(() => api.listCostCodes(), []);
  const vendors = useAsync<Vendor[]>(() => api.listVendors(), []);
  const jobs = useAsync<Job[]>(() => api.jobOptions(), []);
  return {
    codes: (codes.data ?? []).filter((c) => c.is_active !== false),
    vendors: vendors.data ?? [],
    jobs: jobs.data ?? [],
    loading: codes.loading || vendors.loading || jobs.loading,
  };
}

export function CostCodeSelect({
  codes, value, onChange, allowEmpty = true, label = "Cost code", className = "input",
}: {
  codes: CostCode[]; value: string | null | undefined; onChange: (id: string | null) => void;
  allowEmpty?: boolean; label?: string; className?: string;
}) {
  return (
    <select className={className} style={minW(className)} aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      {allowEmpty && <option value="">{allowEmpty ? "No cost code" : "Cost code…"}</option>}
      {!allowEmpty && !value && <option value="">Cost code…</option>}
      {codes.map((c) => (
        <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
      ))}
    </select>
  );
}

export function CostTypeSelect({ value, onChange, className = "input", label = "Cost type" }: {
  value: CostType | null | undefined; onChange: (v: CostType | null) => void; className?: string; label?: string;
}) {
  return (
    <select className={className} style={minW(className)} aria-label={label} value={value ?? ""} onChange={(e) => onChange((e.target.value || null) as CostType | null)}>
      <option value="">—</option>
      {COST_TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
    </select>
  );
}

/** Number input that keeps the raw text while typing and reports a number (or null). */
export function NumInput({
  value, onChange, label, className = "input text-right", step = "any", min, placeholder, disabled,
}: {
  value: number | null | undefined; onChange: (n: number | null) => void; label: string;
  className?: string; step?: string; min?: number; placeholder?: string; disabled?: boolean;
}) {
  const [raw, setRaw] = useState(value === null || value === undefined ? "" : String(value));
  useEffect(() => {
    setRaw((cur) => (Number(cur) === value || (cur === "" && (value === null || value === undefined)) ? cur : value === null || value === undefined ? "" : String(value)));
  }, [value]);
  return (
    <input
      className={className} style={minW(className)} aria-label={label} inputMode="decimal" type="number" step={step} min={min}
      placeholder={placeholder} disabled={disabled} value={raw}
      onChange={(e) => { setRaw(e.target.value); onChange(e.target.value === "" ? null : Number(e.target.value)); }}
    />
  );
}

/** A wide right-hand sheet for record editors. Escape / backdrop closes it. */
export function Sheet({ open, title, onClose, children, width = 980, actions }: {
  open: boolean; title: ReactNode; onClose: () => void; children: ReactNode; width?: number; actions?: ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open || !mounted) return null;
  return createPortal(
    <div className="fin-sheet-root" role="presentation"
      style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(6,9,14,0.55)", display: "flex", justifyContent: "flex-end" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : "Details"}
        className="fin-sheet card" style={{ width: `min(${width}px, 100vw)`, height: "100%", overflowY: "auto", borderRadius: 0, padding: "1.25rem" }}>
        <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">Close</button>
          </div>
        </div>
        {children}
      </div>
      <style>{`@media print {
        body > *:not(.fin-sheet-root) { display: none !important; }
        .fin-sheet-root { position: static !important; background: none !important; display: block !important; }
        .fin-sheet { width: 100% !important; height: auto !important; overflow: visible !important; box-shadow: none !important; border: 0 !important; }
        .fin-sheet .no-print { display: none !important; }
      }`}</style>
    </div>,
    document.body,
  );
}

export function KV({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1 text-sm">
      <span style={{ color: "var(--fg-subtle)" }}>{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}
