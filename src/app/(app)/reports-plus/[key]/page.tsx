"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { ExportButtons, ReportTable } from "@/components/rpt/ReportTable";
import { Card, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { rpt } from "@/lib/pkg/pkg_reports";
import type { ReportParam } from "@/types/pkg/pkg_reports";

type Vals = Record<string, string | boolean>;

/** One standard report: its filters, the on-screen table and xlsx / csv / pdf export. */
export default function ReportViewer() {
  const { key } = useParams<{ key: string }>();
  const cat = useAsync(() => rpt.catalogue(), []);
  const look = useAsync(() => rpt.lookups(), []);
  const spec = cat.data?.reports.find((r) => r.key === key);
  const [vals, setVals] = useState<Vals>({});
  const [applied, setApplied] = useState<Vals | null>(null);

  // budget-based reports default (server side) to the first community with a budget
  useEffect(() => {
    if (spec && !applied) setApplied({});
  }, [spec, applied]);

  const params = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(applied ?? {})) if (v !== "" && v !== false) out[k] = String(v);
    return out;
  }, [applied]);
  const rep = useAsync(() => (applied ? rpt.run(key, params) : Promise.resolve(null)), [key, JSON.stringify(params), applied !== null]);

  const input = (p: ReportParam) => {
    const v = vals[p.key];
    const set = (x: string | boolean) => setVals((s) => ({ ...s, [p.key]: x }));
    if (p.type === "bool") {
      return <label key={p.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v} onChange={(e) => set(e.target.checked)} data-testid={`p-${p.key}`} />{p.label}</label>;
    }
    let control;
    if (p.type === "community") {
      control = <select className="input" value={String(v ?? "")} onChange={(e) => set(e.target.value)} data-testid={`p-${p.key}`}>
        <option value="">All communities</option>
        {look.data?.communities.map((c) => <option key={c.id} value={c.id}>{c.name}{c.has_budget ? " (budget)" : ""}</option>)}
      </select>;
    } else if (p.type === "plan") {
      control = <select className="input" value={String(v ?? "")} onChange={(e) => set(e.target.value)} data-testid={`p-${p.key}`}>
        <option value="">All plans</option>
        {look.data?.plans.map((x) => <option key={x.id} value={x.id}>{x.code} {x.name}</option>)}
      </select>;
    } else if (p.type === "select") {
      control = <select className="input" value={String(v ?? "all")} onChange={(e) => set(e.target.value)} data-testid={`p-${p.key}`}>
        {p.options?.map((o) => <option key={o} value={o}>{o.replaceAll("_", " ")}</option>)}
      </select>;
    } else {
      control = <input className="input" type={p.type === "number" ? "number" : "text"} value={String(v ?? "")} onChange={(e) => set(e.target.value)} data-testid={`p-${p.key}`} />;
    }
    return <label key={p.key} className="block min-w-[12rem]"><span className="mb-1 block text-xs font-medium">{p.label}</span>{control}</label>;
  };

  return (
    <>
      <PageHeader title={spec?.title ?? "Report"} subtitle={rep.data?.subtitle ?? spec?.group}
        action={<Link className="btn btn-ghost" href="/reports-plus">All reports</Link>} />
      {(cat.error || look.error) && <ErrorNote message={cat.error || look.error || ""} />}
      {cat.data && !spec && <ErrorNote message={`Unknown report "${key}"`} />}
      {spec && (
        <Card padded>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setApplied({ ...vals }); }}>
            {spec.params.map(input)}
            <button className="btn btn-primary" type="submit" data-testid="run-report">Run</button>
            <div className="ml-auto"><ExportButtons onExport={(f) => rpt.exportReport(key, params, f)} /></div>
          </form>
        </Card>
      )}
      <div className="mt-5">
        {rep.error && <ErrorNote message={rep.error} />}
        {rep.loading && !rep.data ? <Loading /> : rep.data && <Card padded={false}><ReportTable rep={rep.data} /></Card>}
      </div>
    </>
  );
}
