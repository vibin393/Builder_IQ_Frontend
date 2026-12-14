"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, CheckboxField, ErrorNote, Loading, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { lotplus } from "@/lib/pkg/pkg_lotplus";
import type { LpFormatPreview, LpImportResult } from "@/types/pkg/pkg_lotplus";

import { F, Muted, errMsg, grid, numOrNull, usd } from "./common";
import { LotDetailDrawer } from "./LotDetailDrawer";

/** Buildtopia "Manage Project Lots" (screen 58): lot grid with the extra lot fields, bulk allowed
 *  plans / lot-dependent options, import / export and the custom lot number format. */
export function ManageLotsTab({ communityId, onChange }: { communityId: string; onChange?: () => void }) {
  const toast = useToast();
  const lots = useAsync(() => lotplus.lots(communityId), [communityId]);
  const plans = useAsync(() => api.listPlans(), []);
  const options = useAsync(() => api.listOptions({ active: true }), []);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [panel, setPanel] = useState<"" | "plans" | "option" | "import" | "format">("");

  const rows = (lots.data ?? []).filter((l) => {
    const s = q.trim().toLowerCase();
    return !s || [l.lot_number, l.custom_lot_number, l.address, l.block, l.building, l.accounting_code].some((v) => (v ?? "").toLowerCase().includes(s));
  });
  const all = rows.length > 0 && rows.every((l) => sel.has(l.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const reload = () => { lots.reload(); onChange?.(); };

  async function download(fmt: "csv" | "xlsx") {
    try { await lotplus.exportLots(communityId, fmt); } catch (e) { toast.error("Export failed", errMsg(e)); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input className="input" style={{ maxWidth: 260 }} placeholder="Search lot, address, block, code" value={q} onChange={(e) => setQ(e.target.value)} data-testid="ml-search" />
        <span className="text-sm" style={{ color: "var(--fg-muted)" }}>{sel.size} selected</span>
        <span className="flex-1" />
        <Button size="sm" disabled={!sel.size} onClick={() => setPanel(panel === "plans" ? "" : "plans")} data-testid="ml-bulk-plans">Allowed plans…</Button>
        <Button size="sm" disabled={!sel.size} onClick={() => setPanel(panel === "option" ? "" : "option")} data-testid="ml-bulk-option">Lot dependent option…</Button>
        <Button size="sm" onClick={() => setPanel(panel === "format" ? "" : "format")} data-testid="ml-format">Custom lot number…</Button>
        <Button size="sm" onClick={() => setPanel(panel === "import" ? "" : "import")} data-testid="ml-import">Import</Button>
        <Button size="sm" onClick={() => download("xlsx")} data-testid="ml-export-xlsx">Export xlsx</Button>
        <Button size="sm" onClick={() => download("csv")} data-testid="ml-export-csv">Export csv</Button>
      </div>

      {panel === "plans" && plans.data && (
        <BulkPlans communityId={communityId} lotIds={[...sel]} plans={plans.data.map((p) => ({ id: p.id, label: `${p.code} ${p.name}` }))}
          onDone={() => { setPanel(""); setSel(new Set()); reload(); }} />
      )}
      {panel === "option" && options.data && (
        <BulkOption communityId={communityId} lotIds={[...sel]} options={options.data.map((o) => ({ id: o.id, label: `${o.code} — ${o.name}`, price: Number(o.price) }))}
          onDone={() => { setPanel(""); reload(); }} />
      )}
      {panel === "import" && <ImportPanel communityId={communityId} onDone={() => reload()} />}
      {panel === "format" && <FormatPanel communityId={communityId} onDone={() => reload()} />}

      {lots.error && <ErrorNote message={lots.error} />}
      {!lots.data ? <Loading /> : (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="data" data-testid="ml-table">
              <thead>
                <tr>
                  <th><input type="checkbox" aria-label="Select all" checked={all} data-testid="ml-all"
                    onChange={() => setSel(all ? new Set() : new Set(rows.map((l) => l.id)))} /></th>
                  <th>Lot #</th><th>Custom #</th><th>Address</th><th>Phase</th><th>Block / Bldg / Sect.</th>
                  <th>Acct code</th><th>Sales status</th><th>Selected plan</th><th>Allowed plans</th><th>Lot options</th>
                  <th className="num">Premium</th><th />
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={13} className="py-8 text-center text-sm"><Muted>No lots match.</Muted></td></tr>}
                {rows.map((l) => (
                  <tr key={l.id} data-testid={`ml-row-${l.lot_number}`}>
                    <td><input type="checkbox" checked={sel.has(l.id)} onChange={() => toggle(l.id)} data-testid={`ml-sel-${l.lot_number}`} /></td>
                    <td className="font-medium">{l.lot_number}</td>
                    <td>{l.custom_lot_number ?? <Muted>—</Muted>}</td>
                    <td className="text-sm">{l.address ?? <Muted>—</Muted>}</td>
                    <td>{l.phase ?? <Muted>—</Muted>}</td>
                    <td>{[l.block, l.building, l.section].filter(Boolean).join(" / ") || <Muted>—</Muted>}</td>
                    <td>{[l.accounting_code, l.sub_accounting_code].filter(Boolean).join(" · ") || <Muted>—</Muted>}</td>
                    <td><StatusBadge status={l.status.replace("_", " ")} /></td>
                    <td className="text-sm">{l.plan ?? <Muted>—</Muted>}</td>
                    <td className="text-sm">{l.allowed_plans.length ? l.allowed_plans.map((p) => p.code).join(", ") : <Muted>All</Muted>}</td>
                    <td className="text-sm">{l.options.length ? l.options.map((o) => o.code).join(", ") : <Muted>—</Muted>}</td>
                    <td className="num">{l.premium ? usd(l.premium) : "—"}</td>
                    <td><button className="btn btn-ghost btn-sm" onClick={() => setOpen(l.id)} data-testid={`ml-view-${l.lot_number}`}>View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <LotDetailDrawer lotId={open} onClose={() => setOpen(null)} onSaved={reload} />
    </div>
  );
}

function BulkPlans({ communityId, lotIds, plans, onDone }: {
  communityId: string; lotIds: string[]; plans: { id: string; label: string }[]; onDone: () => void;
}) {
  const toast = useToast();
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<"add" | "remove" | "replace">("add");
  async function go() {
    try {
      const r = await lotplus.bulkPlans(communityId, { lot_ids: lotIds, plan_ids: [...pick], mode });
      toast.success(`Allowed plans updated on ${r.changed} of ${r.lots} lots`);
      onDone();
    } catch (e) { toast.error("Not changed", errMsg(e)); }
  }
  return (
    <Card title={`Allowed plans for ${lotIds.length} selected lot${lotIds.length === 1 ? "" : "s"}`}>
      <div className="mb-3" style={grid(3)}>
        {plans.map((p) => (
          <CheckboxField key={p.id} label={p.label} className="flex min-w-0 items-center gap-2 text-sm" checked={pick.has(p.id)} data-testid={`bp-${p.label.split(" ")[0]}`}
            onChange={() => setPick((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {(["add", "remove", "replace"] as const).map((m) => (
          <label key={m} className="flex items-center gap-1.5 text-sm">
            <input type="radio" name="bp-mode" checked={mode === m} onChange={() => setMode(m)} data-testid={`bp-mode-${m}`} />
            {m === "add" ? "Add to lots" : m === "remove" ? "Remove from lots" : "Replace lots' list"}
          </label>
        ))}
        <span className="flex-1" />
        <Button variant="primary" onClick={go} data-testid="bp-apply">Apply</Button>
      </div>
    </Card>
  );
}

function BulkOption({ communityId, lotIds, options, onDone }: {
  communityId: string; lotIds: string[]; options: { id: string; label: string; price: number }[]; onDone: () => void;
}) {
  const toast = useToast();
  const [oid, setOid] = useState("");
  const [price, setPrice] = useState("");
  async function go(remove: boolean) {
    try {
      const r = await lotplus.bulkOption(communityId, { lot_ids: lotIds, option_id: oid, price: numOrNull(price), remove });
      toast.success(remove ? `Option removed from ${r.changed} lots` : `Option set on ${r.changed} lots`);
      onDone();
    } catch (e) { toast.error("Not changed", errMsg(e)); }
  }
  return (
    <Card title={`Lot dependent option for ${lotIds.length} selected lot${lotIds.length === 1 ? "" : "s"}`}>
      <div style={grid(3)}>
        <F label="Option" span={2}>
          <select className="input" value={oid} data-testid="bo-option" onChange={(e) => {
            setOid(e.target.value);
            const o = options.find((x) => x.id === e.target.value);
            if (o && !price) setPrice(String(o.price));
          }}>
            <option value="">Pick an option…</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </F>
        <F label="Price on these lots"><input className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} data-testid="bo-price" /></F>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button disabled={!oid} onClick={() => go(true)} data-testid="bo-remove">Remove from lots</Button>
        <Button variant="primary" disabled={!oid} onClick={() => go(false)} data-testid="bo-apply">Set on lots</Button>
      </div>
    </Card>
  );
}

function ImportPanel({ communityId, onDone }: { communityId: string; onDone: () => void }) {
  const toast = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [create, setCreate] = useState(false);
  const [res, setRes] = useState<LpImportResult | null>(null);
  async function run(dry: boolean) {
    if (!file) return;
    try {
      const r = await lotplus.importLots(communityId, file, { dry_run: dry, create_missing: create });
      setRes(r);
      if (r.applied) { toast.success(`Imported: ${r.updated} updated, ${r.created} created`); onDone(); }
    } catch (e) { toast.error("Import failed", errMsg(e)); }
  }
  return (
    <Card title="Import lots (csv or xlsx)">
      <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
        Use the export layout. Lots are matched by <b>Lot #</b>; blank cells leave a value alone. <b>Allowed Plans</b> are plan codes
        separated by “;”, <b>Lot Dependent Options</b> are <code>CODE=price; CODE</code>. Nothing is written if any row has an error.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input ref={ref} type="file" accept=".csv,.xlsx" data-testid="imp-file" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setRes(null); }} className="text-sm" />
        <CheckboxField label="Create missing lots" checked={create} onChange={(e) => setCreate(e.target.checked)} data-testid="imp-create" />
        <span className="flex-1" />
        <Button disabled={!file} onClick={() => run(true)} data-testid="imp-check">Check file</Button>
        <Button variant="primary" disabled={!file} onClick={() => run(false)} data-testid="imp-apply">Import</Button>
      </div>
      {res && (
        <div className="mt-3 text-sm" data-testid="imp-result">
          <div>{res.rows} rows · {res.updated} to update · {res.created} to create {res.applied ? "· applied" : res.dry_run ? "· checked (nothing written)" : ""}</div>
          {res.errors.length > 0 && (
            <ul className="mt-2 list-disc pl-5" style={{ color: "var(--danger)" }}>
              {res.errors.slice(0, 20).map((e, i) => <li key={i}>Row {e.row}: {e.error}</li>)}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

function FormatPanel({ communityId, onDone }: { communityId: string; onDone: () => void }) {
  const toast = useToast();
  const settings = useAsync(() => lotplus.settings(communityId), [communityId]);
  const [pattern, setPattern] = useState<string | null>(null);
  const [rename, setRename] = useState(false);
  const [pv, setPv] = useState<LpFormatPreview | null>(null);
  const pat = pattern ?? settings.data?.lot_number_format ?? "{phase}-{lot:03}";
  async function preview() {
    try { setPv(await lotplus.previewFormat(communityId, pat)); } catch (e) { setPv(null); toast.error("Pattern not valid", errMsg(e)); }
  }
  async function apply() {
    try {
      const r = await lotplus.applyFormat(communityId, pat, rename);
      toast.success(`Lot numbers set on ${r.applied} lots${r.skipped_locked ? ` (${r.skipped_locked} sold lots kept)` : ""}`);
      setPv(null); onDone();
    } catch (e) { toast.error("Not applied", errMsg(e)); }
  }
  return (
    <Card title="Custom lot number configuration">
      <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
        Tokens: <code>{"{lot}"}</code> <code>{"{lot:03}"}</code> (zero-padded) <code>{"{seq}"}</code> <code>{"{phase}"}</code> <code>{"{block}"}</code>{" "}
        <code>{"{building}"}</code> <code>{"{section}"}</code> <code>{"{community}"}</code>. Sold / settled lots keep their number unless Project Settings allows editing.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <F label="Pattern"><input className="input" style={{ maxWidth: 260 }} value={pat} onChange={(e) => { setPattern(e.target.value); setPv(null); }} data-testid="fmt-pattern" /></F>
        <CheckboxField label="Also rename the lot # itself" checked={rename} onChange={(e) => setRename(e.target.checked)} data-testid="fmt-rename" />
        <span className="flex-1" />
        <Button onClick={preview} data-testid="fmt-preview">Preview</Button>
        <Button variant="primary" disabled={!pv || pv.duplicates > 0} onClick={apply} data-testid="fmt-apply">Apply</Button>
      </div>
      {pv && (
        <div className="mt-3" data-testid="fmt-result">
          <div className="mb-2 text-sm">
            {pv.rows.length} lots · {pv.duplicates ? <b style={{ color: "var(--danger)" }}>{pv.duplicates} duplicate / blank</b> : "no duplicates"} · {pv.locked} locked
          </div>
          <div className="overflow-x-auto" style={{ maxHeight: 260 }}>
            <table className="data">
              <thead><tr><th>Lot #</th><th>Current custom #</th><th>New</th><th>Status</th></tr></thead>
              <tbody>
                {pv.rows.map((r) => (
                  <tr key={r.lot_id}>
                    <td>{r.lot_number}</td><td>{r.current ?? <Muted>—</Muted>}</td>
                    <td style={r.duplicate ? { color: "var(--danger)", fontWeight: 600 } : undefined}>{r.locked ? <Muted>{r.formatted} (locked)</Muted> : r.formatted}</td>
                    <td>{r.status.replace("_", " ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}
