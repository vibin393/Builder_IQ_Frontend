"use client";
// Job Selections: catalog options grouped by room, with requires / excludes warnings BEFORE saving,
// and an audited staff override (Buildtopia 74/78). Owned by pkg_optplus.
import { useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorNote, Field, Loading, StatusBadge, day, money } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { localViolations, optplus } from "@/lib/pkg/pkg_optplus";
import type { OpViolation } from "@/types/pkg/pkg_optplus";

import { errMsg } from "./common";

type Cart = Map<string, { room_id: string | null; quantity: number }>;

function Violations({ items, title }: { items: OpViolation[]; title: string }) {
  if (!items.length) return null;
  return (
    <div className="rounded-lg p-3 text-sm" role="alert" data-testid="rule-warnings"
      style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>
      <div className="mb-1 font-semibold">{title}</div>
      <ul className="list-disc pl-5">
        {items.map((v, i) => <li key={i}>{v.kind === "requires" ? "Missing required option: " : "Conflict: "}{v.message}</li>)}
      </ul>
    </div>
  );
}

export function RoomOptionPicker({ jobId, onChange }: { jobId: string; onChange: () => void }) {
  const picker = useAsync(() => optplus.picker(jobId), [jobId]);
  const rules = useAsync(() => optplus.jobRules(jobId), [jobId]);
  // Adding options reloads the home page, which remounts this tab: remember "open" per home for the session
  // so the picker stays where the user was instead of collapsing after every add.
  const openKey = `optplus-picker-open:${jobId}`;
  const [open, setOpenState] = useState(() => typeof window !== "undefined" && window.sessionStorage.getItem(openKey) === "1");
  const setOpen = (v: boolean | ((x: boolean) => boolean)) =>
    setOpenState((prev) => {
      const next = typeof v === "function" ? v(prev) : v;
      if (typeof window !== "undefined") window.sessionStorage.setItem(openKey, next ? "1" : "0");
      return next;
    });
  const [cart, setCart] = useState<Cart>(new Map());
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [serverMsg, setServerMsg] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ id: string; label: string; violations: OpViolation[] } | null>(null);
  const [showOverrides, setShowOverrides] = useState(false);
  const toast = useToast();

  const data = picker.data;
  const byId = useMemo(() => new Map((data?.options ?? []).map((o) => [o.id, o])), [data]);
  const label = (id: string) => { const o = byId.get(id); return o ? `${o.code} ${o.name}` : id; };
  const active = (data?.options ?? []).filter((o) => o.selection && o.selection.status !== "cancelled").map((o) => o.id);
  const cartIds = [...cart.keys()];
  const warnings = data ? localViolations([...active, ...cartIds], cartIds, data.relations, label) : [];
  const pendingWithIssues = (data?.options ?? []).filter((o) => o.selection?.status === "pending");

  function reload() {
    picker.reload();
    rules.reload();
    onChange();
  }
  function toggle(id: string, roomId: string | null) {
    setServerMsg(null);
    setCart((c) => { const n = new Map(c); if (n.has(id)) n.delete(id); else n.set(id, { room_id: roomId, quantity: 1 }); return n; });
  }
  async function save() {
    setBusy(true);
    setServerMsg(null);
    try {
      const r = await optplus.addMany(jobId, cartIds.map((id) => ({ option_id: id, ...cart.get(id)! })), warnings.length ? reason : undefined);
      toast.success(`${r.created.length} option${r.created.length === 1 ? "" : "s"} added`, r.overridden ? "Rule override recorded" : "Confirm them to apply the cascade.");
      setCart(new Map());
      setReason("");
      reload();
    } catch (e) {
      setServerMsg(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  async function startConfirm(id: string) {
    const o = byId.get(id);
    if (!o?.selection) return;
    try {
      const chk = await optplus.check(jobId, [], o.selection.id);
      if (chk.ok) {
        await optplus.confirm(jobId, o.selection.id);
        toast.success(`${o.code} confirmed`, "Contract, budget and schedule updated");
        reload();
      } else {
        setReason("");
        setConfirming({ id: o.selection.id, label: `${o.code} ${o.name}`, violations: chk.violations });
      }
    } catch (e) {
      toast.error("Not confirmed", errMsg(e));
    }
  }
  async function confirmOverride() {
    if (!confirming) return;
    setBusy(true);
    try {
      await optplus.confirm(jobId, confirming.id, reason);
      toast.success(`${confirming.label} confirmed`, "Rule override recorded");
      setConfirming(null);
      setReason("");
      reload();
    } catch (e) {
      toast.error("Not confirmed", errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const overrides = rules.data?.overrides ?? [];
  return (
    <div className="mb-4 space-y-3">
      <Violations items={rules.data?.violations ?? []} title="Option rules broken on this home (overridden or legacy)" />
      {overrides.length > 0 && (
        <div className="text-sm">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowOverrides((x) => !x)}>
            {showOverrides ? "Hide" : "Show"} {overrides.length} rule override{overrides.length === 1 ? "" : "s"}
          </button>
          {showOverrides && (
            <div className="overflow-x-auto">
              <table className="data" data-testid="override-log">
                <thead><tr><th>When</th><th>Option</th><th>Action</th><th>Reason</th><th>By</th></tr></thead>
                <tbody>
                  {overrides.map((o) => (
                    <tr key={o.id}><td>{day(o.created_at)}</td><td>{o.option}</td><td>{o.action}</td><td style={{ maxWidth: 320 }}>{o.reason}</td><td>{o.user}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Card title="Options by room"
        action={<button type="button" className="btn btn-ghost btn-sm no-print" onClick={() => setOpen((x) => !x)} data-testid="room-picker-toggle">{open ? "Hide" : "Choose options by room"}</button>}>
        {!open ? (
          <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>
            Pick catalog options room by room. Requires / excludes rules are checked before anything is saved.
          </p>
        ) : picker.loading ? <Loading /> : picker.error || !data ? <ErrorNote message={picker.error ?? "Not loaded"} /> : (
          <div className="space-y-4">
            {data.rooms.length === 0 && <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No catalog options are offered on this home.</p>}
            {data.rooms.map((g) => (
              <section key={g.room_id ?? "none"} data-testid={`room-group-${g.name}`}>
                <h3 className="mb-2 text-sm font-semibold">{g.name}</h3>
                <div className="overflow-x-auto">
                  <table className="data">
                    <tbody>
                      {g.option_ids.map((id) => {
                        const o = byId.get(id)!;
                        const inCart = cart.has(id);
                        const rels = data.relations.filter((r) => r.option_id === id);
                        return (
                          <tr key={id}>
                            <td style={{ width: 36 }}>
                              {!o.selection && o.available ? (
                                <input type="checkbox" aria-label={`Choose ${o.code}`} checked={inCart} onChange={() => toggle(id, g.room_id)} />
                              ) : null}
                            </td>
                            <td className="min-w-0">
                              <div className="font-medium">{o.code} — {o.name}</div>
                              <div className="flex flex-wrap gap-1 text-xs" style={{ color: "var(--fg-subtle)" }}>
                                {o.category}
                                {o.attributes.map((a) => <Badge key={a.name} tone="neutral">{a.name}: {a.value}</Badge>)}
                                {rels.map((r, i) => <Badge key={i} tone={r.kind === "excludes" ? "danger" : "brand"}>{r.kind} {label(r.related_option_id).split(" ")[0]}</Badge>)}
                                {o.unavailable_reason && <Badge tone="warn">{o.unavailable_reason}</Badge>}
                              </div>
                            </td>
                            <td className="num whitespace-nowrap">{money(o.price ?? 0)}</td>
                            <td className="whitespace-nowrap text-right">
                              {o.selection ? (
                                <span className="inline-flex items-center gap-2">
                                  <StatusBadge status={o.selection.status} />
                                  {o.selection.status === "pending" && (
                                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => startConfirm(id)}>Confirm</button>
                                  )}
                                </span>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}

            {cart.size > 0 && (
              <div className="space-y-3 rounded-lg p-3" style={{ border: "1px solid var(--border)" }} data-testid="picker-cart">
                <div className="text-sm"><b>{cart.size}</b> option{cart.size === 1 ? "" : "s"} chosen: {cartIds.map(label).join(", ")}</div>
                <Violations items={warnings} title="These choices break option rules" />
                {warnings.length > 0 && (
                  <Field label="Override reason (staff)" hint="Saving anyway is recorded with your name and this reason.">
                    <input className="input" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} aria-label="Override reason" placeholder="e.g. Buyer signed waiver, approved by GM" />
                  </Field>
                )}
                {serverMsg && <ErrorNote message={serverMsg} />}
                <div className="flex flex-wrap gap-2">
                  <Button variant={warnings.length ? "danger" : "primary"} onClick={save}
                    disabled={busy || (warnings.length > 0 && reason.trim().length < 5)}>
                    {busy ? "Saving…" : warnings.length ? "Add with override" : `Add ${cart.size} option${cart.size === 1 ? "" : "s"}`}
                  </Button>
                  <button type="button" className="btn btn-ghost" onClick={() => { setCart(new Map()); setServerMsg(null); }}>Clear</button>
                </div>
              </div>
            )}
            {pendingWithIssues.length > 0 && cart.size === 0 && (
              <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>Pending options can be confirmed here; a rule problem is shown before anything moves.</p>
            )}
          </div>
        )}
      </Card>

      {confirming && (
        <div className="space-y-3 rounded-lg p-3" style={{ border: "1px solid var(--danger)" }} data-testid="confirm-override">
          <Violations items={confirming.violations} title={`Confirming ${confirming.label} breaks option rules`} />
          <Field label="Override reason (staff)">
            <input className="input" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} aria-label="Confirm override reason" />
          </Field>
          <div className="flex gap-2">
            <Button variant="danger" onClick={confirmOverride} disabled={busy || reason.trim().length < 5}>Confirm with override</Button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirming(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
