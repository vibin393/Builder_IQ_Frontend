"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, ErrorNote, Field, Loading, Modal } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { planbudget } from "@/lib/pkg/pkg_planbudget";
import type { Mode, PbLookups } from "@/types/pkg/pkg_planbudget";

import { BudgetEditor } from "./BudgetEditor";
import { PlanPickDialog, copySummary, errMsg, usd } from "./common";

/** Buildtopia Template Budgets (#79): company template budgets + "Copy template budgets" into plans. */
export function TemplatesView() {
  const toast = useToast();
  const lk = useAsync(() => planbudget.lookups(), []);
  const acts = useAsync(() => planbudget.activities(), []);
  const list = useAsync(() => planbudget.templates(), []);
  const [sel, setSel] = useState("");
  const view = useAsync(() => (sel ? planbudget.templateLines(sel) : Promise.resolve(null)), [sel]);
  const [dialog, setDialog] = useState<"" | "new" | "copy" | "from-plan" | "copy-apply">("");
  const [pendingSave, setPendingSave] = useState<Parameters<typeof planbudget.saveTemplateLines>[1] | null>(null);
  useEffect(() => { if (!sel && list.data?.length) setSel(list.data[0].id); }, [list.data, sel]);

  if (list.error) return <ErrorNote message={list.error} />;
  if (!list.data || !lk.data || !acts.data) return <Loading />;
  const L = lk.data;
  const t = list.data.find((x) => x.id === sel);

  async function save(body: Parameters<typeof planbudget.saveTemplateLines>[1]) {
    try { await planbudget.saveTemplateLines(sel, body); toast.success("Template saved"); view.reload(); list.reload(); }
    catch (e) { toast.error("Not saved", errMsg(e)); }
  }

  return (
    <div className="grid gap-5" style={{ gridTemplateColumns: "minmax(0, 260px) minmax(0, 1fr)" }}>
      <Card title={`Templates (${list.data.length})`} padded={false} action={<Button size="sm" onClick={() => setDialog("new")} data-testid="tpl-new">New</Button>}>
        <div className="max-h-[640px] overflow-auto">
          {list.data.map((x) => (
            <button key={x.id} data-testid="tpl-item" onClick={() => setSel(x.id)}
              className="block w-full px-4 py-2.5 text-left text-sm"
              style={{ borderBottom: "1px solid var(--border)", background: x.id === sel ? "var(--brand-soft)" : undefined, opacity: x.is_active ? 1 : 0.6 }}>
              <div className="font-medium">{x.name}</div>
              <div className="text-xs tnum" style={{ color: "var(--fg-muted)" }}>{x.lines} lines · {usd(x.revised)}</div>
            </button>
          ))}
          {!list.data.length && <p className="p-4 text-sm" style={{ color: "var(--fg-subtle)" }}>No templates yet. Create one, or seed from the community budget on Plan budgets.</p>}
        </div>
      </Card>
      <div className="min-w-0">
        {!t ? <Card><p className="text-sm">Pick a template.</p></Card> : (
          <>
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold" data-testid="tpl-title">{t.name}</h2>
                {t.description && <p className="text-xs" style={{ color: "var(--fg-muted)" }}>{t.description}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" onClick={() => setDialog("copy")} data-testid="tpl-copy">Copy template budgets to plans…</Button>
                <Button size="sm" onClick={() => setDialog("from-plan")} data-testid="tpl-from-plan">Update with proforma budgets…</Button>
                <Button size="sm" variant="subtle" onClick={async () => {
                  try { await planbudget.updateTemplate(t.id, { is_active: !t.is_active }); list.reload(); } catch (e) { toast.error("Not saved", errMsg(e)); }
                }}>{t.is_active ? "Deactivate" : "Activate"}</Button>
                <Button size="sm" variant="danger" onClick={async () => {
                  if (!window.confirm(`Delete template “${t.name}”?`)) return;
                  try { await planbudget.deleteTemplate(t.id); setSel(""); list.reload(); } catch (e) { toast.error("Not deleted", errMsg(e)); }
                }}>Delete</Button>
              </div>
            </div>
            {view.error ? <ErrorNote message={view.error} /> : !view.data ? <Loading /> : (
              <BudgetEditor testid="tpl" lines={view.data.lines} rollup={view.data.rollup} lookups={L} activities={acts.data}
                onSave={async (lines, del, apply) => {
                  const body = { lines, delete_ids: del };
                  if (apply) { setPendingSave(body); setDialog("copy-apply"); } else await save(body);
                }} />
            )}
          </>
        )}
      </div>
      {dialog === "new" && <NewTemplateDialog onClose={() => setDialog("")} onDone={(id) => { setDialog(""); list.reload(); setSel(id); }} />}
      {(dialog === "copy" || dialog === "copy-apply") && t && (
        <CopyToPlansDialog lookups={L} templateId={t.id} onClose={() => { setDialog(""); setPendingSave(null); }}
          before={pendingSave ? () => save(pendingSave) : undefined}
          onDone={() => { setDialog(""); setPendingSave(null); }} />
      )}
      {dialog === "from-plan" && t && (
        <FromPlanDialog lookups={L} templateId={t.id} onClose={() => setDialog("")} onDone={() => { setDialog(""); view.reload(); list.reload(); }} />
      )}
    </div>
  );
}

function NewTemplateDialog({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal open title="New template budget" onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        try { const t = await planbudget.createTemplate({ name, description: description || null }); onDone(t.id); } catch (er) { setErr(errMsg(er)); }
      }}>
        <Field label="Name"><input className="input" required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} data-testid="tpl-name" /></Field>
        <Field label="Description"><textarea className="input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        {err && <ErrorNote message={err} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button type="submit" variant="primary" data-testid="tpl-create">Create</Button>
        </div>
      </form>
    </Modal>
  );
}

