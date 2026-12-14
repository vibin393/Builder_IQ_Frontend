"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, Modal, Tabs } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { contracts } from "@/lib/pkg/pkg_contracts";
import { planbudget } from "@/lib/pkg/pkg_planbudget";
import type { Activity, PbLookups } from "@/types/pkg/pkg_planbudget";

import { errMsg } from "./common";

const TABS = ["Trades", "Cost codes", "Activities", "Activity packages", "Units of measure"] as const;
type Tab = (typeof TABS)[number];

/** Buildtopia Activity Management (#76): Trade -> Cost code -> Activity code, packages and UOMs. */
export function ActivityLibrary() {
  const [tab, setTab] = useState<Tab>("Trades");
  const lk = useAsync(() => planbudget.lookups(), []);
  const h = useAsync(() => planbudget.hierarchy(), []);
  const reload = () => { lk.reload(); h.reload(); };
  if (lk.error) return <ErrorNote message={lk.error} />;
  if (!lk.data || !h.data) return <Loading />;
  return (
    <div data-testid="activity-library">
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      {tab === "Trades" && <TradesView lookups={lk.data} hierarchy={h.data} onChange={reload} />}
      {tab === "Cost codes" && <CostCodesView hierarchy={h.data} />}
      {tab === "Activities" && <ActivitiesView lookups={lk.data} onChange={reload} />}
      {tab === "Activity packages" && <PackagesView lookups={lk.data} onChange={reload} />}
      {tab === "Units of measure" && <UomView lookups={lk.data} onChange={reload} />}
    </div>
  );
}

type H = NonNullable<Awaited<ReturnType<typeof planbudget.hierarchy>>>;

function TradesView({ lookups, hierarchy, onChange }: { lookups: PbLookups; hierarchy: H; onChange: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState<string | null>(null);
  const [f, setF] = useState({ code: "", name: "", category: "General", cost_code_id: "" });
  const parents = lookups.cost_codes.filter((c) => !/^\d+-\d+-\d+$/.test(c.code));
  return (
    <div className="grid gap-5">
      <Card title="Add trade">
        <div className="grid gap-2" style={{ gridTemplateColumns: "minmax(0,90px) minmax(0,2fr) minmax(0,1.3fr) minmax(0,2fr) auto" }}>
          <input className="input min-w-0" placeholder="Code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} aria-label="Trade code" />
          <input className="input min-w-0" placeholder="Trade name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Trade name" />
          <input className="input min-w-0" placeholder="Category" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} aria-label="Category" />
          <select className="input min-w-0" value={f.cost_code_id} onChange={(e) => setF({ ...f, cost_code_id: e.target.value })} aria-label="Budget cost code">
            <option value="">Cost code…</option>
            {parents.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}
          </select>
          <Button size="sm" disabled={!f.code || !f.name} onClick={async () => {
            try { await planbudget.createTrade({ ...f, cost_code_id: f.cost_code_id || null }); setF({ code: "", name: "", category: "General", cost_code_id: "" }); toast.success("Trade added"); onChange(); }
            catch (e) { toast.error("Not added", errMsg(e)); }
          }}>Add</Button>
        </div>
      </Card>
      <Card title={`Trades → cost codes → activities (${hierarchy.activity_count} activities)`} padded={false}>
        <div className="overflow-x-auto">
          <DataTable maxHeight={640} columns={[{ key: "t", label: "Trade" }, { key: "cat", label: "Category" }, { key: "cc", label: "Budget cost code" },
            { key: "n", label: "Activities", align: "right" }]}>
            {hierarchy.trades.flatMap((t) => {
              const k = t.id ?? "none";
              const rows = [
                <tr key={k} data-testid="trade-row" style={{ cursor: "pointer" }} onClick={() => setOpen(open === k ? null : k)}>
                  <td className="whitespace-nowrap font-medium">{open === k ? "▾" : "▸"} {t.code} {t.name}</td>
                  <td className="text-xs">{t.category ?? "—"}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {t.id ? (
                      <select className="input" style={{ minWidth: "20rem", maxWidth: 360 }} value={t.cost_code_id ?? ""} aria-label={`Cost code for ${t.name}`}
                        onChange={async (e) => { try { await planbudget.updateTrade(t.id!, { cost_code_id: e.target.value || null }); onChange(); } catch (er) { toast.error("Not saved", errMsg(er)); } }}>
                        <option value="">—</option>
                        {parents.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}
                      </select>
                    ) : "—"}
                  </td>
                  <td className="num">{t.activity_count}</td>
                </tr>,
              ];
              if (open === k) {
                t.cost_codes.forEach((c) => {
                  rows.push(
                    <tr key={`${k}-${c.id}`} style={{ background: "var(--surface-2)" }}>
                      <td colSpan={4} className="text-sm">
                        <div className="pl-5 font-medium"><span className="font-mono">{c.code ?? "—"}</span> {c.name}</div>
                        <div className="mt-1 flex flex-wrap gap-1 pl-10">
                          {c.activities.map((a) => (
                            <span key={a.id} className="rounded px-1.5 py-0.5 text-xs" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
                              <span className="font-mono">{a.code}</span> {a.name}{a.uom_code ? ` · ${a.uom_code}` : ""}{a.taxable ? " · taxable" : ""}{!a.is_active ? " · inactive" : ""}
                            </span>
                          ))}
                          {!c.activities.length && <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>No activities</span>}
                        </div>
                      </td>
                    </tr>,
                  );
                });
              }
              return rows;
            })}
          </DataTable>
        </div>
      </Card>
    </div>
  );
}

