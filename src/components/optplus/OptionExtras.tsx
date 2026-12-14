"use client";
// Option detail extras (Buildtopia 74/77/78): category, status, attributes, room options, rules, NSO origin.
// Owned by pkg_optplus. Rules use the P6 sales-desk relation endpoints.
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorNote, Field, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { optplus } from "@/lib/pkg/pkg_optplus";
import { salesdesk } from "@/lib/pkg/pkg_salesdesk";
import type { OpAttribute, OptionStatus } from "@/types/pkg/pkg_optplus";

import { OptStatusBadge, errMsg } from "./common";

/** "Promoted from NSO #12" badge for the option header. */
export function NsoOriginBadge({ optionId }: { optionId: string }) {
  const ex = useAsync(() => optplus.extras(optionId), [optionId]);
  const n = ex.data?.nso;
  if (!n) return null;
  return (
    <Link href="/sales-desk" title={n.description} data-testid="nso-origin">
      <Badge tone="brand">Promoted from NSO #{n.number}</Badge>
    </Link>
  );
}

export function OptionExtras({ optionId, onChange }: { optionId: string; onChange?: () => void }) {
  const ex = useAsync(() => optplus.extras(optionId), [optionId]);
  const cats = useAsync(() => optplus.categories(), []);
  const rooms = useAsync(() => optplus.rooms(), []);
  const toast = useToast();
  const [attrs, setAttrs] = useState<OpAttribute[]>([]);
  const [roomIds, setRoomIds] = useState<string[]>([]);
  const [catId, setCatId] = useState("");
  useEffect(() => {
    if (!ex.data) return;
    setAttrs(ex.data.attributes);
    setRoomIds(ex.data.rooms.map((r) => r.id));
    setCatId(ex.data.category_id ?? "");
  }, [ex.data]);

  if (ex.loading) return <Loading />;
  if (ex.error || !ex.data) return <ErrorNote message={ex.error ?? "Not found"} />;
  const d = ex.data;

  async function run(p: Promise<unknown>, ok: string) {
    try {
      await p;
      toast.success(ok);
      ex.reload();
      onChange?.();
    } catch (e) {
      toast.error("Not saved", errMsg(e));
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Category & status">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            <div className="flex gap-2">
              <select className="input min-w-0" value={catId} onChange={(e) => setCatId(e.target.value)} aria-label="Option category">
                {(cats.data ?? []).filter((c) => c.is_active || c.id === catId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <Button size="sm" onClick={() => run(optplus.setCategory(optionId, catId), "Category saved")} disabled={!catId || catId === d.category_id}>Save</Button>
            </div>
          </Field>
          <Field label="Status (company)">
            <div className="flex items-center gap-2">
              <OptStatusBadge status={d.status} />
              <select className="input min-w-0" value={d.status} aria-label="Company status"
                onChange={(e) => run(optplus.bulkStatus({ option_ids: [optionId], status: e.target.value as OptionStatus, scope: "company" }), "Status updated")}>
                <option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option>
              </select>
            </div>
          </Field>
        </div>
        {d.scopes.length > 0 && (
          <div className="mt-3 text-sm">
            <div className="mb-1 font-medium">Plan / community status</div>
            {d.scopes.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="min-w-0 truncate">{s.plan ? `Plan ${s.plan}` : `Community ${s.community}`}</span>
                <OptStatusBadge status={s.status} />
              </div>
            ))}
          </div>
        )}
        {d.nso && (
          <p className="mt-3 text-sm" data-testid="nso-origin-detail">
            Promoted from <b>NSO #{d.nso.number}</b> ({d.nso.status}): {d.nso.description}
          </p>
        )}
      </Card>

      <Card title="Attributes" action={<Button size="sm" variant="primary" onClick={() => run(optplus.setAttributes(optionId, attrs.filter((a) => a.name.trim())), "Attributes saved")}>Save attributes</Button>}>
        <div className="space-y-2">
          {attrs.map((a, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] gap-2">
              <input className="input" placeholder="Name (e.g. Color)" value={a.name} maxLength={80} aria-label={`Attribute ${i + 1} name`}
                onChange={(e) => setAttrs((xs) => xs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input className="input" placeholder="Value (e.g. White)" value={a.value} maxLength={300} aria-label={`Attribute ${i + 1} value`}
                onChange={(e) => setAttrs((xs) => xs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
              <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove attribute" onClick={() => setAttrs((xs) => xs.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAttrs((xs) => [...xs, { name: "", value: "" }])}>+ Add attribute</button>
        </div>
      </Card>

      <Card title="Room options" action={<Button size="sm" variant="primary" onClick={() => run(optplus.setRooms(optionId, roomIds), "Rooms saved")}>Save rooms</Button>}>
        <p className="mb-2 text-xs" style={{ color: "var(--fg-subtle)" }}>The rooms this option is offered in. Manage the list under <Link className="underline" href="/options/rooms">Rooms</Link>.</p>
        <div className="flex flex-wrap gap-2">
          {(rooms.data ?? []).filter((r) => r.is_active || roomIds.includes(r.id)).map((r) => {
            const on = roomIds.includes(r.id);
            return (
              <button key={r.id} type="button" className="btn btn-ghost btn-sm"
                style={on ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : { border: "1px solid var(--border)" }}
                onClick={() => setRoomIds((xs) => (on ? xs.filter((x) => x !== r.id) : [...xs, r.id]))}>
                {on ? "✓ " : ""}{r.name}
              </button>
            );
          })}
          {(rooms.data ?? []).length === 0 && <span className="text-sm" style={{ color: "var(--fg-subtle)" }}>No rooms yet.</span>}
        </div>
      </Card>

      <RulesCard optionId={optionId} relations={d.relations} onChange={() => { ex.reload(); onChange?.(); }} />
    </div>
  );
}

function RulesCard({ optionId, relations, onChange }: { optionId: string; relations: { id?: string; kind: string; direction?: string; option?: string | null; related_option?: string | null }[]; onChange: () => void }) {
  const opts = useAsync(() => api.listOptions({}), []);
  const [kind, setKind] = useState<"requires" | "excludes">("requires");
  const [other, setOther] = useState("");
  const toast = useToast();
  async function add() {
    try {
      await salesdesk.addRelation({ option_id: optionId, related_option_id: other, kind });
      toast.success("Rule added");
      setOther("");
      onChange();
    } catch (e) {
      toast.error("Rule not added", errMsg(e));
    }
  }
  async function remove(id?: string) {
    if (!id) return;
    try {
      await salesdesk.deleteRelation(id);
      onChange();
    } catch (e) {
      toast.error("Rule not removed", errMsg(e));
    }
  }
  return (
    <Card title="Rules (requires / excludes)">
      <p className="mb-2 text-xs" style={{ color: "var(--fg-subtle)" }}>Enforced on job selections: adding or confirming an option that breaks a rule is blocked unless staff override it with a reason.</p>
      {relations.length === 0 ? <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No rules.</p> : (
        <ul className="mb-3 space-y-1 text-sm" data-testid="option-rules">
          {relations.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2">
              <span className="min-w-0">
                <Badge tone={r.kind === "excludes" ? "danger" : "brand"}>{r.kind}</Badge>{" "}
                {r.direction === "out" ? <>this → {r.related_option}</> : <>{r.option} → this</>}
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(r.id)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
        <select className="input" value={kind} onChange={(e) => setKind(e.target.value as "requires" | "excludes")} aria-label="Rule kind">
          <option value="requires">Requires</option><option value="excludes">Excludes</option>
        </select>
        <select className="input min-w-0" value={other} onChange={(e) => setOther(e.target.value)} aria-label="Related option">
          <option value="">Choose option…</option>
          {(opts.data ?? []).filter((o) => o.id !== optionId).map((o) => <option key={o.id} value={o.id}>{o.code} — {o.name}</option>)}
        </select>
        <Button size="sm" onClick={add} disabled={!other}>Add rule</Button>
      </div>
    </Card>
  );
}
