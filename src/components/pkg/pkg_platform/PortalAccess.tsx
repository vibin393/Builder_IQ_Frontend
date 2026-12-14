"use client";

/**
 * SET-05 portal access: client contacts, subs/vendors and internal users with their
 * login status, and invites. An invite creates the portal login and sends (via the
 * outbox) a single-use, 7-day link to /accept-invite/<token> where they set a password.
 */

import { useEffect, useState } from "react";

import { useToast } from "@/components/Toast";
import { ExportButton } from "@/components/shared/ExportButton";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, Modal, Tabs, day, type Tone } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { InviteResult, PortalAccessRow, PortalStatus } from "@/types/pkg/pkg_platform";

const KINDS = ["client", "sub", "internal"] as const;
type Kind = (typeof KINDS)[number];
const KIND_LABEL: Record<Kind, string> = { client: "Client contacts", sub: "Subs/vendors", internal: "Internal users" };
const STATUS: Record<PortalStatus, { label: string; tone: Tone }> = {
  none: { label: "No portal access", tone: "neutral" },
  invited: { label: "Invited", tone: "warn" },
  expired: { label: "Invite expired", tone: "danger" },
  active: { label: "Active", tone: "ok" },
  inactive: { label: "Deactivated", tone: "neutral" },
  no_login: { label: "Not signed in yet", tone: "neutral" },
};
const STAFF_ROLES = ["admin", "executive", "sales", "purchasing", "accounting", "superintendent", "warranty"];

