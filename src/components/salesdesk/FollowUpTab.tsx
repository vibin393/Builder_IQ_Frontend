"use client";

import { useState } from "react";

import { Button } from "@/components/Button";
import { Badge, Card, DataTable, ErrorNote, Loading, StatTile, day } from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useAsync } from "@/lib/hooks";
import { salesdesk } from "@/lib/pkg/pkg_salesdesk";

import { Mini, Toolbar, errMsg, label } from "./common";

const iso = (d: Date) => d.toISOString().slice(0, 10);
function range(k: string): [string, string] {
  const t = new Date();
  const add = (n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return iso(d); };
  switch (k) {
    case "yesterday": return [add(-1), add(-1)];
    case "today": return [add(0), add(0)];
    case "tomorrow": return [add(1), add(1)];
    case "next7": return [add(0), add(7)];
    case "next30": return [add(0), add(30)];
    case "last30": return [add(-30), add(0)];
    default: return ["", ""];
  }
}

/** Buildtopia "Task Type Statistics": task type x open/past due, dismissed, completed + new/be-back visits. */
export function FollowUpTab({ cid }: { cid: string }) {
  const toast = useToast();
  const [preset, setPreset] = useState("last30");
  const [[start, end], setRange] = useState<[string, string]>(range("last30"));
  const [rep, setRep] = useState("");
  const [origin, setOrigin] = useState("");
  const [thisComm, setThisComm] = useState(false);
  const stats = useAsync(() => salesdesk.followUpStats({ start: start || undefined, end: end || undefined, rep_id: rep || undefined,
    origin: origin || undefined, community_id: thisComm ? cid : undefined }), [start, end, rep, origin, thisComm, cid]);
  const todo = useAsync(() => salesdesk.todo({ start: start || undefined, end: end || undefined, rep_id: rep || undefined, include_dismissed: true }), [start, end, rep]);
  async function dismiss(id: string, undo: boolean) {
    try { await salesdesk.dismiss(id, undo); toast.success(undo ? "Restored" : "Dismissed"); todo.reload(); stats.reload(); }
    catch (e) { toast.error("Failed", errMsg(e)); }
  }
  return (
    <div className="space-y-5">
      <Card title="Filter options">
        <Toolbar>
          <Mini label="Date range">
            <select className="input" value={preset} data-testid="fu-preset" onChange={(e) => { setPreset(e.target.value); if (e.target.value !== "custom") setRange(range(e.target.value)); }}>
              {[["custom", "Custom"], ["yesterday", "Yesterday"], ["today", "Today"], ["tomorrow", "Tomorrow"], ["next7", "Next 7 days"], ["next30", "Next 30 days"], ["last30", "Last 30 days"], ["all", "All dates"]]
                .map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Mini>
          <Mini label="Start"><input type="date" className="input" value={start} onChange={(e) => { setPreset("custom"); setRange([e.target.value, end]); }} /></Mini>
          <Mini label="End"><input type="date" className="input" value={end} onChange={(e) => { setPreset("custom"); setRange([start, e.target.value]); }} /></Mini>
          <Mini label="Sales representative">
            <select className="input" value={rep} onChange={(e) => setRep(e.target.value)} data-testid="fu-rep">
              <option value="">— All —</option>{(stats.data?.reps ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </Mini>
          <Mini label="Origin">
            <select className="input" value={origin} onChange={(e) => setOrigin(e.target.value)} data-testid="fu-origin">
              <option value="">— All —</option>{(stats.data?.origins ?? []).map((o) => <option key={o} value={o}>{label(o)}</option>)}
            </select>
          </Mini>
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={thisComm} onChange={(e) => setThisComm(e.target.checked)} /> This community only</label>
        </Toolbar>
      </Card>
      {stats.error && <ErrorNote message={stats.error} />}
      {!stats.data ? <Loading /> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile label="Open" value={stats.data.totals.open} />
            <StatTile label="Past due" value={stats.data.totals.past_due} />
            <StatTile label="Total new prospects visited" value={stats.data.new_prospects_visited} />
            <StatTile label="Total be-back visits" value={stats.data.be_back_visits} />
          </div>
          <Card title="Task type statistics" padded={false}>
            <DataTable empty="No tasks in this range." columns={[{ key: "t", label: "Task type" }, { key: "o", label: "Open/Past due", align: "right" }, { key: "d", label: "Dismissed", align: "right" }, { key: "c", label: "Completed", align: "right" }]}>
              {[...stats.data.rows.map((r) => (
                <tr key={r.task_type} data-testid={`fu-row-${r.task_type}`}><td>{r.task_type}</td><td className="num">{r.open}/{r.past_due}</td><td className="num">{r.dismissed}</td><td className="num">{r.completed}</td></tr>
              )), stats.data.rows.length ? (
                <tr key="tot" style={{ background: "var(--surface-2)", fontWeight: 600 }}><td>Total</td><td className="num">{stats.data.totals.open}/{stats.data.totals.past_due}</td>
                  <td className="num">{stats.data.totals.dismissed}</td><td className="num">{stats.data.totals.completed}</td></tr>
              ) : null]}
            </DataTable>
          </Card>
        </>
      )}
      <Card title="To do" padded={false}>
        {!todo.data ? <Loading /> : (
          <DataTable empty="No open tasks in this range." columns={[{ key: "d", label: "Due" }, { key: "l", label: "Prospect" }, { key: "t", label: "Task type" }, { key: "s", label: "Summary" }, { key: "o", label: "Origin" }, { key: "x", label: "" }]}>
            {todo.data.map((t) => (
              <tr key={t.id} data-testid={`todo-${t.id}`} style={t.dismissed ? { opacity: 0.5 } : undefined}>
                <td>{day(t.due)} {t.past_due && !t.dismissed ? <Badge tone="danger">past due</Badge> : null}</td><td>{t.lead}</td><td>{t.task_type}</td>
                <td>{t.summary}</td><td>{label(t.origin)}</td>
                <td><Button size="sm" variant="ghost" onClick={() => dismiss(t.id, t.dismissed)} data-testid={`todo-dismiss-${t.id}`}>{t.dismissed ? "Undismiss" : "Dismiss"}</Button></td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>
    </div>
  );
}
