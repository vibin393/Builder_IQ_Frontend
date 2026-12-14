"use client";

import { useState } from "react";

import { Button } from "@/components/Button";
import { Card, DataTable, ErrorNote, Field, Loading, Modal, StatusBadge, day } from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useAsync } from "@/lib/hooks";
import { salesdesk } from "@/lib/pkg/pkg_salesdesk";
import type { SpecRow } from "@/types/pkg/pkg_salesdesk";

import { Muted, NumInput, SubTabs, Toolbar, errMsg, today, usd } from "./common";

const TABS = [{ key: "current", label: "Current" }, { key: "sold", label: "Sold (PA)" }, { key: "terminated", label: "Terminated" }] as const;
type Tab = (typeof TABS)[number]["key"];

/** Buildtopia "SPECs": homes built without a buyer, price build-up, SPEC -> purchase agreement. */
export function SpecsTab({ cid }: { cid: string }) {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("current");
  const list = useAsync(() => salesdesk.specs(tab, cid), [tab, cid]);
  const log = useAsync(() => salesdesk.conversions(cid), [cid, tab]);
  const [adding, setAdding] = useState(false);
  const [converting, setConverting] = useState<SpecRow | null>(null);

  async function act(p: Promise<unknown>, msg: string) {
    try { await p; toast.success(msg); list.reload(); } catch (e) { toast.error("Failed", errMsg(e)); }
  }
  return (
    <div className="space-y-5">
      <Card title="SPECs" action={<Button variant="primary" size="sm" onClick={() => setAdding(true)} data-testid="spec-new">New SPEC</Button>} padded={false}>
        <div className="px-4 pt-3"><SubTabs testid="spec-tab" tabs={TABS} active={tab} onChange={setTab} counts={list.data?.counts} /></div>
        {list.error && <ErrorNote message={list.error} />}
        {!list.data ? <Loading /> : (
          <DataTable empty="No SPECs listed." columns={[
            { key: "l", label: "Lot" }, { key: "ad", label: "Address" }, { key: "p", label: "Plan" }, { key: "s", label: "SPEC status" },
            { key: "ac", label: "Accepted" }, { key: "cs", label: "Construction" }, { key: "b", label: "Base price", align: "right" },
            { key: "pr", label: "Premium", align: "right" }, { key: "o", label: "Options", align: "right" }, { key: "n", label: "NSOs", align: "right" },
            { key: "t", label: "Total price", align: "right" }, { key: "c", label: "Completion" }, { key: "x", label: "Actions" },
          ]}>
            {[...list.data.rows.map((r) => (
              <tr key={r.id} data-testid={`spec-row-${r.lot_number}`}>
                <td className="font-medium">{r.lot_number ?? r.job_number}</td><td>{r.address ?? "—"}</td>
                <td>{r.plan ?? "—"}{r.elevation ? ` ${r.elevation}` : ""}</td><td><StatusBadge status={r.status} /></td>
                <td>{day(r.accepted_on)}</td><td>{r.construction_status ? <StatusBadge status={r.construction_status} /> : "—"}</td>
                <td className="num" data-testid={`spec-base-${r.lot_number}`}>{usd(r.base_price)}</td>
                <td className="num">{usd(r.premium)}</td><td className="num">{usd(r.options)}</td><td className="num">{usd(r.nsos)}</td>
                <td className="num font-semibold">{usd(r.total)}</td><td>{day(r.completion_date)}</td>
                <td className="whitespace-nowrap">
                  {r.status === "proposed" && <Button size="sm" onClick={() => act(salesdesk.acceptSpec(r.id), "SPEC accepted")} data-testid={`spec-accept-${r.lot_number}`}>Accept</Button>}
                  {(r.status === "proposed" || r.status === "accepted") && (
                    <>
                      <Button size="sm" variant="primary" onClick={() => setConverting(r)} data-testid={`spec-convert-${r.lot_number}`}>Convert to PA</Button>
                      <Button size="sm" variant="ghost" onClick={() => { const why = prompt("Reason for terminating the SPEC?"); if (why) act(salesdesk.terminateSpec(r.id, why), "SPEC terminated"); }}>Terminate</Button>
                    </>
                  )}
                </td>
              </tr>
            )), list.data.rows.length ? (
              <tr key="tot" style={{ background: "var(--surface-2)", fontWeight: 600 }}>
                <td colSpan={6}>Total amount</td><td className="num">{usd(list.data.totals.base_price)}</td><td className="num">{usd(list.data.totals.premium)}</td>
                <td className="num">{usd(list.data.totals.options)}</td><td className="num">{usd(list.data.totals.nsos)}</td>
                <td className="num">{usd(list.data.totals.total)}</td><td colSpan={2} />
              </tr>
            ) : null]}
          </DataTable>
        )}
      </Card>
      {tab === "current" && list.data && list.data.rows.length > 0 && <BasePriceEditor rows={list.data.rows} onSaved={list.reload} />}
      <Card title="SPEC → purchase agreement log" padded={false}>
        {!log.data ? <Loading /> : (
          <DataTable empty="No SPECs converted yet." columns={[{ key: "d", label: "Converted" }, { key: "l", label: "Lot" }, { key: "j", label: "Job" }, { key: "b", label: "Buyer" }, { key: "t", label: "Total", align: "right" }]}>
            {log.data.map((c) => <tr key={c.id}><td>{day(c.converted_on)}</td><td>{c.lot_number ?? "—"}</td><td>{c.job_number}</td><td>{c.buyer ?? "—"}</td><td className="num">{usd(c.total_price)}</td></tr>)}
          </DataTable>
        )}
      </Card>
      <NewSpecModal cid={cid} open={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); list.reload(); }} />
      <ConvertModal spec={converting} onClose={() => setConverting(null)} onDone={() => { setConverting(null); list.reload(); log.reload(); }} />
    </div>
  );
}

