"use client";
// Plan Option Codes (Buildtopia 74): status, relationships, room options, update status of many. Owned by pkg_optplus.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, Tabs, money } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { optplus } from "@/lib/pkg/pkg_optplus";
import type { OptionStatus } from "@/types/pkg/pkg_optplus";

import { OptStatusBadge, errMsg } from "./common";

const TABS = ["Option codes", "Room options"] as const;
type Scope = "plan" | "community" | "company";

export function PlanOptionCodes() {
  const plans = useAsync(() => api.listPlans(), []);
  const comms = useAsync(() => api.listCommunities(), []);
  const [planId, setPlanId] = useState("");
  const [communityId, setCommunityId] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]>("Option codes");
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("");
  const [st, setSt] = useState<OptionStatus | "">("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [newStatus, setNewStatus] = useState<OptionStatus>("inactive");
  const [scope, setScope] = useState<Scope>("plan");
  const toast = useToast();
  useEffect(() => { if (!planId && plans.data?.length) setPlanId(plans.data[0].id); }, [plans.data, planId]);
  const codes = useAsync(() => (planId ? optplus.planCodes(planId, communityId || undefined) : Promise.resolve(null)), [planId, communityId]);
  useEffect(() => setPicked(new Set()), [planId, communityId]);

  const rows = useMemo(() => (codes.data?.rows ?? []).filter((r) => {
    if (cat && r.category !== cat) return false;
    if (st && r.effective_status !== st) return false;
    const q = search.trim().toLowerCase();
    return !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q);
  }), [codes.data, cat, st, search]);
  const catNames = useMemo(() => [...new Set((codes.data?.rows ?? []).map((r) => r.category))].sort((a, b) => a.localeCompare(b)), [codes.data]);
  const allOn = rows.length > 0 && rows.every((r) => picked.has(r.option_id));

  async function apply() {
    if (scope === "community" && !communityId) {
      toast.error("Pick a community first");
      return;
    }
    try {
      const r = await optplus.bulkStatus({
        option_ids: [...picked], status: newStatus, scope,
        plan_id: scope === "plan" ? planId : undefined, community_id: scope === "community" ? communityId : undefined,
      });
      toast.success(`${r.updated} option${r.updated === 1 ? "" : "s"} set to ${newStatus}`);
      setPicked(new Set());
      codes.reload();
    } catch (e) {
      toast.error("Status not changed", errMsg(e));
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Field label="Plan">
            <select className="input" value={planId} onChange={(e) => setPlanId(e.target.value)} aria-label="Plan">
              {(plans.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.code} {p.name}</option>)}
            </select>
          </Field>
          <Field label="Community" hint="Show and set status for one community">
            <select className="input" value={communityId} onChange={(e) => setCommunityId(e.target.value)} aria-label="Community">
              <option value="">All communities</option>
              {(comms.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        </div>
      </Card>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      {codes.loading ? <Loading /> : codes.error ? <ErrorNote message={codes.error} /> : !codes.data ? null : tab === "Option codes" ? (
        <Card padded={false}>
          <div className="grid gap-2 p-4 md:grid-cols-3">
            <input className="input" placeholder="Search code or description…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
            <select className="input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category filter">
              <option value="">All categories</option>
              {catNames.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="input" value={st} onChange={(e) => setSt(e.target.value as OptionStatus | "")} aria-label="Status filter">
              <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option>
            </select>
          </div>
          {picked.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 px-4 pb-3" data-testid="bulk-bar"
              style={{ background: "var(--brand-soft)", paddingTop: 10 }}>
              <span className="text-sm font-medium">Update status of {picked.size} option{picked.size === 1 ? "" : "s"}:</span>
              <select className="input" style={{ width: "auto" }} value={newStatus} onChange={(e) => setNewStatus(e.target.value as OptionStatus)} aria-label="New status">
                <option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option>
              </select>
              <select className="input" style={{ width: "auto" }} value={scope} onChange={(e) => setScope(e.target.value as Scope)} aria-label="Scope">
                <option value="plan">for this plan</option>
                <option value="community" disabled={!communityId}>for this community</option>
                <option value="company">company-wide</option>
              </select>
              <Button variant="primary" size="sm" onClick={apply}>Update status</Button>
            </div>
          )}
          <DataTable columns={[
            { key: "sel", label: <input type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setPicked(allOn ? new Set() : new Set(rows.map((r) => r.option_id)))} /> },
            { key: "code", label: "Option code" }, { key: "desc", label: "Description" }, { key: "cat", label: "Category" },
            { key: "st", label: "Status" }, { key: "rel", label: "Relationships" }, { key: "rooms", label: "Rooms" },
            { key: "price", label: "Price", align: "right" },
          ]} empty="No option codes on this plan.">
            {rows.map((r) => (
              <tr key={r.option_id} data-testid={`pc-${r.code}`}>
                <td><input type="checkbox" aria-label={`Select ${r.code}`} checked={picked.has(r.option_id)}
                  onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(r.option_id)) n.delete(r.option_id); else n.add(r.option_id); return n; })} /></td>
                <td className="whitespace-nowrap"><Link href={`/options/${r.option_id}`} className="font-medium hover:underline" style={{ color: "var(--brand)" }}>{r.code}</Link>
                  {r.plan_specific && <div><Badge tone="neutral">plan-specific</Badge></div>}</td>
                <td className="min-w-0" style={{ maxWidth: 260 }}>{r.name}</td>
                <td>{r.category}</td>
                <td>
                  <OptStatusBadge status={r.effective_status} />
                  {r.effective_status !== r.company_status || r.plan_status !== "active" || (r.community_status && r.community_status !== "active") ? (
                    <div className="mt-1 text-xs" style={{ color: "var(--fg-subtle)" }}>
                      company {r.company_status} · plan {r.plan_status}{r.community_status ? ` · community ${r.community_status}` : ""}
                    </div>
                  ) : null}
                </td>
                <td className="text-xs" style={{ maxWidth: 240 }}>
                  {r.relationships.length ? r.relationships.map((x, i) => (
                    <div key={i} style={{ color: x.kind === "excludes" ? "var(--danger)" : undefined }}>{x.text}</div>
                  )) : "—"}
                </td>
                <td className="text-xs">{r.rooms.map((x) => x.name).join(", ") || "—"}</td>
                <td className="num">{money(r.price ?? 0)}</td>
              </tr>
            ))}
          </DataTable>
        </Card>
      ) : (
        <div className="fill-last grid gap-4 md:grid-cols-2">
          {codes.data.room_options.length === 0 && (
            <Card><p className="text-sm" style={{ color: "var(--fg-subtle)" }}>This plan has no rooms yet. Add them under <Link href="/options/rooms" className="underline">Rooms</Link>.</p></Card>
          )}
          {codes.data.room_options.map((r) => (
            <Card key={r.room_id} title={r.name}>
              {r.options.length === 0 ? <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No options in this room.</p> : (
                <ul className="space-y-1 text-sm">
                  {r.options.map((o) => (
                    <li key={o.option_id} className="flex items-center justify-between gap-2">
                      <Link href={`/options/${o.option_id}`} className="min-w-0 truncate hover:underline">{o.code} — {o.name}</Link>
                      <OptStatusBadge status={o.effective_status} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
