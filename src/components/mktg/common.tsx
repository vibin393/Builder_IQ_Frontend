"use client";
// Shared bits for the /marketing screens. Owned by the pkg_mktg agent.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Badge, type Tone } from "@/components/ui";
import { mktg } from "@/lib/pkg/pkg_mktg";
import type { EntityType, MergeTagCatalog, Recipient } from "@/types/pkg/pkg_mktg";

const LINKS = [
  { href: "/marketing", label: "Overview" },
  { href: "/marketing/audience", label: "Audience" },
  { href: "/marketing/templates", label: "Templates" },
  { href: "/marketing/send", label: "Send campaign" },
  { href: "/marketing/mass-email", label: "Mass email" },
  { href: "/marketing/history", label: "Send history" },
  { href: "/marketing/documents", label: "Documents" },
];

export function MktgNav() {
  const path = usePathname() || "";
  return (
    <nav className="mb-5 flex flex-wrap gap-1.5" data-testid="mktg-nav">
      {LINKS.map((l) => {
        const active = l.href === "/marketing" ? path === "/marketing" : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className="btn btn-ghost btn-sm"
            style={active ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function ErrBox({ err }: { err: string | null }) {
  if (!err) return null;
  return <div className="card mb-3 p-3 text-sm" role="alert" style={{ color: "var(--danger)" }}>{err}</div>;
}

export const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

const SEND_TONES: Record<string, Tone> = {
  draft: "neutral", scheduled: "brand", in_progress: "warn", completed: "ok", errors: "danger", cancelled: "neutral",
  held: "warn", sent: "ok", suppressed: "neutral", skipped: "neutral", failed: "danger", generated: "ok", queued: "brand",
};

export function SendBadge({ status }: { status: string }) {
  const label = status === "held" ? "In outbox" : status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  return <Badge tone={SEND_TONES[status] ?? "neutral"}>{label}</Badge>;
}

export function when(v: string | null | undefined) {
  return v ? new Date(v).toLocaleString() : "—";
}

/** Merge-tag picker: grouped list, click inserts the token. */
export function MergeTagPicker({ onPick }: { onPick: (token: string) => void }) {
  const [cat, setCat] = useState<MergeTagCatalog | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>("Lead");
  useEffect(() => { mktg.mergeTags().then(setCat).catch(() => undefined); }, []);
  if (!cat) return <div className="text-xs">Loading merge tags…</div>;
  const needle = q.trim().toLowerCase();
  return (
    <div className="text-sm" data-testid="merge-tags">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-medium">Merge tags <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>({cat.count})</span></span>
      </div>
      <input className="input mb-2" placeholder="Search tags…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="overflow-auto" style={{ maxHeight: 320 }}>
        {cat.groups.map((g) => {
          const tags = g.tags.filter((t) => !needle || t.tag.includes(needle) || t.label.toLowerCase().includes(needle));
          if (!tags.length) return null;
          const isOpen = needle !== "" || open === g.group;
          return (
            <div key={g.group} className="mb-1">
              <button type="button" className="w-full text-left text-xs font-semibold uppercase" style={{ color: "var(--fg-muted)" }}
                onClick={() => setOpen(isOpen && !needle ? null : g.group)}>{isOpen ? "▾" : "▸"} {g.group} ({tags.length})</button>
              {isOpen && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {tags.map((t) => (
                    <button key={t.tag} type="button" title={t.label} className="btn btn-ghost btn-sm" style={{ fontSize: 11, padding: "2px 6px" }}
                      data-testid={`tag-${t.tag}`} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(t.token)}>{t.tag}</button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Search-and-pick one record (lead / buyer / vendor). */
export function RecordPicker({ type, onType, value, onPick, label = "Sample record", types = ["lead", "buyer", "vendor"] }: {
  type: EntityType; onType?: (t: EntityType) => void; value: Recipient | null; onPick: (r: Recipient | null) => void;
  label?: string; types?: EntityType[];
}) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Recipient[]>([]);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => { mktg.search(type, q, 25).then(setRows).catch(() => setRows([])); }, 250);
  }, [q, type]);
  return (
    <div className="text-sm">
      <div className="mb-1 font-medium">{label}</div>
      <div className="flex gap-2">
        {onType && (
          <select className="input flex-none" style={{ width: 92 }} value={type} onChange={(e) => { onType(e.target.value as EntityType); onPick(null); }} data-testid="sample-type">
            {types.map((x) => <option key={x} value={x}>{x[0].toUpperCase() + x.slice(1)}</option>)}
          </select>
        )}
        <select className="input min-w-0 flex-1" value={value?.entity_id ?? ""} data-testid="sample-record"
          onChange={(e) => onPick(rows.find((r) => r.entity_id === e.target.value) ?? null)}>
          <option value="">{rows.length ? "— first record —" : "— none —"}</option>
          {value && !rows.some((r) => r.entity_id === value.entity_id) && <option value={value.entity_id}>{value.name}</option>}
          {rows.map((r) => <option key={r.entity_id} value={r.entity_id}>{r.name}{r.email ? ` · ${r.email}` : ""}</option>)}
        </select>
      </div>
      <input className="input mt-1" placeholder="Search by name or email…" value={q} onChange={(e) => setQ(e.target.value)} />
    </div>
  );
}

export function Steps({ steps, active }: { steps: string[]; active: number }) {
  return (
    <ol className="mb-5 flex flex-wrap gap-2 text-sm" data-testid="wizard-steps">
      {steps.map((s, i) => (
        <li key={s} className="rounded-full px-3 py-1" style={{
          background: i === active ? "var(--brand-soft)" : "transparent", color: i <= active ? "var(--brand-fg)" : "var(--fg-subtle)",
          border: "1px solid var(--border)", fontWeight: i === active ? 600 : 400 }}>
          {i + 1}. {s}
        </li>
      ))}
    </ol>
  );
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="card mb-4 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>{action}
      </div>
      {children}
    </div>
  );
}

/** Sandboxed preview of a rendered email. */
export function EmailFrame({ html, height = 520, testId = "email-preview" }: { html: string; height?: number; testId?: string }) {
  return <iframe title="Email preview" sandbox="" srcDoc={html} data-testid={testId}
    style={{ width: "100%", height, border: "1px solid var(--border)", borderRadius: 6, background: "#fff" }} />;
}
