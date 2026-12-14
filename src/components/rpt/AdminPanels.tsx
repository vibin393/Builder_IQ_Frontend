"use client";

import { useEffect, useState } from "react";

import { ExportButtons, ReportTable } from "@/components/rpt/ReportTable";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorNote, Loading, Modal, money } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { rpt } from "@/lib/pkg/pkg_reports";
import type { AgingRequest, ApprovalKind, LimitUser, OwnerInput, VatSnapshot } from "@/types/pkg/pkg_reports";

const msg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const KIND_LABEL: Record<ApprovalKind, string> = { po: "Purchase order", change_order: "Change order", addenda: "Addenda", delta: "Differential (delta)" };

/* ------------------------------------------------------------------ approval limits */
export function ApprovalLimitsPanel() {
  const toast = useToast();
  const data = useAsync(() => rpt.limits(), []);
  const [edit, setEdit] = useState<LimitUser | null>(null);
  const [form, setForm] = useState<Record<string, { min: string; max: string }>>({});
  const [chk, setChk] = useState({ user: "", kind: "po" as ApprovalKind, amount: "" });
  const [chkRes, setChkRes] = useState<string | null>(null);

  const open = (u: LimitUser) => {
    setEdit(u);
    const f: Record<string, { min: string; max: string }> = {};
    for (const k of data.data?.kinds ?? []) f[k] = { min: u.limits[k]?.min_amount?.toString() ?? "", max: u.limits[k]?.max_amount?.toString() ?? "" };
    setForm(f);
  };
  const save = async () => {
    if (!edit) return;
    try {
      await rpt.setLimits(edit.user_id, Object.entries(form).map(([kind, v]) => ({
        kind: kind as ApprovalKind, min_amount: v.min === "" ? null : Number(v.min), max_amount: v.max === "" ? null : Number(v.max),
      })));
      toast.success("Limits saved", edit.full_name);
      setEdit(null); data.reload();
    } catch (e) { toast.error("Could not save", msg(e)); }
  };
  const check = async () => {
    try {
      const r = await rpt.checkLimit(chk.kind, Number(chk.amount || 0), chk.user || undefined);
      setChkRes(`${r.allowed ? "Allowed" : "Refused"} — ${r.reason}`);
    } catch (e) { setChkRes(msg(e)); }
  };
  if (data.error) return <ErrorNote message={data.error} />;
  if (!data.data) return <Loading />;
  return (
    <div className="space-y-5">
      <Card title="Minimum and maximum approval limits per user" padded={false}>
        <table className="data" data-testid="limits-table">
          <thead><tr><th>User</th><th>Role</th>{data.data.kinds.map((k) => <th key={k} className="num">{KIND_LABEL[k]} max / min</th>)}<th /></tr></thead>
          <tbody>{data.data.users.map((u) => (
            <tr key={u.user_id} data-testid={`limits-${u.email}`}>
              <td>{u.full_name}<div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{u.email}</div></td>
              <td>{u.role}</td>
              {data.data!.kinds.map((k) => (
                <td key={k} className="num">{u.unlimited ? "Unlimited" : u.limits[k]
                  ? `${u.limits[k]!.max_amount !== null ? money(u.limits[k]!.max_amount, 0) : "—"} / ${u.limits[k]!.min_amount !== null ? money(u.limits[k]!.min_amount, 0) : "—"}`
                  : "No limit"}</td>
              ))}
              <td>{!u.unlimited && <button className="btn btn-ghost btn-sm" onClick={() => open(u)} data-testid={`edit-limits-${u.email}`}>Edit</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      </Card>
      <Card title="Check a limit (the same check other modules call)">
        <div className="flex flex-wrap items-end gap-2">
          <select className="input max-w-xs" value={chk.user} onChange={(e) => setChk({ ...chk, user: e.target.value })} data-testid="chk-user">
            <option value="">Me</option>{data.data.users.map((u) => <option key={u.user_id} value={u.user_id}>{u.full_name}</option>)}
          </select>
          <select className="input max-w-xs" value={chk.kind} onChange={(e) => setChk({ ...chk, kind: e.target.value as ApprovalKind })} data-testid="chk-kind">
            {data.data.kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
          <input className="input max-w-[10rem]" type="number" placeholder="Amount" value={chk.amount} onChange={(e) => setChk({ ...chk, amount: e.target.value })} data-testid="chk-amount" />
          <button className="btn btn-primary" onClick={check} data-testid="chk-run">Check</button>
          {chkRes && <span className="text-sm" data-testid="chk-result">{chkRes}</span>}
        </div>
      </Card>
      <Modal open={!!edit} title={`Limits — ${edit?.full_name ?? ""}`} onClose={() => setEdit(null)}>
        <p className="mb-3 text-xs" style={{ color: "var(--fg-subtle)" }}>Maximum = largest addition the user may approve. Minimum = largest credit (zero or negative). Leave both blank for no limit.</p>
        {Object.entries(form).map(([k, v]) => (
          <div key={k} className="mb-2 grid grid-cols-[9rem_1fr_1fr] items-center gap-2 text-sm">
            <span>{KIND_LABEL[k as ApprovalKind]}</span>
            <input className="input" type="number" placeholder="Max" value={v.max} onChange={(e) => setForm({ ...form, [k]: { ...v, max: e.target.value } })} data-testid={`lim-max-${k}`} />
            <input className="input" type="number" placeholder="Min (credit)" value={v.min} onChange={(e) => setForm({ ...form, [k]: { ...v, min: e.target.value } })} data-testid={`lim-min-${k}`} />
          </div>
        ))}
        <button className="btn btn-primary mt-3" onClick={save} data-testid="lim-save">Save limits</button>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ priority messages */
export function PriorityPanel() {
  const toast = useToast();
  const look = useAsync(() => rpt.lookups(), []);
  const [user, setUser] = useState("");
  const data = useAsync(() => rpt.priority(user || undefined), [user]);
  const inbox = useAsync(() => rpt.priorityInbox(), []);
  const [local, setLocal] = useState<Record<string, boolean>>({});
  useEffect(() => setLocal({}), [user]);
  const toggle = async (kind: string, v: boolean) => {
    setLocal((l) => ({ ...l, [kind]: v }));
    try { await rpt.setPriority([{ kind, is_priority: v }], user || undefined); inbox.reload(); }
    catch (e) { setLocal((l) => ({ ...l, [kind]: !v })); toast.error("Could not save", msg(e)); }
  };
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card title="Priority messages" action={
        <select className="input" value={user} onChange={(e) => setUser(e.target.value)} data-testid="prio-user">
          <option value="">Me</option>{look.data?.users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
        </select>}>
        <p className="mb-3 text-xs" style={{ color: "var(--fg-subtle)" }}>Flagged events show in the priority inbox, on top of the normal in-app / email forwarding settings.</p>
        {data.error && <ErrorNote message={data.error} />}
        <div className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2" data-testid="prio-list">
          {data.data?.kinds.map((k) => (
            <label key={k.kind} className="flex items-center gap-2">
              <input type="checkbox" checked={local[k.kind] ?? k.is_priority} onChange={(e) => toggle(k.kind, e.target.checked)} data-testid={`prio-${k.kind}`} />
              <span>{k.kind}</span>
            </label>
          ))}
        </div>
      </Card>
      <Card title="My priority inbox">
        {!inbox.data?.items.length ? <p className="text-sm" style={{ color: "var(--fg-muted)" }}>Nothing unread in your priority events.</p> : (
          <ul className="space-y-2 text-sm">{inbox.data.items.map((n) => (
            <li key={n.id}><Badge tone="warn">{n.kind}</Badge> <span className="ml-1">{n.title}</span></li>
          ))}</ul>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ copy community */
export function CopyCommunityPanel() {
  const toast = useToast();
  const look = useAsync(() => rpt.lookups(), []);
  const [src, setSrc] = useState("");
  const [f, setF] = useState({ name: "", code: "", plans: true, phases: true, settings: true, budget: true, lots: false });
  const [res, setRes] = useState<string | null>(null);
  const go = async () => {
    try {
      const r = await rpt.copyCommunity(src, f);
      setRes(`Created ${r.name} (${r.code}): ${Object.entries(r.copied).map(([k, v]) => `${v} ${k.replace("_", " ")}`).join(", ")}`);
      toast.success("Community copied", r.name);
      look.reload();
    } catch (e) { toast.error("Copy failed", msg(e)); }
  };
  return (
    <Card title="Copy community">
      <div className="grid max-w-2xl gap-3">
        <label className="block text-sm"><span className="text-xs font-medium">Copy from</span>
          <select className="input" value={src} onChange={(e) => setSrc(e.target.value)} data-testid="copy-src">
            <option value="">Choose…</option>{look.data?.communities.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
          </select></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm"><span className="text-xs font-medium">New name</span>
            <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="copy-name" /></label>
          <label className="block text-sm"><span className="text-xs font-medium">New code</span>
            <input className="input" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} data-testid="copy-code" /></label>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          {(["plans", "phases", "settings", "budget", "lots"] as const).map((k) => (
            <label key={k} className="flex items-center gap-1.5">
              <input type="checkbox" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} data-testid={`copy-${k}`} />
              {{ plans: "Plan links", phases: "Phases", settings: "Budget settings", budget: "Budget scopes, bids, fees & lines", lots: "Lot layout (unreleased)" }[k]}
            </label>
          ))}
        </div>
        <div><button className="btn btn-primary" disabled={!src || !f.name || !f.code} onClick={go} data-testid="copy-go">Copy community</button></div>
        {res && <p className="text-sm" data-testid="copy-result">{res}</p>}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ view as trade */
export function ViewAsTradePanel() {
  const vendors = useAsync(() => rpt.vatVendors(), []);
  const [vid, setVid] = useState("");
  const [snap, setSnap] = useState<VatSnapshot | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const audit = useAsync(() => rpt.vatAudit().catch(() => []), [snap?.vendor.id]);
  useEffect(() => {
    if (!vid) { setSnap(null); return; }
    rpt.vatSnapshot(vid).then(setSnap).catch((e) => setErr(msg(e)));
  }, [vid]);
  return (
    <div className="space-y-5">
      <Card title="View the trade portal as a vendor (read-only, audited)">
        <select className="input max-w-md" value={vid} onChange={(e) => setVid(e.target.value)} data-testid="vat-vendor">
          <option value="">Choose a trade partner…</option>
          {vendors.data?.map((v) => <option key={v.id} value={v.id}>{v.name}{v.pos ? ` · ${v.pos} POs` : ""}{v.has_login ? " · has login" : ""}</option>)}
        </select>
        {err && <ErrorNote message={err} />}
      </Card>
      {snap && (
        <div className="space-y-4" data-testid="vat-portal">
          <div className="rounded-md p-3 text-sm" style={{ background: "var(--warning-soft, #fff7e6)", border: "1px solid var(--border)" }} data-testid="vat-banner">
            Viewing as <b>{snap.vendor.name}</b> — read-only preview. Nothing can be acknowledged or changed here, and this view is logged under {snap.viewed_by}.
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card title="Open purchase orders"><div className="text-2xl font-semibold">{snap.me.open_purchase_orders}</div></Card>
            <Card title="Upcoming tasks"><div className="text-2xl font-semibold">{snap.me.upcoming_tasks}</div></Card>
            <Card title="Open service orders"><div className="text-2xl font-semibold">{snap.me.open_service_orders}</div></Card>
          </div>
          <Card title="Purchase orders" padded={false}>
            <table className="data"><thead><tr><th>PO</th><th>Job</th><th>Title</th><th>Status</th><th>Issued</th><th className="num">Amount</th></tr></thead>
              <tbody>{snap.purchase_orders.map((p) => <tr key={p.id}><td>{p.po_number}</td><td>{p.job_number}</td><td>{p.title}</td><td>{p.status}</td><td>{p.issued_date}</td><td className="num">{money(p.amount, 2)}</td></tr>)}</tbody></table>
            {!snap.purchase_orders.length && <p className="p-4 text-sm">No purchase orders.</p>}
          </Card>
          <Card title="Bids" padded={false}>
            <table className="data"><thead><tr><th>Package</th><th>Status</th><th>Due</th><th className="num">Amount</th></tr></thead>
              <tbody>{snap.bids.map((b) => <tr key={b.id}><td>{b.package_number} {b.package}</td><td>{b.status}</td><td>{b.due_date}</td><td className="num">{b.amount !== null ? money(b.amount, 2) : "—"}</td></tr>)}</tbody></table>
            {!snap.bids.length && <p className="p-4 text-sm">No bids.</p>}
          </Card>
          <Card title="Service orders" padded={false}>
            <table className="data"><thead><tr><th>Request</th><th>Status</th><th>Scheduled</th></tr></thead>
              <tbody>{snap.service_orders.map((s) => <tr key={s.id}><td>{s.request_number} {s.title}</td><td>{s.status}</td><td>{s.scheduled_date}</td></tr>)}</tbody></table>
            {!snap.service_orders.length && <p className="p-4 text-sm">No service orders.</p>}
          </Card>
          <Card title={`Schedule (${snap.schedule.length} visible items)`}><p className="text-sm" style={{ color: "var(--fg-muted)" }}>Published schedule items visible to this trade in the next 30 days.</p></Card>
        </div>
      )}
      <Card title="Audit — who viewed which trade" padded={false}>
        <table className="data" data-testid="vat-audit"><thead><tr><th>When</th><th>Staff</th><th>Vendor</th><th>Action</th><th>IP</th></tr></thead>
          <tbody>{(audit.data ?? []).slice(0, 20).map((a, i) => <tr key={i}><td>{new Date(a.created_at).toLocaleString()}</td><td>{a.viewed_by}</td><td>{a.vendor}</td><td>{a.action}</td><td>{a.ip}</td></tr>)}</tbody></table>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ bulk invites */
export function BulkInvitesPanel() {
  const toast = useToast();
  const rows = useAsync(() => rpt.vendorInvites(), []);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const invitable = (rows.data ?? []).filter((r) => r.portal_status === "none" || r.portal_status === "invited");
  const send = async () => {
    try {
      const r = await rpt.bulkInvite([...sel], message || undefined);
      setResult(`${r.invited} invited, ${r.skipped} skipped. Email: ${[...new Set(r.results.map((x) => x.email_status).filter(Boolean))].join(", ") || "—"}`);
      toast.success("Invites created", `${r.invited} vendor(s)`);
      setSel(new Set()); rows.reload();
    } catch (e) { toast.error("Invite failed", msg(e)); }
  };
  if (rows.error) return <ErrorNote message={rows.error} />;
  return (
    <Card title="Bulk vendor onboarding invites" padded={false} action={
      <div className="flex items-center gap-2">
        <button className="btn btn-ghost btn-sm" onClick={() => setSel(new Set(invitable.filter((r) => r.portal_status === "none").map((r) => r.id)))} data-testid="inv-select-all">Select all not invited</button>
        <button className="btn btn-primary btn-sm" disabled={!sel.size} onClick={send} data-testid="inv-send">Invite {sel.size || ""}</button>
      </div>}>
      <div className="p-4">
        <input className="input" placeholder="Optional message added to every invite" value={message} onChange={(e) => setMessage(e.target.value)} data-testid="inv-message" />
        {result && <p className="mt-2 text-sm" data-testid="inv-result">{result}</p>}
      </div>
      <div className="overflow-auto" style={{ maxHeight: 520 }}>
        <table className="data" data-testid="inv-table"><thead><tr><th /><th>Vendor</th><th>Email</th><th>Portal</th><th>Invited</th></tr></thead>
          <tbody>{(rows.data ?? []).map((r) => (
            <tr key={r.id}>
              <td><input type="checkbox" disabled={r.portal_status === "active" || r.portal_status === "no_email"} checked={sel.has(r.id)}
                onChange={(e) => { const s = new Set(sel); if (e.target.checked) s.add(r.id); else s.delete(r.id); setSel(s); }} data-testid={`inv-${r.code}`} /></td>
              <td>{r.name}</td><td>{r.email ?? "—"}</td>
              <td><Badge tone={r.portal_status === "active" ? "ok" : r.portal_status === "invited" ? "brand" : "neutral"}>{r.portal_status.replace("_", " ")}</Badge></td>
              <td>{r.invited_at ? new Date(r.invited_at).toLocaleDateString() : ""}</td>
            </tr>
          ))}</tbody></table>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ warranty aging */
export function WarrantyAgingPanel() {
  const data = useAsync(() => rpt.aging(), []);
  const [drill, setDrill] = useState<{ title: string; rows: AgingRequest[] } | null>(null);
  if (data.error) return <ErrorNote message={data.error} />;
  if (!data.data) return <Loading />;
  return (
    <>
      <Card title="Customer service — open requests by rep and age" padded={false} action={<ExportButtons onExport={(f) => rpt.agingExport(f)} testid="aging-export" />}>
        <div data-testid="aging-grid">
          <ReportTable rep={data.data} onCell={async (row, col) => {
            const rep = (row.rep_id as string | null) ?? "unassigned";
            setDrill({ title: `${row.rep} — ${col.label}`, rows: await rpt.agingRequests(rep, col.key) });
          }} />
        </div>
      </Card>
      <Modal open={!!drill} title={drill?.title ?? ""} onClose={() => setDrill(null)}>
        <table className="data" data-testid="aging-drill"><thead><tr><th>Request</th><th>Subject</th><th>Status</th><th className="num">Age</th></tr></thead>
          <tbody>{drill?.rows.map((r) => <tr key={r.id}><td>{r.request_number}</td><td>{r.title}</td><td>{r.status}</td><td className="num">{r.age_days}</td></tr>)}</tbody></table>
        {!drill?.rows.length && <p className="text-sm">No requests.</p>}
      </Modal>
    </>
  );
}

/* ------------------------------------------------------------------ owners */
const EMPTY: OwnerInput = { last_name: "", first_name: "", email: "", phone: "", community_id: null, address: "", settlement_date: null };

export function OwnersPanel({ onImport }: { onImport: () => void }) {
  const toast = useToast();
  const look = useAsync(() => rpt.lookups(), []);
  const [search, setSearch] = useState("");
  const rows = useAsync(() => rpt.owners({ search: search || undefined }), [search]);
  const [form, setForm] = useState<OwnerInput | null>(null);
  const save = async () => {
    if (!form) return;
    try {
      const body = { ...form, community_id: form.community_id || null, settlement_date: form.settlement_date || null, email: form.email || null };
      await rpt.createOwner(body);
      toast.success("Owner added"); setForm(null); rows.reload();
    } catch (e) { toast.error("Could not save", msg(e)); }
  };
  const sync = async () => {
    try { const r = await rpt.ownersSync(); toast.success("Owners synced from contracts", `${r.created} new, ${r.updated} updated`); rows.reload(); }
    catch (e) { toast.error("Sync failed", msg(e)); }
  };
  return (
    <Card title="Owners / lots" padded={false} action={
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
        <input className="input min-w-[7rem] max-w-[14rem] flex-1" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} data-testid="own-search" />
        <button className="btn btn-ghost btn-sm" onClick={sync} data-testid="own-sync">Sync from contracts</button>
        <button className="btn btn-ghost btn-sm" onClick={onImport} data-testid="own-import">Import</button>
        <ExportButtons onExport={(f) => rpt.ownersExport(f)} testid="own-export" />
        <button className="btn btn-primary btn-sm" onClick={() => setForm({ ...EMPTY })} data-testid="own-add">Add owner</button>
      </div>}>
      {rows.error && <ErrorNote message={rows.error} />}
      <div className="overflow-auto" style={{ maxHeight: 560 }}>
        <table className="data" data-testid="own-table"><thead><tr><th>Owner</th><th>Community</th><th>Lot</th><th>Address</th><th>Email</th><th>Settlement</th><th className="num">Requests</th><th /></tr></thead>
          <tbody>{(rows.data ?? []).map((o) => (
            <tr key={o.id}>
              <td>{o.last_name}{o.first_name ? `, ${o.first_name}` : ""}</td><td>{o.community}</td><td>{o.lot_number}</td><td>{o.address}</td>
              <td>{o.email}</td><td>{o.settlement_date}</td><td className="num">{o.requests}</td>
              <td><button className="btn btn-ghost btn-sm" onClick={async () => { await rpt.deleteOwner(o.id); rows.reload(); }}>Remove</button></td>
            </tr>
          ))}</tbody></table>
        {!rows.data?.length && <p className="p-4 text-sm" style={{ color: "var(--fg-muted)" }}>No owners yet — add one, import a file or sync from signed contracts.</p>}
      </div>
      <Modal open={!!form} title="Add owner" onClose={() => setForm(null)}>
        {form && (
          <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-2">
              <input className="input" placeholder="First name" value={form.first_name ?? ""} onChange={(e) => setForm({ ...form, first_name: e.target.value })} data-testid="own-first" />
              <input className="input" placeholder="Last name *" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} data-testid="own-last" />
            </div>
            <input className="input" placeholder="Email" value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="own-email" />
            <select className="input" value={form.community_id ?? ""} onChange={(e) => setForm({ ...form, community_id: e.target.value || null })} data-testid="own-community">
              <option value="">Community…</option>{look.data?.communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input className="input" placeholder="Address" value={form.address ?? ""} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <label className="text-xs">Settlement date<input className="input" type="date" value={form.settlement_date ?? ""} onChange={(e) => setForm({ ...form, settlement_date: e.target.value })} /></label>
            <button className="btn btn-primary" disabled={!form.last_name.trim()} onClick={save} data-testid="own-save">Save</button>
          </div>
        )}
      </Modal>
    </Card>
  );
}