export function PortalAccess({ canInvite }: { canInvite: boolean }) {
  const toast = useToast();
  const [kind, setKind] = useState<Kind>("client");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(search), 300); return () => clearTimeout(t); }, [search]);
  const rows = useAsync(() => platformApi.portalAccess(kind, q || undefined), [kind, q]);
  const roles = useAsync(() => (canInvite ? platformApi.roles() : Promise.resolve([])), [canInvite]);
  const [target, setTarget] = useState<PortalAccessRow | null>(null);
  const [newUser, setNewUser] = useState(false);
  const [form, setForm] = useState({ email: "", full_name: "", role: "superintendent", custom_role_id: "", message: "" });
  const [result, setResult] = useState<InviteResult | null>(null);
  const [busy, setBusy] = useState(false);

  function open(row: PortalAccessRow | null) {
    setTarget(row);
    setNewUser(row === null);
    setResult(null);
    setForm({ email: row?.email ?? "", full_name: row?.name ?? "", role: "superintendent", custom_role_id: "", message: "" });
  }

  async function send() {
    setBusy(true);
    try {
      const body = kind === "client"
        ? { kind, buyer_id: target!.id, email: form.email || undefined, message: form.message || undefined }
        : kind === "sub"
          ? { kind, vendor_id: target!.id, email: form.email || undefined, full_name: form.full_name || undefined, message: form.message || undefined }
          : { kind, email: form.email, full_name: form.full_name, role: form.custom_role_id ? undefined : form.role, custom_role_id: form.custom_role_id || undefined, message: form.message || undefined };
      const r = await platformApi.invite(body);
      setResult(r);
      toast.success("Invite created", r.email_status === "not_configured" ? "Email is not configured — copy the link below and send it yourself." : `Sent to ${r.email}`);
      rows.reload();
    } catch (e) { toast.error("Could not invite", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  async function revoke(row: PortalAccessRow) {
    if (!row.invite_id) return;
    try { await platformApi.revokeInvite(row.invite_id); toast.success("Invite withdrawn"); rows.reload(); }
    catch (e) { toast.error("Could not withdraw", e instanceof Error ? e.message : undefined); }
  }

  const link = result?.accept_link ? `${window.location.origin}${result.accept_link}` : "";
  const data = rows.data ?? [];
  return (
    <>
      <Tabs tabs={KINDS} active={kind} onChange={(k) => { setKind(k); setSearch(""); }} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input className="input w-full sm:w-64" placeholder={`Search ${KIND_LABEL[kind].toLowerCase()}`} aria-label="Search portal access" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ExportButton filename={`portal-access-${kind}`} rows={data} columns={[
          { key: "name", label: "Name" }, { key: "email", label: "Email" }, { key: "phone", label: "Phone" },
          { key: "detail", label: kind === "client" ? "Jobs" : kind === "sub" ? "Trade" : "Role" },
          { key: "status", label: "Portal", value: (r: PortalAccessRow) => STATUS[r.status].label },
          { key: "last_login_at", label: "Last sign-in" },
        ]} />
        {kind === "internal" && canInvite && <button className="btn btn-primary" onClick={() => open(null)}>Invite a teammate</button>}
      </div>
      <Card padded={false}>
        {rows.loading && !rows.data ? <Loading /> : rows.error ? <div className="p-5"><ErrorNote message={rows.error} /></div> : (
          <DataTable columns={[
            { key: "name", label: "Name" }, { key: "email", label: "Email" },
            { key: "detail", label: kind === "client" ? "Job(s)" : kind === "sub" ? "Trade" : "Role" },
            { key: "status", label: "Portal access" }, { key: "act", label: "", align: "right" },
          ]} empty="Nobody here yet.">
            {data.map((r) => (
              <tr key={r.id}>
                <td className="font-medium">{r.name}</td>
                <td className="text-sm">{r.email ?? <span style={{ color: "var(--fg-subtle)" }}>No email</span>}</td>
                <td className="text-sm">{r.detail ?? "—"}</td>
                <td>
                  <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                  {r.status === "invited" && r.invited_at && <span className="ml-1 text-xs" style={{ color: "var(--fg-subtle)" }}>{day(r.invited_at)}</span>}
                </td>
                <td className="num">
                  {canInvite && (
                    <div className="flex justify-end gap-1">
                      {r.status !== "active" && r.status !== "inactive" && (kind !== "internal" || r.status !== "none") && (
                        <button className="btn btn-ghost btn-sm" onClick={() => open(r)}>{r.status === "none" ? "Invite" : "Resend invite"}</button>
                      )}
                      {r.status === "invited" && <button className="btn btn-ghost btn-sm" onClick={() => revoke(r)}>Withdraw</button>}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>

      <Modal open={target !== null || newUser} title={result ? "Invite ready" : `Invite ${target?.name ?? "a teammate"}`} onClose={() => { setTarget(null); setNewUser(false); }}>
        {result ? (
          <div className="space-y-3">
            <p className="text-sm">
              {result.email_status === "not_configured"
                ? <>Outgoing email is not configured, so the invite was <strong>not emailed</strong>. Send this link to {result.email} yourself (it works once and expires {day(result.expires_at)}):</>
                : <>An invite was queued to <strong>{result.email}</strong>. The link works once and expires {day(result.expires_at)}:</>}
            </p>
            <div className="flex gap-2">
              <input className="input" readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} />
              <button className="btn btn-ghost" onClick={() => { void navigator.clipboard?.writeText(link); toast.success("Link copied"); }}>Copy</button>
            </div>
            <div className="flex justify-end"><button className="btn btn-primary" onClick={() => { setTarget(null); setNewUser(false); }}>Done</button></div>
          </div>
        ) : (
          <div className="space-y-3">
            {kind === "internal" && (
              <>
                <Field label="Full name"><input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></Field>
                <Field label="Role">
                  <select className="input" value={form.custom_role_id ? `custom:${form.custom_role_id}` : form.role}
                    onChange={(e) => e.target.value.startsWith("custom:") ? setForm({ ...form, custom_role_id: e.target.value.slice(7) }) : setForm({ ...form, role: e.target.value, custom_role_id: "" })}>
                    {STAFF_ROLES.map((r) => <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}
                    {(roles.data ?? []).map((r) => <option key={r.id} value={`custom:${r.id}`}>{r.name} (custom)</option>)}
                  </select>
                </Field>
              </>
            )}
            <Field label="Email" hint={kind !== "internal" && target?.email ? "The address on their record is used." : undefined}>
              <input className="input" type="email" value={form.email} disabled={kind !== "internal" && !!target?.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Personal message (optional)"><textarea className="input" rows={2} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></Field>
            <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
              {kind === "client" ? "They will see their home in the client portal (what they see is set in Settings › Client portal)." : kind === "sub" ? "They will see only their own purchase orders, schedule and messages in the sub/vendor portal." : "They choose their own password from the link."}
            </p>
            <div className="flex justify-end gap-2">
              <button className="btn btn-ghost" onClick={() => { setTarget(null); setNewUser(false); }}>Cancel</button>
              <button className="btn btn-primary" disabled={busy || !form.email.trim() || (kind === "internal" && !form.full_name.trim())} onClick={send}>{busy ? "Sending…" : "Send invite"}</button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

export default PortalAccess;