function CostCodesView({ hierarchy }: { hierarchy: H }) {
  const rows = hierarchy.trades.flatMap((t) => t.cost_codes.map((c) => ({ ...c, trade: t })));
  return (
    <Card title={`Cost codes in the activity hierarchy (${rows.length})`} padded={false}>
      <p className="px-5 pt-3 text-xs" style={{ color: "var(--fg-subtle)" }}>
        Cost codes themselves are edited on the Cost codes view; a cost code belongs to the trade whose budget cost code it is.
      </p>
      <div className="overflow-x-auto">
        <DataTable maxHeight={640} columns={[{ key: "c", label: "Cost code" }, { key: "t", label: "Trade" }, { key: "n", label: "Activities", align: "right" }, { key: "a", label: "Activity codes" }]}>
          {rows.map((r) => (
            <tr key={`${r.trade.id}-${r.id}`} data-testid="cc-row">
              <td className="whitespace-nowrap"><span className="font-mono">{r.code ?? "—"}</span> {r.name}</td>
              <td className="text-xs">{r.trade.code} {r.trade.name}</td>
              <td className="num">{r.activities.length}</td>
              <td className="text-xs" style={{ color: "var(--fg-muted)" }}>{r.activities.map((a) => a.code).join(", ") || "—"}</td>
            </tr>
          ))}
        </DataTable>
      </div>
    </Card>
  );
}

