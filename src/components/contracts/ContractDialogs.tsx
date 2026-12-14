"use client";

import { useState } from "react";

import { Button } from "@/components/Button";
import { errMsg, Select } from "@/components/contracts/common";
import { useToast } from "@/components/Toast";
import { ErrorNote, Field, Modal } from "@/components/ui";
import { contracts } from "@/lib/pkg/pkg_contracts";
import type { Contract, ContractKind, Lookups, SeedResult } from "@/types/pkg/pkg_contracts";

/** New trade contract (header only; prices are edited on the detail page). */
export function NewContractDialog({ open, onClose, lookups, communityId, onCreated }: {
  open: boolean; onClose: () => void; lookups: Lookups; communityId: string; onCreated: (c: Contract) => void;
}) {
  const [cid, setCid] = useState(communityId);
  const [vendor, setVendor] = useState("");
  const [scope, setScope] = useState("");
  const [cc, setCc] = useState("");
  const [phase, setPhase] = useState("");
  const [kind, setKind] = useState<ContractKind>("turnkey");
  const [rank, setRank] = useState("1");
  const [eff, setEff] = useState("");
  const [exp, setExp] = useState("");
  const [trade, setTrade] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setErr(null);
    try {
      const c = await contracts.create({
        community_id: cid, vendor_id: vendor, scope_id: scope || null, cost_code_id: cc || (scope ? lookups.scopes.find((s) => s.id === scope)?.cost_code_id ?? null : null),
        phase_id: phase || null, kind, order_rank: Number(rank), effective_on: eff || null, expires_on: exp || null,
        trade_name: trade || null, prices: [],
      });
      onCreated(c);
    } catch (e) { setErr(errMsg(e)); }
  };
  return (
    <Modal open={open} title="New trade contract" onClose={onClose}>
      <div className="grid grid-cols-2 gap-3" data-testid="new-contract-form">
        <Field label="Community"><Select label="Community" value={cid} onChange={setCid} width={200}>
          {lookups.communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Phase (optional)"><Select label="Phase" value={phase} onChange={setPhase} width={200}>
          <option value="">All phases</option>
          {lookups.phases.filter((p) => p.community_id === cid).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label="Trade partner"><Select label="Vendor" value={vendor} onChange={setVendor} width={200} testid="nc-vendor">
          <option value="">Choose…</option>
          {lookups.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select></Field>
        <Field label="Trade scope (budget)"><Select label="Scope" value={scope} onChange={setScope} width={200}>
          <option value="">—</option>
          {lookups.scopes.map((s) => <option key={s.id} value={s.id}>{s.code} {s.name}</option>)}</Select></Field>
        <Field label="Trade / activity code"><Select label="Cost code" value={cc} onChange={setCc} width={200}>
          <option value="">{scope ? "From scope" : "—"}</option>
          {lookups.cost_codes.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}</Select></Field>
        <Field label="Trade name"><input className="input" value={trade} onChange={(e) => setTrade(e.target.value)} placeholder="Defaults to scope / code" /></Field>
        <Field label="Kind"><Select label="Kind" value={kind} onChange={(v) => setKind(v as ContractKind)} width={200}>
          <option value="turnkey">Turnkey (per plan)</option><option value="uom">Unit of measure</option></Select></Field>
        <Field label="Order"><Select label="Order" value={rank} onChange={setRank} width={200}>
          <option value="1">Primary (1st source)</option><option value="2">Secondary (2nd source)</option><option value="3">3rd source</option></Select></Field>
        <Field label="Effective"><input className="input" type="date" value={eff} onChange={(e) => setEff(e.target.value)} /></Field>
        <Field label="Expires"><input className="input" type="date" value={exp} onChange={(e) => setExp(e.target.value)} /></Field>
      </div>
      {err && <div className="mt-3"><ErrorNote message={err} /></div>}
      <div className="mt-4 flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!vendor || !cid} onClick={save} data-testid="nc-save">Create contract</Button>
      </div>
    </Modal>
  );
}

/** Seed turnkey contracts from the community budget's carried bids (P2 Bid Selection). */
export function SeedDialog({ open, onClose, lookups, communityId, onDone }: {
  open: boolean; onClose: () => void; lookups: Lookups; communityId: string; onDone: () => void;
}) {
  const toast = useToast();
  const [status, setStatus] = useState<"draft" | "accepted">("draft");
  const [res, setRes] = useState<SeedResult | null>(null);
  const [vmap, setVmap] = useState<Record<string, string>>({});
  const run = async (dry: boolean) => {
    try {
      const r = await contracts.seedFromBudget({ community_id: communityId, status, dry_run: dry,
        vendor_map: Object.fromEntries(Object.entries(vmap).filter(([, v]) => v)) });
      setRes(r);
      if (!dry) { toast.success(`Created ${r.created.length} contracts`); onDone(); }
    } catch (e) { toast.error("Seeding failed", errMsg(e)); }
  };
  return (
    <Modal open={open} title="Contracts from carried bids" onClose={onClose}>
      <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
        One turnkey contract per carried bid in the community budget, priced per plan and elevation. Bids already
        under contract are skipped; map bidders that are not in the vendor directory.
      </p>
      <div className="mb-3 flex items-center gap-2">
        <Select label="Status" value={status} onChange={(v) => setStatus(v as "draft")} width={160}>
          <option value="draft">as draft</option><option value="accepted">as accepted</option></Select>
        <Button onClick={() => run(true)} data-testid="seed-preview">Preview</Button>
        <Button variant="primary" onClick={() => run(false)} data-testid="seed-commit">Create contracts</Button>
      </div>
      {res && (
        <div className="max-h-80 overflow-auto text-sm" data-testid="seed-result">
          <p className="font-medium">{res.dry_run ? "Would create" : "Created"} {res.created.length}</p>
          <ul className="mb-2 ml-4 list-disc">{res.created.map((c) => <li key={c.scope}>{c.scope} — {c.bidder} ({c.prices} prices)</li>)}</ul>
          <p className="font-medium">Skipped {res.skipped.length}</p>
          <ul className="ml-4 list-disc">{res.skipped.map((s) => (
            <li key={s.scope}>{s.scope}: {s.reason}{s.scope_id && (
              <select className="input ml-2" style={{ width: 200 }} aria-label={`Vendor for ${s.scope}`} value={vmap[s.scope_id] ?? ""}
                onChange={(e) => setVmap({ ...vmap, [s.scope_id!]: e.target.value })}>
                <option value="">map {s.bidder} to…</option>
                {lookups.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>)}</li>))}</ul>
        </div>
      )}
    </Modal>
  );
}
