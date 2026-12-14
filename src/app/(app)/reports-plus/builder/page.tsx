"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { ExportButtons, ReportTable } from "@/components/rpt/ReportTable";
import { useToast } from "@/components/Toast";
import { Card, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { rpt } from "@/lib/pkg/pkg_reports";
import type { AdhocConfig, AdhocFilter, ReportResult } from "@/types/pkg/pkg_reports";

const OP_LABEL: Record<string, string> = {
  eq: "equals", ne: "not equal", contains: "contains", not_contains: "does not contain", starts: "starts with",
  gt: ">", gte: "≥", lt: "<", lte: "≤", in: "is one of (comma list)", empty: "is blank", not_empty: "is not blank",
  true: "is yes", false: "is no",
};
const NO_VALUE = new Set(["empty", "not_empty", "true", "false"]);

function Builder() {
  const sp = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const cat = useAsync(() => rpt.catalogue(), []);
  const [entity, setEntity] = useState("lots");
  const [cfg, setCfg] = useState<AdhocConfig>({ columns: [], filters: [], group_by: [], sort: [] });
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(sp.get("saved"));
  const [rep, setRep] = useState<ReportResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ent = cat.data?.entities.find((e) => e.key === entity);

  useEffect(() => {
    if (!savedId) return;
    rpt.savedGet(savedId).then((s) => {
      setEntity(s.entity); setCfg(s.config); setName(s.name); setShared(s.is_shared);
      rpt.adhocRun(s.entity, s.config, s.name).then(setRep).catch((e) => setErr(e.message));
    }).catch((e) => setErr(e.message));
  }, [savedId]);

  const pickEntity = (k: string) => {
    setEntity(k);
    const e = cat.data?.entities.find((x) => x.key === k);
    setCfg({ columns: e?.default_columns ?? [], filters: [], group_by: [], sort: [] });
    setRep(null);
    setSavedId(null);
  };
  useEffect(() => {
    if (ent && !cfg.columns.length && !savedId) setCfg((c) => ({ ...c, columns: ent.default_columns }));
  }, [ent, cfg.columns.length, savedId]);

  const toggleCol = (k: string) => setCfg((c) => ({ ...c, columns: c.columns.includes(k) ? c.columns.filter((x) => x !== k) : [...c.columns, k] }));
  const setFilter = (i: number, f: Partial<AdhocFilter>) => setCfg((c) => ({ ...c, filters: c.filters.map((x, j) => (j === i ? { ...x, ...f } : x)) }));

  const run = async () => {
    setBusy(true); setErr(null);
    try { setRep(await rpt.adhocRun(entity, cfg, name || undefined)); } catch (e) { setErr(e instanceof Error ? e.message : "Failed"); }
    setBusy(false);
  };
  const save = async () => {
    if (!name.trim()) { toast.error("Name the report first"); return; }
    try {
      const s = await rpt.saveReport({ name: name.trim(), entity, config: cfg, is_shared: shared }, savedId ?? undefined);
      setSavedId(s.id);
      router.replace(`/reports-plus/builder?saved=${s.id}`);
      toast.success("Report saved", s.name);
    } catch (e) { toast.error("Could not save", e instanceof Error ? e.message : undefined); }
  };
  const remove = async () => {
    if (!savedId) return;
    await rpt.deleteSaved(savedId);
    toast.success("Report deleted");
    router.push("/reports-plus");
  };

  if (cat.error) return <ErrorNote message={cat.error} />;
  if (!cat.data || !ent) return <Loading />;
  const cols = ent.columns;

  return (
    <>
      <PageHeader title={savedId ? name || "Saved report" : "Ad hoc report builder"}
        subtitle="Pick what to report on, the columns, filters, grouping with subtotals and sort — then save it or export it."
        action={<Link className="btn btn-ghost" href="/reports-plus">Report catalogue</Link>} />
      <div className="grid gap-5 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-4">
          <Card title="1. Report on">
            <select className="input" value={entity} onChange={(e) => pickEntity(e.target.value)} data-testid="adhoc-entity">
              {cat.data.entities.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
            </select>
          </Card>
          <Card title="2. Columns">
            <div className="grid grid-cols-2 gap-1 text-sm" data-testid="adhoc-columns">
              {cols.map((c) => (
                <label key={c.key} className="flex items-center gap-1.5">
                  <input type="checkbox" checked={cfg.columns.includes(c.key)} onChange={() => toggleCol(c.key)} data-testid={`col-${c.key}`} />{c.label}
                </label>
              ))}
            </div>
          </Card>
          <Card title="3. Filters" action={<button className="btn btn-ghost btn-sm" data-testid="add-filter"
            onClick={() => setCfg((c) => ({ ...c, filters: [...c.filters, { field: cols[0].key, op: "contains", value: "" }] }))}>Add</button>}>
            {!cfg.filters.length && <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>No filters — every record.</p>}
            <div className="space-y-2">
              {cfg.filters.map((f, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr] gap-1.5" data-testid={`filter-${i}`}>
                  <select className="input" value={f.field} onChange={(e) => setFilter(i, { field: e.target.value })}>
                    {cols.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                  <select className="input" value={f.op} onChange={(e) => setFilter(i, { op: e.target.value })}>
                    {cat.data!.operators.map((o) => <option key={o} value={o}>{OP_LABEL[o] ?? o}</option>)}
                  </select>
                  {!NO_VALUE.has(f.op) && <input className="input" placeholder="value" value={f.value ?? ""} onChange={(e) => setFilter(i, { value: e.target.value })} />}
                  <button className="btn btn-ghost btn-sm" onClick={() => setCfg((c) => ({ ...c, filters: c.filters.filter((_, j) => j !== i) }))}>Remove</button>
                </div>
              ))}
            </div>
          </Card>
          <Card title="4. Group, subtotal and sort">
            <div className="space-y-2 text-sm">
              {[0, 1].map((i) => (
                <label key={i} className="block"><span className="text-xs">Group by {i + 1}</span>
                  <select className="input" value={cfg.group_by[i] ?? ""} data-testid={`group-${i}`} onChange={(e) => {
                    const g = [...cfg.group_by]; if (e.target.value) g[i] = e.target.value; else g.splice(i);
                    setCfg({ ...cfg, group_by: g.filter(Boolean) });
                  }}>
                    <option value="">(none)</option>
                    {cols.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                </label>
              ))}
              <label className="block"><span className="text-xs">Sort by</span>
                <div className="flex gap-1.5">
                  <select className="input" value={cfg.sort[0]?.key ?? ""} data-testid="sort-key"
                    onChange={(e) => setCfg({ ...cfg, sort: e.target.value ? [{ key: e.target.value, dir: cfg.sort[0]?.dir ?? "asc" }] : [] })}>
                    <option value="">(none)</option>
                    {cols.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                  <select className="input" value={cfg.sort[0]?.dir ?? "asc"} data-testid="sort-dir"
                    onChange={(e) => cfg.sort[0] && setCfg({ ...cfg, sort: [{ key: cfg.sort[0].key, dir: e.target.value as "asc" | "desc" }] })}>
                    <option value="asc">Ascending</option><option value="desc">Descending</option>
                  </select>
                </div>
              </label>
            </div>
          </Card>
          <Card title="5. Save">
            <input className="input" placeholder="Report name" value={name} onChange={(e) => setName(e.target.value)} data-testid="adhoc-name" />
            <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} /> Share with the team</label>
            <div className="mt-3 flex gap-2">
              <button className="btn btn-primary btn-sm" onClick={save} data-testid="adhoc-save">{savedId ? "Save changes" : "Save report"}</button>
              {savedId && <button className="btn btn-ghost btn-sm" onClick={remove} data-testid="adhoc-delete">Delete</button>}
            </div>
          </Card>
        </div>
        <div>
          <Card title={rep?.subtitle ?? "Results"} action={<div className="flex gap-2">
            <button className="btn btn-primary btn-sm" onClick={run} disabled={busy || !cfg.columns.length} data-testid="adhoc-run">{busy ? "Running…" : "Run"}</button>
            <ExportButtons testid="adhoc-export" onExport={(f) => (savedId ? rpt.savedExport(savedId, f) : rpt.adhocExport(entity, cfg, f, name || undefined))} />
          </div>} padded={false}>
            {err && <div className="p-4"><ErrorNote message={err} /></div>}
            {rep ? <ReportTable rep={rep} /> : <p className="p-5 text-sm" style={{ color: "var(--fg-muted)" }}>Choose columns and press Run.</p>}
          </Card>
        </div>
      </div>
    </>
  );
}

export default function BuilderPage() {
  return <Suspense fallback={<Loading />}><Builder /></Suspense>;
}
