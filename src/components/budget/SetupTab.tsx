"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, Field } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { budget } from "@/lib/pkg/pkg_budget";
import type { ImportResult } from "@/types/pkg/pkg_budget";

import { Grid, usd } from "./common";

/** Import the budget workbook, settings (contingency %), and lot adds / model-only costs. */
export function SetupTab({ cid, onChange }: { cid: string; onChange: () => void }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const settings = useAsync(() => budget.settings(cid), [cid]);
  const adds = useAsync(() => budget.lotAdds(cid), [cid]);
  const mix = useAsync(() => budget.lotMix(cid), [cid]);
  const [cont, setCont] = useState<string | null>(null);
  const [add, setAdd] = useState({ lot_id: "", code: "M1", label: "", amount: "" });

  const onImport = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const r = await budget.importWorkbook(cid, f);
      setResult(r);
      toast.success("Budget workbook imported");
      onChange(); settings.reload(); adds.reload(); mix.reload();
    } catch (e) {
      toast.error("Import failed", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  const saveCont = async () => {
    await budget.saveSettings(cid, { contingency_pct: Number(cont ?? 0) });
    toast.success("Contingency saved");
    setCont(null); settings.reload(); onChange();
  };
  const addLotAdd = async () => {
    await budget.createLotAdd(cid, { lot_id: add.lot_id, code: add.code, label: add.label, amount: Number(add.amount) });
    setAdd({ ...add, label: "", amount: "" });
    adds.reload(); onChange();
  };
  const s = settings.data;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Import budget workbook (.xlsx)">
        <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
          Reads the Lot Mix, Bid Data, Bid Selection, Summary, Models, Fees and project-budget sheets. Fee rules and budget
          links are derived from the workbook formulas. Replaces this community&apos;s budget; lots are created or updated.
        </p>
        <input ref={fileRef} type="file" accept=".xlsx,.xlsm" hidden data-testid="budget-file" onChange={(e) => onImport(e.target.files?.[0])} />
        <Button variant="primary" icon="upload" loading={busy} onClick={() => fileRef.current?.click()}>Choose workbook…</Button>
        {result && (
          <div className="mt-4 space-y-2 text-sm" data-testid="import-result">
            <p>{result.lots_created + result.lots_updated} lots · {result.scopes} scopes · {result.quotes} bids ({result.prices} prices) ·
              {" "}{result.fee_items} fees · {result.budget_lines} budget lines · {result.cost_codes_created} new cost codes</p>
            <table className="data bgt-compact"><thead><tr><th>Check</th><th className="num">BuilderIQ</th><th className="num">Workbook</th><th /></tr></thead>
              <tbody>{Object.entries(result.check).map(([k, v]) => (
                <tr key={k}><td>{k.replace("_", " ")}</td><td className="num">{usd(v.computed, 2)}</td><td className="num">{v.workbook == null ? "—" : usd(v.workbook, 2)}</td>
                  <td><Badge tone={v.match ? "ok" : "danger"}>{v.match ? "match" : "differs"}</Badge></td></tr>
              ))}</tbody></table>
            {result.warnings.length > 0 && <ul className="list-disc pl-5 text-xs">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
          </div>
        )}
      </Card>
      <Card title="Budget settings">
        {s && (
          <div className="space-y-3">
            <p className="text-sm">{s.project_name ?? "—"} {s.budget_date ? `· budget date ${s.budget_date}` : ""}</p>
            <div className="flex items-end gap-2">
              <Field label="Construction contingency %" hint="Applied to direct hard cost (Summary contingency row)">
                <input className="input" type="number" min={0} max={100} step="0.1" aria-label="Contingency percent"
                  value={cont ?? String(s.contingency_pct)} onChange={(e) => setCont(e.target.value)} />
              </Field>
              <Button variant="primary" disabled={cont === null} onClick={saveCont}>Save</Button>
            </div>
            <p className="text-sm">CFD switch (TIF &amp; park funded by CFD): <strong>{Number(s.cfd_switch) ? "Yes" : "No"}</strong> — change on the Fees tab.</p>
          </div>
        )}
      </Card>
      <Card title="Lot adds & model-only costs" padded={false}>
        <div className="flex flex-wrap items-end gap-2 p-4">
          <select className="input" style={{ width: 140 }} value={add.lot_id} onChange={(e) => setAdd({ ...add, lot_id: e.target.value })} aria-label="Add lot">
            <option value="">Lot…</option>
            {mix.data?.lots.map((l) => <option key={l.id} value={l.id}>{l.lot_number}{l.is_model ? " (model)" : ""}</option>)}
          </select>
          <input className="input" style={{ width: 70 }} value={add.code} onChange={(e) => setAdd({ ...add, code: e.target.value })} aria-label="Add code" />
          <input className="input" style={{ width: 220 }} placeholder="Label" value={add.label} onChange={(e) => setAdd({ ...add, label: e.target.value })} aria-label="Add label" />
          <input className="input" style={{ width: 120 }} type="number" placeholder="Amount" value={add.amount} onChange={(e) => setAdd({ ...add, amount: e.target.value })} aria-label="Add amount" />
          <Button variant="primary" disabled={!add.lot_id || !add.label || add.amount === ""} onClick={addLotAdd}>Add</Button>
        </div>
        <Grid>
          <thead><tr><th>Lot</th><th>Code</th><th>Label</th><th className="num">Amount</th><th /></tr></thead>
          <tbody>{(adds.data ?? []).map((a) => (
            <tr key={a.id}><td>{a.lot_number}</td><td>{a.code}</td><td>{a.label}</td><td className="num">{usd(a.amount)}</td>
              <td><Button size="sm" variant="danger" onClick={async () => { await budget.deleteLotAdd(a.id); adds.reload(); onChange(); }}>Delete</Button></td></tr>
          ))}</tbody>
        </Grid>
      </Card>
    </div>
  );
}
