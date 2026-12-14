"use client";

import { Fragment, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, EmptyState, Field, Modal, StatTile } from "@/components/ui";
import { budget } from "@/lib/pkg/pkg_budget";
import type { CreditMode, FeeItem, FeeRule, FeeRuleKind, Fees } from "@/types/pkg/pkg_budget";

import { Grid, INPUT_BG, LINKED_FG, SUBTOTAL_ROW, usd } from "./common";

const RULE_LABEL: Record<FeeRuleKind, string> = {
  per_unit: "Flat per unit", per_sqft: "$ per sq ft", base_plus_sqft: "Base + $/sq ft",
  per_unique_plan_per_phase: "Per unique plan per phase (spread over the phase's lots)", sqft_bracket: "Bracketed by sq ft",
};
const CREDIT_LABEL: Record<CreditMode, string> = {
  none: "No credit", full: "100% reimbursed (CFD)", switch: "Credited when CFD switch = 1",
  refund_cap: "Refundable, capped per phase", percent: "Percentage credited",
};

export function describeRule(r?: FeeRule) {
  if (!r) return "—";
  const n = (v?: string | number) => Number(v ?? 0).toLocaleString("en-US", { maximumFractionDigits: 3 });
  switch (r.rule) {
    case "per_unit": return `$${n(r.amount)} / unit`;
    case "per_sqft": return `$${n(r.rate)} / sq ft`;
    case "base_plus_sqft": return `$${n(r.base)} + $${n(r.rate)} / sq ft`;
    case "per_unique_plan_per_phase": return `$${n(r.amount)} × unique plans ÷ lots in phase`;
    case "sqft_bracket": return (r.brackets ?? []).map((b) => `≤${n(b.max_sqft)}: $${n(b.amount)}`).join(", ") + `, else $${n(r.else_amount)}`;
  }
}

