"use client";

/**
 * Estimate workspace (EST-01..04): inline-editable lines (group/subgroup, cost code,
 * cost type, description, internal notes, qty, unit, unit cost, markup, margin,
 * builder cost, client price), add from catalog / cost code, CSV import + export,
 * bulk "Set profit and tax", column preferences, lock, activity log, the Estimate ↔
 * Proposal toggle and "Send to budget" with a confirmation of what changes.
 */

import { useEffect, useMemo, useRef, useState } from "react";

import { Attachments } from "@/components/files/Attachments";
import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { RecordHistory } from "@/components/shared/RecordHistory";
import { Badge, Card, ErrorNote, Field, Loading, Menu, Modal, StatTile } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import type { BudgetPreview, CostType, EstimateDetail, EstLine, EstLineInput } from "@/types/pkg/pkg_finance";

import { CatalogPicker } from "./CatalogPicker";
import { CostCodeSelect, CostTypeSelect, errMsg, NumInput, Sheet, useFinOptions, usd } from "./common";

const ALL_COLS = [
  { key: "cost_code", label: "Cost code" },
  { key: "cost_type", label: "Cost type" },
  { key: "internal_notes", label: "Internal notes" },
  { key: "quantity", label: "Qty" },
  { key: "unit", label: "Unit" },
  { key: "unit_cost", label: "Unit cost" },
  { key: "markup", label: "Markup" },
  { key: "margin", label: "Margin" },
  { key: "builder_cost", label: "Builder cost" },
  { key: "client_price", label: "Client price" },
] as const;
type ColKey = (typeof ALL_COLS)[number]["key"];
const DEFAULT_COLS: ColKey[] = ["cost_code", "cost_type", "quantity", "unit", "unit_cost", "markup", "margin", "builder_cost", "client_price"];

