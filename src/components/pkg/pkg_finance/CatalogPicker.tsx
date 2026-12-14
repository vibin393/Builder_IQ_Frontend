"use client";

/**
 * <CatalogPicker> — pick items from the company cost catalog (EST-01).
 *
 * Reusable by any package (estimates, POs, bids here; the sales team's proposal line
 * pickers). It only *picks*; the caller decides what to do with the chosen items.
 *
 *   import { CatalogPicker } from "@/components/pkg/pkg_finance/CatalogPicker";
 *
 *   <CatalogPicker
 *     open={open}
 *     onClose={() => setOpen(false)}
 *     onPick={(items, quantity) => addLines(items, quantity)}   // items: CatalogItem[]
 *     title="Add from catalog"        // optional
 *     multiple                         // optional, default true (checkbox list)
 *     showQuantity                     // optional, default true (one qty for all picked)
 *     costCodeId={id}                  // optional: pre-filter to one cost code
 *     confirmLabel="Add to estimate"   // optional
 *   />
 *
 * CatalogItem (from "@/types/pkg/pkg_finance"): name, description, cost_code_id,
 * cost_code, cost_type, unit, unit_cost, markup_percent, unit_price, vendor_id,
 * category_id/category_name. Data: GET /finance/catalog/items?q=&category_id=&cost_code_id=
 * (RequireFinance). Manage the catalog at /estimates/catalog.
 */

import { useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { EmptyState, ErrorNote, Loading } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import type { CatalogItem } from "@/types/pkg/pkg_finance";

import { Sheet, usd } from "./common";

export type CatalogPickerProps = {
  open: boolean;
  onClose: () => void;
  onPick: (items: CatalogItem[], quantity: number) => void | Promise<void>;
  title?: string;
  multiple?: boolean;
  showQuantity?: boolean;
  costCodeId?: string;
  confirmLabel?: string;
};

export function CatalogPicker({
  open, onClose, onPick, title = "Add from cost catalog", multiple = true, showQuantity = true, costCodeId,
  confirmLabel = "Add selected",
}: CatalogPickerProps) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [qty, setQty] = useState("1");
  const [busy, setBusy] = useState(false);
  const items = useAsync(() => (open ? fin.catalog({ cost_code_id: costCodeId }) : Promise.resolve([])), [open, costCodeId]);
  const cats = useAsync(() => (open ? fin.categories() : Promise.resolve([])), [open]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (items.data ?? []).filter((i) =>
      (!cat || i.category_id === cat) &&
      (!needle || i.name.toLowerCase().includes(needle) || (i.description ?? "").toLowerCase().includes(needle) || (i.cost_code ?? "").toLowerCase().includes(needle)));
  }, [items.data, q, cat]);

  function toggle(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : multiple ? [...p, id] : [id]));
  }

  async function confirm() {
    const chosen = (items.data ?? []).filter((i) => picked.includes(i.id));
    const n = Number(qty);
    if (!chosen.length || !(n > 0)) return;
    setBusy(true);
    try {
      await onPick(chosen, n);
      setPicked([]);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} title={title} onClose={onClose} width={760}
      actions={<Button variant="primary" size="sm" disabled={!picked.length || busy} onClick={confirm}>{busy ? "Adding…" : `${confirmLabel}${picked.length ? ` (${picked.length})` : ""}`}</Button>}>
      <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_200px_110px]">
        <input className="input" placeholder="Search catalog…" aria-label="Search catalog" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All categories</option>
          {(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {showQuantity && (
          <input className="input text-right" type="number" min={0} step="any" aria-label="Quantity" value={qty} onChange={(e) => setQty(e.target.value)} />
        )}
      </div>
      {items.error && <ErrorNote message={items.error} />}
      {items.loading ? <Loading variant="text" /> : shown.length === 0 ? (
        <EmptyState title="No catalog items" hint="Add reusable cost items under Estimates › Cost catalog." />
      ) : (
        <div className="overflow-auto">
          <table className="data">
            <thead><tr><th></th><th>Item</th><th>Cost code</th><th>Type</th><th className="num">Unit cost</th><th className="num">Markup</th><th className="num">Unit price</th></tr></thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.id} onClick={() => toggle(i.id)} style={{ cursor: "pointer", background: picked.includes(i.id) ? "var(--brand-soft)" : undefined }}>
                  <td><input type={multiple ? "checkbox" : "radio"} aria-label={`Pick ${i.name}`} checked={picked.includes(i.id)} onChange={() => toggle(i.id)} onClick={(e) => e.stopPropagation()} /></td>
                  <td>
                    <div className="font-medium">{i.name}</div>
                    <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{[i.category_name, i.unit && `per ${i.unit}`, i.vendor_name].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="text-sm">{i.cost_code ?? "—"}</td>
                  <td className="text-sm">{i.cost_type}</td>
                  <td className="num tnum">{usd(i.unit_cost)}</td>
                  <td className="num tnum">{i.markup_percent}%</td>
                  <td className="num tnum">{usd(i.unit_price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Sheet>
  );
}

export default CatalogPicker;
