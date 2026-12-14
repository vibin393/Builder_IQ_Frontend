"use client";

import { Fragment, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, Field, Modal } from "@/components/ui";
import { budget } from "@/lib/pkg/pkg_budget";
import type { BidScope, Bids, QuoteKind, QuoteRow } from "@/types/pkg/pkg_budget";

import { Grid, INPUT_BG, LINKED_FG, SECTION_ROW, usd } from "./common";

/** "Bid Selection": one row per scope, pick the bidder carried in the budget. */
export function BidSelectionTab({ cid, bids, onChange, busy: reloading = false }: { cid: string; bids: Bids; onChange: () => void; busy?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  if (!bids.scopes.length) return <EmptyState title="No scopes yet" hint="Import the budget workbook to load scopes and bids." />;
  const cats: string[] = [];
  bids.scopes.forEach((s) => { if (!cats.includes(s.category)) cats.push(s.category); });
  const choose = async (s: BidScope, quoteId: string) => {
    setBusy(s.id);
    try {
      const r = await budget.select(cid, s.id, quoteId || null);
      toast.success(`${s.name}: carried bidder changed`, `Construction budget now ${usd(r.construction_total)}`);
      onChange();
    } catch (e) {
      toast.error("Could not change bidder", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card title="Bid selection — change a bidder and every lot, release and the project budget re-price" padded={false}>
      <Grid maxHeight={720}>
        <thead><tr><th>Code</th><th>Scope</th><th>Bidder carried in budget</th><th>Notes</th>
          {bids.columns.map((c) => <th key={c.key} className="num">{c.key}</th>)}</tr></thead>
        <tbody data-testid="selection-body">
          {cats.map((cat) => (
            <Fragment key={cat}>
              <tr><td colSpan={bids.columns.length + 4} style={SECTION_ROW}>{cat}</td></tr>
              {bids.scopes.filter((s) => s.category === cat).map((s) => (
                <tr key={s.id} data-testid={`sel-${s.code}`}>
                  <td>{s.code}</td><td className="font-medium">{s.name}</td>
                  <td style={INPUT_BG}>
                    <select className="bg-transparent" style={{ maxWidth: 260 }} value={s.selected_quote_id ?? ""} disabled={reloading || busy === s.id}
                      aria-label={`Carried bidder for ${s.name}`} onChange={(e) => choose(s, e.target.value)}>
                      <option value="">(none selected)</option>
                      {s.quotes.map((q) => <option key={q.id} value={q.id}>{q.is_preferred ? "★ " : ""}{q.bidder}</option>)}
                    </select>
                  </td>
                  <td className="text-xs" style={{ color: "var(--fg-muted)", maxWidth: 260, whiteSpace: "normal" }}>{s.selection_notes}</td>
                  {bids.columns.map((c) => <td key={c.key} className="num" style={LINKED_FG}>{usd(s.carried_prices[c.key])}</td>)}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </Grid>
    </Card>
  );
}

/** "Bid Data" / leveling: every bidder's per-house price by plan-elevation; low bid highlighted. */
export function BidDataTab({ cid, bids, onChange }: { cid: string; bids: Bids; onChange: () => void }) {
  const toast = useToast();
  const [scopeId, setScopeId] = useState(bids.scopes[0]?.id ?? "");
  const [editing, setEditing] = useState<QuoteRow | "new" | null>(null);
  const s = bids.scopes.find((x) => x.id === scopeId);
  if (!s) return <EmptyState title="No scopes yet" />;
  const del = async (q: QuoteRow) => {
    await budget.deleteQuote(q.id);
    toast.success(`Removed ${q.bidder}`);
    onChange();
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select className="input" style={{ width: 320 }} value={scopeId} onChange={(e) => setScopeId(e.target.value)} aria-label="Scope">
          {bids.scopes.map((x) => <option key={x.id} value={x.id}>{x.code} {x.name} ({x.quotes.length})</option>)}
        </select>
        <Button size="sm" variant="primary" onClick={() => setEditing("new")}>Add bidder / allowance</Button>
      </div>
      <Card title={`${s.code} ${s.name} — ${s.category}`} padded={false}>
        <Grid>
          <thead><tr><th>Bidder</th><th>Kind</th>{bids.columns.map((c) => <th key={c.key} className="num">{c.key}</th>)}<th>Source</th><th /></tr></thead>
          <tbody data-testid="bid-data-body">
            {s.quotes.map((q) => (
              <tr key={q.id} style={q.selected ? { background: "var(--ok-soft)" } : undefined}>
                <td className="font-medium">{q.is_preferred ? "★ " : ""}{q.bidder} {q.selected && <Badge tone="ok">carried</Badge>}</td>
                <td><Badge>{q.kind}</Badge></td>
                {bids.columns.map((c) => {
                  const low = s.low[c.key] != null && q.kind === "bid" && q.prices[c.key] === s.low[c.key];
                  return <td key={c.key} className="num" style={low ? { fontWeight: 700, color: "var(--ok)" } : INPUT_BG}>
                    {q.priced[c.key] ? usd(q.prices[c.key]) : "—"}</td>;
                })}
                <td className="text-xs" style={{ maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis" }} title={q.source ?? ""}>{q.source}</td>
                <td className="whitespace-nowrap">
                  <Button size="sm" onClick={() => setEditing(q)}>Edit</Button>
                  {!q.selected && <Button size="sm" variant="danger" onClick={() => del(q)}>Delete</Button>}
                </td>
              </tr>
            ))}
            <tr style={{ background: "var(--surface-2)" }}><td>Low complete bid</td><td />
              {bids.columns.map((c) => <td key={c.key} className="num">{usd(s.low[c.key])}</td>)}<td colSpan={2} /></tr>
            <tr><td>Carried vs low</td><td />
              {bids.columns.map((c) => <td key={c.key} className="num">{s.low[c.key] == null ? "—" : usd(s.carried_prices[c.key] - (s.low[c.key] ?? 0))}</td>)}<td colSpan={2} /></tr>
          </tbody>
        </Grid>
      </Card>
      {editing && <QuoteModal cid={cid} scope={s} bids={bids} quote={editing === "new" ? null : editing}
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChange(); }} />}
    </div>
  );
}

function QuoteModal({ cid, scope, bids, quote, onClose, onSaved }: {
  cid: string; scope: BidScope; bids: Bids; quote: QuoteRow | null; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const [bidder, setBidder] = useState(quote?.bidder ?? "");
  const [kind, setKind] = useState<QuoteKind>(quote?.kind ?? "bid");
  const [source, setSource] = useState(quote?.source ?? "");
  const [prices, setPrices] = useState<Record<string, string>>(
    Object.fromEntries(bids.columns.map((c) => [c.key, quote && quote.priced[c.key] ? String(quote.prices[c.key]) : ""])));
  const [all, setAll] = useState("");
  const body = () => bids.columns.filter((c) => prices[c.key] !== "").map((c) => ({
    plan_id: c.plan_id, elevation_id: c.elevation_id, amount: Number(prices[c.key]),
  }));
  const save = async () => {
    try {
      if (quote) {
        await budget.updateQuote(quote.id, { bidder, kind, source: source || null });
        await budget.putPrices(quote.id, body());
      } else {
        await budget.createQuote(cid, { scope_id: scope.id, bidder, kind, source: source || null, prices: body() });
      }
      toast.success("Bid saved");
      onSaved();
    } catch (e) {
      toast.error("Could not save", e instanceof Error ? e.message : undefined);
    }
  };
  return (
    <Modal open title={quote ? `Edit ${quote.bidder}` : `New bidder — ${scope.name}`} onClose={onClose}>
      <div className="space-y-3">
        <Field label="Bidder"><input className="input" value={bidder} onChange={(e) => setBidder(e.target.value)} aria-label="Bidder name" /></Field>
        <Field label="Kind">
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as QuoteKind)}>
            <option value="bid">Bid</option><option value="allowance">Allowance</option><option value="none">None / not in base</option><option value="included">Included elsewhere</option>
          </select>
        </Field>
        <Field label="Source (proposal file)"><input className="input" value={source} onChange={(e) => setSource(e.target.value)} /></Field>
        <div className="flex items-end gap-2">
          <Field label="Same price for all"><input className="input" type="number" value={all} onChange={(e) => setAll(e.target.value)} aria-label="Price for all" /></Field>
          <Button size="sm" onClick={() => setPrices(Object.fromEntries(bids.columns.map((c) => [c.key, all])))}>Fill</Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {bids.columns.map((c) => (
            <label key={c.key} className="text-xs">{c.key}
              <input className="input" type="number" style={INPUT_BG} value={prices[c.key]} aria-label={`Price ${c.key}`}
                onChange={(e) => setPrices({ ...prices, [c.key]: e.target.value })} />
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!bidder.trim()} onClick={save}>Save</Button></div>
      </div>
    </Modal>
  );
}
