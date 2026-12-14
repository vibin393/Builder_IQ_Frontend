"use client";

/**
 * <RecordHistory entityType="change_order" entityId={id} />  — GLB-07 per-record history.
 *
 * Who created / changed / deleted the record and when, field by field (old → new).
 * Captured automatically on every write by the backend, so nothing has to opt in.
 * `entityType` is the attachment-registry name ("lead", "change_order", "todo"…).
 */

import { useState } from "react";

import { ErrorNote, Loading, titleCase } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { HistoryRow } from "@/types/pkg/pkg_platform";

const ISO = /^\d{4}-\d{2}-\d{2}(T[\d:.]+)?([+-]\d{2}:\d{2}|Z)?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fmt(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.map(fmt).join(", ") || "—";
  if (typeof v === "object") return JSON.stringify(v);
  const s = String(v);
  if (ISO.test(s)) {
    const d = new Date(s.length === 10 ? `${s}T00:00:00` : s);
    if (!Number.isNaN(d.getTime()))
      return s.length === 10 ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : d.toLocaleString("en-US");
  }
  return s.length > 140 ? `${s.slice(0, 140)}…` : s;
}

function fieldName(k: string): string {
  return titleCase(k.replace(/_id$/, ""));
}

function verb(r: HistoryRow): string {
  if (r.field_label) return r.action === "create" ? `set ${r.field_label}` : `changed ${r.field_label}`;
  return r.action === "create" ? "created this record" : r.action === "delete" ? "deleted this record" : "updated";
}

function Change({ k, pair, label }: { k: string; pair: [unknown, unknown]; label?: string | null }) {
  const [a, b] = pair;
  const isRef = (typeof a === "string" && UUID.test(a)) || (typeof b === "string" && UUID.test(b));
  return (
    <li className="text-sm break-words">
      <span className="font-medium">{label ?? fieldName(k)}</span>
      {isRef ? (
        <span style={{ color: "var(--fg-muted)" }}> changed</span>
      ) : (
        <>
          {": "}
          <span className="line-through" style={{ color: "var(--fg-subtle)" }}>{fmt(a)}</span>
          {" → "}
          <span>{fmt(b)}</span>
        </>
      )}
    </li>
  );
}

export function RecordHistory({ entityType, entityId, title }: { entityType: string; entityId: string; title?: string }) {
  const rows = useAsync(() => (entityId ? platformApi.history(entityType, entityId) : Promise.resolve([])), [entityType, entityId]);
  const [all, setAll] = useState(false);
  const data = rows.data ?? [];
  const shown = all ? data : data.slice(0, 8);

  return (
    <section className="card" aria-label={title ?? "History"}>
      <div className="flex items-center justify-between gap-3 px-5 py-3.5" style={{ borderBottom: "1px solid var(--border)" }}>
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>{title ?? "History"}</h2>
        <button className="btn btn-ghost btn-sm" onClick={rows.reload}>Refresh</button>
      </div>
      <div className="p-4 sm:p-5">
        {rows.loading && !rows.data ? <Loading variant="text" label="Loading history" /> : rows.error ? <ErrorNote message={rows.error} /> : data.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No changes recorded yet. Every edit from now on is logged here.</p>
        ) : (
          <ol className="space-y-3">
            {shown.map((r) => (
              <li key={r.id} className="flex gap-3" data-testid="history-row">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: r.action === "delete" ? "var(--danger)" : r.action === "create" ? "var(--ok)" : "var(--brand)" }} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="font-semibold">{r.actor_name ?? "System"}</span> {verb(r)}
                    <span className="ml-2 text-xs" style={{ color: "var(--fg-subtle)" }}>{new Date(r.created_at).toLocaleString("en-US")}</span>
                  </p>
                  {r.changes && (
                    <ul className="mt-1 space-y-0.5">
                      {Object.entries(r.changes).map(([k, pair]) => (
                        <Change key={k} k={k} pair={pair} label={r.field_label && k === "value" ? r.field_label : null} />
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
        {data.length > 8 && (
          <button className="btn btn-ghost btn-sm mt-3" onClick={() => setAll((v) => !v)}>
            {all ? "Show less" : `Show all ${data.length} changes`}
          </button>
        )}
      </div>
    </section>
  );
}

export default RecordHistory;
