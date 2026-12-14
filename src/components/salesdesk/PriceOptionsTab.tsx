"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { Badge, Card, DataTable, ErrorNote, Loading } from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useAsync } from "@/lib/hooks";
import { salesdesk } from "@/lib/pkg/pkg_salesdesk";
import type { OptionPriceRow, ValidateResult } from "@/types/pkg/pkg_salesdesk";

import { Mini, Muted, NumInput, Toolbar, errMsg, label, usd } from "./common";

/** Buildtopia "Price Options": per plan, edit option prices for this community; plus option relationships. */
export function PriceOptionsTab({ cid }: { cid: string }) {
  const plans = useAsync(() => salesdesk.optionPlans(cid), [cid]);
  const [plan, setPlan] = useState<string | null | undefined>(undefined); // undefined = list view
  return (
    <div className="space-y-5">
      {plan === undefined ? (
        <Card title="Price options — plans" padded={false}>
          {plans.error && <ErrorNote message={plans.error} />}
          {!plans.data ? <Loading /> : (
            <DataTable columns={[
              { key: "c", label: "Plan" }, { key: "n", label: "Plan name" }, { key: "sf", label: "Sq ft", align: "right" },
              { key: "d", label: "Description" }, { key: "o", label: "Prices set", align: "right" }, { key: "a", label: "" },
            ]}>
              {plans.data.map((p) => (
                <tr key={p.plan_id ?? "all"} data-testid={`po-plan-${p.code}`}>
                  <td className="font-medium">{p.code}</td><td>{p.name}</td><td className="num">{p.square_feet ?? "—"}</td>
                  <td className="text-xs">{p.description ?? ""}</td><td className="num">{p.overrides}</td>
                  <td><Button size="sm" onClick={() => setPlan(p.plan_id)} data-testid={`po-edit-${p.code}`}>Edit option prices</Button></td>
                </tr>
              ))}
            </DataTable>
          )}
        </Card>
      ) : (
        <OptionPriceEditor cid={cid} planId={plan} planLabel={plans.data?.find((p) => p.plan_id === plan)?.name ?? ""}
          onBack={() => { setPlan(undefined); plans.reload(); }} />
      )}
      <RelationsCard cid={cid} />
    </div>
  );
}

function OptionPriceEditor({ cid, planId, planLabel, onBack }: { cid: string; planId: string | null; planLabel: string; onBack: () => void }) {
  const toast = useToast();
  const rows = useAsync(() => salesdesk.optionPrices(cid, planId), [cid, planId]);
  const [edit, setEdit] = useState<Record<string, string>>({});
  useEffect(() => setEdit({}), [planId]);
  const own = (r: OptionPriceRow) => (planId ? r.plan_price : r.community_price);
  async function save() {
    const prices = Object.entries(edit).map(([option_id, v]) => ({ option_id, price: v === "" ? null : Number(v) }));
    if (!prices.length) return toast.info("Nothing changed");
    try {
      const r = await salesdesk.setOptionPrices(cid, planId, prices);
      toast.success(`Saved ${r.set} price(s)`, r.cleared ? `${r.cleared} cleared` : undefined);
      setEdit({}); rows.reload();
    } catch (e) { toast.error("Could not save", errMsg(e)); }
  }
  return (
    <Card title={`Option prices — ${planLabel}`} action={<div className="flex gap-2"><Button size="sm" onClick={onBack}>Back to plans</Button>
      <Button size="sm" variant="primary" onClick={save} data-testid="po-save">Save prices</Button></div>} padded={false}>
      <p className="px-4 pt-3 text-xs" style={{ color: "var(--fg-muted)" }}>
        {planId ? "Plan price overrides the community price, which overrides the catalog price. Blank = inherit." : "Community price applies to every plan unless a plan has its own price. Blank = catalog price."}
      </p>
      {rows.error && <ErrorNote message={rows.error} />}
      {!rows.data ? <Loading /> : (
        <DataTable empty="No options offered on this plan." columns={[
          { key: "c", label: "Code" }, { key: "n", label: "Option" }, { key: "cat", label: "Category" },
          { key: "cp", label: "Catalog", align: "right" }, ...(planId ? [{ key: "co", label: "Community", align: "right" as const }] : []),
          { key: "e", label: planId ? "Plan price" : "Community price" }, { key: "p", label: "Effective", align: "right" },
        ]}>
          {rows.data.map((r) => (
            <tr key={r.option_id} data-testid={`po-opt-${r.code}`}>
              <td className="font-medium">{r.code}</td><td>{r.name}</td><td>{label(r.category)}</td>
              <td className="num">{usd(r.catalog_price)}</td>
              {planId && <td className="num">{usd(r.community_price)}</td>}
              <td><NumInput testid={`po-in-${r.code}`} value={edit[r.option_id] ?? (own(r) ?? "")}
                onChange={(v) => setEdit({ ...edit, [r.option_id]: v })} /></td>
              <td className="num">{usd(r.price)} <Badge tone={r.source === "catalog" ? "neutral" : "brand"}>{label(r.source)}</Badge></td>
            </tr>
          ))}
        </DataTable>
      )}
    </Card>
  );
}

