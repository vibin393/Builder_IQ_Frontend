"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, DataTable, ErrorNote, Field, Loading, Modal } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { planbudget } from "@/lib/pkg/pkg_planbudget";
import type { BudgetLineInput, Mode, PbLookups, UwcResult } from "@/types/pkg/pkg_planbudget";

import { BudgetEditor } from "./BudgetEditor";
import { PlanPickDialog, copySummary, errMsg, usd, varColor } from "./common";

/** Plan page tab "Proforma budget" (Buildtopia #11): plan x elevation x activity x option, current vs revised. */
export function ProformaTab({ planId }: { planId: string }) {
  const toast = useToast();
  const [elev, setElev] = useState<string>("");
  const lk = useAsync(() => planbudget.lookups(), []);
  const acts = useAsync(() => planbudget.activities(), []);
  const b = useAsync(() => planbudget.budget(planId, elev || null), [planId, elev]);
  const [pending, setPending] = useState<{ lines: BudgetLineInput[]; del: string[] } | null>(null);
  const [dialog, setDialog] = useState<"" | "template" | "contracts" | "copy">("");

  if (b.error) return <ErrorNote message={b.error} />;
  if (!b.data || !lk.data || !acts.data) return <Loading />;
  const L = lk.data;
  const data = b.data;

  async function doSave(lines: BudgetLineInput[], del: string[], apply: string[] = []) {
    try {
      const r = await planbudget.saveBudget(planId, { elevation_id: elev || null, lines, delete_ids: del, apply_plan_ids: apply });
      toast.success("Proforma saved", apply.length ? copySummary(r.applied as never) : `${lines.length} line(s) saved`);
      b.reload();
    } catch (e) {
      toast.error("Not saved", errMsg(e));
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="text-sm min-w-0">Elevation<br />
          <select className="input" style={{ width: 230 }} value={elev} onChange={(e) => setElev(e.target.value)} aria-label="Elevation" data-testid="pf-elev">
            <option value="">All elevations (plan-wide)</option>
            {data.elevations.map((e) => <option key={e.id} value={e.id}>Elevation {e.code}{e.lines ? ` · ${e.lines} own lines` : ""}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setDialog("template")} data-testid="pf-copy-template">Copy template budgets…</Button>
          <Button size="sm" onClick={() => setDialog("contracts")} data-testid="pf-uwc">Update with contracts…</Button>
          <Button size="sm" onClick={() => setDialog("copy")}>Apply to other plans…</Button>
          <Button size="sm" onClick={async () => {
            try { const r = await planbudget.budgetFromActivities(planId, elev || null); toast.success(`${r.created} line(s) added from the plan activity list`); b.reload(); }
            catch (e) { toast.error("Not added", errMsg(e)); }
          }}>Lines from activity list</Button>
          <Link className="btn btn-ghost btn-sm" href={`/plan-budgets/compare?plan_id=${planId}`}>Compare budgets</Link>
          <Button size="sm" variant="subtle" onClick={() => planbudget.exportBudget(planId, "xlsx", elev || null)}>Export xlsx</Button>
          <Button size="sm" variant="subtle" onClick={() => planbudget.exportBudget(planId, "csv", elev || null)}>CSV</Button>
        </div>
      </div>
      {elev && (
        <p className="mb-3 text-xs" style={{ color: "var(--fg-muted)" }}>
          Lines marked “plan-wide” apply to every elevation; editing one here saves an elevation-specific override.
        </p>
      )}
      <BudgetEditor testid="pf" lines={data.lines} rollup={data.rollup} lookups={L} activities={acts.data} perSf={data.per_sf}
        onSave={async (lines, del, apply) => {
          if (apply) setPending({ lines, del });
          else await doSave(lines, del);
        }} />
      <div className="mt-5">
        <Card title="Roll-up by trade">
          <div className="overflow-x-auto">
            <DataTable maxHeight={360} columns={[{ key: "t", label: "Trade" }, { key: "n", label: "Lines", align: "right" },
              { key: "c", label: "Current", align: "right" }, { key: "r", label: "Revised", align: "right" }, { key: "v", label: "Variance", align: "right" }]}>
              {data.rollup.by_trade.map((t) => (
                <tr key={t.trade_scope_id ?? "none"} data-testid="pf-trade-row">
                  <td>{t.trade_code} {t.trade_name}</td><td className="num">{t.count}</td>
                  <td className="num tnum">{usd(t.current)}</td><td className="num tnum">{usd(t.revised)}</td>
                  <td className="num tnum" style={{ color: varColor(t.variance) }}>{usd(t.variance)}</td>
                </tr>
              ))}
            </DataTable>
          </div>
        </Card>
      </div>

      {pending && (
        <PlanPickDialog title="Save & update additional plans" plans={L.plans} exclude={[planId]} confirmLabel="Save and update"
          note="The changed lines are saved here and written to the chosen plans (same elevation code; matching lines updated)."
          onClose={() => setPending(null)}
          onConfirm={async (ids) => { await doSave(pending.lines, pending.del, ids); setPending(null); }} />
      )}
      {dialog === "copy" && (
        <PlanPickDialog title="Apply this budget to other plans" plans={L.plans} exclude={[planId]} withMode
          note={elev ? "Copies this elevation's own lines to the same elevation code on each plan." : "Copies the plan-wide lines (options included)."}
          onClose={() => setDialog("")}
          onConfirm={async (ids, mode) => {
            try { const r = await planbudget.copyBudget(planId, { target_plan_ids: ids, elevation_id: elev || null, mode }); toast.success("Applied", copySummary(r)); setDialog(""); }
            catch (e) { toast.error("Not applied", errMsg(e)); }
          }} />
      )}
      {dialog === "template" && (
        <CopyTemplateDialog planId={planId} elevationCode={data.elevations.find((e) => e.id === elev)?.code ?? null}
          onClose={() => setDialog("")} onDone={() => { setDialog(""); b.reload(); }} />
      )}
      {dialog === "contracts" && (
        <UpdateContractsDialog planId={planId} elevationId={elev || null} lookups={L}
          onClose={() => setDialog("")} onDone={() => { setDialog(""); b.reload(); }} />
      )}
    </div>
  );
}

function CopyTemplateDialog({ planId, elevationCode, onClose, onDone }: { planId: string; elevationCode: string | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const tpl = useAsync(() => planbudget.templates(), []);
  const [tid, setTid] = useState("");
  const [mode, setMode] = useState<Mode>("merge");
  return (
    <Modal open title="Copy template budgets" onClose={onClose}>
      <div className="space-y-3">
        <Field label="Template">
          <select className="input" value={tid} onChange={(e) => setTid(e.target.value)} aria-label="Template" data-testid="pf-template-select">
            <option value="">— choose —</option>
            {(tpl.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.lines} lines · {usd(t.revised)})</option>)}
          </select>
        </Field>
        <Field label="How">
          <select className="input" value={mode} onChange={(e) => setMode(e.target.value as Mode)} aria-label="Mode">
            <option value="merge">Merge — add activities this plan lacks</option>
            <option value="update">Update — also overwrite matching lines</option>
            <option value="overwrite">Overwrite — replace this plan&apos;s lines</option>
          </select>
        </Field>
        <p className="text-xs" style={{ color: "var(--fg-muted)" }}>Into {elevationCode ? `elevation ${elevationCode}` : "the plan-wide budget"}.</p>
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button variant="primary" disabled={!tid} data-testid="pf-template-confirm" onClick={async () => {
            try { const r = await planbudget.copyTemplate(tid, { plan_ids: [planId], elevation_code: elevationCode, mode }); toast.success("Template copied", copySummary(r)); onDone(); }
            catch (e) { toast.error("Not copied", errMsg(e)); }
          }}>Copy</Button>
        </div>
      </div>
    </Modal>
  );
}

function UpdateContractsDialog({ planId, elevationId, lookups, onClose, onDone }: {
  planId: string; elevationId: string | null; lookups: PbLookups; onClose: () => void; onDone: () => void;
}) {
  const toast = useToast();
  const [cid, setCid] = useState(lookups.communities[0]?.id ?? "");
  const [prev, setPrev] = useState<UwcResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function preview(c: string) {
    setErr(null); setPrev(null);
    try { setPrev(await planbudget.updateWithContracts(planId, { community_id: c, elevation_id: elevationId, commit: false })); }
    catch (e) { setErr(errMsg(e)); }
  }
  const changed = (prev?.changes ?? []).filter((c) => Math.abs(c.delta) >= 0.005);
  return (
    <Modal open title="Update with contracts" onClose={onClose}>
      <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
        Pulls the active (accepted, in-date) trade contract prices of a community into the revised proforma. A trade-level price is
        split over the trade&apos;s activities by their current amounts (else package draw %).
      </p>
      <div className="mb-3 flex items-end gap-2">
        <label className="min-w-0 flex-1 text-sm">Community<br />
          <select className="input" value={cid} onChange={(e) => setCid(e.target.value)} aria-label="Community" data-testid="uwc-community">
            {lookups.communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        <Button size="sm" disabled={!cid} onClick={() => preview(cid)} data-testid="uwc-preview">Preview</Button>
      </div>
      {err && <ErrorNote message={err} />}
      {prev && (
        <div data-testid="uwc-result">
          <p className="mb-2 text-sm">
            {prev.changes.length} line(s) priced by contracts, <strong>{changed.length}</strong> change; revised {usd(prev.total_before)} → {usd(prev.total_after)}
            {" "}(<span style={{ color: varColor(prev.delta) }}>{usd(prev.delta)}</span>). {prev.unpriced.length} line(s) not under contract stay as they are.
          </p>
          {changed.length > 0 && (
            <div className="mb-3 max-h-56 overflow-auto">
              <table className="data text-xs"><thead><tr><th>Activity</th><th>Contract</th><th className="num">Revised</th><th className="num">New</th></tr></thead>
                <tbody>{changed.map((c) => (
                  <tr key={c.line_id}><td>{c.activity_code}</td><td>{c.contract_number} ({c.basis})</td>
                    <td className="num">{usd(c.old_revised, 2)}</td><td className="num">{usd(c.new_revised, 2)}</td></tr>))}</tbody></table>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <Button variant="primary" disabled={!prev.changes.length} data-testid="uwc-apply" onClick={async () => {
              try { const r = await planbudget.updateWithContracts(planId, { community_id: cid, elevation_id: elevationId, commit: true });
                toast.success("Revised proforma updated", `${r.changed} line(s) changed`); onDone(); }
              catch (e) { toast.error("Not updated", errMsg(e)); }
            }}>Update {prev.changes.length} line(s)</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
