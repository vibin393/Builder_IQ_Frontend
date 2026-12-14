"use client";

/**
 * Cost catalog (EST-01): the company's library of reusable cost items, grouped into
 * categories. Estimates, POs and bids add lines from it ("Item from cost catalog").
 */

import Link from "next/link";
import { useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { CostCodeSelect, CostTypeSelect, errMsg, NumInput, Sheet, useFinOptions, usd } from "@/components/pkg/pkg_finance/common";
import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, ErrorNote, Field, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import type { CatalogItem, CatalogItemInput } from "@/types/pkg/pkg_finance";

const BLANK: CatalogItemInput = { name: "", cost_type: "material", unit_cost: 0, markup_percent: 0, is_active: true };

export default function CatalogPage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { codes, vendors } = useFinOptions();
  const [showInactive, setShowInactive] = useState(false);
  const items = useAsync(() => fin.catalog({ include_inactive: showInactive }), [showInactive]);
  const cats = useAsync(() => fin.categories(), []);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [editing, setEditing] = useState<{ id?: string; v: CatalogItemInput } | null>(null);
  const [newCat, setNewCat] = useState("");

  const shown = useMemo(() => (items.data ?? []).filter((i) =>
    (!cat || i.category_id === cat) && (!q || `${i.name} ${i.description ?? ""} ${i.cost_code ?? ""}`.toLowerCase().includes(q.toLowerCase()))), [items.data, q, cat]);

  async function save() {
    if (!editing?.v.name?.trim()) { toast.error("A name is required."); return; }
    try {
      if (editing.id) await fin.updateCatalogItem(editing.id, editing.v);
      else await fin.createCatalogItem({ ...editing.v, name: editing.v.name.trim() });
      toast.success(editing.id ? "Item updated" : "Item added");
      setEditing(null);
      items.reload();
    } catch (e) { toast.error("Could not save", errMsg(e)); }
  }

  function remove(i: CatalogItem) {
    confirm({ title: `Delete ${i.name}?`, body: "Lines already added from it keep their values.", confirmLabel: "Delete", tone: "danger",
      onConfirm: async () => { try { await fin.deleteCatalogItem(i.id); items.reload(); toast.success("Deleted"); } catch (e) { toast.error("Could not delete", errMsg(e)); } } });
  }

  async function addCategory() {
    if (!newCat.trim()) return;
    try { await fin.createCategory(newCat.trim()); setNewCat(""); cats.reload(); toast.success("Category added"); }
    catch (e) { toast.error("Could not add category", errMsg(e)); }
  }

  const v = editing?.v;
  const set = (p: CatalogItemInput) => setEditing((cur) => (cur ? { ...cur, v: { ...cur.v, ...p } } : cur));

  return (
    <div>
      <div className="mb-2 text-sm"><Link href="/estimates" className="hover:underline" style={{ color: "var(--fg-muted)" }}>← Estimates</Link></div>
      <PageHeader title="Cost catalog" subtitle="Reusable cost items — name, cost code, cost type, unit, unit cost, markup and vendor — to add to estimates, purchase orders and bids."
        action={<>
          <ExportButton filename="cost-catalog" rows={shown} columns={[
            { key: "name", label: "Name" }, { key: "category_name", label: "Category" }, { key: "cost_code", label: "Cost code" },
            { key: "cost_type", label: "Cost type" }, { key: "unit", label: "Unit" }, { key: "unit_cost", label: "Unit cost" },
            { key: "markup_percent", label: "Markup %" }, { key: "unit_price", label: "Unit price" }, { key: "vendor_name", label: "Vendor" },
          ]} />
          <Button variant="primary" onClick={() => setEditing({ v: { ...BLANK, category_id: cat || null } })}>New item</Button>
        </>} />

      <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
        <Card title="Categories">
          <div className="space-y-1">
            <button className="block w-full rounded px-2 py-1 text-left text-sm" style={!cat ? { background: "var(--brand-soft)" } : {}} onClick={() => setCat("")}>All items</button>
            {(cats.data ?? []).map((c) => (
              <div key={c.id} className="flex items-center justify-between">
                <button className="block flex-1 rounded px-2 py-1 text-left text-sm" style={cat === c.id ? { background: "var(--brand-soft)" } : {}} onClick={() => setCat(c.id)}>{c.name}</button>
                <button className="btn btn-ghost btn-sm" aria-label={`Delete category ${c.name}`} onClick={async () => { await fin.deleteCategory(c.id).catch((e) => toast.error("Could not delete", errMsg(e))); if (cat === c.id) setCat(""); cats.reload(); items.reload(); }}>×</button>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-1">
            <input className="input" placeholder="New category" aria-label="New category" value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCategory()} />
            <Button size="sm" onClick={addCategory}>Add</Button>
          </div>
        </Card>

        <Card padded={false}>
          <div className="flex flex-wrap items-center gap-2 p-3" style={{ borderBottom: "1px solid var(--border)" }}>
            <input className="input max-w-xs" placeholder="Search…" aria-label="Search catalog" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive</label>
          </div>
          {items.error && <div className="p-3"><ErrorNote message={items.error} /></div>}
          {items.loading ? <Loading /> : shown.length === 0 ? (
            <div className="p-6"><EmptyState title="No catalog items" hint="Add the items you price over and over — studs, drywall sheets, an hour of labor." /></div>
          ) : (
            <div className="overflow-auto">
              <table className="data">
                <thead><tr><th>Item</th><th>Cost code</th><th>Type</th><th>Unit</th><th className="num">Unit cost</th><th className="num">Markup</th><th className="num">Unit price</th><th>Vendor</th><th></th></tr></thead>
                <tbody>
                  {shown.map((i) => (
                    <tr key={i.id}>
                      <td><div className="font-medium">{i.name} {!i.is_active && <Badge>inactive</Badge>}</div><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{i.category_name ?? ""}</div></td>
                      <td className="text-sm">{i.cost_code ?? "—"}</td><td className="text-sm">{i.cost_type}</td><td className="text-sm">{i.unit ?? ""}</td>
                      <td className="num tnum">{usd(i.unit_cost)}</td><td className="num tnum">{i.markup_percent}%</td><td className="num tnum">{usd(i.unit_price)}</td>
                      <td className="text-sm">{i.vendor_name ?? ""}</td>
                      <td className="num whitespace-nowrap">
                        <Button size="sm" onClick={() => setEditing({ id: i.id, v: { name: i.name, description: i.description, category_id: i.category_id, cost_code_id: i.cost_code_id, cost_type: i.cost_type, unit: i.unit, unit_cost: i.unit_cost, markup_percent: i.markup_percent, vendor_id: i.vendor_id, is_active: i.is_active } })}>Edit</Button>
                        <Button size="sm" onClick={() => remove(i)} aria-label={`Delete ${i.name}`}>Delete</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Sheet open={!!editing} title={editing?.id ? "Edit catalog item" : "New catalog item"} onClose={() => setEditing(null)} width={560}
        actions={<Button variant="primary" size="sm" onClick={save}>Save</Button>}>
        {v && (
          <div className="space-y-3">
            <Field label="Name"><input className="input" value={v.name ?? ""} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="Description"><textarea className="input" rows={2} value={v.description ?? ""} onChange={(e) => set({ description: e.target.value || null })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category">
                <select className="input" value={v.category_id ?? ""} onChange={(e) => set({ category_id: e.target.value || null })}>
                  <option value="">None</option>{(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Cost code"><CostCodeSelect codes={codes} value={v.cost_code_id} onChange={(id) => set({ cost_code_id: id })} /></Field>
              <Field label="Cost type"><CostTypeSelect value={v.cost_type} onChange={(t) => set({ cost_type: t ?? "other" })} /></Field>
              <Field label="Unit"><input className="input" placeholder="ea, sqft, hr" value={v.unit ?? ""} onChange={(e) => set({ unit: e.target.value || null })} /></Field>
              <Field label="Unit cost"><NumInput label="Unit cost" value={v.unit_cost} onChange={(n) => set({ unit_cost: n ?? 0 })} /></Field>
              <Field label="Markup %"><NumInput label="Markup percent" value={v.markup_percent} onChange={(n) => set({ markup_percent: n ?? 0 })} /></Field>
              <Field label="Vendor">
                <select className="input" value={v.vendor_id ?? ""} onChange={(e) => set({ vendor_id: e.target.value || null })}>
                  <option value="">None</option>{vendors.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </Field>
              <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" checked={v.is_active !== false} onChange={(e) => set({ is_active: e.target.checked })} /> Active</label>
            </div>
          </div>
        )}
      </Sheet>
      {dialog}
    </div>
  );
}