export function EstimateWorkspace({ estimateId, onChanged }: { estimateId: string; onChanged: () => void }) {
  const toast = useToast();
  const { codes } = useFinOptions();
  const est = useAsync(() => fin.estimate(estimateId), [estimateId]);
  const [data, setData] = useState<EstimateDetail | null>(null);
  useEffect(() => { if (est.data) setData(est.data); }, [est.data]);
  const [view, setView] = useState<"estimate" | "proposal">("estimate");
  const [cols, setCols] = useState<ColKey[]>(DEFAULT_COLS);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [codesOpen, setCodesOpen] = useState(false);
  const [profitOpen, setProfitOpen] = useState(false);
  const [budget, setBudget] = useState<BudgetPreview | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [newLine, setNewLine] = useState<EstLineInput>({ description: "", group_name: "General", quantity: 1, unit_cost: 0 });
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fin.getPref<ColKey[]>("estimate.columns").then((p) => { if (Array.isArray(p.value) && p.value.length) setCols(p.value); }).catch(() => {});
  }, []);

  const e = data;
  const editable = !!e && (e.status === "draft" || e.status === "sent") && !e.is_locked;

  async function run(fn: () => Promise<EstimateDetail | unknown>, ok?: string) {
    try {
      const r = await fn();
      if (r && typeof r === "object" && "margin_percent" in (r as EstimateDetail)) setData(r as EstimateDetail);
      else est.reload();
      if (ok) toast.success(ok);
      onChanged();
      return true;
    } catch (err) {
      toast.error("That did not go through", errMsg(err));
      return false;
    }
  }

  const save = (line: EstLine, patch: EstLineInput) => run(() => fin.updateEstLine(line.id, patch));

  async function addLine() {
    if (!newLine.description?.trim()) { toast.error("A description is required."); return; }
    const ok = await run(() => fin.addEstLine(estimateId, { ...newLine, description: newLine.description!.trim() }), "Line added");
    if (ok) setNewLine({ description: "", group_name: newLine.group_name, subgroup_name: newLine.subgroup_name, quantity: 1, unit_cost: 0 });
  }

  async function onImport(file: File) {
    try {
      const r = await fin.importEstimate(estimateId, file);
      setData(r);
      toast.success(`Imported ${r.imported ?? 0} lines`);
      onChanged();
    } catch (err) {
      toast.error("Import failed", errMsg(err));
    }
  }

  async function openBudget() {
    try { setBudget(await fin.budgetPreview(estimateId)); } catch (err) { toast.error("Could not preview", errMsg(err)); }
  }

  async function sendBudget() {
    try {
      const r = await fin.sendToBudget(estimateId);
      toast.success("Sent to the job costing budget", `${r.added} added, ${r.updated} updated`);
      setBudget(null);
      est.reload();
      onChanged();
    } catch (err) { toast.error("Could not send to budget", errMsg(err)); }
  }

  const grouped = useMemo(() => {
    const g = new Map<string, EstLine[]>();
    for (const it of e?.items ?? []) {
      const k = it.group_name + (it.subgroup_name ? ` › ${it.subgroup_name}` : "");
      g.set(k, [...(g.get(k) ?? []), it]);
    }
    return g;
  }, [e]);

  if (est.loading && !e) return <Card><Loading variant="text" /></Card>;
  if (!e) return <Card><ErrorNote message={est.error ?? "Could not load this estimate."} /></Card>;

  const show = (k: ColKey) => cols.includes(k);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">{e.title}</h2>
          <Badge tone={e.status === "accepted" ? "ok" : e.status === "declined" ? "danger" : e.status === "sent" ? "brand" : "neutral"}>{e.status}</Badge>
          {e.is_locked && <Badge tone="warn">Locked</Badge>}
          {e.sent_to_budget_at && <Badge tone="ok">Sent to budget</Badge>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Estimate tools">
          <div className="flex rounded-md" role="tablist" aria-label="View">
            {(["estimate", "proposal"] as const).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} className="btn btn-sm btn-ghost"
                style={view === v ? { background: "var(--brand-soft)", fontWeight: 600 } : {}} onClick={() => setView(v)}>
                {v === "estimate" ? "Estimate" : "Proposal"}
              </button>
            ))}
          </div>
          {editable && (
            <Menu label="Add" items={[
              { label: "Line item", run: () => document.getElementById("est-new-desc")?.focus() },
              { label: "Item from cost code", run: () => setCodesOpen(true) },
              { label: "Item from cost catalog", run: () => setCatalogOpen(true) },
            ]} />
          )}
          {editable && (
            <Menu label="Import" items={[
              { label: "Import lines (CSV)", run: () => fileRef.current?.click() },
              { label: "Download import template", run: () => { fin.importTemplate().catch(() => {}); } },
            ]} />
          )}
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden aria-label="Import CSV file"
            onChange={(ev) => { const f = ev.target.files?.[0]; if (f) onImport(f); ev.target.value = ""; }} />
          <Button size="sm" onClick={() => fin.exportEstimate(estimateId).catch((err) => toast.error("Export failed", errMsg(err)))}>Export</Button>
          {editable && <Button size="sm" onClick={() => setProfitOpen(true)}>Set profit and tax</Button>}
          <Button size="sm" onClick={() => setPrefsOpen(true)}>Preferences</Button>
          <Button size="sm" onClick={() => setHistoryOpen(true)}>Activity log</Button>
          {e.is_locked ? (
            <Button size="sm" onClick={() => run(() => fin.unlockEstimate(estimateId), "Estimate unlocked")}>Unlock estimate</Button>
          ) : (
            <Button size="sm" onClick={() => run(() => fin.lockEstimate(estimateId), "Estimate locked")}>Lock estimate</Button>
          )}
          <Button size="sm" variant="primary" onClick={openBudget}>Send to budget</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <StatTile label="Builder cost" value={usd(e.total_cost)} />
        <StatTile label="Client price" value={usd(e.subtotal)} />
        <StatTile label="Profit" value={usd(e.margin)} tone="ok" hint={`${e.margin_percent}% margin`} />
        <StatTile label="Tax" value={usd(e.tax_amount)} hint={`${e.tax_percent}%`} />
        <StatTile label="Total" value={usd(e.total_price)} />
      </div>

      {view === "proposal" ? (
        <Card title="Proposal (what the client sees)" padded={false}>
          <div className="overflow-auto">
            <table className="data">
              <thead><tr><th>Item</th><th className="num">Qty</th><th>Unit</th><th className="num">Unit price</th><th className="num">Total</th></tr></thead>
              <tbody>
                {[...grouped.entries()].flatMap(([g, items]) => [
                  <tr key={`pg-${g}`} style={{ background: "var(--neutral-soft)" }}>
                    <td colSpan={4} className="text-xs font-semibold uppercase tracking-wide">{g}</td>
                    <td className="num tnum text-xs font-semibold">{usd(items.reduce((s, i) => s + i.client_price, 0))}</td>
                  </tr>,
                  ...items.map((i) => (
                    <tr key={`p-${i.id}`}><td>{i.description}</td><td className="num tnum">{i.quantity}</td><td>{i.unit ?? ""}</td>
                      <td className="num tnum">{usd(i.unit_price)}</td><td className="num tnum">{usd(i.client_price)}</td></tr>
                  )),
                ])}
                <tr><td colSpan={4} className="text-right">Subtotal</td><td className="num tnum">{usd(e.subtotal)}</td></tr>
                <tr><td colSpan={4} className="text-right">Tax ({e.tax_percent}%)</td><td className="num tnum">{usd(e.tax_amount)}</td></tr>
                <tr style={{ fontWeight: 600 }}><td colSpan={4} className="text-right">Total</td><td className="num tnum">{usd(e.total_price)}</td></tr>
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card padded={false}>
          <div className="overflow-auto">
            <table className="data" aria-label="Estimate lines">
              <thead>
                <tr>
                  <th>Description</th>
                  {show("cost_code") && <th>Cost code</th>}
                  {show("cost_type") && <th>Cost type</th>}
                  {show("internal_notes") && <th>Internal notes</th>}
                  {show("quantity") && <th className="num">Qty</th>}
                  {show("unit") && <th>Unit</th>}
                  {show("unit_cost") && <th className="num">Unit cost</th>}
                  {show("markup") && <th className="num">Markup %</th>}
                  {show("margin") && <th className="num">Margin %</th>}
                  {show("builder_cost") && <th className="num">Builder cost</th>}
                  {show("client_price") && <th className="num">Client price</th>}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {e.items.length === 0 && (
                  <tr><td colSpan={12} className="py-8 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>No line items yet. Add one below, from a cost code, or from the catalog.</td></tr>
                )}
                {[...grouped.entries()].flatMap(([g, items]) => [
                  <tr key={`g-${g}`} style={{ background: "var(--neutral-soft)" }}>
                    <td colSpan={12} className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--fg-subtle)" }}>{g}</td>
                  </tr>,
                  ...items.map((it) => (
                    <LineRow key={`${it.id}-${it.markup_percent}-${it.unit_cost}-${it.quantity}`} line={it} editable={editable} show={show} codes={codes} onSave={(p) => save(it, p)}
                      onDelete={() => run(() => fin.deleteEstLine(it.id), "Line removed")} />
                  )),
                ])}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {editable && view === "estimate" && (
        <Card title="Add line item">
          <div className="grid gap-2 sm:grid-cols-6">
            <input id="est-new-desc" className="input sm:col-span-2" placeholder="Description" aria-label="New line description" value={newLine.description ?? ""}
              onChange={(ev) => setNewLine({ ...newLine, description: ev.target.value })} />
            <input className="input" placeholder="Group" aria-label="New line group" value={newLine.group_name ?? ""} onChange={(ev) => setNewLine({ ...newLine, group_name: ev.target.value })} />
            <input className="input" placeholder="Subgroup" aria-label="New line subgroup" value={newLine.subgroup_name ?? ""} onChange={(ev) => setNewLine({ ...newLine, subgroup_name: ev.target.value || null })} />
            <CostCodeSelect codes={codes} value={newLine.cost_code_id} onChange={(id) => setNewLine({ ...newLine, cost_code_id: id })} label="New line cost code" />
            <CostTypeSelect value={newLine.cost_type} onChange={(t) => setNewLine({ ...newLine, cost_type: t })} label="New line cost type" />
            <NumInput label="New line quantity" placeholder="Qty" value={newLine.quantity} onChange={(n) => setNewLine({ ...newLine, quantity: n ?? 0 })} />
            <input className="input" placeholder="Unit" aria-label="New line unit" value={newLine.unit ?? ""} onChange={(ev) => setNewLine({ ...newLine, unit: ev.target.value || null })} />
            <NumInput label="New line unit cost" placeholder="Unit cost" value={newLine.unit_cost} onChange={(n) => setNewLine({ ...newLine, unit_cost: n ?? 0 })} />
            <NumInput label="New line markup" placeholder={`Markup % (${e.default_markup_percent})`} value={newLine.markup_percent} onChange={(n) => setNewLine({ ...newLine, markup_percent: n ?? undefined })} />
            <input className="input sm:col-span-2" placeholder="Internal notes" aria-label="New line internal notes" value={newLine.internal_notes ?? ""} onChange={(ev) => setNewLine({ ...newLine, internal_notes: ev.target.value || null })} />
          </div>
          <div className="mt-3 flex justify-end"><Button variant="primary" size="sm" onClick={addLine}>Add item</Button></div>
        </Card>
      )}

      <Card title="Attachments"><Attachments entityType="estimate" entityId={e.id} jobId={e.job_id} /></Card>

      <CatalogPicker open={catalogOpen} onClose={() => setCatalogOpen(false)} confirmLabel="Add to estimate"
        onPick={async (items, qty) => { await run(() => fin.estFromCatalog(estimateId, items.map((i) => i.id), qty), `${items.length} catalog item(s) added`); }} />

      <CostCodePickerSheet open={codesOpen} onClose={() => setCodesOpen(false)} codes={codes}
        onPick={async (ids) => { await run(() => fin.estFromCostCodes(estimateId, ids), `${ids.length} line(s) added`); }} />

      <ProfitTaxModal open={profitOpen} onClose={() => setProfitOpen(false)} est={e}
        onApply={async (body) => { if (await run(() => fin.setProfitAndTax(estimateId, body), "Profit and tax updated")) setProfitOpen(false); }} />

      <Modal open={prefsOpen} title="Column preferences" onClose={() => setPrefsOpen(false)}>
        <div className="grid grid-cols-2 gap-2">
          {ALL_COLS.map((c) => (
            <label key={c.key} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={cols.includes(c.key)} onChange={() => setCols((cur) => (cur.includes(c.key) ? cur.filter((k) => k !== c.key) : ALL_COLS.map((x) => x.key).filter((k) => k === c.key || cur.includes(k))))} />
              {c.label}
            </label>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setCols(DEFAULT_COLS)}>Reset</Button>
          <Button variant="primary" onClick={async () => { await fin.setPref("estimate.columns", cols).catch(() => {}); setPrefsOpen(false); toast.success("Preferences saved"); }}>Save</Button>
        </div>
      </Modal>

      <Sheet open={!!budget} title="Send estimate to the Job Costing Budget" onClose={() => setBudget(null)} width={720}
        actions={<Button variant="primary" size="sm" disabled={!budget?.can_send} onClick={sendBudget}>Confirm and send</Button>}>
        {budget && (
          <div className="space-y-3">
            <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
              Each cost code&apos;s budget becomes the sum of the estimate&apos;s builder cost for that code ({usd(budget.total)} in total).
              {budget.budget_exists ? " Lines already on the budget are updated; others are left alone." : " A new draft budget is created."}
            </p>
            {budget.reason && <ErrorNote message={budget.reason} />}
            <table className="data" aria-label="Budget changes">
              <thead><tr><th>Cost code</th><th>Change</th><th className="num">Current</th><th className="num">New</th></tr></thead>
              <tbody>
                {budget.changes.map((c) => (
                  <tr key={c.cost_code_id}>
                    <td>{c.cost_code} <span style={{ color: "var(--fg-muted)" }}>{c.cost_code_name}</span></td>
                    <td><Badge tone={c.blocked ? "danger" : c.action === "add" ? "ok" : c.action === "update" ? "warn" : "neutral"}>{c.blocked ? "blocked" : c.action}</Badge></td>
                    <td className="num tnum">{c.current === null ? "—" : usd(c.current)}</td>
                    <td className="num tnum">{usd(c.new)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {budget.skipped.length > 0 && (
              <p className="text-sm" style={{ color: "var(--warn)" }}>
                {budget.skipped.length} line(s) have no cost code and are not sent: {budget.skipped.map((s) => s.description).join(", ")}.
              </p>
            )}
          </div>
        )}
      </Sheet>

      <Sheet open={historyOpen} title="Activity log" onClose={() => setHistoryOpen(false)} width={560}>
        <div className="space-y-2 text-sm">
          {e.locked_at && <p>Locked {new Date(e.locked_at).toLocaleString()}</p>}
          {e.sent_to_budget_at && <p>Sent to budget {new Date(e.sent_to_budget_at).toLocaleString()}</p>}
          {e.issued_on && <p>Proposal issued {e.issued_on}</p>}
        </div>
        <RecordHistory entityType="estimate" entityId={e.id} />
      </Sheet>
    </div>
  );
}

function LineRow({ line, editable, show, codes, onSave, onDelete }: {
  line: EstLine; editable: boolean; show: (k: ColKey) => boolean; codes: ReturnType<typeof useFinOptions>["codes"];
  onSave: (p: EstLineInput) => Promise<unknown>; onDelete: () => void;
}) {
  const [d, setD] = useState(line);
  const commit = (patch: EstLineInput) => onSave(patch);
  const numCell = (key: "quantity" | "unit_cost" | "markup_percent" | "margin_percent" | "client_price", label: string) =>
    editable ? (
      <NumInput label={`${label} for ${line.description}`} className="input w-24 text-right" value={d[key]}
        onChange={(n) => setD({ ...d, [key]: n ?? 0 })} />
    ) : <span>{key.endsWith("percent") ? `${d[key]}%` : key === "quantity" ? d[key] : usd(d[key])}</span>;
  const blurSave = (key: keyof EstLineInput, value: unknown) => () => {
    if ((line as unknown as Record<string, unknown>)[key] !== value) commit({ [key]: value } as EstLineInput);
  };
  return (
    <tr>
      <td style={{ minWidth: 200 }}>
        {editable ? (
          <input className="input" aria-label="Line description" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })}
            onBlur={blurSave("description", d.description.trim() || line.description)} />
        ) : d.description}
      </td>
      {show("cost_code") && (
        <td>{editable ? <CostCodeSelect codes={codes} value={d.cost_code_id} label={`Cost code for ${line.description}`} className="input w-40"
          onChange={(id) => { setD({ ...d, cost_code_id: id }); commit({ cost_code_id: id }); }} /> : d.cost_code ?? "—"}</td>
      )}
      {show("cost_type") && (
        <td>{editable ? <CostTypeSelect value={d.cost_type} label={`Cost type for ${line.description}`} className="input w-32"
          onChange={(t: CostType | null) => { setD({ ...d, cost_type: t }); commit({ cost_type: t }); }} /> : d.cost_type ?? "—"}</td>
      )}
      {show("internal_notes") && (
        <td>{editable ? <input className="input" aria-label={`Internal notes for ${line.description}`} value={d.internal_notes ?? ""}
          onChange={(e) => setD({ ...d, internal_notes: e.target.value })} onBlur={blurSave("internal_notes", d.internal_notes || null)} /> : d.internal_notes ?? ""}</td>
      )}
      {show("quantity") && <td className="num" onBlur={blurSave("quantity", d.quantity)}>{numCell("quantity", "Quantity")}</td>}
      {show("unit") && (
        <td>{editable ? <input className="input w-20" style={{ minWidth: 80, width: 80 }} aria-label={`Unit for ${line.description}`} value={d.unit ?? ""} onChange={(e) => setD({ ...d, unit: e.target.value })}
          onBlur={blurSave("unit", d.unit || null)} /> : d.unit ?? ""}</td>
      )}
      {show("unit_cost") && <td className="num" onBlur={blurSave("unit_cost", d.unit_cost)}>{numCell("unit_cost", "Unit cost")}</td>}
      {show("markup") && <td className="num" onBlur={blurSave("markup_percent", d.markup_percent)}>{numCell("markup_percent", "Markup")}</td>}
      {show("margin") && <td className="num" onBlur={() => { if (d.margin_percent !== line.margin_percent) commit({ margin_percent: d.margin_percent }); }}>{numCell("margin_percent", "Margin")}</td>}
      {show("builder_cost") && <td className="num tnum">{usd(line.builder_cost)}</td>}
      {show("client_price") && <td className="num" onBlur={() => { if (d.client_price !== line.client_price) commit({ client_price: d.client_price }); }}>{numCell("client_price", "Client price")}</td>}
      <td className="num">{editable && <button className="btn btn-sm btn-ghost" aria-label={`Delete ${line.description}`} onClick={onDelete}>×</button>}</td>
    </tr>
  );
}

function CostCodePickerSheet({ open, onClose, codes, onPick }: {
  open: boolean; onClose: () => void; codes: ReturnType<typeof useFinOptions>["codes"]; onPick: (ids: string[]) => Promise<void>;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const shown = codes.filter((c) => !q || `${c.code} ${c.name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Sheet open={open} title="Add items from cost codes" onClose={onClose} width={560}
      actions={<Button variant="primary" size="sm" disabled={!picked.length} onClick={async () => { await onPick(picked); setPicked([]); onClose(); }}>Add {picked.length || ""}</Button>}>
      <input className="input mb-3" placeholder="Search cost codes…" aria-label="Search cost codes" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="space-y-1">
        {shown.map((c) => (
          <label key={c.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={picked.includes(c.id)} onChange={() => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))} />
            <span className="font-medium">{c.code}</span> {c.name}
          </label>
        ))}
      </div>
    </Sheet>
  );
}

function ProfitTaxModal({ open, onClose, est, onApply }: {
  open: boolean; onClose: () => void; est: EstimateDetail;
  onApply: (b: { markup_percent?: number; margin_percent?: number; tax_percent?: number }) => Promise<void>;
}) {
  const [mode, setMode] = useState<"markup" | "margin">("markup");
  const [val, setVal] = useState<number | null>(null);
  const [tax, setTax] = useState<number | null>(est.tax_percent);
  return (
    <Modal open={open} title="Set profit and tax" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>Applies to every line on the estimate.</p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Profit as">
            <select className="input" value={mode} onChange={(e) => setMode(e.target.value as "markup" | "margin")}>
              <option value="markup">Markup %</option><option value="margin">Margin %</option>
            </select>
          </Field>
          <Field label={mode === "markup" ? "Markup %" : "Margin %"}><NumInput label="Profit percent" value={val} onChange={setVal} /></Field>
        </div>
        <Field label="Sales tax %"><NumInput label="Sales tax percent" value={tax} onChange={setTax} /></Field>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={() => onApply({
          ...(val !== null ? (mode === "markup" ? { markup_percent: val } : { margin_percent: val }) : {}),
          ...(tax !== null ? { tax_percent: tax } : {}),
        })}>Apply</Button>
      </div>
    </Modal>
  );
}

export default EstimateWorkspace;
