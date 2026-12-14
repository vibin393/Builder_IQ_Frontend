"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { Badge, Card, DataTable, Field, Modal, StatTile, Tabs } from "@/components/ui";
import type { Activity, BudgetLine, BudgetLineInput, BudgetTab, PbLookups, Rollup } from "@/types/pkg/pkg_planbudget";

import { inputCell, usd, varColor } from "./common";

const TABS = ["Unit of measure", "Base", "Option"] as const;
type TabLabel = (typeof TABS)[number];
const TAB_KEY: Record<TabLabel, BudgetTab> = { "Unit of measure": "uom", Base: "base", Option: "option" };

type Row = BudgetLine & { _new?: boolean; _dirty?: boolean; _key: string };

/**
 * Editable proforma / template budget grid with the Buildtopia UOM / Base / Option tabs.
 * Changed rows are tracked; `onSave` gets only those (plus deletions).
 */
export function BudgetEditor({
  lines, rollup, lookups, activities, readOnly, onSave, extraActions, perSf, testid = "budget",
}: {
  lines: BudgetLine[]; rollup: Rollup; lookups: PbLookups; activities: Activity[]; readOnly?: boolean;
  onSave: (changed: BudgetLineInput[], deleteIds: string[], applyToOthers: boolean) => Promise<unknown>;
  extraActions?: React.ReactNode; perSf?: { current: number | null; revised: number | null }; testid?: string;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [deleted, setDeleted] = useState<string[]>([]);
  const [tab, setTab] = useState<TabLabel>("Base");
  const [trade, setTrade] = useState("");
  const [pkg, setPkg] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    setRows(lines.map((l) => ({ ...l, _key: l.id })));
    setDeleted([]);
  }, [lines]);

  const key = TAB_KEY[tab];
  const shown = rows.filter((r) => r.tab === key
    && (!trade || r.trade_scope_id === trade) && (!pkg || r.package_id === pkg) && (!status || r.status === status)
    && (!search || `${r.activity_code} ${r.activity_name} ${r.option_code ?? ""} ${r.option_name ?? ""}`.toLowerCase().includes(search.toLowerCase())));
  const dirty = rows.filter((r) => r._dirty);
  const pageTotal = shown.filter((r) => r.status === "active").reduce(
    (s, r) => ({ c: s.c + Number(r.current_amount || 0), r: s.r + Number(r.revised_amount || 0) }), { c: 0, r: 0 });
  const tradesInUse = useMemo(() => {
    const m = new Map<string, string>();
    rows.forEach((r) => r.trade_scope_id && m.set(r.trade_scope_id, `${r.trade_code ?? ""} ${r.trade_name ?? ""}`.trim()));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);
  const pkgsInUse = useMemo(() => {
    const m = new Map<string, string>();
    rows.forEach((r) => r.package_id && m.set(r.package_id, `${r.package_number} ${r.package_name ?? ""}`));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);

  function edit(k: string, patch: Partial<Row>) {
    setRows((rs) => rs.map((r) => (r._key === k ? { ...r, ...patch, _dirty: true } : r)));
  }

  async function save(apply: boolean) {
    const changed: BudgetLineInput[] = dirty.map((r) => ({
      id: r._new || r.inherited ? undefined : r.id, activity_id: r.activity_id, option_id: r.option_id, qty: Number(r.qty || 0),
      uom_id: r.uom_id, current_amount: Number(r.current_amount || 0), revised_amount: Number(r.revised_amount || 0), status: r.status,
    }));
    await onSave(changed, deleted, apply);
  }

  const tot = rollup.totals;
  return (
    <div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Current proforma" value={usd(tot.current)} hint={perSf?.current != null ? `${usd(perSf.current, 2)} / SF` : `${tot.count} active lines`} />
        <StatTile label="Revised proforma" value={usd(tot.revised)} hint={perSf?.revised != null ? `${usd(perSf.revised, 2)} / SF` : undefined} />
        <StatTile label="Revised − current" value={usd(tot.variance)} tone={tot.variance > 0 ? "warn" : "ok"} />
        <StatTile label="Base / option / UOM" value={`${rollup.by_tab.base.count} / ${rollup.by_tab.option.count} / ${rollup.by_tab.uom.count}`}
          hint={`${usd(rollup.by_tab.base.revised)} · ${usd(rollup.by_tab.option.revised)} · ${usd(rollup.by_tab.uom.revised)}`} />
      </div>
      <p className="mb-3 text-xs" style={{ color: "var(--fg-subtle)" }}>
        Do not include tax in proforma values — it is added when original and current budgets are created. Yellow cells are inputs.
      </p>
      <Tabs tabs={TABS} active={tab} onChange={setTab}
        counts={{ "Unit of measure": rows.filter((r) => r.tab === "uom" && r._dirty).length, Base: rows.filter((r) => r.tab === "base" && r._dirty).length,
          Option: rows.filter((r) => r.tab === "option" && r._dirty).length }} />
      <div className="mb-3 grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
        <input className="input min-w-0" placeholder="Search activity…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
        <select className="input min-w-0" value={trade} onChange={(e) => setTrade(e.target.value)} aria-label="Trade filter" data-testid={`${testid}-trade`}>
          <option value="">Trade: all</option>
          {tradesInUse.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
        </select>
        <select className="input min-w-0" value={pkg} onChange={(e) => setPkg(e.target.value)} aria-label="Package filter">
          <option value="">Activity package: all</option>
          {pkgsInUse.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
        </select>
        <select className="input min-w-0" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="">Status: all</option><option value="active">Active</option><option value="inactive">Inactive</option>
        </select>
      </div>
      <Card padded={false}>
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5" style={{ borderBottom: "1px solid var(--border)" }}>
          {!readOnly && <Button size="sm" onClick={() => setAdding(true)} data-testid={`${testid}-add`}>Add line</Button>}
          {extraActions}
          <span className="ml-auto text-sm tnum" style={{ color: "var(--fg-muted)" }} data-testid={`${testid}-page-total`}>
            Page total {usd(pageTotal.c)} → {usd(pageTotal.r)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <DataTable maxHeight={560} empty={`No ${tab.toLowerCase()} activities listed.`} columns={[
            ...(key === "option" ? [{ key: "opt", label: "Option" }] : []),
            { key: "trade", label: "Trade" }, { key: "pkg", label: "Package" }, { key: "act", label: "Activity" },
            ...(key === "uom" ? [{ key: "qty", label: "Qty", align: "right" as const }, { key: "um", label: "UM" },
              { key: "rate", label: "Unit rate", align: "right" as const }] : []),
            { key: "st", label: "Status" }, { key: "cur", label: "Current", align: "right" }, { key: "rev", label: "Revised", align: "right" },
            { key: "var", label: "Var.", align: "right" }, { key: "x", label: "" },
          ]}>
            {shown.map((r) => {
              const v = Number(r.revised_amount || 0) - Number(r.current_amount || 0);
              return (
                <tr key={r._key} data-testid={`${testid}-row`} style={r.status === "inactive" ? { opacity: 0.55 } : r._dirty ? { background: "var(--brand-soft)" } : undefined}>
                  {key === "option" && <td className="whitespace-nowrap text-xs"><span className="font-mono">{r.option_code}</span> {r.option_name}</td>}
                  <td className="text-xs">{r.trade_code ? `${r.trade_code} ${r.trade_name}` : <span style={{ color: "var(--fg-subtle)" }}>—</span>}</td>
                  <td className="whitespace-nowrap font-mono text-xs">{r.package_number ?? "—"}</td>
                  <td className="min-w-0">
                    <span className="font-mono text-xs">{r.activity_code}</span> {r.activity_name}
                    {r.inherited && <> <Badge tone="neutral">plan-wide</Badge></>}
                    {r.source === "contract" && <> <Badge tone="brand">contract</Badge></>}
                    {r._new && <> <Badge tone="warn">new</Badge></>}
                  </td>
                  {key === "uom" && (<>
                    <td className="num"><input className="input tnum" style={{ ...inputCell, width: 84, textAlign: "right" }} type="number" step="any"
                      disabled={readOnly} value={r.qty} aria-label="Qty" onChange={(e) => edit(r._key, { qty: Number(e.target.value) })} /></td>
                    <td className="text-xs">{r.uom_code ?? "—"}</td>
                    <td className="num"><input className="input tnum" style={{ ...inputCell, width: 96, textAlign: "right" }} type="number" step="any"
                      disabled={readOnly || !Number(r.qty)} aria-label="Unit rate"
                      value={Number(r.qty) ? Math.round((Number(r.revised_amount) / Number(r.qty)) * 10000) / 10000 : ""}
                      onChange={(e) => edit(r._key, { revised_amount: Math.round(Number(e.target.value) * Number(r.qty) * 100) / 100 })} /></td>
                  </>)}
                  <td>
                    <select className="input" style={{ width: 96 }} disabled={readOnly} value={r.status} aria-label="Status"
                      onChange={(e) => edit(r._key, { status: e.target.value as Row["status"] })}>
                      <option value="active">Active</option><option value="inactive">Inactive</option>
                    </select>
                  </td>
                  <td className="num"><input className="input tnum" style={{ ...inputCell, width: 112, textAlign: "right" }} type="number" step="0.01"
                    disabled={readOnly} value={r.current_amount} aria-label="Current" data-testid={`${testid}-current`}
                    onChange={(e) => edit(r._key, { current_amount: Number(e.target.value) })} /></td>
                  <td className="num"><input className="input tnum" style={{ ...inputCell, width: 112, textAlign: "right" }} type="number" step="0.01"
                    disabled={readOnly} value={r.revised_amount} aria-label="Revised" data-testid={`${testid}-revised`}
                    onChange={(e) => edit(r._key, { revised_amount: Number(e.target.value) })} /></td>
                  <td className="num tnum text-xs" style={{ color: varColor(v) }}>{Math.abs(v) < 0.005 ? "—" : usd(v)}</td>
                  <td>{!readOnly && !r.inherited && (
                    <button className="btn btn-ghost btn-sm" aria-label="Remove line" onClick={() => {
                      if (!r._new) setDeleted((d) => [...d, r.id]);
                      setRows((rs) => rs.filter((x) => x._key !== r._key));
                    }}>✕</button>)}</td>
                </tr>
              );
            })}
          </DataTable>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3" style={{ borderTop: "1px solid var(--border)" }}>
            <span className="mr-auto text-xs" style={{ color: "var(--fg-muted)" }}>
              {dirty.length} changed · {deleted.length} to remove
            </span>
            <button className="btn btn-ghost btn-sm" disabled={!dirty.length && !deleted.length}
              onClick={() => { setRows(lines.map((l) => ({ ...l, _key: l.id }))); setDeleted([]); }}>Cancel</button>
            <Button size="sm" variant="primary" disabled={!dirty.length && !deleted.length} data-testid={`${testid}-save`}
              onClick={() => save(false)}>Save</Button>
            <Button size="sm" disabled={!dirty.length} data-testid={`${testid}-save-apply`} onClick={() => save(true)}>
              Save &amp; update additional plans…</Button>
          </div>
        )}
      </Card>
      {adding && (
        <AddLineDialog tab={key} lookups={lookups} activities={activities} onClose={() => setAdding(false)}
          onAdd={(act, optionId) => {
            const o = lookups.options.find((x) => x.id === optionId);
            const k = `new-${act.id}-${optionId ?? ""}-${Date.now()}`;
            setRows((rs) => [...rs, {
              _key: k, _new: true, _dirty: true, id: k, activity_id: act.id, activity_code: act.code, activity_name: act.name,
              scope_of_work: act.scope_of_work, trade_scope_id: act.trade_scope_id, trade_code: act.trade_code, trade_name: act.trade_name,
              package_id: act.package_id, package_number: act.package_number, package_name: act.package_name, pricing: act.pricing,
              taxable: act.taxable, option_id: optionId, option_code: o?.code ?? null, option_name: o?.name ?? null,
              option_category: o?.category ?? null, qty: 1, uom_id: act.uom_id, uom_code: act.uom_code, current_amount: 0,
              revised_amount: 0, elevation_id: null, status: "active", tab: optionId ? "option" : act.pricing === "uom" ? "uom" : "base",
            }]);
            setTab(optionId ? "Option" : act.pricing === "uom" ? "Unit of measure" : "Base");
            setAdding(false);
          }} />
      )}
    </div>
  );
}

function AddLineDialog({ tab, lookups, activities, onAdd, onClose }: {
  tab: BudgetTab; lookups: PbLookups; activities: Activity[]; onAdd: (a: Activity, optionId: string | null) => void; onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [aid, setAid] = useState("");
  const [oid, setOid] = useState("");
  const list = activities.filter((a) => a.is_active && (!q || `${a.code} ${a.name}`.toLowerCase().includes(q.toLowerCase()))).slice(0, 300);
  const act = activities.find((a) => a.id === aid);
  return (
    <Modal open title="Add budget line" onClose={onClose}>
      <div className="space-y-3">
        <Field label="Activity">
          <input className="input mb-2" placeholder="Search code or name…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search activities" />
          <select className="input" size={8} value={aid} onChange={(e) => setAid(e.target.value)} aria-label="Activity" data-testid="add-line-activity">
            {list.map((a) => <option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}
          </select>
        </Field>
        <Field label="Option" hint={tab === "option" ? "Option budgets are carried per option" : "Leave empty for the base house"}>
          <select className="input" value={oid} onChange={(e) => setOid(e.target.value)} aria-label="Option">
            <option value="">— base house —</option>
            {lookups.options.map((o) => <option key={o.id} value={o.id}>{o.code} {o.name}</option>)}
          </select>
        </Field>
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button variant="primary" disabled={!act || (tab === "option" && !oid)} data-testid="add-line-confirm"
            onClick={() => act && onAdd(act, oid || null)}>Add</Button>
        </div>
      </div>
    </Modal>
  );
}
