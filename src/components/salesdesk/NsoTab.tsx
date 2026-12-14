"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, Modal, StatusBadge, day } from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useAsync } from "@/lib/hooks";
import { salesdesk } from "@/lib/pkg/pkg_salesdesk";
import type { Nso, NsoCostLine, NsoStatus } from "@/types/pkg/pkg_salesdesk";

import { Mini, Muted, NumInput, SubTabs, Toolbar, errMsg, label, usd } from "./common";

const PIPE: { key: NsoStatus | "all"; label: string }[] = [
  { key: "pending", label: "Pending" }, { key: "estimating", label: "Estimating" }, { key: "pricing", label: "Pricing" },
  { key: "buyer_acceptance", label: "Buyer acceptance" }, { key: "production", label: "Production" },
  { key: "termination_requested", label: "Termination requested" }, { key: "terminated", label: "Terminated" }, { key: "all", label: "All" },
];
const CATS = ["structural", "interior", "exterior", "electrical", "plumbing", "flooring", "appliance", "kitchen", "bathroom", "heating", "landscaping", "technology", "other"];

/** Buildtopia NSO list + lot matrix: non-standard option requests through estimating, pricing, buyer acceptance, production. */
export function NsoTab({ cid }: { cid: string }) {
  const [st, setSt] = useState<NsoStatus | "all">("pending");
  const list = useAsync(() => salesdesk.nsos({ community_id: cid, status: st === "all" ? undefined : st }), [cid, st]);
  const matrix = useAsync(() => salesdesk.nsoLotMatrix(cid), [cid, st]);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const counts = list.data ? { ...list.data.counts, all: Object.values(list.data.counts).reduce((a, b) => a + b, 0) } : undefined;
  return (
    <div className="space-y-5">
      <Card title="NSO list" action={<Button variant="primary" size="sm" onClick={() => setAdding(true)} data-testid="nso-new">New NSO</Button>} padded={false}>
        <div className="px-4 pt-3"><SubTabs testid="nso-tab" tabs={PIPE} active={st} onChange={setSt} counts={counts} /></div>
        {list.error && <ErrorNote message={list.error} />}
        {!list.data ? <Loading /> : (
          <DataTable empty="No NSOs listed." columns={[
            { key: "d", label: "Create date" }, { key: "l", label: "Lot #" }, { key: "a", label: "Address" }, { key: "p", label: "Prospect / buyer" },
            { key: "n", label: "NSO #" }, { key: "s", label: "Status" }, { key: "c", label: "Option category" },
            { key: "r", label: "Requested description" }, { key: "pr", label: "Price", align: "right" }, { key: "x", label: "" },
          ]}>
            {list.data.rows.map((n) => (
              <tr key={n.id} data-testid={`nso-row-${n.number}`}>
                <td>{day(n.created_at)}</td><td>{n.lot_number ?? "—"}</td><td>{n.address ?? "—"}</td><td>{n.prospect_buyer ?? "—"}</td>
                <td className="font-medium">{n.number}</td><td><StatusBadge status={n.status} /></td><td>{label(n.category)}</td>
                <td className="max-w-xs truncate">{n.requested_description}</td><td className="num">{usd(n.price)}</td>
                <td><Button size="sm" onClick={() => setOpenId(n.id)} data-testid={`nso-open-${n.number}`}>Open</Button></td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>
      <Card title="NSO lot matrix" padded={false}>
        {!matrix.data ? <Loading /> : (
          <DataTable empty="No lots." columns={[{ key: "l", label: "Lot" }, { key: "a", label: "Address" }, { key: "j", label: "Home" }, { key: "s", label: "SPEC" }, { key: "n", label: "NSOs" }]}>
            {matrix.data.filter((r) => r.nso_total > 0 || r.spec_status).map((r) => (
              <tr key={r.lot_id}><td>{r.lot_number}</td><td>{r.address ?? "—"}</td><td>{r.job_number ? `${r.job_number} · ${r.job_status}` : "—"}</td>
                <td>{r.spec_status ?? "—"}</td>
                <td>{Object.entries(r.nso_counts).map(([k, v]) => <span key={k} className="mr-1"><Badge>{label(k)} {v}</Badge></span>)}</td></tr>
            ))}
          </DataTable>
        )}
      </Card>
      <NewNsoModal cid={cid} open={adding} onClose={() => setAdding(false)} onDone={(id) => { setAdding(false); list.reload(); setOpenId(id); }} />
      {openId && <NsoDetail id={openId} onClose={() => { setOpenId(null); list.reload(); }} />}
    </div>
  );
}

function NewNsoModal({ cid, open, onClose, onDone }: { cid: string; open: boolean; onClose: () => void; onDone: (id: string) => void }) {
  const toast = useToast();
  const lots = useAsync(() => (open ? salesdesk.nsoLotMatrix(cid) : Promise.resolve([])), [cid, open]);
  const [lot, setLot] = useState(""); const [cat, setCat] = useState("other"); const [desc, setDesc] = useState("");
  async function save() {
    try { const n = await salesdesk.createNso({ lot_id: lot, category: cat, requested_description: desc }); toast.success(`NSO #${n.number} created`); setDesc(""); onDone(n.id); }
    catch (e) { toast.error("Could not create NSO", errMsg(e)); }
  }
  return (
    <Modal open={open} title="New NSO request" onClose={onClose}>
      <div className="space-y-3">
        <Field label="Lot">
          <select className="input w-full" value={lot} onChange={(e) => setLot(e.target.value)} data-testid="nso-lot">
            <option value="">— lot —</option>
            {(lots.data ?? []).map((l) => <option key={l.lot_id} value={l.lot_id}>Lot {l.lot_number}{l.job_number ? ` · ${l.job_number}` : ""}</option>)}
          </select>
        </Field>
        <Field label="Option category">
          <select className="input w-full" value={cat} onChange={(e) => setCat(e.target.value)} data-testid="nso-cat">{CATS.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>
        </Field>
        <Field label="Requested description"><textarea className="input w-full" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} data-testid="nso-desc" /></Field>
        <Button variant="primary" onClick={save} data-testid="nso-create">Create</Button>
      </div>
    </Modal>
  );
}

function NsoDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const toast = useToast();
  const [n, setN] = useState<Nso | null>(null);
  const [lines, setLines] = useState<NsoCostLine[]>([]);
  const [markup, setMarkup] = useState<string>("");
  const [price, setPrice] = useState<string>("");
  const [quoted, setQuoted] = useState<string>("");
  const [code, setCode] = useState("");
  const ests = useAsync(() => salesdesk.nsoEstimates(id), [id]);
  const load = (x: Nso) => { setN(x); setLines(x.cost_lines ?? []); setMarkup(x.markup_pct?.toString() ?? ""); setPrice(x.price?.toString() ?? ""); setQuoted(x.quoted_description ?? ""); };
  useEffect(() => { salesdesk.nso(id).then(load); }, [id]);
  async function run(p: Promise<Nso>, msg: string) {
    try { load(await p); toast.success(msg); } catch (e) { toast.error("Failed", errMsg(e)); }
  }
  if (!n) return null;
  const locked = n.status === "production" || n.status === "terminated";
  return (
    <Modal open title={`NSO #${n.number} — lot ${n.lot_number ?? "?"}`} onClose={onClose}>
      <div className="max-h-[70vh] space-y-3 overflow-auto text-sm" data-testid="nso-detail">
        <div className="flex items-center gap-2"><StatusBadge status={n.status} /> <Muted>{label(n.category)} · {n.prospect_buyer ?? "no buyer"}</Muted></div>
        <p><b>Requested:</b> {n.requested_description}</p>
        <Field label="Quoted description"><textarea className="input w-full" rows={2} value={quoted} disabled={locked} onChange={(e) => setQuoted(e.target.value)} /></Field>
        <div>
          <p className="mb-1 font-medium">Cost lines</p>
          {lines.map((l, i) => (
            <div key={i} className="mb-1 flex gap-1">
              <input className="input flex-1" placeholder="Description" value={l.description ?? ""} disabled={locked} data-testid={`nso-line-desc-${i}`}
                onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
              <NumInput width={70} value={l.quantity} testid={`nso-line-qty-${i}`} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: Number(v) } : x)))} />
              <NumInput width={100} value={l.unit_cost} testid={`nso-line-cost-${i}`} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, unit_cost: Number(v) } : x)))} />
              <Button size="sm" variant="ghost" onClick={() => setLines(lines.filter((_, j) => j !== i))} disabled={locked}>×</Button>
            </div>
          ))}
          {!locked && <Button size="sm" onClick={() => setLines([...lines, { cost_code_id: null, vendor_id: null, description: "", quantity: 1, unit_cost: 0 }])} data-testid="nso-line-add">Add line</Button>}
          <Toolbar>
            <Mini label="Markup %"><NumInput width={80} value={markup} onChange={setMarkup} testid="nso-markup" /></Mini>
            <Button size="sm" disabled={locked} onClick={() => run(salesdesk.costLines(n.id, lines, markup === "" ? null : Number(markup), true), "Costed and priced")} data-testid="nso-cost-save">Save costs → price</Button>
            <Muted>Cost {usd(n.cost, 2)}{n.suggested_price !== null ? ` · suggested ${usd(n.suggested_price, 2)}` : ""}</Muted>
          </Toolbar>
        </div>
        <Toolbar>
          <Mini label="Price to buyer"><NumInput width={120} value={price} onChange={setPrice} testid="nso-price" /></Mini>
          <Button size="sm" disabled={locked} onClick={() => run(salesdesk.patchNso(n.id, { price: price === "" ? null : Number(price), quoted_description: quoted || null }), "Saved")} data-testid="nso-save">Save price</Button>
        </Toolbar>
        <Toolbar>
          <Mini label="Estimate">
            <select className="input" value={n.estimate_id ?? ""} onChange={(e) => run(salesdesk.linkEstimate(n.id, e.target.value || null), "Estimate linked")} data-testid="nso-est">
              <option value="">— none —</option>
              {(ests.data ?? []).map((e) => <option key={e.id} value={e.id}>{e.title} ({e.status})</option>)}
            </select>
          </Mini>
          {!ests.data?.length && <Muted>No estimates on this job yet.</Muted>}
        </Toolbar>
        <div className="flex flex-wrap gap-1">
          {n.allowed.map((to) => (
            <Button key={to} size="sm" variant={to.startsWith("termin") ? "ghost" : "primary"} data-testid={`nso-to-${to}`} onClick={() => {
              const note = to.startsWith("termin") ? prompt("Reason?") ?? "" : undefined;
              if (note === "") return;
              run(salesdesk.transition(n.id, to, note), `Moved to ${label(to)}`);
            }}>→ {label(to)}</Button>
          ))}
        </div>
        {!n.option_id ? (
          <Toolbar>
            <Mini label="Promote to standard option — code"><input className="input" value={code} onChange={(e) => setCode(e.target.value)} data-testid="nso-promote-code" /></Mini>
            <Button size="sm" onClick={async () => {
              try { const r = await salesdesk.promote(n.id, { code }); toast.success(`Option ${r.code} created`); load(await salesdesk.nso(n.id)); }
              catch (e) { toast.error("Could not promote", errMsg(e)); }
            }} data-testid="nso-promote">Promote</Button>
          </Toolbar>
        ) : <Badge tone="ok">Promoted to a standard option</Badge>}
        <div>
          <p className="mb-1 font-medium">History</p>
          {(n.events ?? []).map((e, i) => <div key={i} className="text-xs">{day(e.at)} — {e.from ? `${label(e.from)} → ` : ""}{label(e.to)}{e.note ? `: ${e.note}` : ""}</div>)}
        </div>
      </div>
    </Modal>
  );
}