function ActivitiesView({ lookups, onChange }: { lookups: PbLookups; onChange: () => void }) {
  const toast = useToast();
  const [trade, setTrade] = useState("");
  const [pkg, setPkg] = useState("");
  const [q, setQ] = useState("");
  const [active, setActive] = useState("");
  const list = useAsync(() => planbudget.activities({ trade_scope_id: trade || undefined, package_id: pkg || undefined, search: q || undefined,
    active: active === "" ? undefined : active === "1" }), [trade, pkg, q, active]);
  const [editing, setEditing] = useState<Activity | "new" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div>
      <div className="mb-3 grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
        <input className="input min-w-0" placeholder="Search activity #, name, scope…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" data-testid="act-search" />
        <select className="input min-w-0" value={trade} onChange={(e) => setTrade(e.target.value)} aria-label="Trade">
          <option value="">Trade: all</option>
          {lookups.trades.map((t) => <option key={t.id} value={t.id}>{t.code} {t.name}</option>)}
        </select>
        <select className="input min-w-0" value={pkg} onChange={(e) => setPkg(e.target.value)} aria-label="Package">
          <option value="">Package: all</option>
          {lookups.packages.map((p) => <option key={p.id} value={p.id}>{p.number} {p.name}</option>)}
        </select>
        <select className="input min-w-0" value={active} onChange={(e) => setActive(e.target.value)} aria-label="Status">
          <option value="">Status: all</option><option value="1">Active</option><option value="0">Inactive</option>
        </select>
      </div>
      <Card padded={false}>
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5" style={{ borderBottom: "1px solid var(--border)" }}>
          <Button size="sm" variant="primary" onClick={() => setEditing("new")} data-testid="act-new">Add activity code</Button>
          <Button size="sm" variant="subtle" onClick={() => planbudget.exportActivities("xlsx")}>Export xlsx</Button>
          <Button size="sm" variant="subtle" onClick={() => planbudget.exportActivities("csv")}>Export CSV</Button>
          <Button size="sm" onClick={() => fileRef.current?.click()}>Import…</Button>
          <input ref={fileRef} type="file" accept=".csv,.xlsx" hidden onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try { const r = await planbudget.importActivities(file); toast.success(`Imported: ${r.created} new, ${r.updated} updated`, r.warnings.slice(0, 3).join("; ") || undefined); list.reload(); onChange(); }
            catch (er) { toast.error("Import failed", errMsg(er)); }
          }} />
          <span className="ml-auto text-xs" style={{ color: "var(--fg-muted)" }}>{list.data?.length ?? 0} activities</span>
        </div>
        {list.error ? <div className="p-4"><ErrorNote message={list.error} /></div> : !list.data ? <Loading /> : (
          <div className="overflow-x-auto">
            <DataTable maxHeight={620} columns={[{ key: "c", label: "Activity #" }, { key: "n", label: "Activity name" }, { key: "w", label: "Scope of work" },
              { key: "u", label: "UM" }, { key: "t", label: "Trade" }, { key: "s", label: "Status" }, { key: "cc", label: "Cost code #" },
              { key: "tx", label: "Taxable" }, { key: "tk", label: "Tasks" }, { key: "p", label: "Plans", align: "right" }, { key: "x", label: "" }]}>
              {list.data.map((a) => (
                <tr key={a.id} data-testid="act-row" style={a.is_active ? undefined : { opacity: 0.55 }}>
                  <td className="whitespace-nowrap font-mono text-xs">{a.code}</td>
                  <td>{a.name}{a.pricing === "uom" && <> <Badge tone="brand">UOM</Badge></>}</td>
                  <td className="text-xs" style={{ color: "var(--fg-muted)", maxWidth: 260 }}>{a.scope_of_work ?? "—"}</td>
                  <td className="text-xs">{a.uom_code ?? "—"}</td>
                  <td className="text-xs">{a.trade_code ? `${a.trade_code} ${a.trade_name}` : "—"}</td>
                  <td className="text-xs">{a.is_active ? "Active" : "Inactive"}</td>
                  <td className="whitespace-nowrap font-mono text-xs">{a.cost_code ?? "—"}</td>
                  <td className="text-xs">{a.taxable ? "Yes" : "No"}</td>
                  <td className="text-xs">{a.tasks.map((t) => t.task_name).join(", ") || "—"}</td>
                  <td className="num">{a.plan_count ?? 0}</td>
                  <td><button className="btn btn-ghost btn-sm" onClick={() => setEditing(a)} data-testid="act-edit">Edit</button></td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>
      {editing && (
        <ActivityDialog activity={editing === "new" ? null : editing} lookups={lookups} onClose={() => setEditing(null)}
          onDone={() => { setEditing(null); list.reload(); onChange(); }} />
      )}
    </div>
  );
}

function ActivityDialog({ activity, lookups, onClose, onDone }: { activity: Activity | null; lookups: PbLookups; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    code: activity?.code ?? "", name: activity?.name ?? "", scope_of_work: activity?.scope_of_work ?? "",
    uom_id: activity?.uom_id ?? "", cost_code_id: activity?.cost_code_id ?? "", trade_scope_id: activity?.trade_scope_id ?? "",
    package_id: activity?.package_id ?? "", pricing: activity?.pricing ?? "turnkey", taxable: activity?.taxable ?? false,
    is_active: activity?.is_active ?? true,
  });
  const [tasks, setTasks] = useState<{ task_name: string; template_task_id: string | null }[]>(
    activity?.tasks.map((t) => ({ task_name: t.task_name, template_task_id: t.template_task_id })) ?? []);
  const [taskName, setTaskName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const parents = lookups.cost_codes.filter((c) => !/^\d+-\d+-\d+$/.test(c.code));
  const body = { ...f, scope_of_work: f.scope_of_work || null, uom_id: f.uom_id || null, cost_code_id: f.cost_code_id || null,
    trade_scope_id: f.trade_scope_id || null, package_id: f.package_id || null, pricing: f.pricing as "turnkey" | "uom" };
  return (
    <Modal open title={activity ? `Edit ${activity.code}` : "Add activity code"} onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault(); setErr(null);
        try {
          if (activity) { await planbudget.updateActivity(activity.id, body); await planbudget.setTasks(activity.id, tasks); }
          else await planbudget.createActivity({ ...body, tasks });
          toast.success(activity ? "Activity saved" : "Activity added"); onDone();
        } catch (er) { setErr(errMsg(er)); }
      }}>
        <div className="grid gap-3" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,2fr)" }}>
          <Field label="Activity #"><input className="input" required maxLength={32} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="5-11400-10" data-testid="act-code" /></Field>
          <Field label="Activity name"><input className="input" required maxLength={200} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="act-name" /></Field>
        </div>
        <Field label="Scope of work"><textarea className="input" rows={2} value={f.scope_of_work} onChange={(e) => setF({ ...f, scope_of_work: e.target.value })} /></Field>
        <div className="grid gap-3" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
          <Field label="Trade"><select className="input" value={f.trade_scope_id} onChange={(e) => setF({ ...f, trade_scope_id: e.target.value })} aria-label="Trade">
            <option value="">—</option>{lookups.trades.map((t) => <option key={t.id} value={t.id}>{t.code} {t.name}</option>)}</select></Field>
          <Field label="Cost code"><select className="input" value={f.cost_code_id} onChange={(e) => setF({ ...f, cost_code_id: e.target.value })} aria-label="Cost code">
            <option value="">—</option>{parents.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}</select></Field>
          <Field label="Unit of measure"><select className="input" value={f.uom_id} onChange={(e) => setF({ ...f, uom_id: e.target.value })} aria-label="UOM">
            <option value="">—</option>{lookups.uoms.map((u) => <option key={u.id} value={u.id}>{u.code} {u.name}</option>)}</select></Field>
          <Field label="Activity package"><select className="input" value={f.package_id} onChange={(e) => setF({ ...f, package_id: e.target.value })} aria-label="Package">
            <option value="">—</option>{lookups.packages.map((p) => <option key={p.id} value={p.id}>{p.number} {p.name}</option>)}</select></Field>
          <Field label="Priced as"><select className="input" value={f.pricing} onChange={(e) => setF({ ...f, pricing: e.target.value as "turnkey" | "uom" })} aria-label="Pricing">
            <option value="turnkey">Turnkey (per house)</option><option value="uom">Unit of measure (qty × rate)</option></select></Field>
          <div className="flex flex-col justify-end gap-1.5 pb-1 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={f.taxable} onChange={(e) => setF({ ...f, taxable: e.target.checked })} /> Taxable</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} /> Active</label>
          </div>
        </div>
        <Field label="Schedule tasks this activity drives">
          <div className="mb-2 flex flex-wrap gap-1">
            {tasks.map((t, i) => (
              <span key={i} className="rounded px-1.5 py-0.5 text-xs" style={{ background: "var(--surface-2)" }}>
                {t.task_name} <button type="button" aria-label="Remove task" onClick={() => setTasks(tasks.filter((_, j) => j !== i))}>✕</button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input className="input min-w-0" list="pb-task-names" placeholder="Task name (or pick a template task)" value={taskName}
              onChange={(e) => setTaskName(e.target.value)} aria-label="Task name" data-testid="act-task" />
            <datalist id="pb-task-names">{lookups.template_tasks.map((t) => <option key={t.id} value={t.name}>{t.template}</option>)}</datalist>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!taskName.trim()} onClick={() => {
              const tt = lookups.template_tasks.find((x) => x.name === taskName.trim());
              setTasks([...tasks, { task_name: taskName.trim(), template_task_id: tt?.id ?? null }]); setTaskName("");
            }}>Link</button>
          </div>
        </Field>
        {err && <ErrorNote message={err} />}
        <div className="flex justify-end gap-2">
          {activity && (
            <button type="button" className="btn btn-ghost mr-auto" style={{ color: "var(--danger)" }} onClick={async () => {
              try { await planbudget.deleteActivity(activity.id); toast.success("Activity deleted"); onDone(); } catch (er) { setErr(errMsg(er)); }
            }}>Delete</button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button type="submit" variant="primary" data-testid="act-save">Save</Button>
        </div>
      </form>
    </Modal>
  );
}

function PackagesView({ lookups, onChange }: { lookups: PbLookups; onChange: () => void }) {
  const toast = useToast();
  const acts = useAsync(() => planbudget.activities(), []);
  const [f, setF] = useState({ number: "", name: "", description: "" });
  const count = (id: string) => (acts.data ?? []).filter((a) => a.package_id === id).length;
  return (
    <Card title={`Activity packages (${lookups.packages.length})`} padded={false}>
      <div className="grid gap-2 px-4 py-3" style={{ gridTemplateColumns: "minmax(0,110px) minmax(0,1.5fr) minmax(0,3fr) auto", borderBottom: "1px solid var(--border)" }}>
        <input className="input min-w-0" placeholder="Number" value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} aria-label="Package number" />
        <input className="input min-w-0" placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Package name" />
        <input className="input min-w-0" placeholder="Rough 40% / Trim 50% / Retention 10%" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} aria-label="Draws" />
        <Button size="sm" disabled={!f.number || !f.name} onClick={async () => {
          try { await contracts.createPackage(f); setF({ number: "", name: "", description: "" }); toast.success("Package added"); onChange(); }
          catch (e) { toast.error("Not added", errMsg(e)); }
        }}>Add</Button>
      </div>
      <div className="overflow-x-auto">
        <DataTable maxHeight={600} columns={[{ key: "n", label: "Package" }, { key: "d", label: "Draws" }, { key: "a", label: "Activities", align: "right" }]}>
          {lookups.packages.map((p) => (
            <tr key={p.id} data-testid="pkg-row">
              <td className="whitespace-nowrap"><span className="font-mono">{p.number}</span> {p.name}</td>
              <td><div className="flex flex-wrap gap-1">{p.draws.map((d, i) => (
                <span key={i} className="rounded px-1.5 py-0.5 text-xs" style={{ background: "var(--surface-2)" }}>{d.label} {d.pct}%</span>))}</div></td>
              <td className="num">{count(p.id)}</td>
            </tr>
          ))}
        </DataTable>
      </div>
    </Card>
  );
}

function UomView({ lookups, onChange }: { lookups: PbLookups; onChange: () => void }) {
  const toast = useToast();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  return (
    <Card title={`Units of measure (${lookups.uoms.length})`} padded={false}>
      <div className="flex flex-wrap gap-2 px-4 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
        <input className="input" style={{ width: 110 }} placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} aria-label="UOM code" />
        <input className="input" style={{ width: 240 }} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} aria-label="UOM name" />
        <Button size="sm" disabled={!code || !name} onClick={async () => {
          try { await contracts.createUom({ code, name }); setCode(""); setName(""); toast.success("Unit added"); onChange(); }
          catch (e) { toast.error("Not added", errMsg(e)); }
        }}>Add</Button>
      </div>
      <DataTable maxHeight={560} columns={[{ key: "c", label: "Code" }, { key: "n", label: "Name" }, { key: "a", label: "Status" }]}>
        {lookups.uoms.map((u) => (
          <tr key={u.id} data-testid="uom-row"><td className="font-mono">{u.code}</td><td>{u.name}</td><td className="text-xs">{u.is_active ? "Active" : "Inactive"}</td></tr>
        ))}
      </DataTable>
    </Card>
  );
}
