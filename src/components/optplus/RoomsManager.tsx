"use client";
// Rooms (Buildtopia 78): company room library used by options, plans and selections. Owned by pkg_optplus.
import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, Modal } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { optplus } from "@/lib/pkg/pkg_optplus";
import type { OpRoom } from "@/types/pkg/pkg_optplus";

import { errMsg } from "./common";

export function RoomsManager() {
  const rooms = useAsync(() => optplus.rooms(), []);
  const plans = useAsync(() => api.listPlans(), []);
  const [edit, setEdit] = useState<OpRoom | "new" | null>(null);
  const toast = useToast();
  const planName = (id: string) => {
    const p = (plans.data ?? []).find((x) => x.id === id);
    return p ? `${p.code} ${p.name}` : "";
  };

  async function toggle(r: OpRoom) {
    try {
      await optplus.updateRoom(r.id, { is_active: !r.is_active });
      rooms.reload();
    } catch (e) {
      toast.error("Not changed", errMsg(e));
    }
  }
  async function remove(r: OpRoom) {
    try {
      await optplus.deleteRoom(r.id);
      toast.success(`${r.name} deleted`);
      rooms.reload();
    } catch (e) {
      toast.error("Not deleted", errMsg(e));
    }
  }

  return (
    <div className="space-y-6">
      <Card title="Room library" padded={false} action={<Button variant="primary" onClick={() => setEdit("new")}>Add room</Button>}>
        <p className="px-4 pt-3 text-sm" style={{ color: "var(--fg-subtle)" }}>
          One list of rooms for the whole company: options are placed in rooms, plans list their rooms, and the job Selections screen groups options by room.
        </p>
        {rooms.loading ? <Loading /> : rooms.error ? <div className="p-4"><ErrorNote message={rooms.error} /></div> : (
          <DataTable columns={[
            { key: "room", label: "Room" }, { key: "opts", label: "Options", align: "right" }, { key: "plans", label: "Plans" },
            { key: "sels", label: "Selections", align: "right" }, { key: "st", label: "Status" }, { key: "a", label: "" },
          ]} empty="No rooms yet. Add Kitchen, Primary Bath, Great Room…">
            {(rooms.data ?? []).map((r) => (
              <tr key={r.id} style={r.is_active ? undefined : { opacity: 0.6 }}>
                <td className="min-w-0">
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{[r.code, r.description].filter(Boolean).join(" · ")}</div>
                </td>
                <td className="num">{r.option_count ?? 0}</td>
                <td className="text-xs" style={{ maxWidth: 260 }}>{(r.plan_ids ?? []).map(planName).filter(Boolean).join(", ") || "—"}</td>
                <td className="num">{r.selection_count ?? 0}</td>
                <td>{r.is_active ? <Badge tone="ok">active</Badge> : <Badge tone="warn">inactive</Badge>}</td>
                <td className="whitespace-nowrap text-right">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(r)}>Edit</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggle(r)}>{r.is_active ? "Deactivate" : "Activate"}</button>
                  <button type="button" className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => remove(r)}>Delete</button>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>
      <PlanRooms rooms={rooms.data ?? []} onSaved={rooms.reload} />
      {edit && <RoomForm room={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); rooms.reload(); }} />}
    </div>
  );
}

function PlanRooms({ rooms, onSaved }: { rooms: OpRoom[]; onSaved: () => void }) {
  const plans = useAsync(() => api.listPlans(), []);
  const [planId, setPlanId] = useState("");
  // The tick list belongs to one plan: it is only editable once that plan's rooms have loaded,
  // so a click made while switching plans can never be saved onto the wrong plan.
  const [ids, setIds] = useState<string[]>([]);
  const [loadedFor, setLoadedFor] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const toast = useToast();
  useEffect(() => {
    if (!planId) return;
    let live = true;
    setLoadedFor("");
    optplus.planRooms(planId).then((rs) => { if (live) { setIds(rs.map((r) => r.id)); setLoadedFor(planId); } }).catch(() => undefined);
    return () => { live = false; };
  }, [planId, reloadKey]);
  const ready = !!planId && loadedFor === planId;
  const current = { reload: () => setReloadKey((k) => k + 1) };
  useEffect(() => { if (!planId && plans.data?.length) setPlanId(plans.data[0].id); }, [plans.data, planId]);
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const move = (i: number, d: number) => setIds((xs) => { const a = [...xs]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; });
  async function save() {
    try {
      await optplus.setPlanRooms(planId, ids);
      toast.success("Plan rooms saved");
      current.reload();
      onSaved();
    } catch (e) {
      toast.error("Not saved", errMsg(e));
    }
  }
  return (
    <Card title="Rooms by plan">
      <div className="grid gap-4 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Field label="Plan">
            <select className="input" value={planId} onChange={(e) => setPlanId(e.target.value)} aria-label="Plan">
              {(plans.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.code} {p.name}</option>)}
            </select>
          </Field>
          <p className="mt-2 text-xs" style={{ color: "var(--fg-subtle)" }}>Tick the rooms this plan has; the order is the order the Selections screen shows them in.</p>
        </div>
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap gap-2">
            {rooms.filter((r) => r.is_active).map((r) => {
              const on = ids.includes(r.id);
              return (
                <button key={r.id} type="button" className="btn btn-ghost btn-sm" disabled={!ready}
                  style={on ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : { border: "1px solid var(--border)" }}
                  onClick={() => setIds((xs) => (on ? xs.filter((x) => x !== r.id) : [...xs, r.id]))}>
                  {on ? "✓ " : ""}{r.name}
                </button>
              );
            })}
          </div>
          {ready && ids.length > 0 && (
            <ol className="mb-3 space-y-1 text-sm" data-testid="plan-room-order" data-plan={planId}>
              {ids.map((id, i) => (
                <li key={id} className="flex items-center gap-2">
                  <span className="tnum w-6 text-right" style={{ color: "var(--fg-subtle)" }}>{i + 1}.</span>
                  <span className="min-w-0 flex-1 truncate">{byId.get(id)?.name ?? "?"}</span>
                  <button type="button" className="btn btn-ghost btn-sm" aria-label="Move up" onClick={() => move(i, -1)}>↑</button>
                  <button type="button" className="btn btn-ghost btn-sm" aria-label="Move down" onClick={() => move(i, 1)}>↓</button>
                </li>
              ))}
            </ol>
          )}
          <Button variant="primary" onClick={save} disabled={!ready}>Save plan rooms</Button>
        </div>
      </div>
    </Card>
  );
}

function RoomForm({ room, onClose, onSaved }: { room: OpRoom | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: room?.name ?? "", code: room?.code ?? "", description: room?.description ?? "", sort_order: String(room?.sort_order ?? "") });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = { name: f.name.trim(), code: f.code.trim() || null, description: f.description.trim() || null,
      ...(f.sort_order !== "" ? { sort_order: Number(f.sort_order) || 0 } : {}) };
    try {
      if (room) await optplus.updateRoom(room.id, body);
      else await optplus.createRoom(body);
      onSaved();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title={room ? `Edit ${room.name}` : "New room"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Name"><input className="input" required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Room name" /></Field>
          <Field label="Code"><input className="input" maxLength={32} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Description"><input className="input" maxLength={500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <Field label="Sort order"><input className="input" type="number" value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: e.target.value })} /></Field>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : "Save room"}</Button>
        </div>
      </form>
    </Modal>
  );
}
