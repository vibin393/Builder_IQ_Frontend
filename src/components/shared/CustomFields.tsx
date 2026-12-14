"use client";

/**
 * <CustomFields entityType="lead" entityId={id} />  — GLB-06 company-defined custom fields.
 *
 * Renders the fields defined in Settings › Custom fields for this record type as inline
 * inputs and saves each change as you make it. Renders nothing when the company has
 * defined no fields for the type. `readOnly` shows values without inputs.
 */

import { useEffect, useMemo, useState } from "react";

import { useToast } from "@/components/Toast";
import { ErrorNote, Loading } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { FieldDef } from "@/types/pkg/pkg_platform";

function display(d: FieldDef, v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (d.data_type === "checkbox") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.join(", ");
  if (d.data_type === "date") {
    const t = new Date(`${String(v)}T00:00:00`);
    return Number.isNaN(t.getTime()) ? String(v) : t.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  return String(v);
}

export function CustomFields({ entityType, entityId, readOnly }: { entityType: string; entityId: string; readOnly?: boolean }) {
  const toast = useToast();
  const defs = useAsync(() => platformApi.fieldDefs(entityType), [entityType]);
  const vals = useAsync(() => (entityId ? platformApi.fieldValues(entityType, entityId) : Promise.resolve([])), [entityType, entityId]);
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const saved = useMemo(() => Object.fromEntries((vals.data ?? []).map((v) => [v.field_id, v.value])), [vals.data]);
  useEffect(() => { setDraft(saved); setErrors({}); }, [saved]);

  const fields = (defs.data ?? []).slice().sort((a, b) => a.display_order - b.display_order || a.label.localeCompare(b.label));
  if (defs.loading && !defs.data) return <Loading variant="text" label="Loading custom fields" />;
  if (defs.error) return <ErrorNote message={defs.error} />;
  if (!fields.length) return null;

  async function commit(d: FieldDef, value: unknown) {
    const same = JSON.stringify(saved[d.id] ?? null) === JSON.stringify(value ?? null);
    if (same) return;
    if (d.required && (value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length))) {
      setErrors((e) => ({ ...e, [d.id]: `${d.label} is required.` }));
      return;
    }
    setSaving(d.id);
    try {
      await platformApi.saveFieldValues(entityType, entityId, { [d.id]: value === "" ? null : value });
      setErrors((e) => { const n = { ...e }; delete n[d.id]; return n; });
      vals.reload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save";
      setErrors((e) => ({ ...e, [d.id]: msg }));
      toast.error(`Could not save ${d.label}`, msg);
    } finally { setSaving(null); }
  }

  const set = (id: string, v: unknown) => setDraft((x) => ({ ...x, [id]: v }));

  function input(d: FieldDef) {
    const v = draft[d.id];
    const id = `cf-${d.id}`;
    const common = { id, "aria-label": d.label, "aria-invalid": errors[d.id] ? true : undefined } as const;
    switch (d.data_type) {
      case "textarea":
        return <textarea {...common} className="input" rows={2} value={(v as string) ?? ""} onChange={(e) => set(d.id, e.target.value)} onBlur={(e) => commit(d, e.target.value.trim())} />;
      case "number":
        return <input {...common} className="input" type="number" inputMode="decimal" value={(v as number | string) ?? ""} onChange={(e) => set(d.id, e.target.value)} onBlur={(e) => commit(d, e.target.value === "" ? null : Number(e.target.value))} />;
      case "date":
        return <input {...common} className="input" type="date" value={(v as string) ?? ""} onChange={(e) => { set(d.id, e.target.value); void commit(d, e.target.value || null); }} />;
      case "checkbox":
        return (
          <label className="flex h-9 items-center gap-2 text-sm">
            <input {...common} type="checkbox" checked={!!v} onChange={(e) => { set(d.id, e.target.checked); void commit(d, e.target.checked); }} /> {v ? "Yes" : "No"}
          </label>
        );
      case "select":
        return (
          <select {...common} className="input" value={(v as string) ?? ""} onChange={(e) => { set(d.id, e.target.value); void commit(d, e.target.value || null); }}>
            <option value="">—</option>
            {(d.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        );
      case "multiselect": {
        const cur = Array.isArray(v) ? (v as string[]) : [];
        return (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={d.label}>
            {(d.options ?? []).map((o) => {
              const on = cur.includes(o);
              return (
                <button key={o} type="button" aria-pressed={on} className="btn btn-ghost btn-sm"
                  style={on ? { background: "var(--brand-soft)", color: "var(--brand-fg)" } : undefined}
                  onClick={() => { const next = on ? cur.filter((x) => x !== o) : [...cur, o]; set(d.id, next); void commit(d, next.length ? next : null); }}>
                  {o}
                </button>
              );
            })}
          </div>
        );
      }
      case "link":
        return (
          <div className="flex gap-2">
            <input {...common} className="input" type="url" placeholder="https://" value={(v as string) ?? ""} onChange={(e) => set(d.id, e.target.value)} onBlur={(e) => commit(d, e.target.value.trim() || null)} />
            {typeof saved[d.id] === "string" && <a className="btn btn-ghost btn-sm shrink-0" href={saved[d.id] as string} target="_blank" rel="noopener noreferrer">Open</a>}
          </div>
        );
      default:
        return <input {...common} className="input" value={(v as string) ?? ""} onChange={(e) => set(d.id, e.target.value)} onBlur={(e) => commit(d, e.target.value.trim())} />;
    }
  }

  return (
    <section className="card" aria-label="Custom fields">
      <div className="flex items-center justify-between gap-3 px-5 py-3.5" style={{ borderBottom: "1px solid var(--border)" }}>
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>Custom fields</h2>
        {saving && <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>Saving…</span>}
      </div>
      <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        {fields.map((d) => (
          <div key={d.id} className={d.data_type === "textarea" || d.data_type === "multiselect" ? "sm:col-span-2" : ""}>
            <label htmlFor={`cf-${d.id}`} className="mb-1.5 block text-sm font-medium">
              {d.label}{d.required && <span style={{ color: "var(--danger)" }}> *</span>}
            </label>
            {readOnly ? (
              d.data_type === "link" && saved[d.id] ? (
                <a href={String(saved[d.id])} target="_blank" rel="noopener noreferrer" className="text-sm underline" style={{ color: "var(--brand)" }}>{String(saved[d.id])}</a>
              ) : <p className="text-sm">{display(d, saved[d.id])}</p>
            ) : input(d)}
            {d.help_text && !errors[d.id] && <span className="mt-1 block text-xs" style={{ color: "var(--fg-subtle)" }}>{d.help_text}</span>}
            {errors[d.id] && <span role="alert" className="mt-1 block text-xs" style={{ color: "var(--danger)" }}>{errors[d.id]}</span>}
          </div>
        ))}
      </div>
    </section>
  );
}

export default CustomFields;
