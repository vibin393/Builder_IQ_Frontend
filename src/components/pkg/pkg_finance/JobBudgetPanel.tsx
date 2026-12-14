"use client";

/**
 * The Job Costing Budget (EST-02, TC-05): Original / Revised / Committed / Actual /
 * Projected per cost code, with "Time Clock labor" and vendor credits folded into
 * actual, manual line add/edit/remove while the budget is a draft, and the
 * "send your estimate to the budget" empty state.
 */

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, ErrorNote, Loading, StatTile } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import type { BudgetViewLine } from "@/types/pkg/pkg_finance";

import { CostCodeSelect, errMsg, NumInput, useFinOptions, usd } from "./common";

export function JobBudgetPanel({ jobId, hasPlan, mode = "budget", onChange }: {
  jobId: string; hasPlan: boolean; mode?: "budget" | "cost"; onChange?: () => void;
}) {
  const view = useAsync(() => fin.budgetView(jobId), [jobId]);
  const { codes } = useFinOptions();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [adding, setAdding] = useState({ cost_code_id: "", amount: null as number | null, description: "" });
  const [edit, setEdit] = useState<{ id: string; amount: number | null; description: string } | null>(null);

  const v = view.data;
  const reload = () => { view.reload(); onChange?.(); };

  async function addLine() {
    if (!adding.cost_code_id || adding.amount === null || adding.amount < 0) { toast.error("Pick a cost code and an amount."); return; }
    try {
      await fin.addBudgetLine(jobId, { cost_code_id: adding.cost_code_id, amount: adding.amount, description: adding.description || undefined });
      toast.success("Budget line added");
      setAdding({ cost_code_id: "", amount: null, description: "" });
      reload();
    } catch (e) { toast.error("Could not add the line", errMsg(e)); }
  }

  async function saveEdit() {
    if (!edit) return;
    try {
      await fin.editBudgetLine(jobId, edit.id, { amount: edit.amount ?? undefined, description: edit.description || null });
      setEdit(null);
      toast.success("Budget line updated");
      reload();
    } catch (e) { toast.error("Could not update", errMsg(e)); }
  }

  function remove(l: BudgetViewLine) {
    confirm({
      title: `Remove ${l.cost_code ?? "line"}?`, body: "The line comes off the draft budget.", confirmLabel: "Remove", tone: "danger",
      onConfirm: async () => {
        try { await fin.removeBudgetLine(jobId, l.line_id!); toast.success("Removed"); reload(); }
        catch (e) { toast.error("Could not remove", errMsg(e)); }
      },
    });
  }

  async function generate() {
    try { await api.generateBudget(jobId); toast.success("Budget generated from the plan's standard costs"); reload(); }
    catch (e) { toast.error("Could not generate the budget", errMsg(e)); }
  }

  if (view.loading) return <Loading />;
  if (!v) return mode === "cost" ? null : <ErrorNote message={view.error ?? "Could not load the budget"} />;

  const t = v.totals;
  const draft = v.status === "draft";
  const lines = v.lines;

  return (
    <div className="space-y-4">
      {!v.has_budget && mode === "budget" && (
        <Card>
          <EmptyState
            title="Your estimate is still in progress"
            hint="Send your estimate to the Job Costing Budget to begin tracking your job costs — or add budget lines by hand below."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link className="btn btn-primary" href={`/estimates?job=${jobId}`}>Go to the estimate</Link>
                {hasPlan && <Button onClick={generate}>Generate from plan</Button>}
              </div>
            }
          />
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Original" value={usd(t.original)} />
        <StatTile label="Revised" value={usd(t.revised)} />
        <StatTile label="Committed" value={usd(t.committed)} hint="Issued POs" />
        <StatTile label="Actual" value={usd(t.actual)} hint={v.include_time_clock ? "Bills + time clock − credits" : "Bills − vendor credits"} />
        <StatTile label="Projected" value={usd(t.projected)} />
        <StatTile label="Variance" value={usd(t.variance)} tone={t.variance < 0 ? "danger" : "ok"} />
      </div>
      {v.include_time_clock && (
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          Time Clock labor is included in actual cost for this job: <strong>{usd(t.time_clock)}</strong>.
        </p>
      )}

      <Card title={mode === "cost" ? "Budget vs actual" : "Job costing budget"} padded={false}
        action={v.status ? <Badge tone={draft ? "neutral" : "brand"}>{v.status}</Badge> : undefined}>
        <div className="overflow-auto">
          <table className="data">
            <thead>
              <tr>
                <th>Cost code</th><th className="num">Original</th><th className="num">Revised</th><th className="num">Committed</th>
                <th className="num">Actual</th>{v.include_time_clock && <th className="num">Time Clock labor</th>}
                <th className="num">Projected</th><th className="num">Variance</th>{mode === "budget" && <th></th>}
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 && (
                <tr><td colSpan={9} className="py-8 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>No budget lines yet.</td></tr>
              )}
              {lines.map((l) => (
                <tr key={l.line_id ?? `x-${l.cost_code_id}`}>
                  <td>
                    <div className="font-medium">{l.cost_code ?? "—"} <span style={{ color: "var(--fg-muted)" }}>{l.cost_code_name}</span></div>
                    {edit?.id === l.line_id ? (
                      <input className="input mt-1" aria-label="Line description" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
                    ) : (
                      <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                        {[l.description, l.vendor_name, !l.on_budget && "not on budget"].filter(Boolean).join(" · ")}
                      </div>
                    )}
                  </td>
                  <td className="num tnum">
                    {edit?.id === l.line_id ? <NumInput label="Budget amount" value={edit.amount} onChange={(n) => setEdit({ ...edit, amount: n })} className="input w-28 text-right" /> : usd(l.original)}
                  </td>
                  <td className="num tnum">{usd(l.revised)}</td>
                  <td className="num tnum">{usd(l.committed)}</td>
                  <td className="num tnum" title={l.credits ? `Includes ${usd(l.credits)} vendor credits` : undefined}>{usd(l.actual)}</td>
                  {v.include_time_clock && <td className="num tnum">{usd(l.time_clock)}</td>}
                  <td className="num tnum">{usd(l.projected)}</td>
                  <td className="num tnum" style={{ color: l.variance < 0 ? "var(--danger)" : undefined }}>{usd(l.variance)}</td>
                  {mode === "budget" && (
                    <td className="num whitespace-nowrap">
                      {edit?.id === l.line_id ? (
                        <>
                          <Button size="sm" variant="primary" onClick={saveEdit}>Save</Button>
                          <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
                        </>
                      ) : l.line_id && draft ? (
                        <>
                          {l.editable && <Button size="sm" variant="ghost" onClick={() => setEdit({ id: l.line_id!, amount: l.original, description: l.description ?? "" })}>Edit</Button>}
                          {l.editable && <Button size="sm" variant="ghost" onClick={() => remove(l)} aria-label={`Remove ${l.cost_code}`}>Remove</Button>}
                        </>
                      ) : null}
                    </td>
                  )}
                </tr>
              ))}
              {lines.length > 0 && (
                <tr style={{ fontWeight: 600, background: "var(--neutral-soft)" }}>
                  <td>Total</td><td className="num tnum">{usd(t.original)}</td><td className="num tnum">{usd(t.revised)}</td>
                  <td className="num tnum">{usd(t.committed)}</td><td className="num tnum">{usd(t.actual)}</td>
                  {v.include_time_clock && <td className="num tnum">{usd(t.time_clock)}</td>}
                  <td className="num tnum">{usd(t.projected)}</td><td className="num tnum">{usd(t.variance)}</td>{mode === "budget" && <td></td>}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {mode === "budget" && (draft || !v.has_budget) && (
        <Card title="Add a budget line">
          <div className="grid gap-2 sm:grid-cols-[1.4fr_0.7fr_1fr_auto]">
            <CostCodeSelect codes={codes} value={adding.cost_code_id} allowEmpty={false} onChange={(id) => setAdding({ ...adding, cost_code_id: id ?? "" })} />
            <NumInput label="Amount" placeholder="Amount" value={adding.amount} onChange={(n) => setAdding({ ...adding, amount: n })} />
            <input className="input" placeholder="Description" aria-label="Description" value={adding.description} onChange={(e) => setAdding({ ...adding, description: e.target.value })} />
            <Button variant="primary" onClick={addLine}>Add line</Button>
          </div>
          {hasPlan && !v.has_budget && <p className="mt-2 text-xs" style={{ color: "var(--fg-subtle)" }}>This home has a plan: generate its budget first, then add lines.</p>}
        </Card>
      )}
      {dialog}
    </div>
  );
}

export default JobBudgetPanel;