function CopyToPlansDialog({ lookups, templateId, before, onClose, onDone }: {
  lookups: PbLookups; templateId: string; before?: () => Promise<void>; onClose: () => void; onDone: () => void;
}) {
  const toast = useToast();
  const [elev, setElev] = useState("");
  const codes = [...new Set(lookups.plans.flatMap((p) => p.elevations.map((e) => e.code)))].sort();
  return (
    <PlanPickDialog title="Copy template budgets" plans={lookups.plans} withMode confirmLabel="Copy"
      note={`${before ? "The template is saved first. " : ""}Copies into each chosen plan's proforma budget.`}
      extra={codes.length > 0 && (
        <label className="mb-3 block text-sm">Into<br />
          <select className="input" value={elev} onChange={(e) => setElev(e.target.value)} aria-label="Target elevation" data-testid="tpl-copy-elev">
            <option value="">Plan-wide budget (all elevations)</option>
            {codes.map((c) => <option key={c} value={c}>Elevation {c} only</option>)}
          </select>
        </label>
      )}
      onClose={onClose}
      onConfirm={async (ids, mode: Mode) => {
        try {
          if (before) await before();
          const r = await planbudget.copyTemplate(templateId, { plan_ids: ids, elevation_code: elev || null, mode });
          toast.success("Template copied", copySummary(r)); onDone();
        } catch (e) { toast.error("Not copied", errMsg(e)); }
      }} />
  );
}

function FromPlanDialog({ lookups, templateId, onClose, onDone }: { lookups: PbLookups; templateId: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [pid, setPid] = useState("");
  const [eid, setEid] = useState("");
  const [mode, setMode] = useState<Mode>("update");
  const plan = lookups.plans.find((p) => p.id === pid);
  return (
    <Modal open title="Update with proforma budgets" onClose={onClose}>
      <div className="space-y-3">
        <Field label="From plan"><select className="input" value={pid} onChange={(e) => { setPid(e.target.value); setEid(""); }} aria-label="Plan" data-testid="tpl-from-plan-select">
          <option value="">— choose —</option>{lookups.plans.map((p) => <option key={p.id} value={p.id}>{p.code} {p.name}</option>)}</select></Field>
        <Field label="Elevation"><select className="input" value={eid} onChange={(e) => setEid(e.target.value)} aria-label="Elevation">
          <option value="">Plan-wide</option>{(plan?.elevations ?? []).map((e) => <option key={e.id} value={e.id}>Elevation {e.code}</option>)}</select></Field>
        <Field label="How"><select className="input" value={mode} onChange={(e) => setMode(e.target.value as Mode)} aria-label="Mode">
          <option value="merge">Merge — add activities the template lacks</option>
          <option value="update">Update — also overwrite matching lines</option>
          <option value="overwrite">Overwrite — replace the template</option></select></Field>
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button variant="primary" disabled={!pid} data-testid="tpl-from-plan-confirm" onClick={async () => {
            try { const r = await planbudget.templateFromPlan(templateId, { plan_id: pid, elevation_id: eid || null, mode }); toast.success("Template updated", `${r.created} added, ${r.updated} updated, ${r.removed} removed`); onDone(); }
            catch (e) { toast.error("Not updated", errMsg(e)); }
          }}>Update template</Button>
        </div>
      </div>
    </Modal>
  );
}
