"use client";

/**
 * Sales — lead proposals, proposal templates, the sales calendar, the lead map and
 * the sales settings (proposal format, worksheet, activity calendar, activity types).
 *
 * A proposal is built and sent from its own page (/proposals/[id]): worksheet,
 * client document, print/PDF preview, and online acceptance.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { useConfirm } from "@/components/feedback";
import { SalesSettingsPanel } from "@/components/pkg/pkg_sales/SalesAdmin";
import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import {
  Badge, Card, DataTable, EmptyState, ErrorNote, Field, Loading, Modal,
  PageHeader, Tabs, Tone, day, money,
} from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { salesProposalsApi, type SalesProposal, type SalesTemplate } from "@/lib/pkg/pkg_sales";
import type { LeadMapPoint, SalesCalendarEvent } from "@/types/api";

type Tab = "proposals" | "templates" | "calendar" | "map" | "settings";
const TABS: readonly Tab[] = ["proposals", "templates", "calendar", "map", "settings"] as const;

function propTone(s: string): Tone {
  return s === "accepted" ? "ok" : s === "declined" ? "danger" : s === "sent" ? "brand" : s === "expired" ? "warn" : "neutral";
}
const KIND_TONE: Record<string, Tone> = { follow_up: "warn", appointment: "brand", proposal_expiry: "danger", projected_close: "ok", activity: "brand" };

function viewed(v: string | null) {
  return v ? new Date(v).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";
}

function SalesMap({ points }: { points: LeadMapPoint[] }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<unknown>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if ((window as unknown as { L?: unknown }).L) { setReady(true); return; }
    const css = document.createElement("link");
    css.rel = "stylesheet"; css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    css.integrity = "sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H";
    css.crossOrigin = "anonymous";
    document.head.appendChild(css);
    const sc = document.createElement("script");
    sc.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"; sc.async = true;
    sc.integrity = "sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH";
    sc.crossOrigin = "anonymous";
    sc.onload = () => setReady(true);
    document.body.appendChild(sc);
  }, []);
  useEffect(() => {
    if (!ready || !ref.current) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const L = (window as unknown as { L?: any }).L; if (!L) return;
    const pts = points.filter((p) => p.lat && p.lng);
    if (!mapRef.current) {
      mapRef.current = L.map(ref.current).setView(pts.length ? [Number(pts[0].lat), Number(pts[0].lng)] : [39.5, -98.35], pts.length ? 10 : 4);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(mapRef.current);
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const map = mapRef.current as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    map._m?.forEach((m: any) => map.removeLayer(m)); map._m = [];
    const lls: [number, number][] = [];
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
    pts.forEach((p) => {
      const ll: [number, number] = [Number(p.lat), Number(p.lng)];
      lls.push(ll);
      const mk = L.marker(ll).addTo(map);
      mk.bindPopup(`<strong>${esc(p.name)}</strong><br>${esc(p.city ?? "")} · ${esc(p.status)}`);
      map._m.push(mk);
    });
    if (lls.length) map.fitBounds(lls, { padding: [40, 40], maxZoom: 13 });
    setTimeout(() => map.invalidateSize(), 50);
  }, [ready, points]);
  return <div ref={ref} style={{ height: 460, width: "100%", borderRadius: 12, overflow: "hidden", background: "var(--neutral-soft)" }} />;
}

export default function SalesPage() {
  const toast = useToast();
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const [tab, setTab] = useState<Tab>("proposals");
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t && (TABS as readonly string[]).includes(t)) setTab(t as Tab);
  }, []);

  const leads = useAsync(() => api.listLeads({ size: 200 }), []);
  const proposals = useAsync(() => (tab === "proposals" ? salesProposalsApi.list() : Promise.resolve([] as SalesProposal[])), [tab]);
  const calendar = useAsync(() => (tab === "calendar" ? api.salesCalendar() : Promise.resolve([] as SalesCalendarEvent[])), [tab]);
  const mapPts = useAsync(() => (tab === "map" ? api.leadMap() : Promise.resolve([] as LeadMapPoint[])), [tab]);
  const templates = useAsync(() => (tab === "templates" ? salesProposalsApi.templates() : Promise.resolve([] as SalesTemplate[])), [tab]);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ lead_id: "", title: "", amount: "", valid_until: "" });
  const [busy, setBusy] = useState(false);
  const [editTpl, setEditTpl] = useState<SalesTemplate | null>(null);

  async function create() {
    if (!form.lead_id || !form.title.trim()) { toast.error("Pick a lead and give the proposal a title."); return; }
    setBusy(true);
    try {
      const p = await salesProposalsApi.create({ lead_id: form.lead_id, title: form.title.trim(), amount: Number(form.amount) || 0, valid_until: form.valid_until || null });
      toast.success("Proposal created");
      router.push(`/proposals/${p.id}`);
    } catch (e) { toast.error("Could not create", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }
  async function act(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); toast.success(ok); proposals.reload(); }
    catch (e) { toast.error("That did not go through", e instanceof Error ? e.message : undefined); }
  }
  function remove(p: SalesProposal) {
    confirm({ title: "Delete proposal?", body: `"${p.title}" will be removed.`, confirmLabel: "Delete", tone: "danger",
      onConfirm: async () => { try { await salesProposalsApi.remove(p.id); toast.success("Deleted"); proposals.reload(); } catch (e) { toast.error("Could not delete", e instanceof Error ? e.message : undefined); } } });
  }
  function removeTemplate(t: SalesTemplate) {
    confirm({
      title: "Delete template?", body: `"${t.name}" will be removed.`, confirmLabel: "Delete", tone: "danger",
      onConfirm: async () => {
        try { await api.deleteProposalTemplate(t.id); toast.success("Template deleted"); templates.reload(); }
        catch (e) { toast.error("Could not delete", e instanceof Error ? e.message : undefined); }
      },
    });
  }

  // group calendar by date
  const calByDate = useMemo(() => {
    const m = new Map<string, SalesCalendarEvent[]>();
    for (const e of calendar.data ?? []) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [calendar.data]);

  return (
    <div>
      <PageHeader
        title="Sales"
        subtitle="Lead proposals and templates, the sales calendar, the lead map and sales settings."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/leads" className="btn btn-ghost">Leads</Link>
            <Link href="/leads?view=calendar" className="btn btn-ghost">Activity calendar</Link>
            {tab === "proposals" && <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>New proposal</button>}
          </div>
        }
      />

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === "proposals" && (
        <Card
          padded={false}
          action={
            <ExportButton
              filename="lead-proposals"
              rows={proposals.data ?? []}
              columns={[
                { key: "lead_name", label: "Lead" },
                { key: "title", label: "Proposal" },
                { key: "total", label: "Client price" },
                { key: "total_cost", label: "Builder cost" },
                { key: "status", label: "Status" },
                { key: "sent_on", label: "Sent" },
                { key: "last_viewed_at", label: "Last viewed" },
                { key: "valid_until", label: "Valid until" },
                { key: "accepted_by_name", label: "Accepted by" },
              ]}
            />
          }
          title="Lead proposals"
        >
          {proposals.loading ? <Loading /> : proposals.error ? <div className="p-5"><ErrorNote message={proposals.error} /></div> : (
            <DataTable
              columns={[
                { key: "lead", label: "Lead" }, { key: "title", label: "Title" }, { key: "amt", label: "Amount", align: "right" },
                { key: "st", label: "Status" }, { key: "sent", label: "Sent" }, { key: "viewed", label: "Last viewed" }, { key: "valid", label: "Valid until" }, { key: "act", label: "" },
              ]}
              empty="No lead proposals yet."
            >
              {(proposals.data ?? []).map((p) => (
                <tr key={p.id}>
                  <td className="font-medium" style={{ minWidth: "8.5rem" }}><Link href={`/leads/${p.lead_id}`} style={{ color: "var(--brand)" }}>{p.lead_name}</Link></td>
                  <td style={{ minWidth: "10rem" }}><Link href={`/proposals/${p.id}`} style={{ color: "var(--brand)" }}>{p.title}</Link></td>
                  <td className="num tnum whitespace-nowrap">
                    {money(p.total)}
                    {p.items.length > 0 && <span className="ml-1 text-xs" style={{ color: "var(--fg-subtle)" }}>({p.items.length})</span>}
                  </td>
                  <td><Badge tone={propTone(p.is_expired ? "expired" : p.status)}>{p.is_expired ? "expired" : p.status}</Badge></td>
                  <td className="text-sm whitespace-nowrap" style={{ color: "var(--fg-muted)" }}>{p.sent_on ? day(p.sent_on) : "—"}</td>
                  <td className="text-sm" style={{ color: "var(--fg-muted)", minWidth: "7rem" }}>{viewed(p.last_viewed_at)}</td>
                  <td className="text-sm whitespace-nowrap" style={{ color: "var(--fg-muted)" }}>{p.valid_until ? day(p.valid_until) : "—"}</td>
                  <td className="num w-px whitespace-nowrap">
                    <div className="flex justify-end gap-1.5">
                      <Link className="btn btn-sm btn-ghost" href={`/proposals/${p.id}`}>Open</Link>
                      {p.status === "sent" && <>
                        <button className="btn btn-sm btn-ghost" onClick={() => act(() => salesProposalsApi.accept(p.id), "Accepted")}>Accept</button>
                        <button className="btn btn-sm btn-ghost" onClick={() => act(() => salesProposalsApi.decline(p.id), "Declined")}>Decline</button>
                      </>}
                      <button className="btn btn-sm btn-ghost" onClick={() => remove(p)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </Card>
      )}

      {tab === "templates" && (
        <Card
          padded={false}
          title="Proposal templates"
          action={
            <ExportButton
              filename="proposal-templates"
              rows={templates.data ?? []}
              columns={[
                { key: "name", label: "Template name" },
                { key: "description", label: "Template description" },
                { key: "total_cost", label: "Total builder cost" },
                { key: "markup_amount", label: "Markup" },
                { key: "total", label: "Total price" },
              ]}
            />
          }
        >
          {templates.loading ? <Loading /> : templates.error ? <div className="p-5"><ErrorNote message={templates.error} /></div> : (templates.data ?? []).length === 0 ? (
            <EmptyState title="No proposal templates yet" hint="Build a proposal, then use “Save as template” on its worksheet to reuse its line items." />
          ) : (
            <DataTable
              columns={[
                { key: "n", label: "Template name" }, { key: "d", label: "Template description" }, { key: "items", label: "Items", align: "right" },
                { key: "cost", label: "Total builder cost", align: "right" }, { key: "mu", label: "Markup", align: "right" },
                { key: "total", label: "Total", align: "right" }, { key: "act", label: "" },
              ]}
            >
              {(templates.data ?? []).map((t) => (
                <tr key={t.id}>
                  <td className="font-medium">{t.name}</td>
                  <td className="text-sm" style={{ color: "var(--fg-muted)" }}>{t.description || "—"}</td>
                  <td className="num tnum">{t.items.length}</td>
                  <td className="num tnum">{money(t.total_cost, 2)}</td>
                  <td className="num tnum">
                    {money(t.markup_amount, 2)}
                    {Number(t.total_cost) > 0 && (
                      <span className="ml-1 text-xs" style={{ color: "var(--fg-subtle)" }}>({((Number(t.markup_amount) / Number(t.total_cost)) * 100).toFixed(1)}%)</span>
                    )}
                  </td>
                  <td className="num tnum">{money(t.total, 2)}</td>
                  <td className="num">
                    <div className="flex justify-end gap-1">
                      <button className="btn btn-sm btn-ghost" onClick={() => setEditTpl(t)}>Edit</button>
                      <button className="btn btn-sm btn-ghost" onClick={() => removeTemplate(t)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </Card>
      )}

      {tab === "calendar" && (
        <Card>
          {calendar.loading ? <Loading variant="text" /> : calendar.error ? <ErrorNote message={calendar.error} /> : calByDate.length === 0 ? (
            <EmptyState title="Nothing scheduled" hint="Follow-ups, design sessions and proposal expiries in the next 30 days will show here." />
          ) : (
            <div className="space-y-5">
              {calByDate.map(([d, events]) => (
                <div key={d}>
                  <div className="mb-2 text-sm font-semibold">{day(d)}</div>
                  <div className="space-y-2">
                    {events.map((e, i) => (
                      <div key={i} className="flex items-center gap-2 rounded-lg px-3 py-2" style={{ background: "var(--neutral-soft)" }}>
                        <Badge tone={KIND_TONE[e.kind] ?? "neutral"}>{e.kind.replaceAll("_", " ")}</Badge>
                        <span className="text-sm font-medium">{e.title}</span>
                        {e.detail && <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>· {e.detail}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "map" && (
        <Card padded={false}>
          {mapPts.loading ? <Loading variant="text" label="Loading leads" /> : mapPts.error ? <div className="p-5"><ErrorNote message={mapPts.error} /></div> : (mapPts.data ?? []).length === 0 ? (
            <EmptyState title="No mapped leads" hint="Leads appear here once their address has been geocoded." />
          ) : (
            <div className="p-4">
              <div className="mb-2 text-right text-sm"><Link href="/map?layer=lead" style={{ color: "var(--brand)" }}>Open the full map (clustering, map all, fullscreen) →</Link></div>
              <SalesMap points={mapPts.data ?? []} />
            </div>
          )}
        </Card>
      )}

      {tab === "settings" && <SalesSettingsPanel />}

      <Modal open={createOpen} title="New lead proposal" onClose={() => setCreateOpen(false)}>
        <div className="space-y-3">
          <Field label="Lead">
            <select className="input" value={form.lead_id} onChange={(e) => setForm({ ...form, lead_id: e.target.value })} aria-label="Proposal lead">
              <option value="">Select a lead…</option>
              {(leads.data?.items ?? []).map((l) => <option key={l.id} value={l.id}>{l.full_name}</option>)}
            </select>
          </Field>
          <Field label="Title"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-label="Proposal title" /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Flat amount (optional)"><input className="input" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
            <Field label="Valid until"><input className="input" type="date" value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} aria-label="Valid until" /></Field>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setCreateOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={busy} onClick={create}>{busy ? "Creating…" : "Create"}</button>
        </div>
      </Modal>

      {editTpl && <TemplateEdit t={editTpl} onClose={() => setEditTpl(null)} onSaved={() => { setEditTpl(null); templates.reload(); }} />}

      {dialog}
    </div>
  );
}

function TemplateEdit({ t, onClose, onSaved }: { t: SalesTemplate; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(t.name);
  const [description, setDescription] = useState(t.description ?? "");
  async function save() {
    try {
      await salesProposalsApi.updateTemplate(t.id, { name: name.trim() || t.name, description: description.trim() || null });
      toast.success("Template saved");
      onSaved();
    } catch (e) { toast.error("Could not save", e instanceof Error ? e.message : undefined); }
  }
  return (
    <Modal open title="Edit proposal template" onClose={onClose}>
      <div className="space-y-3">
        <Field label="Template name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Template name" /></Field>
        <Field label="Template description"><textarea className="input" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Template description" /></Field>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save}>Save</button>
      </div>
    </Modal>
  );
}
