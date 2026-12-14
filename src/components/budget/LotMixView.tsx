"use client";

import { useMemo, useRef, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, ErrorNote, Loading, StatTile } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { budget } from "@/lib/pkg/pkg_budget";
import type { LotRowPatch, MixLot, MixSummary } from "@/types/pkg/pkg_budget";

import { Grid, INPUT_BG, n0, SUBTOTAL_ROW } from "./common";

/** P1: the community's lot mix — plot plans/elevations onto lots and see the product mix. */
export function LotMixView({ cid }: { cid: string }) {
  const mix = useAsync(() => budget.lotMix(cid), [cid]);
  const summary = useAsync(() => budget.mixSummary(cid), [cid]);
  const toast = useToast();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [release, setRelease] = useState<string>("all");
  const [edits, setEdits] = useState<Record<string, LotRowPatch>>({});
  const [plot, setPlot] = useState({ plan_id: "", elevation_id: "", is_reversed: "", color_scheme: "", is_model: "", phase_id: "" });
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = () => { mix.reload(); summary.reload(); setEdits({}); };
  const lots = mix.data?.lots ?? [];
  const plans = mix.data?.plans ?? [];
  const releases = useMemo(() => {
    const seen = new Map<string, string>();
    lots.forEach((l) => seen.set(l.release_key, l.release));
    return [...seen.entries()];
  }, [lots]);
  const shown = release === "all" ? lots : lots.filter((l) => l.release_key === release);
  const planById = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans]);

  const val = <K extends keyof MixLot>(l: MixLot, k: K): MixLot[K] =>
    (edits[l.id] && k in edits[l.id] ? (edits[l.id] as unknown as MixLot)[k] : l[k]);
  const edit = (l: MixLot, patch: Partial<LotRowPatch>) =>
    setEdits((e) => ({ ...e, [l.id]: { ...(e[l.id] ?? { id: l.id }), ...patch } }));

  const save = async () => {
    await budget.saveLotRows(cid, Object.values(edits));
    toast.success(`Saved ${Object.keys(edits).length} lot(s)`);
    reload();
  };
  const applyPlot = async () => {
    const body: Record<string, unknown> = { lot_ids: [...sel] };
    if (plot.plan_id) body.plan_id = plot.plan_id;
    if (plot.elevation_id) body.elevation_id = plot.elevation_id;
    if (plot.is_reversed) body.is_reversed = plot.is_reversed === "yes";
    if (plot.is_model) body.is_model = plot.is_model === "yes";
    if (plot.color_scheme) body.color_scheme = plot.color_scheme;
    if (plot.phase_id) body.phase_id = plot.phase_id;
    const r = await budget.plot(cid, body as never);
    toast.success(`Plotted ${r.updated} lot(s)`);
    setSel(new Set());
    reload();
  };
  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = await budget.importLotMix(cid, f);
      toast.success(`Imported ${r.rows} lots`, `${r.lots_created} new, ${r.lots_updated} updated`);
      reload();
    } catch (e) {
      toast.error("Import failed", e instanceof Error ? e.message : undefined);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  if (mix.error) return <ErrorNote message={mix.error} />;
  if (!mix.data) return <Loading />;
  const s = summary.data;
  const plotPlan = planById.get(plot.plan_id);
  const allShown = shown.length > 0 && shown.every((l) => sel.has(l.id));

  return (
    <div className="space-y-5">
      {s && <SummaryBlocks s={s} />}

      <Card
        title={`Mix by lot (${lots.length})`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select className="input" style={{ width: 160 }} value={release} onChange={(e) => setRelease(e.target.value)} aria-label="Release filter">
              <option value="all">All releases</option>
              {releases.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select>
            <input ref={fileRef} type="file" accept=".xlsx,.xlsm" hidden data-testid="mix-file" onChange={(e) => onImport(e.target.files?.[0])} />
            <Button size="sm" icon="upload" onClick={() => fileRef.current?.click()}>Import product mix</Button>
            <Button size="sm" variant="primary" disabled={!Object.keys(edits).length} onClick={save}>
              Save {Object.keys(edits).length ? `(${Object.keys(edits).length})` : ""}
            </Button>
          </div>
        }
        padded={false}
      >
        {sel.size > 0 && (
          <div className="flex flex-wrap items-end gap-2 px-4 py-3" style={{ background: "var(--brand-soft)" }} data-testid="plot-bar">
            <strong className="mr-2 text-sm">Plot {sel.size} lot(s):</strong>
            <select className="input" style={{ width: 120 }} value={plot.plan_id} aria-label="Plot plan"
              onChange={(e) => setPlot({ ...plot, plan_id: e.target.value, elevation_id: "" })}>
              <option value="">Plan…</option>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </select>
            <select className="input" style={{ width: 110 }} value={plot.elevation_id} aria-label="Plot elevation" disabled={!plotPlan}
              onChange={(e) => setPlot({ ...plot, elevation_id: e.target.value })}>
              <option value="">Elev…</option>
              {plotPlan?.elevations.map((e) => <option key={e.id} value={e.id}>{e.code}</option>)}
            </select>
            <select className="input" style={{ width: 120 }} value={plot.is_reversed} aria-label="Plot handing"
              onChange={(e) => setPlot({ ...plot, is_reversed: e.target.value })}>
              <option value="">Handing…</option><option value="no">Standard</option><option value="yes">Reversed (R)</option>
            </select>
            <input className="input" style={{ width: 100 }} placeholder="Scheme" aria-label="Plot scheme" value={plot.color_scheme}
              onChange={(e) => setPlot({ ...plot, color_scheme: e.target.value })} />
            <select className="input" style={{ width: 120 }} value={plot.is_model} aria-label="Plot model"
              onChange={(e) => setPlot({ ...plot, is_model: e.target.value })}>
              <option value="">Model?…</option><option value="yes">Model home</option><option value="no">Production</option>
            </select>
            <select className="input" style={{ width: 130 }} value={plot.phase_id} aria-label="Plot phase"
              onChange={(e) => setPlot({ ...plot, phase_id: e.target.value })}>
              <option value="">Phase…</option>
              {mix.data.phases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <Button size="sm" variant="primary" onClick={applyPlot}>Apply to selected</Button>
            <Button size="sm" onClick={() => setSel(new Set())}>Clear</Button>
          </div>
        )}
        <Grid maxHeight={620}>
          <thead>
            <tr>
              <th><input type="checkbox" aria-label="Select all" checked={allShown}
                onChange={() => setSel(allShown ? new Set() : new Set(shown.map((l) => l.id)))} /></th>
              <th>Release</th><th>Lot #</th><th>Plan</th><th>Elev</th><th>R</th><th>Code</th><th>Scheme</th>
              <th>Model</th><th className="num">Sq ft</th><th>Permit #</th><th>Status</th><th>Address</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => {
              const planId = val(l, "plan_id");
              const p = planId ? planById.get(planId) : undefined;
              const elevId = val(l, "elevation_id");
              const code = `${p?.code ?? ""}${p?.elevations.find((e) => e.id === elevId)?.code ?? ""}${val(l, "is_reversed") ? "R" : ""}`;
              return (
                <tr key={l.id} data-testid={`lot-${l.lot_number}`} style={edits[l.id] ? { outline: "1px dashed var(--warn)" } : undefined}>
                  <td><input type="checkbox" aria-label={`Select lot ${l.lot_number}`} checked={sel.has(l.id)}
                    onChange={() => { const n = new Set(sel); if (n.has(l.id)) n.delete(l.id); else n.add(l.id); setSel(n); }} /></td>
                  <td>{l.release}</td>
                  <td className="font-semibold">{l.lot_number}</td>
                  <td style={INPUT_BG}>
                    <select className="bg-transparent" value={planId ?? ""} aria-label={`Plan for lot ${l.lot_number}`}
                      onChange={(e) => {
                        const np = planById.get(e.target.value);
                        edit(l, { plan_id: e.target.value || null, elevation_id: null, square_feet: np?.square_feet ?? null });
                      }}>
                      <option value="">—</option>
                      {plans.map((pp) => <option key={pp.id} value={pp.id}>{pp.code}</option>)}
                    </select>
                  </td>
                  <td style={INPUT_BG}>
                    <select className="bg-transparent" value={elevId ?? ""} disabled={!p} aria-label={`Elevation for lot ${l.lot_number}`}
                      onChange={(e) => edit(l, { plan_id: planId, elevation_id: e.target.value || null })}>
                      <option value="">—</option>
                      {p?.elevations.map((e) => <option key={e.id} value={e.id}>{e.code}</option>)}
                    </select>
                  </td>
                  <td style={INPUT_BG}><input type="checkbox" aria-label={`Reversed lot ${l.lot_number}`} checked={!!val(l, "is_reversed")}
                    onChange={(e) => edit(l, { is_reversed: e.target.checked })} /></td>
                  <td className="font-mono">{code || "—"}</td>
                  <td style={INPUT_BG}><input className="w-14 bg-transparent" value={val(l, "color_scheme") ?? ""} aria-label={`Scheme lot ${l.lot_number}`}
                    onChange={(e) => edit(l, { color_scheme: e.target.value || null })} /></td>
                  <td style={INPUT_BG}><input type="checkbox" aria-label={`Model lot ${l.lot_number}`} checked={!!val(l, "is_model")}
                    onChange={(e) => edit(l, { is_model: e.target.checked })} /></td>
                  <td className="num" style={INPUT_BG}><input className="w-20 bg-transparent text-right" type="number" min={0}
                    value={val(l, "square_feet") ?? ""} placeholder={l.plan_sqft ? String(l.plan_sqft) : ""} aria-label={`Sq ft lot ${l.lot_number}`}
                    onChange={(e) => edit(l, { square_feet: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                  <td style={INPUT_BG}><input className="w-24 bg-transparent" value={val(l, "permit_number") ?? ""} aria-label={`Permit lot ${l.lot_number}`}
                    onChange={(e) => edit(l, { permit_number: e.target.value || null })} /></td>
                  <td>{l.status.replace("_", " ")}</td>
                  <td className="text-xs" style={{ color: "var(--fg-muted)" }}>{l.address ?? ""}</td>
                </tr>
              );
            })}
          </tbody>
        </Grid>
      </Card>
    </div>
  );
}

function SummaryBlocks({ s }: { s: MixSummary }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Homes" value={n0(s.total_homes)} />
        <StatTile label="Plotted" value={`${s.plotted} / ${s.total_homes}`} tone={s.plotted === s.total_homes ? "ok" : "warn"} />
        <StatTile label="Model homes" value={n0(s.models)} />
        <StatTile label="Reversed" value={n0(s.reversed)} />
        <StatTile label="Total living sq ft" value={n0(s.total_sqft)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Mix summary by plan" padded={false}>
          <Grid maxHeight={320}>
            <thead><tr><th>Plan</th><th className="num">Sq ft</th>{s.releases.map((r) => <th key={r.key} className="num">{r.name.replace("Phase ", "PH")}</th>)}<th className="num">Units</th><th className="num">Total SF</th></tr></thead>
            <tbody data-testid="mix-by-plan">
              {s.by_plan.map((p) => (
                <tr key={p.plan_code}><td>Plan {p.plan_code}</td><td className="num">{n0(p.plan_sqft)}</td>
                  {s.releases.map((r) => <td key={r.key} className="num">{p.by_release[r.key] ?? 0}</td>)}
                  <td className="num font-semibold">{p.units}</td><td className="num">{n0(p.total_sqft)}</td></tr>
              ))}
              <tr style={SUBTOTAL_ROW}><td>Total</td><td />
                {s.by_release.map((r) => <td key={r.key} className="num">{r.homes}</td>)}
                <td className="num">{s.total_homes}</td><td className="num">{n0(s.total_sqft)}</td></tr>
            </tbody>
          </Grid>
        </Card>
        <Card title="Elevation count by plan" padded={false}>
          <Grid maxHeight={320}>
            <thead><tr><th>Plan</th>{s.elevations.map((e) => <th key={e} className="num">Elev {e}</th>)}<th className="num">Total</th></tr></thead>
            <tbody>
              {s.by_elevation.map((p) => (
                <tr key={p.plan_code}><td>Plan {p.plan_code}</td>{s.elevations.map((e) => <td key={e} className="num">{p.counts[e] ?? 0}</td>)}<td className="num font-semibold">{p.total}</td></tr>
              ))}
            </tbody>
          </Grid>
        </Card>
        <Card title="Sq ft by release" padded={false}>
          <Grid maxHeight={320}>
            <thead><tr><th>Release</th><th className="num">Homes</th><th className="num">Plotted</th><th className="num">Sq ft</th></tr></thead>
            <tbody>
              {s.by_release.map((r) => <tr key={r.key}><td>{r.name}</td><td className="num">{r.homes}</td><td className="num">{r.plotted}</td><td className="num">{n0(r.sqft)}</td></tr>)}
              <tr style={SUBTOTAL_ROW}><td>Total</td><td className="num">{s.total_homes}</td><td className="num">{s.plotted}</td><td className="num">{n0(s.total_sqft)}</td></tr>
            </tbody>
          </Grid>
        </Card>
      </div>
    </>
  );
}
