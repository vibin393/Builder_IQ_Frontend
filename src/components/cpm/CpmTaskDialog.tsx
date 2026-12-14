"use client";

/** Task Info dialog (PCP parity): details, scheduling (constraint / manual), predecessor links. */

import { useState } from "react";

import { Modal } from "@/components/ui";
import type {
  CpmConstraint,
  CpmLagUnits,
  CpmLinkInput,
  CpmLinkType,
  CpmTask,
  CpmTaskPatch,
} from "@/types/pkg/pkg_cpm";

const CONSTRAINTS: { v: CpmConstraint; label: string }[] = [
  { v: "ASAP", label: "As soon as possible" },
  { v: "ALAP", label: "As late as possible" },
  { v: "SNET", label: "Start no earlier than" },
  { v: "SNLT", label: "Start no later than" },
  { v: "FNET", label: "Finish no earlier than" },
  { v: "FNLT", label: "Finish no later than" },
  { v: "MSO", label: "Must start on" },
  { v: "MFO", label: "Must finish on" },
];
const LINK_TYPES: { v: CpmLinkType; label: string }[] = [
  { v: "FS", label: "FS — finish to start" },
  { v: "SS", label: "SS — start to start" },
  { v: "FF", label: "FF — finish to finish" },
  { v: "SF", label: "SF — start to finish" },
];

export function CpmTaskDialog({
  task,
  tasks,
  onClose,
  onSave,
}: {
  task: CpmTask;
  tasks: CpmTask[];
  onClose: () => void;
  onSave: (patch: CpmTaskPatch, links: CpmLinkInput[]) => Promise<void>;
}) {
  const [name, setName] = useState(task.name);
  const [duration, setDuration] = useState(String(task.duration));
  const [pct, setPct] = useState(String(Math.round(task.pct)));
  const [ctype, setCtype] = useState<CpmConstraint>(task.constraint_type);
  const [cdate, setCdate] = useState(task.constraint_date ?? "");
  const [manual, setManual] = useState(task.is_manual);
  const [mstart, setMstart] = useState(task.manual_start ?? task.start);
  const [mfinish, setMfinish] = useState(task.manual_finish ?? task.finish);
  const [resource, setResource] = useState(task.resource);
  const [notes, setNotes] = useState(task.notes);
  const [links, setLinks] = useState<CpmLinkInput[]>(
    task.preds.map((l) => ({ pred_id: l.pred_id, type: l.type, lag: l.lag, lag_units: l.lag_units })),
  );
  const [busy, setBusy] = useState(false);
  const needsDate = !["ASAP", "ALAP"].includes(ctype);
  const others = tasks.filter((t) => t.id !== task.id);

  async function save() {
    setBusy(true);
    try {
      const patch: CpmTaskPatch = {
        name,
        notes,
        resource,
        constraint_type: ctype,
        constraint_date: needsDate ? cdate || null : null,
        is_manual: manual,
      };
      if (!task.is_summary) {
        patch.duration = Number(duration);
        patch.pct = Number(pct);
      }
      if (manual) {
        patch.manual_start = mstart;
        patch.manual_finish = mfinish;
      }
      await onSave(patch, links.filter((l) => l.pred_id));
    } finally {
      setBusy(false);
    }
  }

  const upd = (i: number, p: Partial<CpmLinkInput>) => setLinks((ls) => ls.map((l, k) => (k === i ? { ...l, ...p } : l)));

  return (
    <Modal open title={`Task info — ${task.row}. ${task.name}`} onClose={onClose}>
      <div className="grid gap-3 text-sm" data-testid="cpm-task-dialog">
        <label className="grid gap-1">
          <span>Name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1">
            <span>Duration (working days)</span>
            <input className="input" value={duration} disabled={task.is_summary} inputMode="decimal"
              onChange={(e) => setDuration(e.target.value)} name="duration" />
          </label>
          <label className="grid gap-1">
            <span>% complete</span>
            <input className="input" value={pct} disabled={task.is_summary} inputMode="numeric"
              onChange={(e) => setPct(e.target.value)} />
          </label>
        </div>
        <fieldset className="grid gap-2 rounded border p-3" style={{ borderColor: "var(--border)" }}>
          <legend className="px-1 text-xs font-semibold uppercase">Scheduling</legend>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} />
            Manually scheduled (fixed dates)
          </label>
          {manual ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1"><span>Start</span>
                <input type="date" className="input" value={mstart} onChange={(e) => setMstart(e.target.value)} /></label>
              <label className="grid gap-1"><span>Finish</span>
                <input type="date" className="input" value={mfinish} onChange={(e) => setMfinish(e.target.value)} /></label>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1"><span>Constraint</span>
                <select className="input" value={ctype} name="constraint_type"
                  onChange={(e) => setCtype(e.target.value as CpmConstraint)}>
                  {CONSTRAINTS.map((c) => <option key={c.v} value={c.v}>{c.v} — {c.label}</option>)}
                </select></label>
              <label className="grid gap-1"><span>Constraint date</span>
                <input type="date" className="input" value={cdate} disabled={!needsDate} name="constraint_date"
                  onChange={(e) => setCdate(e.target.value)} /></label>
            </div>
          )}
        </fieldset>
        <fieldset className="grid gap-2 rounded border p-3" style={{ borderColor: "var(--border)" }}>
          <legend className="px-1 text-xs font-semibold uppercase">Predecessors</legend>
          {links.length === 0 && <p style={{ color: "var(--fg-muted)" }}>No predecessors.</p>}
          {links.map((l, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2" data-testid="cpm-link-row">
              <select className="input min-w-0 flex-1" value={l.pred_id} aria-label="Predecessor task"
                onChange={(e) => upd(i, { pred_id: e.target.value })}>
                <option value="">— choose a task —</option>
                {others.map((t) => <option key={t.id} value={t.id}>{t.row}. {t.name}</option>)}
              </select>
              <select className="input w-44" value={l.type} aria-label="Link type"
                onChange={(e) => upd(i, { type: e.target.value as CpmLinkType })}>
                {LINK_TYPES.map((t) => <option key={t.v} value={t.v}>{t.label}</option>)}
              </select>
              <input className="input w-20" value={String(l.lag)} aria-label="Lag" inputMode="decimal"
                onChange={(e) => upd(i, { lag: Number(e.target.value) || 0 })} />
              <select className="input w-24" value={l.lag_units} aria-label="Lag units"
                onChange={(e) => upd(i, { lag_units: e.target.value as CpmLagUnits })}>
                <option value="d">days</option><option value="w">weeks</option><option value="h">hours</option>
              </select>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLinks((ls) => ls.filter((_, k) => k !== i))}>
                Remove
              </button>
            </div>
          ))}
          <div>
            <button type="button" className="btn btn-sm"
              onClick={() => setLinks((ls) => [...ls, { pred_id: "", type: "FS", lag: 0, lag_units: "d" }])}>
              + Add predecessor
            </button>
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1"><span>Resource</span>
            <input className="input" value={resource} onChange={(e) => setResource(e.target.value)} /></label>
          <label className="grid gap-1"><span>Notes</span>
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        </div>
        <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
          Early {task.start} → {task.finish} · Late {task.late_start} → {task.late_finish} · Total slack{" "}
          {task.total_slack} d · Free slack {task.free_slack} d
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>Save</button>
        </div>
      </div>
    </Modal>
  );
}
