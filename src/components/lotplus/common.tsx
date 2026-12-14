"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Right-hand side panel (wider than the shared Modal, which is max-w-lg). */
export function Drawer({ open, title, subtitle, onClose, children, testid }: {
  open: boolean; title: string; subtitle?: ReactNode; onClose: () => void; children: ReactNode; testid?: string;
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
    <div className="overlay" role="presentation" style={{ justifyContent: "flex-end", alignItems: "stretch", padding: 0 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card" role="dialog" aria-modal="true" data-testid={testid}
        style={{ width: "min(760px, 100vw)", height: "100vh", overflowY: "auto", borderRadius: 0, padding: "1.25rem 1.5rem" }}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{title}</h2>
            {subtitle && <div className="text-sm" style={{ color: "var(--fg-muted)" }}>{subtitle}</div>}
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-sm" aria-label="Close" data-testid="drawer-close">Close</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** A wide modal (forms with many fields). */
export function WideModal({ open, title, onClose, children, testid }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; testid?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!open || !mounted) return null;
  return createPortal(
    <div className="overlay" role="presentation" style={{ paddingTop: "4vh" }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card overlay-panel p-6" role="dialog" aria-modal="true" data-testid={testid}
        style={{ maxWidth: "min(920px, 96vw)", width: "100%", maxHeight: "92vh", overflowY: "auto" }}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="btn btn-ghost btn-sm" aria-label="Close">Close</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Label + control that never overflows its grid column. */
export function F({ label, children, span = 1, hint }: { label: string; children: ReactNode; span?: 1 | 2 | 3; hint?: string }) {
  return (
    <label className="block min-w-0" style={span > 1 ? { gridColumn: `span ${span} / span ${span}` } : undefined}>
      <span className="mb-1 block min-w-0 truncate text-xs font-medium" style={{ color: "var(--fg-muted)" }}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs" style={{ color: "var(--fg-subtle)" }}>{hint}</span>}
    </label>
  );
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="mb-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--fg-muted)" }}>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export const grid = (cols: number) => ({ display: "grid", gap: "0.75rem", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` });

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong";
}

export function usd(v: number | null | undefined, dp = 0): string {
  if (v === null || v === undefined) return "—";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: dp, maximumFractionDigits: dp });
}

/** "" -> null for optional text inputs. */
export const nz = (v: string) => (v.trim() === "" ? null : v);
export const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

export function Muted({ children }: { children: ReactNode }) {
  return <span style={{ color: "var(--fg-subtle)" }}>{children}</span>;
}