/** The workbook's Fees sheet: rates, per-lot fee table by release, and gross / credit / net summary. */
export function FeesTab({ cid, fees, onChange }: { cid: string; fees: Fees; onChange: () => void }) {
  const toast = useToast();
  const [edit, setEdit] = useState<FeeItem | "new" | null>(null);
  const items = fees.fee_items;
  const toggleSwitch = async () => {
    await budget.saveSettings(cid, { cfd_switch: fees.cfd_switch ? 0 : 1 });
    toast.success(`CFD switch set to ${fees.cfd_switch ? 0 : 1}`);
    onChange();
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Gross fees" value={usd(fees.totals.gross)} />
        <StatTile label="CFD / refund credit" value={usd(fees.totals.credit)} tone="ok" />
        <StatTile label="Net cost" value={usd(fees.totals.net)} />
        <StatTile label="Average gross per lot" value={usd(fees.totals.avg_per_lot)} />
      </div>
      <Card title="Fee summary" padded={false} action={
        <div className="flex gap-2">
          <Button size="sm" onClick={toggleSwitch}>TIF &amp; park funded by CFD? {fees.cfd_switch ? "Yes (1)" : "No (0)"}</Button>
          <Button size="sm" variant="primary" onClick={() => setEdit("new")}>Add fee</Button>
        </div>}>
        <Grid>
          <thead><tr><th>Category</th><th>Rule (model / production)</th><th>Credit</th><th className="num">Gross</th><th className="num">Credit</th><th className="num">Net</th><th>Treatment</th><th /></tr></thead>
          <tbody data-testid="fee-summary">
            {fees.summary.map((s) => {
              const it = items.find((i) => i.id === s.fee_id);
              return (
                <tr key={s.fee_id}>
                  <td className="font-medium">{s.category}</td>
                  <td className="text-xs" style={{ whiteSpace: "normal", maxWidth: 300 }}>
                    {it?.params.model && <div>Model: {describeRule(it.params.model)}</div>}
                    <div>{it?.params.model ? "Production: " : ""}{describeRule(it?.params.production ?? it?.params.all)}</div>
                  </td>
                  <td className="text-xs">{CREDIT_LABEL[s.credit_mode]}{it?.cap_per_phase ? ` ($${it.cap_per_phase.toLocaleString()})` : ""}</td>
                  <td className="num" style={LINKED_FG}>{usd(s.gross, 2)}</td><td className="num" style={LINKED_FG}>{usd(s.credit, 2)}</td>
                  <td className="num font-semibold">{usd(s.net, 2)}</td>
                  <td className="text-xs" style={{ whiteSpace: "normal", maxWidth: 280, color: "var(--fg-muted)" }}>{s.treatment}</td>
                  <td>{it && <Button size="sm" onClick={() => setEdit(it)}>Edit</Button>}</td>
                </tr>
              );
            })}
            <tr style={SUBTOTAL_ROW}><td>TOTAL</td><td /><td /><td className="num">{usd(fees.totals.gross, 2)}</td><td className="num">{usd(fees.totals.credit, 2)}</td><td className="num">{usd(fees.totals.net, 2)}</td><td colSpan={2} /></tr>
          </tbody>
        </Grid>
      </Card>
      <Card title="Mix by lot — fees per lot" padded={false}>
        <Grid maxHeight={560}>
          <thead><tr><th>Release</th><th>Lot #</th><th>Plan</th><th>Elev</th><th className="num">Living SF</th>
            {fees.items.map((i) => <th key={i.id} className="num" style={{ whiteSpace: "normal", minWidth: 90 }}>{i.name}</th>)}<th className="num">Total / lot</th></tr></thead>
          <tbody>
            {fees.releases.map((r) => (
              <Fragment key={r.key}>
                {fees.lots.filter((l) => l.release_key === r.key).map((l) => (
                  <tr key={l.lot_id}><td>{l.release}</td><td>{l.lot_number}</td><td>{l.plan_code}</td><td>{l.elev_code}</td><td className="num">{l.sqft.toLocaleString()}</td>
                    {fees.items.map((i) => <td key={i.id} className="num" style={LINKED_FG}>{usd(l.fees[i.id], 2)}</td>)}
                    <td className="num font-semibold">{usd(l.total, 2)}</td></tr>
                ))}
                <tr style={SUBTOTAL_ROW}><td colSpan={4}>{r.name} subtotal ({r.lots} lots, {r.unique_plans} unique plans)</td><td className="num">{r.sqft.toLocaleString()}</td>
                  {fees.items.map((i) => <td key={i.id} className="num">{usd(r.fees[i.id], 2)}</td>)}<td className="num">{usd(r.total, 2)}</td></tr>
              </Fragment>
            ))}
          </tbody>
        </Grid>
      </Card>
      {fees.fee_inputs.length > 0 && (
        <Card title="Fee rates & inputs (as imported, with source / basis)" padded={false}>
          <Grid maxHeight={420}>
            <thead><tr><th>Fee / rate</th><th className="num">Value</th><th>Source / basis</th></tr></thead>
            <tbody>{fees.fee_inputs.map((f) => (
              <tr key={f.row}><td style={{ whiteSpace: "normal", maxWidth: 380 }}>{f.label}</td><td className="num" style={INPUT_BG}>{Number(f.value).toLocaleString()}</td>
                <td className="text-xs" style={{ whiteSpace: "normal", color: "var(--fg-muted)" }}>{f.source}</td></tr>
            ))}</tbody>
          </Grid>
        </Card>
      )}
      {!items.length && <EmptyState title="No fees yet" hint="Import the budget workbook or add a fee." />}
      {edit && <FeeModal cid={cid} item={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); onChange(); }} />}
    </div>
  );
}

