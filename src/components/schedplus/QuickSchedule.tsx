"use client";

/**
 * Quick Schedule (Buildtopia #24): fast date entry across lots. Pick a community and several
 * lots, pick the task columns (a schedule template's tasks, or names the lots share), then
 * edit start / finish / complete for many lots in one grid and save in bulk. Each edit is
 * saved through the normal schedule update path, so linked items re-derive and slips ripple
 * exactly as if the item had been edited on its own schedule.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, EmptyState, ErrorNote, Loading } from "@/components/ui";
import { schedplusApi } from "@/lib/pkg/pkg_schedplus";
import type { SpFilters, SpQuickChange, SpQuickGrid, SpQuickSaveResult } from "@/types/pkg/pkg_schedplus";

type Edit = { start?: string; finish?: string; complete?: boolean };

export function QuickSchedule({ filters }: { filters: SpFilters | null }) {
  const toast = useToast();
  const [community, setCommunity] = useState("");
  const [jobIds, setJobIds] = useState<string[]>([]);
  const [source, setSource] = useState<"template" | "names">("names");
  const [templateId, setTemplateId] = useState("");
  const [names, setNames] = useState<{ name: string; jobs: number }[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [grid, setGrid] = useState<SpQuickGrid | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [result, setResult] = useState<SpQuickSaveResult | null>(null);

  const lots = useMemo(
    () => (filters?.jobs ?? []).filter((j) => !community || j.community_id === community),
    [filters, community],
  );

  useEffect(() => {
    setJobIds([]);
    setGrid(null);
  }, [community]);

  useEffect(() => {
    if (!jobIds.length) {
      setNames([]);
      return;
    }
    let off = false;
    schedplusApi
      .quickTaskNames(jobIds)
      .then((r) => {
        if (off) return;
        setNames(r);
        setPicked((p) => (p.length ? p.filter((n) => r.some((x) => x.name === n)) : r.slice(0, 6).map((x) => x.name)));
      })
      .catch(() => setNames([]));
    return () => {
      off = true;
    };
  }, [jobIds]);

  const load = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const g = await schedplusApi.quickGrid(jobIds, source === "template" ? { templateId } : { names: picked });
      setGrid(g);
      setEdits({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the grid");
    } finally {
      setLoading(false);
    }
  };

  const setEdit = (taskId: string, patch: Edit) =>
    setEdits((e) => {
      const next = { ...(e[taskId] ?? {}), ...patch };
      return { ...e, [taskId]: next };
    });

  const changes: SpQuickChange[] = Object.entries(edits)
    .map(([task_id, e]) => ({ task_id, ...e }))
    .filter((c) => c.start || c.finish || c.complete);

  const save = async () => {
    try {
      const r = await schedplusApi.quickSave(changes);
      setResult(r);
      if (r.failed) toast.error(`${r.saved} saved, ${r.failed} not saved`, "See the reasons below the grid.");
      else toast.success(`${r.saved} item${r.saved === 1 ? "" : "s"} saved`, "Linked items and later trades moved with them.");
      const g = await schedplusApi.quickGrid(jobIds, source === "template" ? { templateId } : { names: picked });
      setGrid(g);
      setEdits({});
    } catch (err) {
      toast.error("Could not save", err instanceof Error ? err.message : undefined);
    }
  };

  const canLoad = jobIds.length > 0 && (source === "template" ? !!templateId : picked.length > 0);

  return (
    <div className="space-y-4" data-testid="quick-schedule">
      <Card>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="min-w-0">
            <label className="block">
              <span className="mb-1 block text-xs font-medium">Community</span>
              <select className="input" aria-label="Quick community" value={community} onChange={(e) => setCommunity(e.target.value)}>
                <option value="">All communities</option>
                {(filters?.communities ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="font-medium">Lots ({jobIds.length} of {lots.length})</span>
              <span className="flex gap-2">
                <button type="button" className="font-medium" style={{ color: "var(--brand)" }} onClick={() => setJobIds(lots.slice(0, 60).map((j) => j.id))}>
                  Select all
                </button>
                <button type="button" className="font-medium" style={{ color: "var(--fg-muted)" }} onClick={() => setJobIds([])}>
                  Clear
                </button>
              </span>
            </div>
            <div className="mt-1 max-h-44 overflow-y-auto rounded border p-2 text-sm" style={{ borderColor: "var(--border)" }} data-testid="quick-lots">
              {lots.length === 0 && <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>No lots.</p>}
              {lots.map((j) => (
                <label key={j.id} className="flex items-center gap-2 py-0.5">
                  <input
                    type="checkbox"
                    checked={jobIds.includes(j.id)}
                    onChange={(e) => setJobIds(e.target.checked ? [...jobIds, j.id] : jobIds.filter((x) => x !== j.id))}
                  />
                  <span className="truncate">{j.label}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="min-w-0 lg:col-span-2">
            <span className="mb-1 block text-xs font-medium">Task columns</span>
            <div className="mb-2 flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="radio" name="qs-source" checked={source === "names"} onChange={() => setSource("names")} /> Tasks the lots share
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="qs-source" checked={source === "template"} onChange={() => setSource("template")} /> From a schedule template
              </label>
            </div>
            {source === "template" ? (
              <select className="input" aria-label="Quick template" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                <option value="">Choose a template…</option>
                {(filters?.templates ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} — {t.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="max-h-44 overflow-y-auto rounded border p-2 text-sm" style={{ borderColor: "var(--border)" }} data-testid="quick-names">
                {!jobIds.length && <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>Pick lots first.</p>}
                <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
                  {names.map((n) => (
                    <label key={n.name} className="flex min-w-0 items-center gap-2 py-0.5">
                      <input
                        type="checkbox"
                        checked={picked.includes(n.name)}
                        onChange={(e) => setPicked(e.target.checked ? [...picked, n.name] : picked.filter((x) => x !== n.name))}
                      />
                      <span className="truncate">{n.name}</span>
                      <span className="ml-auto shrink-0 text-xs" style={{ color: "var(--fg-subtle)" }}>
                        {n.jobs} lot{n.jobs === 1 ? "" : "s"}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-3 flex justify-end">
              <Button variant="primary" onClick={load} disabled={!canLoad || loading}>
                {loading ? "Loading…" : "Show grid"}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {error && <ErrorNote message={error} />}
      {loading && <Loading />}
      {grid && !loading && (
        grid.rows.length === 0 ? (
          <EmptyState title="No lots" />
        ) : (
          <Card padded={false}>
            <div className="flex flex-wrap items-center gap-3 px-4 py-3">
              <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
                Edit start / finish, or tick <b>Done</b> to complete an item today. Red cells are on the critical path.
              </p>
              <span className="ml-auto text-sm tnum" data-testid="quick-pending">{changes.length} change{changes.length === 1 ? "" : "s"}</span>
              <Button variant="ghost" size="sm" onClick={() => setEdits({})} disabled={!changes.length}>
                Discard
              </Button>
              <Button variant="primary" size="sm" onClick={save} disabled={!changes.length}>
                Save all
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="data text-xs" data-testid="quick-grid">
                <thead>
                  <tr>
                    <th className="sticky left-0 z-10" style={{ background: "var(--surface)" }}>Lot</th>
                    {grid.columns.map((c) => (
                      <th key={c} className="min-w-[10.5rem]">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grid.rows.map((r) => (
                    <tr key={r.job_id}>
                      <td className="sticky left-0 z-10 max-w-[12rem] truncate font-medium" style={{ background: "var(--surface)" }}>
                        <Link href={`/jobs/${r.job_id}`} style={{ color: "var(--brand)" }} title={r.label}>
                          {r.lot_number ? `Lot ${r.lot_number}` : r.job_number}
                        </Link>
                        <div className="truncate text-[0.7rem] font-normal" style={{ color: "var(--fg-subtle)" }}>{r.job_number}</div>
                      </td>
                      {grid.columns.map((c) => {
                        const cell = r.cells[c];
                        if (!cell) return <td key={c} style={{ color: "var(--fg-subtle)" }}>—</td>;
                        const e = edits[cell.task_id] ?? {};
                        const done = cell.status === "complete";
                        const dirty = !!(e.start || e.finish || e.complete);
                        return (
                          <td
                            key={c}
                            data-cell={`${r.job_number}|${c}`}
                            style={{
                              boxShadow: cell.is_critical ? "inset 3px 0 0 0 var(--danger)" : undefined,
                              background: dirty ? "var(--brand-soft)" : undefined,
                            }}
                          >
                            {done ? (
                              <span style={{ color: "var(--fg-muted)" }}>Done {cell.actual_finish ?? ""}</span>
                            ) : (
                              <div className="grid gap-1">
                                <input
                                  type="date"
                                  className="input py-0.5 text-xs"
                                  aria-label={`${r.job_number} ${c} start`}
                                  value={e.start ?? cell.start ?? ""}
                                  disabled={!!e.complete || cell.status === "skipped"}
                                  onChange={(ev) => setEdit(cell.task_id, { start: ev.target.value !== cell.start ? ev.target.value : undefined })}
                                />
                                <input
                                  type="date"
                                  className="input py-0.5 text-xs"
                                  aria-label={`${r.job_number} ${c} finish`}
                                  value={e.finish ?? cell.finish ?? ""}
                                  disabled={!!e.complete || cell.status === "skipped"}
                                  onChange={(ev) => setEdit(cell.task_id, { finish: ev.target.value !== cell.finish ? ev.target.value : undefined })}
                                />
                                <label className="flex items-center gap-1">
                                  <input
                                    type="checkbox"
                                    aria-label={`${r.job_number} ${c} done`}
                                    checked={!!e.complete}
                                    onChange={(ev) => setEdit(cell.task_id, { complete: ev.target.checked || undefined, start: undefined, finish: undefined })}
                                  />
                                  Done
                                  <span className="ml-auto" style={{ color: "var(--fg-subtle)" }}>{cell.duration_days}d</span>
                                </label>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {result && result.failed > 0 && (
              <div className="px-4 py-3 text-sm" data-testid="quick-errors">
                <p className="font-semibold" style={{ color: "var(--danger)" }}>Not saved:</p>
                <ul className="list-disc pl-5">
                  {result.results.filter((x) => !x.ok).map((x) => (
                    <li key={x.task_id}>{x.error}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        )
      )}
    </div>
  );
}
