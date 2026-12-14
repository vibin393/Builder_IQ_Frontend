"use client";

/**
 * Critical-path schedule workspace for one job (P3, PCP parity).
 *
 * Grid (outline, duration, dates, predecessors / successors in `12FS+3d` syntax, slack,
 * constraint, variance) beside an SVG Gantt with the critical path in red. Every edit goes to
 * the server, which recalculates CPM and returns the whole schedule — loops are rejected there
 * with a readable message.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useToast } from "@/components/Toast";
import { ErrorNote, Loading } from "@/components/ui";
import { cpmApi } from "@/lib/pkg/pkg_cpm";
import type { CpmBaseline, CpmLinkInput, CpmResult, CpmTask, CpmTaskPatch } from "@/types/pkg/pkg_cpm";

import { CpmGantt, HEADER_H, ROW_H } from "./CpmGantt";
import { CpmTaskDialog } from "./CpmTaskDialog";

type EditKey = "name" | "duration" | "pred" | "succ" | "pct";

const fmtDate = (iso: string | null) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}/${y.slice(2)}`;
};
const fmtNum = (n: number) => String(Math.round(n * 100) / 100);
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function CpmWorkspace({ jobId }: { jobId: string }) {
  const toast = useToast();
  const [data, setData] = useState<CpmResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showCritical, setShowCritical] = useState(true);
  const [ppd, setPpd] = useState(12);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; key: EditKey } | null>(null);
  const [dialogId, setDialogId] = useState<string | null>(null);
  const [baselines, setBaselines] = useState<CpmBaseline[]>([]);
  const [baselineId, setBaselineId] = useState<string>("");
  const [importMode, setImportMode] = useState<"append" | "replace">("append");
  const fileRef = useRef<HTMLInputElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const [r, b] = await Promise.all([cpmApi.get(jobId, baselineId || null), cpmApi.baselines(jobId)]);
      setData(r);
      setBaselines(b);
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    }
  }, [jobId, baselineId]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Run a mutating call; on success show the returned schedule (re-fetched with the baseline). */
  const run = useCallback(
    async (fn: () => Promise<unknown>, okMsg?: string) => {
      setBusy(true);
      try {
        const r = await fn();
        if (baselineId) await load();
        else if (r && typeof r === "object" && "tasks" in (r as CpmResult)) setData(r as CpmResult);
        else await load();
        if (okMsg) toast.success(okMsg);
        return true;
      } catch (e) {
        toast.error("Not saved", errMsg(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [baselineId, load, toast],
  );

  const tasks = useMemo(() => data?.tasks ?? [], [data]);
  const visible = useMemo(() => {
    const out: CpmTask[] = [];
    let hideBelow = Infinity;
    for (const t of tasks) {
      if (t.level > hideBelow) continue;
      hideBelow = Infinity;
      out.push(t);
      if (t.is_summary && t.collapsed) hideBelow = t.level;
    }
    return out;
  }, [tasks]);
  const selIds = useMemo(
    () => tasks.filter((t) => selected.has(t.id)).map((t) => t.id),
    [tasks, selected],
  );
  const first = selIds[0] ? tasks.find((t) => t.id === selIds[0]) ?? null : null;

  function select(id: string, e: React.MouseEvent) {
    if (e.shiftKey && anchor) {
      const ids = visible.map((t) => t.id);
      const [a, b] = [ids.indexOf(anchor), ids.indexOf(id)].sort((p, q) => p - q);
      setSelected(new Set(ids.slice(a, b + 1)));
    } else if (e.ctrlKey || e.metaKey) {
      const s = new Set(selected);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      setSelected(s);
      setAnchor(id);
    } else {
      setSelected(new Set([id]));
      setAnchor(id);
    }
  }

  async function commitEdit(t: CpmTask, key: EditKey, value: string) {
    setEditing(null);
    const v = value.trim();
    if (key === "name" && v && v !== t.name) await run(() => cpmApi.patchTask(t.id, { name: v }));
    if (key === "duration" && v !== fmtNum(t.duration)) {
      const m = /^(\d+(?:\.\d+)?)\s*([a-z]*)$/i.exec(v);
      if (!m) return toast.error("Not saved", "Enter a duration such as 5, 2.5, 5d or 2w.");
      let n = Number(m[1]);
      const u = m[2].toLowerCase();
      if (u.startsWith("w")) n *= 5;
      else if (u.startsWith("mo")) n *= 20;
      else if (u.startsWith("h")) n /= 8;
      await run(() => cpmApi.patchTask(t.id, { duration: Math.round(n * 100) / 100 }));
    }
    if (key === "pct" && v !== String(Math.round(t.pct))) await run(() => cpmApi.patchTask(t.id, { pct: Number(v) || 0 }));
    if (key === "pred" && v !== t.pred_text) await run(() => cpmApi.setPredText(t.id, v));
    if (key === "succ" && v !== t.succ_text) await run(() => cpmApi.setSuccText(t.id, v));
  }

  async function saveDialog(t: CpmTask, patch: CpmTaskPatch, links: CpmLinkInput[]) {
    const ok1 = await run(() => cpmApi.patchTask(t.id, patch));
    if (!ok1) return;
    const before = JSON.stringify(t.preds.map((l) => [l.pred_id, l.type, l.lag, l.lag_units]));
    const after = JSON.stringify(links.map((l) => [l.pred_id, l.type, l.lag, l.lag_units]));
    if (before !== after) {
      const ok2 = await run(() => cpmApi.setPredLinks(t.id, links));
      if (!ok2) return;
    }
    setDialogId(null);
  }

  async function onImport(file: File) {
    if (importMode === "replace" && !window.confirm("Replace ALL schedule items of this job with the file's tasks?")) return;
    await run(async () => {
      const r = await cpmApi.importFile(jobId, file, importMode);
      toast.success("Imported", `${r.imported?.tasks ?? 0} tasks, ${r.imported?.links ?? 0} links`);
      return r;
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  const syncScroll = (from: "l" | "r") => {
    const a = from === "l" ? leftRef.current : rightRef.current;
    const b = from === "l" ? rightRef.current : leftRef.current;
    if (a && b && b.scrollTop !== a.scrollTop) b.scrollTop = a.scrollTop;
  };

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Loading label="Calculating critical path…" />;

  const showBaseline = tasks.some((t) => t.baseline_finish);
  const dialogTask = dialogId ? tasks.find((t) => t.id === dialogId) ?? null : null;
  const one = first?.id;

  const cell = (t: CpmTask, key: EditKey, display: string, opts: { editable?: boolean; cls?: string } = {}) => {
    const editable = opts.editable !== false;
    if (editing && editing.id === t.id && editing.key === key) {
      return (
        <td className={opts.cls}>
          <input
            autoFocus
            className="cpm-edit w-full rounded border px-1 text-sm"
            style={{ borderColor: "var(--accent)", background: "var(--surface)" }}
            defaultValue={display}
            aria-label={`Edit ${key}`}
            onBlur={(e) => void commitEdit(t, key, e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setEditing(null);
            }}
          />
        </td>
      );
    }
    return (
      <td
        className={`${opts.cls ?? ""} ${editable ? "cursor-text" : ""}`}
        data-col={key}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (editable) setEditing({ id: t.id, key });
        }}
        title={editable ? "Double-click to edit" : undefined}
      >
        {display}
      </td>
    );
  };

  return (
    <div className="grid gap-3" data-testid="cpm-workspace">
      {/* toolbar - row 1: editing actions */}
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <button type="button" className="btn btn-primary btn-sm" disabled={busy}
          onClick={() => void run(() => cpmApi.recalc(jobId), "Recalculated — dates saved to the schedule")}>
          Recalculate &amp; save dates
        </button>
        <span className="mx-1 h-5 w-px" style={{ background: "var(--border)" }} />
        <button type="button" className="btn btn-sm" disabled={busy}
          onClick={() => {
            const name = window.prompt("New task name", "New task");
            if (name) void run(() => cpmApi.addTask(jobId, { name, duration: 1, after_task_id: one ?? null }));
          }}>
          + Task
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !one}
          onClick={() => one && window.confirm("Delete the selected task(s)?") &&
            void run(async () => { let r: CpmResult | null = null; for (const id of selIds) r = await cpmApi.deleteTask(id); setSelected(new Set()); return r; })}>
          Delete
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !one} title="Outdent"
          onClick={() => one && void run(() => cpmApi.outline(one, "outdent"))}>⇤ Outdent</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !one} title="Indent"
          onClick={() => one && void run(() => cpmApi.outline(one, "indent"))}>Indent ⇥</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !one} aria-label="Move up"
          onClick={() => one && void run(() => cpmApi.outline(one, "up"))}>▲</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !one} aria-label="Move down"
          onClick={() => one && void run(() => cpmApi.outline(one, "down"))}>▼</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy || selIds.length < 2}
          title="Link the selected tasks finish-to-start in order"
          onClick={() => void run(() => cpmApi.linkChain(jobId, selIds))}>Link</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !one}
          onClick={() => one && setDialogId(one)}>Task info…</button>
        <span className="mx-1 h-5 w-px" style={{ background: "var(--border)" }} />
        <button type="button" className={`btn btn-sm ${showCritical ? "btn-primary" : ""}`}
          aria-pressed={showCritical} onClick={() => setShowCritical((v) => !v)}>
          Critical path
        </button>
        <button type="button" className="btn btn-ghost btn-sm"
          onClick={() => void run(async () => { let r: CpmResult | null = null;
            for (const t of tasks.filter((x) => x.is_summary && x.collapsed)) r = await cpmApi.patchTask(t.id, { collapsed: false }); return r; })}>
          Expand all
        </button>
        <button type="button" className="btn btn-ghost btn-sm"
          onClick={() => void run(async () => { let r: CpmResult | null = null;
            for (const t of tasks.filter((x) => x.is_summary && !x.collapsed)) r = await cpmApi.patchTask(t.id, { collapsed: true }); return r; })}>
          Collapse all
        </button>
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Zoom out" onClick={() => setPpd((p) => Math.max(2, p / 1.5))}>−</button>
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Zoom in" onClick={() => setPpd((p) => Math.min(48, p * 1.5))}>+</button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1 whitespace-nowrap">
            Project start
            <input type="date" className="input !w-36" value={data.configured_start ?? ""} aria-label="Project start"
              onChange={(e) => void run(() => cpmApi.settings(jobId, { project_start: e.target.value || null }))} />
          </label>
          <label className="flex items-center gap-1 whitespace-nowrap">
            Compare to
            <select className="input !w-44" value={baselineId} aria-label="Baseline" onChange={(e) => setBaselineId(e.target.value)}>
              <option value="">Primary baseline</option>
              {baselines.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <button type="button" className="btn btn-sm whitespace-nowrap" disabled={busy || !tasks.length}
            onClick={() => {
              const name = window.prompt("Baseline name", `Baseline ${new Date().toISOString().slice(0, 10)}`);
              if (name) void run(async () => { await cpmApi.addBaseline(jobId, name); return null; }, "Baseline saved");
            }}>
            Set baseline
          </button>
        </div>
        <span className="h-5 w-px" style={{ background: "var(--border)" }} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-sm shrink-0 whitespace-nowrap" disabled={!tasks.length}
            onClick={() => void cpmApi.exportXml(jobId).catch((e) => toast.error("Export failed", errMsg(e)))}>
            Export MS Project XML
          </button>
          <button type="button" className="btn btn-sm shrink-0 whitespace-nowrap" disabled={busy} onClick={() => fileRef.current?.click()}>
            Import (MS Project XML / PCP)…
          </button>
          <select className="input !w-32 shrink-0" value={importMode} aria-label="Import mode"
            onChange={(e) => setImportMode(e.target.value as "append" | "replace")}>
            <option value="append">Append</option>
            <option value="replace">Replace all</option>
          </select>
          <input ref={fileRef} type="file" accept=".xml,.json" className="hidden" data-testid="cpm-import-file"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImport(f); }} />
        </div>
      </div>

      {/* status bar */}
      <div className="flex flex-wrap gap-4 rounded px-3 py-2 text-sm" style={{ background: "var(--surface-2)" }} data-testid="cpm-status">
        <span>Start <b>{fmtDate(data.project_start)}</b></span>
        <span>Finish <b>{fmtDate(data.project_finish)}</b></span>
        <span><b>{fmtNum(data.working_days)}</b> working days</span>
        <span><b>{data.task_count}</b> rows · <b data-testid="cpm-critical-count">{data.critical_count}</b> critical</span>
        {data.baseline && <span>Baseline <b>{data.baseline.name}</b></span>}
        {busy && <span style={{ color: "var(--fg-muted)" }}>Saving…</span>}
      </div>

      {!tasks.length ? (
        <div className="card p-8 text-center text-sm" style={{ color: "var(--fg-muted)" }}>
          No schedule items yet. Add a task, or import an MS Project XML / PCP schedule file.
        </div>
      ) : (
        <div className="card flex overflow-hidden" style={{ height: "min(72vh, 900px)" }}>
          <div ref={leftRef} onScroll={() => syncScroll("l")} className="overflow-auto"
            style={{ width: "58%", borderRight: "1px solid var(--border)" }}>
            <table className="cpm-grid w-max min-w-full border-collapse text-sm" data-testid="cpm-grid">
              <thead className="sticky top-0 z-10" style={{ background: "var(--surface-2)" }}>
                <tr style={{ height: HEADER_H }} className="text-left text-xs">
                  <th className="px-2">#</th>
                  <th className="px-2 min-w-[240px]">Task name</th>
                  <th className="px-2">Dur</th>
                  <th className="px-2">Start</th>
                  <th className="px-2">Finish</th>
                  <th className="px-2">Predecessors</th>
                  <th className="px-2">Successors</th>
                  <th className="px-2" title="Total slack (working days)">Slack</th>
                  <th className="px-2" title="Free slack (working days)">Free</th>
                  <th className="px-2">%</th>
                  <th className="px-2">Constraint</th>
                  {showBaseline && <th className="px-2" title="Finish variance vs baseline (working days, + = late)">Var</th>}
                </tr>
              </thead>
              <tbody>
                {visible.map((t, i) => {
                  const red = showCritical && t.is_critical;
                  const sel = selected.has(t.id);
                  return (
                    <tr key={t.id} data-row={t.row} data-task={t.name} data-critical={t.is_critical ? "1" : "0"}
                      style={{
                        height: ROW_H,
                        background: sel ? "var(--brand-soft)" : i % 2 ? "var(--surface-2)" : undefined,
                        color: red ? "var(--danger)" : undefined,
                        fontWeight: t.is_summary ? 600 : undefined,
                      }}
                      className="whitespace-nowrap [&>td]:px-2"
                      onClick={(e) => select(t.id, e)}>
                      <td className="text-xs" style={{ color: "var(--fg-subtle)" }}>{t.row}</td>
                      <td style={{ paddingLeft: 8 + (t.level - 1) * 18 }}>
                        <span className="inline-flex items-center gap-1">
                          {t.is_summary ? (
                            <button type="button" className="w-4 text-xs" aria-label={t.collapsed ? "Expand" : "Collapse"}
                              onClick={(e) => { e.stopPropagation(); void run(() => cpmApi.patchTask(t.id, { collapsed: !t.collapsed })); }}>
                              {t.collapsed ? "▸" : "▾"}
                            </button>
                          ) : <span className="w-4" />}
                          {editing?.id === t.id && editing.key === "name" ? null : (
                            <span onDoubleClick={(e) => { e.stopPropagation(); setEditing({ id: t.id, key: "name" }); }}
                              data-col="name" className="cursor-text">
                              {t.name}
                              {t.is_manual && <span title="Manually scheduled" className="ml-1 text-xs">📌</span>}
                              {t.is_actual && <span title="Started — fixed at actual dates" className="ml-1 text-xs">●</span>}
                            </span>
                          )}
                          {editing?.id === t.id && editing.key === "name" && (
                            <input autoFocus className="cpm-edit rounded border px-1 text-sm" defaultValue={t.name} aria-label="Edit name"
                              style={{ borderColor: "var(--accent)" }}
                              onBlur={(e) => void commitEdit(t, "name", e.currentTarget.value)}
                              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setEditing(null); }} />
                          )}
                        </span>
                      </td>
                      {cell(t, "duration", fmtNum(t.duration), { editable: !t.is_summary })}
                      <td>{fmtDate(t.start)}</td>
                      <td>{fmtDate(t.finish)}</td>
                      {cell(t, "pred", t.pred_text, { editable: true })}
                      {cell(t, "succ", t.succ_text, { editable: true })}
                      <td data-col="slack" style={{ color: t.total_slack < 0 ? "var(--danger)" : undefined }}>{fmtNum(t.total_slack)}</td>
                      <td data-col="free">{fmtNum(t.free_slack)}</td>
                      {cell(t, "pct", String(Math.round(t.pct)), { editable: !t.is_summary })}
                      <td className="text-xs" data-col="constraint">
                        {t.constraint_type !== "ASAP" ? `${t.constraint_type}${t.constraint_date ? " " + fmtDate(t.constraint_date) : ""}` : ""}
                      </td>
                      {showBaseline && (
                        <td data-col="variance" style={{ color: (t.finish_variance ?? 0) > 0 ? "var(--danger)" : undefined }}>
                          {t.finish_variance == null ? "" : (t.finish_variance > 0 ? "+" : "") + t.finish_variance}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div ref={rightRef} onScroll={() => syncScroll("r")} className="flex-1 overflow-auto" data-testid="cpm-gantt">
            <CpmGantt rows={visible} all={tasks} ppd={ppd} showCritical={showCritical} showBaseline={showBaseline}
              selected={selected} onSelect={select} onOpen={setDialogId} />
          </div>
        </div>
      )}
      <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
        Double-click a cell to edit. Predecessors/successors use row numbers: <code>12</code>, <code>12SS</code>,{" "}
        <code>12FS+3d</code>, <code>12FF-2d</code>, <code>12SF+1w</code>. Click row numbers to select (Shift / Ctrl for
        several). Slack is in working days; red = critical path.
      </p>

      {dialogTask && (
        <CpmTaskDialog task={dialogTask} tasks={tasks} onClose={() => setDialogId(null)}
          onSave={(patch, links) => saveDialog(dialogTask, patch, links)} />
      )}
    </div>
  );
}