function RuleEditor({ label, rule, onChange }: { label: string; rule: FeeRule | null; onChange: (r: FeeRule | null) => void }) {
  const r = rule ?? { rule: "per_unit" as FeeRuleKind, amount: 0 };
  const set = (p: Partial<FeeRule>) => onChange({ ...r, ...p });
  return (
    <fieldset className="space-y-2 rounded p-2" style={{ border: "1px solid var(--border)" }}>
      <legend className="px-1 text-xs font-semibold">{label}</legend>
      <select className="input" value={r.rule} aria-label={`${label} rule`} onChange={(e) => set({ rule: e.target.value as FeeRuleKind })}>
        {Object.entries(RULE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      {(r.rule === "per_unit" || r.rule === "per_unique_plan_per_phase") &&
        <input className="input" type="number" placeholder="Amount" aria-label={`${label} amount`} value={r.amount ?? ""} onChange={(e) => set({ amount: e.target.value })} />}
      {(r.rule === "per_sqft" || r.rule === "base_plus_sqft") && (
        <div className="flex gap-2">
          {r.rule === "base_plus_sqft" && <input className="input" type="number" placeholder="Base" value={r.base ?? ""} onChange={(e) => set({ base: e.target.value })} />}
          <input className="input" type="number" step="0.001" placeholder="$/sq ft" value={r.rate ?? ""} onChange={(e) => set({ rate: e.target.value })} />
        </div>
      )}
      {r.rule === "sqft_bracket" && (
        <div className="space-y-1">
          {(r.brackets ?? []).map((b, i) => (
            <div key={i} className="flex gap-2">
              <input className="input" type="number" placeholder="≤ sq ft" value={b.max_sqft} onChange={(e) => set({ brackets: (r.brackets ?? []).map((x, j) => j === i ? { ...x, max_sqft: e.target.value } : x) })} />
              <input className="input" type="number" placeholder="Amount" value={b.amount} onChange={(e) => set({ brackets: (r.brackets ?? []).map((x, j) => j === i ? { ...x, amount: e.target.value } : x) })} />
            </div>
          ))}
          <Button size="sm" onClick={() => set({ brackets: [...(r.brackets ?? []), { max_sqft: "", amount: "" }] })}>Add bracket</Button>
          <input className="input" type="number" placeholder="Else amount" value={r.else_amount ?? ""} onChange={(e) => set({ else_amount: e.target.value })} />
        </div>
      )}
    </fieldset>
  );
}

function FeeModal({ cid, item, onClose, onSaved }: { cid: string; item: FeeItem | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState(item?.category ?? "");
  const [model, setModel] = useState<FeeRule | null>(item?.params.model ?? null);
  const [prod, setProd] = useState<FeeRule | null>(item?.params.production ?? item?.params.all ?? { rule: "per_unit", amount: 0 });
  const [credit, setCredit] = useState<CreditMode>(item?.credit_mode ?? "none");
  const [cap, setCap] = useState(item?.cap_per_phase != null ? String(item.cap_per_phase) : "");
  const [cpct, setCpct] = useState(item?.credit_pct != null ? String(item.credit_pct) : "");
  const save = async () => {
    const body = {
      name, category: category || name, model, production: prod!, credit_mode: credit,
      cap_per_phase: cap === "" ? null : Number(cap), credit_pct: cpct === "" ? null : Number(cpct),
    };
    try {
      if (item) await budget.updateFee(item.id, body); else await budget.createFee(cid, body);
      toast.success("Fee saved");
      onSaved();
    } catch (e) {
      toast.error("Could not save fee", e instanceof Error ? e.message : undefined);
    }
  };
  const remove = async () => { if (item) { await budget.deleteFee(item.id); onSaved(); } };
  return (
    <Modal open title={item ? `Edit fee — ${item.name}` : "New fee"} onClose={onClose}>
      <div className="max-h-[70vh] space-y-3 overflow-auto">
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Fee name" /></Field>
        <Field label="Summary category"><input className="input" value={category} onChange={(e) => setCategory(e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!model} onChange={(e) => setModel(e.target.checked ? { rule: "per_unit", amount: 0 } : null)} /> Different rule for model homes</label>
        {model && <RuleEditor label="Model homes" rule={model} onChange={setModel} />}
        <RuleEditor label={model ? "Production homes" : "All homes"} rule={prod} onChange={setProd} />
        <Field label="Credit / reimbursement">
          <select className="input" value={credit} onChange={(e) => setCredit(e.target.value as CreditMode)}>
            {Object.entries(CREDIT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        {credit === "refund_cap" && <Field label="Cap per phase"><input className="input" type="number" value={cap} onChange={(e) => setCap(e.target.value)} /></Field>}
        {credit === "percent" && <Field label="Credit %"><input className="input" type="number" value={cpct} onChange={(e) => setCpct(e.target.value)} /></Field>}
        {item?.source_note && <p className="text-xs" style={{ color: "var(--fg-muted)" }}>{item.source_note}</p>}
        <div className="flex justify-between gap-2">
          {item ? <Button variant="danger" onClick={remove}>Delete</Button> : <span />}
          <div className="flex gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!name.trim()} onClick={save}>Save fee</Button></div>
        </div>
      </div>
    </Modal>
  );
}