function RelationsCard({ cid }: { cid: string }) {
  const toast = useToast();
  const opts = useAsync(() => salesdesk.options(), []);
  const rels = useAsync(() => salesdesk.relations(), []);
  const [a, setA] = useState(""); const [b, setB] = useState(""); const [kind, setKind] = useState<"requires" | "excludes">("requires");
  const [pick, setPick] = useState<string[]>([]);
  const [val, setVal] = useState<ValidateResult | null>(null);
  async function add() {
    if (!a || !b) return toast.error("Pick both options");
    try { await salesdesk.addRelation({ option_id: a, related_option_id: b, kind }); toast.success("Relationship added"); rels.reload(); }
    catch (e) { toast.error("Could not add", errMsg(e)); }
  }
  const sel = (v: string, on: (v: string) => void, tid: string) => (
    <select className="input" value={v} onChange={(e) => on(e.target.value)} data-testid={tid} style={{ maxWidth: 260 }}>
      <option value="">— option —</option>
      {(opts.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.code} {o.name}</option>)}
    </select>
  );
  return (
    <Card title="Option relationships">
      <Toolbar>
        <Mini label="Option">{sel(a, setA, "rel-a")}</Mini>
        <Mini label="Rule">
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as "requires" | "excludes")} data-testid="rel-kind">
            <option value="requires">requires</option><option value="excludes">cannot be combined with</option>
          </select>
        </Mini>
        <Mini label="Other option">{sel(b, setB, "rel-b")}</Mini>
        <Button variant="primary" onClick={add} data-testid="rel-add">Add</Button>
      </Toolbar>
      {rels.data && (
        <DataTable empty="No relationships yet." columns={[{ key: "a", label: "Option" }, { key: "k", label: "Rule" }, { key: "b", label: "Other option" }, { key: "x", label: "" }]}>
          {rels.data.map((r) => (
            <tr key={r.id}><td>{r.option}</td><td><Badge tone={r.kind === "requires" ? "brand" : "danger"}>{r.kind}</Badge></td><td>{r.related_option}</td>
              <td><Button size="sm" variant="ghost" onClick={async () => { await salesdesk.deleteRelation(r.id); rels.reload(); }}>Remove</Button></td></tr>
          ))}
        </DataTable>
      )}
      <div className="mt-4">
        <p className="mb-1 text-sm font-medium">Check a selection</p>
        <div className="flex max-h-40 flex-wrap gap-2 overflow-auto text-xs">
          {(opts.data ?? []).filter((o) => o.is_active).map((o) => (
            <label key={o.id} className="flex items-center gap-1">
              <input type="checkbox" data-testid={`val-${o.code}`} checked={pick.includes(o.id)}
                onChange={(e) => setPick(e.target.checked ? [...pick, o.id] : pick.filter((x) => x !== o.id))} />{o.code}
            </label>
          ))}
        </div>
        <Button className="mt-2" size="sm" onClick={async () => setVal(await salesdesk.validate({ option_ids: pick, community_id: cid }))} data-testid="val-run">Validate</Button>
        {val && (
          <div className="mt-2 text-sm" data-testid="val-out">
            {val.ok ? <Badge tone="ok">Valid</Badge> : val.errors.map((e, i) => <div key={i} style={{ color: "var(--danger)" }}>{e.message}</div>)}
            {val.warnings.map((w, i) => <div key={i}><Muted>{w.message}</Muted></div>)}
            <div className="mt-1">Community total: <b>{usd(val.total)}</b></div>
          </div>
        )}
      </div>
    </Card>
  );
}
