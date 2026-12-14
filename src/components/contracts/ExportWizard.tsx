"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { errMsg, StatusPill, usd } from "@/components/contracts/common";
import { useToast } from "@/components/Toast";
import { Card, DataTable, day, ErrorNote, Loading } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { contracts } from "@/lib/pkg/pkg_contracts";
import type { AcctSettings, ExportFormat, ExportPreview, FileGrouping, PORow } from "@/types/pkg/pkg_contracts";

const STEPS = ["Filter", "Purchase orders", "Format & preview"] as const;

/** Buildtopia "Begin Export": project → lots / trade partners → PO selection → preview → export. */
export function ExportWizard({ onExported }: { onExported: () => void }) {
  const toast = useToast();
  const lk = useAsync(() => contracts.lookups(), []);
  const st = useAsync(() => contracts.acctSettings(), []);
  const [step, setStep] = useState(0);
  const [cid, setCid] = useState("");
  const [lotFilter, setLotFilter] = useState("");
  const [vendors, setVendors] = useState<string[]>([]);
  const [incl, setIncl] = useState(false);
  const [rows, setRows] = useState<PORow[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [fmt, setFmt] = useState<ExportFormat>("po_csv");
  const [grp, setGrp] = useState<FileGrouping>("single");
  const [pay, setPay] = useState("");
  const [pv, setPv] = useState<ExportPreview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (st.data) { setFmt(st.data.po_export_format); setGrp(st.data.file_grouping); } }, [st.data]);

  const load = async () => {
    setErr(null);
    try {
      const r = await contracts.candidates({ community_id: cid || undefined, vendor_ids: vendors.join(",") || undefined, include_exported: incl });
      const lots = lotFilter.split(",").map((x) => x.trim()).filter(Boolean);
      const f = lots.length ? r.filter((p) => p.lot_number && lots.includes(p.lot_number)) : r;
      setRows(f); setPicked(f.map((p) => p.id)); setStep(1);
    } catch (e) { setErr(errMsg(e)); }
  };
  const body = () => ({ po_ids: picked, format: fmt, file_grouping: grp, pay_date: pay || null, allow_reexport: incl });
  const total = useMemo(() => (rows ?? []).filter((r) => picked.includes(r.id)).reduce((s, r) => s + r.total, 0), [rows, picked]);

  return (
    <Card title="Begin export">
      <div className="mb-4 flex gap-2 text-sm" data-testid="export-steps">
        {STEPS.map((s, i) => <span key={s} className="rounded-full px-3 py-1" style={i === step ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : { background: "var(--surface-2)" }}>{i + 1}. {s}</span>)}
      </div>
      {err && <div className="mb-3"><ErrorNote message={err} /></div>}
      {step === 0 && (lk.data ? (
        <div>
          <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block min-w-0 text-sm"><span className="mb-1 block">Community</span>
              <select className="input" aria-label="Community" value={cid} data-testid="exp-community" onChange={(e) => setCid(e.target.value)}>
                <option value="">All communities</option>{lk.data.communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="block min-w-0 text-sm"><span className="mb-1 block">Lots (comma separated, blank = all)</span>
              <input className="input" value={lotFilter} onChange={(e) => setLotFilter(e.target.value)} aria-label="Lots" /></label>
            <label className="block min-w-0 text-sm sm:col-span-2 lg:col-span-1"><span className="mb-1 block">Trade partners</span>
              <select multiple className="input" style={{ height: 90 }} aria-label="Trade partners" value={vendors}
                onChange={(e) => setVendors(Array.from(e.target.selectedOptions).map((o) => o.value))}>
                {lk.data.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={incl} onChange={(e) => setIncl(e.target.checked)} /> Include already exported (re-export)</label>
            <Button variant="primary" onClick={load} data-testid="exp-next">Find purchase orders</Button>
          </div>
        </div>) : <Loading variant="text" />)}
      {step === 1 && rows && (
        <>
          <DataTable maxHeight={420} columns={[{ key: "s", label: <input type="checkbox" aria-label="all" checked={picked.length === rows.length && rows.length > 0}
            onChange={(e) => setPicked(e.target.checked ? rows.map((r) => r.id) : [])} /> }, { key: "n", label: "PO #" }, { key: "c", label: "Community" },
            { key: "l", label: "Lot" }, { key: "v", label: "Trade partner" }, { key: "k", label: "Kind" }, { key: "st", label: "Status" }, { key: "d", label: "Issued" },
            { key: "x", label: "Exported" }, { key: "t", label: "Total", align: "right" }]} empty="No approved purchase orders match. Issue POs first.">
            {rows.map((r) => (
              <tr key={r.id} data-testid="exp-po-row"><td><input type="checkbox" aria-label={r.po_number} checked={picked.includes(r.id)}
                onChange={(e) => setPicked(e.target.checked ? [...picked, r.id] : picked.filter((x) => x !== r.id))} /></td>
                <td className="font-mono">{r.po_number}</td><td>{r.community_name}</td><td>{r.lot_number ?? ""}</td><td>{r.vendor_name}</td>
                <td>{r.kind}</td><td><StatusPill status={r.status} /></td><td>{day(r.issued_date)}</td><td>{r.exported ? "yes" : ""}</td><td className="num">{usd(r.total, 2)}</td></tr>))}
          </DataTable>
          <div className="mt-3 flex items-center justify-between">
            <Button onClick={() => setStep(0)}>Back</Button>
            <span className="text-sm">{picked.length} selected · {usd(total, 2)}</span>
            <Button variant="primary" disabled={!picked.length} onClick={() => { setPv(null); setStep(2); }} data-testid="exp-next2">Next</Button>
          </div>
        </>
      )}
      {step === 2 && st.data && (
        <>
          <div className="mb-3 grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
            <label className="block min-w-0 text-sm"><span className="mb-1 block">Format</span>
              <select className="input" aria-label="Format" value={fmt} data-testid="exp-format" onChange={(e) => setFmt(e.target.value as ExportFormat)}>
                {st.data.formats.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
            <label className="block min-w-0 text-sm"><span className="mb-1 block">Files</span>
              <select className="input" aria-label="Grouping" value={grp} onChange={(e) => setGrp(e.target.value as FileGrouping)}>
                <option value="single">One file</option><option value="community">One per community</option><option value="vendor">One per trade partner</option></select></label>
            <label className="block min-w-0 text-sm"><span className="mb-1 block">Pay date{st.data.use_pay_date ? " (required)" : ""}</span>
              <input className="input" type="date" value={pay} onChange={(e) => setPay(e.target.value)} aria-label="Pay date" /></label>
            <div><Button onClick={async () => { setErr(null); try { setPv(await contracts.previewExport(body())); } catch (e) { setErr(errMsg(e)); } }} data-testid="exp-preview">Preview</Button></div>
          </div>
          {pv && (
            <div data-testid="exp-preview-out">
              <p className="mb-2 text-sm">{pv.po_count} POs · {usd(pv.total, 2)} · {pv.files.length} file(s)</p>
              {pv.files.map((f) => (
                <details key={f.name} open={pv.files.length === 1} className="mb-2"><summary className="text-sm font-medium">{f.name} ({f.lines} lines)</summary>
                  <pre className="overflow-auto rounded p-2 text-xs" style={{ background: "var(--surface-2)", maxHeight: 240 }}>{f.head}</pre></details>))}
            </div>
          )}
          <div className="mt-3 flex justify-between">
            <Button onClick={() => setStep(1)}>Back</Button>
            <Button variant="primary" disabled={!pv} data-testid="exp-create" onClick={async () => {
              try {
                const x = await contracts.createExport(body());
                toast.success(`Export ${x.batch_number} created`);
                await contracts.downloadExport(x.id);
                setStep(0); setRows(null); setPv(null); onExported();
              } catch (e) { setErr(errMsg(e)); }
            }}>Export & download</Button>
          </div>
        </>
      )}
    </Card>
  );
}

export function AcctSettingsCard() {
  const toast = useToast();
  const st = useAsync(() => contracts.acctSettings(), []);
  const [s, setS] = useState<AcctSettings | null>(null);
  useEffect(() => { if (st.data) setS(st.data); }, [st.data]);
  if (!s) return <Loading variant="text" />;
  const inp = (k: "ap_account" | "po_account" | "default_expense_account" | "sage_category", label: string) => (
    <label className="block min-w-0 text-sm"><span className="mb-1 block">{label}</span><input className="input" value={s[k]} onChange={(e) => setS({ ...s, [k]: e.target.value })} aria-label={label} /></label>);
  return (
    <Card title="Accounting settings (PO export)">
      <div data-testid="acct-settings">
        <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block min-w-0 text-sm"><span className="mb-1 block">Default format</span>
            <select className="input" aria-label="Default format" value={s.po_export_format} onChange={(e) => setS({ ...s, po_export_format: e.target.value as ExportFormat })}>
              {s.formats.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
          <label className="block min-w-0 text-sm"><span className="mb-1 block">File grouping</span>
            <select className="input" aria-label="File grouping" value={s.file_grouping} onChange={(e) => setS({ ...s, file_grouping: e.target.value as FileGrouping })}>
              {s.groupings.map((g) => <option key={g}>{g}</option>)}</select></label>
          {inp("po_account", "QuickBooks PO account")}{inp("default_expense_account", "Default expense account")}{inp("sage_category", "Sage category")}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.use_pay_date} onChange={(e) => setS({ ...s, use_pay_date: e.target.checked })} /> Use pay date as transaction date</label>
          <Button variant="primary" size="sm" data-testid="save-acct" onClick={async () => {
            try { const { formats: _f, groupings: _g, ...rest } = s; void _f; void _g; setS(await contracts.saveAcctSettings(rest)); toast.success("Saved"); }
            catch (e) { toast.error("Could not save", errMsg(e)); }
          }}>Save</Button>
        </div>
      </div>
    </Card>
  );
}
