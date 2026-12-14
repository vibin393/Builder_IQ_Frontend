"use client";

/**
 * Change order details form (create + edit): line items with groups or a flat fee
 * (CO-02), required approvers (CO-01), subs/vendors and subs-only notes (CO-05),
 * rich scope of work and terms (CO-06), invoice-on-approval (CO-04) and what the
 * client copy displays (CO-03).
 */

import { useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, CheckboxField, ErrorNote, Field, money } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { coApi } from "@/lib/pkg/pkg_changes";
import {
  DISPLAY_OPTIONS,
  type ApproverIn,
  type ChangeOrderFull,
  type COLineIn,
  type COPayload,
  type DisplayOption,
  type PricingMode,
  type ResponsibleParty,
} from "@/types/pkg/pkg_changes";

import { COST_TYPES, RichTextEditor, errText } from "./common";

type Line = COLineIn & { key: string };

let seq = 0;
const k = () => `l${++seq}`;
const num = (v: string | number | null | undefined) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function lineCost(l: COLineIn) {
  return Math.round(num(l.quantity) * num(l.unit_cost) * 100) / 100;
}
export function linePrice(l: COLineIn) {
  return Math.round(lineCost(l) * (1 + num(l.markup_percent) / 100) * 100) / 100;
}

export function ChangeOrderForm({
  jobId,
  existing,
  onSaved,
  onCancel,
}: {
  jobId: string;
  existing?: ChangeOrderFull | null;
  onSaved: (co: ChangeOrderFull) => void;
  onCancel?: () => void;
}) {
  const toast = useToast();
  const codes = useAsync(() => api.listCostCodes(), []);
  const vendors = useAsync(() => api.listVendors(), []);
  const buyers = useAsync(() => coApi.approverOptions(jobId), [jobId]);
  const settings = useAsync(() => coApi.settings(), []);

  const [f, setF] = useState(() => ({
    title: existing?.title ?? "",
    description: existing?.description ?? "",
    reason: existing?.reason ?? "",
    responsible_party: (existing?.responsible_party ?? "buyer") as ResponsibleParty,
    pricing_mode: (existing?.pricing_mode ?? "lines") as PricingMode,
    flat_fee: existing?.flat_fee ?? "",
    price_delta: existing?.price_delta ?? "0",
    schedule_days: String(existing?.schedule_days ?? 0),
    approval_deadline: existing?.approval_deadline ?? "",
    client_notes: existing?.client_notes ?? "",
    internal_notes: existing?.internal_notes ?? "",
    subs_only_notes: existing?.subs_only_notes ?? "",
    scope_of_work: existing?.scope_of_work ?? "",
    terms: existing?.terms ?? null as string | null,
    invoice_on_approval: existing?.invoice_on_approval ?? false,
    display_options: (existing?.display_options ?? null) as DisplayOption[] | null,
  }));
  const [lines, setLines] = useState<Line[]>(() =>
    (existing?.lines ?? []).map((l) => ({
      key: k(),
      cost_code_id: l.cost_code_id,
      title: l.title ?? "",
      description: l.description ?? "",
      cost_type: l.cost_type ?? null,
      group_name: l.group_name ?? "",
      quantity: String(Number(l.quantity)),
      unit: l.unit ?? "",
      unit_cost: String(Number(l.unit_cost)),
      markup_percent: String(Number(l.markup_percent)),
      vendor_id: l.vendor_id ?? null,
    })),
  );
  const [approvers, setApprovers] = useState<ApproverIn[]>(() =>
    (existing?.approvers ?? []).map((a) => ({ buyer_id: a.buyer_id, name: a.name, email: a.email })),
  );
  const [extra, setExtra] = useState({ name: "", email: "" });
  const [subs, setSubs] = useState<string[]>(() => (existing?.subs ?? []).map((s) => s.vendor_id));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = !!existing && existing.approvers.some((a) => a.status !== "pending");

  const set = <K extends keyof typeof f>(key: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [key]: v }));
  const terms = f.terms ?? (existing ? "" : settings.data?.default_terms ?? "");
  const display = f.display_options ?? settings.data?.default_display_options ?? DISPLAY_OPTIONS.map((d) => d.key);

  const totals = useMemo(() => {
    const cost = lines.reduce((s, l) => s + lineCost(l), 0);
    const linesPrice = lines.reduce((s, l) => s + linePrice(l), 0);
    const price =
      f.responsible_party !== "buyer" && f.pricing_mode !== "manual"
        ? 0
        : f.pricing_mode === "lines"
          ? linesPrice
          : f.pricing_mode === "flat"
            ? num(f.flat_fee)
            : num(f.price_delta);
    return { cost, price, profit: price - cost };
  }, [lines, f.pricing_mode, f.flat_fee, f.price_delta, f.responsible_party]);

  // groups in order of first appearance; ungrouped lines first
  const groups = useMemo(() => {
    const order: string[] = [];
    for (const l of lines) {
      const g = l.group_name || "";
      if (!order.includes(g)) order.push(g);
    }
    return order.sort((a, b) => (a === "" ? -1 : b === "" ? 1 : 0));
  }, [lines]);

  const firstCode = codes.data?.[0]?.id ?? "";
  function addLine(group = "") {
    setLines((ls) => [...ls, { key: k(), cost_code_id: firstCode, title: "", description: "", cost_type: null, group_name: group, quantity: "1", unit: "", unit_cost: "0", markup_percent: "0", vendor_id: null }]);
  }
  function addGroup() {
    const base = "New group";
    let name = base;
    let i = 2;
    while (lines.some((l) => l.group_name === name)) name = `${base} ${i++}`;
    addLine(name);
  }
  function renameGroup(from: string, to: string) {
    setLines((ls) => ls.map((l) => (l.group_name === from ? { ...l, group_name: to } : l)));
  }
  const upd = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function toggleBuyer(b: { buyer_id: string; name: string; email: string | null }, on: boolean) {
    setApprovers((as) => (on ? [...as, { buyer_id: b.buyer_id, name: b.name, email: b.email }] : as.filter((a) => a.buyer_id !== b.buyer_id)));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!f.description.trim()) return setError("Description is required.");
    if (f.pricing_mode === "lines" && lines.some((l) => !l.cost_code_id)) return setError("Every line needs a cost code.");
    if (f.pricing_mode === "flat" && f.flat_fee === "") return setError("Enter the flat fee.");
    const body: COPayload = {
      title: f.title.trim() || null,
      description: f.description.trim(),
      reason: f.reason.trim() || null,
      responsible_party: f.responsible_party,
      pricing_mode: f.pricing_mode,
      flat_fee: f.pricing_mode === "flat" ? String(f.flat_fee) : existing?.flat_fee ?? null,
      price_delta: f.pricing_mode === "manual" ? String(f.price_delta || "0") : undefined,
      schedule_days: Math.trunc(num(f.schedule_days)),
      approval_deadline: f.approval_deadline || null,
      client_notes: f.client_notes.trim() || null,
      internal_notes: f.internal_notes.trim() || null,
      subs_only_notes: f.subs_only_notes.trim() || null,
      scope_of_work: f.scope_of_work || null,
      terms: terms || null,
      invoice_on_approval: f.invoice_on_approval,
      display_options: display,
      lines: lines.map(({ key: _k, ...l }) => ({
        ...l,
        title: l.title || null,
        description: l.description || null,
        group_name: l.group_name || null,
        unit: l.unit || null,
        quantity: String(num(l.quantity) || 1),
        unit_cost: String(num(l.unit_cost)),
        markup_percent: String(num(l.markup_percent)),
      })),
      sub_vendor_ids: subs,
    };
    if (body.price_delta === undefined) delete body.price_delta;
    if (!locked) body.approvers = approvers;
    setBusy(true);
    try {
      const co = existing ? await coApi.update(existing.id, body) : await coApi.create({ ...body, job_id: jobId });
      toast.success(existing ? `${co.co_number} saved` : `${co.co_number} created`);
      onSaved(co);
    } catch (err) {
      setError(errText(err, "Could not save the change order"));
    } finally {
      setBusy(false);
    }
  }

  const codeOpts = codes.data ?? [];
  return (
    <form onSubmit={save} className="space-y-5" aria-label="Change order details">
      <Card title="Change order">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title">
            <input className="input" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={200} placeholder="Kitchen island upgrade" />
          </Field>
          <Field label="Who pays" hint="Buyer: price and budget move. Builder: budget only. Trade: backcharged.">
            <select className="input" value={f.responsible_party} onChange={(e) => set("responsible_party", e.target.value as ResponsibleParty)}>
              <option value="buyer">Buyer (client is billed)</option>
              <option value="builder">Builder (absorbed)</option>
              <option value="trade">Trade (backcharge)</option>
            </select>
          </Field>
        </div>
        <div className="mt-4 grid gap-4">
          <Field label="Description">
            <textarea className="input" rows={2} value={f.description} onChange={(e) => set("description", e.target.value)} required maxLength={2000} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Reason">
              <input className="input" value={f.reason} onChange={(e) => set("reason", e.target.value)} maxLength={500} placeholder="Client request" />
            </Field>
            <Field label="Schedule impact (days)">
              <input className="input" type="number" value={f.schedule_days} onChange={(e) => set("schedule_days", e.target.value)} />
            </Field>
            <Field label="Approval deadline">
              <input className="input" type="date" value={f.approval_deadline} onChange={(e) => set("approval_deadline", e.target.value)} />
            </Field>
          </div>
        </div>
      </Card>

      <Card
        title="Pricing"
        action={
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Pricing">
            {(["lines", "flat", ...(f.pricing_mode === "manual" ? ["manual"] : [])] as PricingMode[]).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={f.pricing_mode === m} className="btn btn-ghost btn-sm"
                style={f.pricing_mode === m ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}
                onClick={() => set("pricing_mode", m)}>
                {m === "lines" ? "Line items" : m === "flat" ? "Flat fee" : "Manual price"}
              </button>
            ))}
          </div>
        }
      >
        {f.pricing_mode === "flat" && (
          <div className="mb-4 max-w-xs">
            <Field label="Flat fee (client price)">
              <input className="input" type="number" step="0.01" value={f.flat_fee ?? ""} onChange={(e) => set("flat_fee", e.target.value)} aria-label="Flat fee" />
            </Field>
          </div>
        )}
        {f.pricing_mode === "manual" && (
          <div className="mb-4 max-w-xs">
            <Field label="Client price">
              <input className="input" type="number" step="0.01" value={f.price_delta} onChange={(e) => set("price_delta", e.target.value)} />
            </Field>
          </div>
        )}
        <p className="mb-2 text-xs" style={{ color: "var(--fg-subtle)" }}>
          {f.pricing_mode === "lines"
            ? "Builder cost = qty × unit cost. Client price = builder cost + markup. Lines move the budget when approved."
            : "Lines below are builder cost only (they move the budget); the client sees the single price."}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm" aria-label="Line items">
            <thead>
              <tr className="text-left text-xs" style={{ color: "var(--fg-subtle)" }}>
                <th className="py-1 pr-2">Cost code</th>
                <th className="py-1 pr-2">Item</th>
                <th className="py-1 pr-2">Description</th>
                <th className="py-1 pr-2">Cost type</th>
                <th className="py-1 pr-2 text-right">Qty</th>
                <th className="py-1 pr-2">Unit</th>
                <th className="py-1 pr-2 text-right">Unit cost</th>
                <th className="py-1 pr-2 text-right">Markup %</th>
                <th className="py-1 pr-2 text-right">Builder cost</th>
                <th className="py-1 pr-2 text-right">Client price</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {groups.map((g, gi) => (
                // Keyed by position, not name: renaming a group must not remount its
                // rows (that would steal focus from the field being typed in).
                <GroupBlock key={`g${gi}`} name={g} onRename={(to) => renameGroup(g, to)} onAdd={() => addLine(g)}>
                  {lines.filter((l) => (l.group_name || "") === g).map((l, i) => (
                    <tr key={l.key} style={{ borderTop: "1px solid var(--border)" }}>
                      <td className="py-1 pr-2">
                        <select className="input" aria-label={`Cost code line ${i + 1}`} value={l.cost_code_id} onChange={(e) => upd(l.key, { cost_code_id: e.target.value })} style={{ minWidth: 140 }}>
                          {codeOpts.map((c) => (
                            <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1 pr-2"><input className="input" aria-label="Item title" value={l.title ?? ""} onChange={(e) => upd(l.key, { title: e.target.value })} maxLength={200} /></td>
                      <td className="py-1 pr-2"><input className="input" aria-label="Line description" value={l.description ?? ""} onChange={(e) => upd(l.key, { description: e.target.value })} maxLength={300} /></td>
                      <td className="py-1 pr-2">
                        <select className="input" aria-label="Cost type" value={l.cost_type ?? ""} onChange={(e) => upd(l.key, { cost_type: (e.target.value || null) as COLineIn["cost_type"] })}>
                          <option value="">—</option>
                          {COST_TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
                        </select>
                      </td>
                      <td className="py-1 pr-2"><input className="input text-right" aria-label="Quantity" type="number" step="0.01" min="0.01" value={l.quantity} onChange={(e) => upd(l.key, { quantity: e.target.value })} style={{ width: 72 }} /></td>
                      <td className="py-1 pr-2"><input className="input" aria-label="Unit" value={l.unit ?? ""} onChange={(e) => upd(l.key, { unit: e.target.value })} maxLength={20} style={{ width: 64 }} placeholder="ea" /></td>
                      <td className="py-1 pr-2"><input className="input text-right" aria-label="Unit cost" type="number" step="0.01" value={l.unit_cost} onChange={(e) => upd(l.key, { unit_cost: e.target.value })} style={{ width: 100 }} /></td>
                      <td className="py-1 pr-2"><input className="input text-right" aria-label="Markup percent" type="number" step="0.01" min="0" value={l.markup_percent} onChange={(e) => upd(l.key, { markup_percent: e.target.value })} style={{ width: 80 }} /></td>
                      <td className="tnum py-1 pr-2 text-right">{money(lineCost(l), 2)}</td>
                      <td className="tnum py-1 pr-2 text-right">{f.pricing_mode === "lines" ? money(linePrice(l), 2) : "—"}</td>
                      <td className="py-1 text-right">
                        <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove line" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>✕</button>
                      </td>
                    </tr>
                  ))}
                </GroupBlock>
              ))}
            </tbody>
          </table>
        </div>
        {lines.length === 0 && (
          <p className="py-3 text-sm" style={{ color: "var(--fg-subtle)" }}>No line items yet.</p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon="list" onClick={() => addLine(lines[lines.length - 1]?.group_name ?? "")} disabled={!codeOpts.length}>Add line item</Button>
            <Button size="sm" icon="folderPlus" onClick={addGroup} disabled={!codeOpts.length}>Add group</Button>
            {f.pricing_mode !== "flat" && (
              <Button size="sm" onClick={() => set("pricing_mode", "flat")}>Add flat fee</Button>
            )}
          </div>
          <div className="flex flex-wrap gap-5 text-sm" aria-live="polite">
            <span>Builder cost <strong className="tnum" data-testid="co-form-cost">{money(totals.cost, 2)}</strong></span>
            <span>Client price <strong className="tnum" data-testid="co-form-price">{money(totals.price, 2)}</strong></span>
            <span>Profit <strong className="tnum" style={{ color: totals.profit < 0 ? "var(--danger)" : "var(--ok)" }}>{money(totals.profit, 2)}</strong></span>
          </div>
        </div>
      </Card>

      <Card title="Client approval">
        {locked && (
          <p className="mb-3 text-sm" style={{ color: "var(--fg-subtle)" }}>A client has already responded, so the approvers are fixed.</p>
        )}
        <div className="space-y-2">
          <div className="text-sm font-medium">Required approvers</div>
          {(buyers.data ?? []).length === 0 && !buyers.loading && (
            <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>This job has no client on its contract yet. Add an approver by name and email below.</p>
          )}
          {(buyers.data ?? []).map((b) => (
            <CheckboxField key={b.buyer_id} label={`${b.name}${b.email ? ` (${b.email})` : " — no email, portal only"}`} checked={approvers.some((a) => a.buyer_id === b.buyer_id)} disabled={locked} onChange={(e) => toggleBuyer(b, e.target.checked)} />
          ))}
          {approvers.filter((a) => !a.buyer_id).map((a, i) => (
            <div key={`x${i}`} className="flex flex-wrap items-center gap-2 text-sm">
              <span>{a.name}{a.email ? ` (${a.email})` : ""}</span>
              {!locked && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setApprovers((as) => as.filter((x) => x !== a))}>Remove</button>
              )}
            </div>
          ))}
          {!locked && (
            <div className="flex flex-wrap items-end gap-2">
              <input className="input" style={{ maxWidth: 200 }} placeholder="Other approver name" aria-label="Other approver name" value={extra.name} onChange={(e) => setExtra((x) => ({ ...x, name: e.target.value }))} />
              <input className="input" style={{ maxWidth: 240 }} placeholder="Email" type="email" aria-label="Other approver email" value={extra.email} onChange={(e) => setExtra((x) => ({ ...x, email: e.target.value }))} />
              <Button size="sm" disabled={!extra.name.trim()} onClick={() => { setApprovers((as) => [...as, { name: extra.name.trim(), email: extra.email.trim() || null }]); setExtra({ name: "", email: "" }); }}>Add approver</Button>
            </div>
          )}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 text-sm font-medium">Display to client</div>
            <div className="flex flex-wrap gap-3">
              {DISPLAY_OPTIONS.map((d) => (
                <CheckboxField key={d.key} label={d.label} checked={display.includes(d.key)}
                  onChange={(e) => set("display_options", e.target.checked ? [...display, d.key] : display.filter((x) => x !== d.key))} />
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1.5 text-sm font-medium">Payment</div>
            <CheckboxField label="Invoice client upon approval (creates a draft client invoice)" checked={f.invoice_on_approval} onChange={(e) => set("invoice_on_approval", e.target.checked)} />
          </div>
        </div>
      </Card>

      <Card title="Scope, terms and notes">
        <div className="grid gap-4">
          <RichTextEditor label="Scope of work" value={f.scope_of_work} onChange={(v) => set("scope_of_work", v)} />
          <Field label="Terms & Conditions" hint="Defaults from the company change order settings.">
            <textarea className="input" rows={3} value={terms} onChange={(e) => set("terms", e.target.value)} maxLength={20000} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Client notes" hint="Shown on the client copy.">
              <textarea className="input" rows={2} value={f.client_notes} onChange={(e) => set("client_notes", e.target.value)} maxLength={2000} />
            </Field>
            <Field label="Subs/vendors notes" hint="Only subs on this CO see these.">
              <textarea className="input" rows={2} value={f.subs_only_notes} onChange={(e) => set("subs_only_notes", e.target.value)} maxLength={2000} />
            </Field>
            <Field label="Internal notes" hint="Your team only.">
              <textarea className="input" rows={2} value={f.internal_notes} onChange={(e) => set("internal_notes", e.target.value)} maxLength={2000} />
            </Field>
          </div>
          <div>
            <div className="mb-1.5 text-sm font-medium">Subs / vendors on this change order</div>
            <div className="flex max-h-40 flex-wrap gap-x-4 gap-y-1 overflow-y-auto">
              {(vendors.data ?? []).map((v) => (
                <CheckboxField key={v.id} label={v.name} checked={subs.includes(v.id)} onChange={(e) => setSubs((s) => (e.target.checked ? [...s, v.id] : s.filter((x) => x !== v.id)))} />
              ))}
              {(vendors.data ?? []).length === 0 && <span className="text-sm" style={{ color: "var(--fg-subtle)" }}>No vendors in the directory.</span>}
            </div>
          </div>
        </div>
      </Card>

      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2">
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        <Button type="submit" variant="primary" loading={busy}>{existing ? "Save" : "Create change order"}</Button>
      </div>
    </form>
  );
}

function GroupBlock({ name, onRename, onAdd, children }: { name: string; onRename: (to: string) => void; onAdd: () => void; children: React.ReactNode }) {
  const [draft, setDraft] = useState(name);
  const [seen, setSeen] = useState(name);
  if (seen !== name) {
    // the group was renamed or re-ordered: follow the new name
    setSeen(name);
    setDraft(name);
  }
  return (
    <>
      {name !== "" && (
        <tr>
          <td colSpan={11} className="pt-3 pb-1">
            <div className="flex items-center gap-2">
              <input className="input font-semibold" aria-label="Group name" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => draft.trim() && draft !== name && onRename(draft.trim())} style={{ maxWidth: 260 }} />
              <button type="button" className="btn btn-ghost btn-sm" onClick={onAdd}>+ Line in group</button>
            </div>
          </td>
        </tr>
      )}
      {children}
    </>
  );
}