function BasePriceEditor({ rows, onSaved }: { rows: SpecRow[]; onSaved: () => void }) {
  const toast = useToast();
  const [id, setId] = useState(rows[0]?.id ?? "");
  const [price, setPrice] = useState("");
  return (
    <Card title="Set SPEC base price">
      <Toolbar>
        <select className="input" value={id} onChange={(e) => setId(e.target.value)} data-testid="spec-price-pick">
          {rows.map((r) => <option key={r.id} value={r.id}>{r.lot_number ?? r.job_number} — {r.plan}</option>)}
        </select>
        <NumInput value={price} onChange={setPrice} testid="spec-price-in" width={140} />
        <Button onClick={async () => {
          try { await salesdesk.patchSpec(id, { base_price: price === "" ? null : Number(price) }); toast.success("Base price saved"); onSaved(); }
          catch (e) { toast.error("Failed", errMsg(e)); }
        }} data-testid="spec-price-save">Save</Button>
        <Muted>Blank = the lot price from Price Plans (or the plan default).</Muted>
      </Toolbar>
    </Card>
  );
}

function NewSpecModal({ cid, open, onClose, onDone }: { cid: string; open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const cands = useAsync(() => (open ? salesdesk.specCandidates(cid) : Promise.resolve([])), [cid, open]);
  const [pick, setPick] = useState("");
  const [accept, setAccept] = useState(true);
  async function save() {
    const c = cands.data?.find((x) => x.lot_id === pick);
    if (!c) return toast.error("Pick a lot");
    try {
      await salesdesk.createSpec(c.job_id ? { job_id: c.job_id, accept } : { lot_id: c.lot_id, accept });
      toast.success("SPEC created"); onDone();
    } catch (e) { toast.error("Could not create SPEC", errMsg(e)); }
  }
  return (
    <Modal open={open} title="New SPEC home" onClose={onClose}>
      <div className="space-y-3">
        <Field label="Lot" hint="Lots with a plan and no buyer. A home (job) is started if the lot has none.">
          <select className="input w-full" value={pick} onChange={(e) => setPick(e.target.value)} data-testid="spec-lot">
            <option value="">— choose a lot —</option>
            {(cands.data ?? []).map((c) => <option key={c.lot_id} value={c.lot_id}>Lot {c.lot_number} — {c.plan ?? "?"}{c.job_number ? ` (job ${c.job_number})` : " (new job)"}</option>)}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} /> Accepted as SPEC today</label>
        <Button variant="primary" onClick={save} data-testid="spec-create">Create SPEC</Button>
      </div>
    </Modal>
  );
}

function ConvertModal({ spec, onClose, onDone }: { spec: SpecRow | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const leads = useAsync(() => (spec ? salesdesk.leads() : Promise.resolve([])), [spec?.id]);
  const [mode, setMode] = useState<"lead" | "new">("new");
  const [lead, setLead] = useState("");
  const [fn, setFn] = useState(""); const [ln, setLn] = useState(""); const [email, setEmail] = useState("");
  const [signed, setSigned] = useState(today()); const [settle, setSettle] = useState("");
  async function save() {
    if (!spec) return;
    try {
      const r = await salesdesk.convertSpec(spec.id, {
        ...(mode === "lead" ? { lead_id: lead } : { buyer: { first_name: fn, last_name: ln, email: email || null } }),
        signed_date: signed || null, projected_settlement_on: settle || null,
      });
      toast.success("Purchase agreement created", `Total ${usd(r.total_price)}`); onDone();
    } catch (e) { toast.error("Could not convert", errMsg(e)); }
  }
  return (
    <Modal open={!!spec} title={`Convert SPEC lot ${spec?.lot_number ?? ""} to a purchase agreement`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm">Price: <b>{usd(spec?.total)}</b> (base {usd(spec?.base_price)} + premium {usd(spec?.premium)} + options {usd(spec?.options)} + NSOs {usd(spec?.nsos)})</p>
        <SubTabs tabs={[{ key: "new", label: "New buyer" }, { key: "lead", label: "From prospect" }] as const} active={mode} onChange={setMode} testid="conv-mode" />
        {mode === "lead" ? (
          <select className="input w-full" value={lead} onChange={(e) => setLead(e.target.value)} data-testid="conv-lead">
            <option value="">— prospect —</option>
            {(leads.data ?? []).map((l) => <option key={l.lead_id} value={l.lead_id}>{l.name}{l.type_code ? ` [${l.type_code}]` : ""}</option>)}
          </select>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <input className="input" placeholder="First name" value={fn} onChange={(e) => setFn(e.target.value)} data-testid="conv-fn" />
            <input className="input" placeholder="Last name" value={ln} onChange={(e) => setLn(e.target.value)} data-testid="conv-ln" />
            <input className="input col-span-2" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Field label="Signed date (blank = draft)"><input type="date" className="input w-full" value={signed} onChange={(e) => setSigned(e.target.value)} /></Field>
          <Field label="Projected settlement"><input type="date" className="input w-full" value={settle} onChange={(e) => setSettle(e.target.value)} data-testid="conv-settle" /></Field>
        </div>
        <Button variant="primary" onClick={save} data-testid="conv-save">Create purchase agreement</Button>
      </div>
    </Modal>
  );
}
