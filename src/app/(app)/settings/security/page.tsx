"use client";

/**
 * Account security (SET-06): company password policy and session timeout (admins),
 * your own two-factor sign-in (authenticator app) and active sessions, and every
 * active session in the company (admins) with sign-out.
 */

import { useEffect, useState } from "react";

import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/feedback";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { SecuritySettings, SessionRow } from "@/types/pkg/pkg_platform";

function device(ua: string | null): string {
  if (!ua) return "Unknown device";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : /python|httpx|curl/i.test(ua) ? "API client" : "Browser";
  return [br, os].filter(Boolean).join(" on ");
}

function Policy({ admin }: { admin: boolean }) {
  const toast = useToast();
  const s = useAsync(() => platformApi.security(), []);
  const [f, setF] = useState<SecuritySettings | null>(null);
  useEffect(() => { if (s.data) setF(s.data); }, [s.data]);
  async function save() {
    if (!f) return;
    try { setF(await platformApi.saveSecurity(f)); toast.success("Security policy saved"); }
    catch (e) { toast.error("Could not save", e instanceof Error ? e.message : undefined); }
  }
  if (s.loading && !f) return <Loading variant="text" />;
  if (s.error) return <ErrorNote message={s.error} />;
  if (!f) return null;
  return (
    <Card title="Company policy" action={admin ? <button className="btn btn-primary btn-sm" onClick={save}>Save policy</button> : <Badge>View only</Badge>}>
      <fieldset disabled={!admin} className="grid gap-3 sm:grid-cols-2">
        <Field label="Minimum password length" hint="8 to 64 characters.">
          <input className="input" type="number" min={8} max={64} value={f.pw_min_length} onChange={(e) => setF({ ...f, pw_min_length: Number(e.target.value) || 8 })} />
        </Field>
        <Field label="Sign out after inactivity (minutes)" hint="0 = never. Applies to new sign-ins.">
          <input className="input" type="number" min={0} value={f.session_timeout_minutes} onChange={(e) => setF({ ...f, session_timeout_minutes: Number(e.target.value) || 0 })} />
        </Field>
        <div className="space-y-2 text-sm sm:col-span-2">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.pw_require_upper} onChange={(e) => setF({ ...f, pw_require_upper: e.target.checked })} /> Require upper- and lower-case letters</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.pw_require_number} onChange={(e) => setF({ ...f, pw_require_number: e.target.checked })} /> Require a number</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.pw_require_symbol} onChange={(e) => setF({ ...f, pw_require_symbol: e.target.checked })} /> Require a symbol</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.require_change_first_login} onChange={(e) => setF({ ...f, require_change_first_login: e.target.checked })} /> Users must change a password an administrator set for them at their next sign-in</label>
        </div>
      </fieldset>
    </Card>
  );
}

function TwoFactor() {
  const toast = useToast();
  const me = useAsync(() => api.me(), []);
  const [setup, setSetup] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const on = (me.data as { totp_enabled?: boolean } | null)?.totp_enabled;

  async function start() {
    try { setSetup(await platformApi.setup2fa()); setCode(""); }
    catch (e) { toast.error("Could not start", e instanceof Error ? e.message : undefined); }
  }
  async function enable() {
    try { await platformApi.enable2fa(code.trim()); toast.success("Two-factor sign-in is on"); setSetup(null); me.reload(); }
    catch (e) { toast.error("Not turned on", e instanceof Error ? e.message : undefined); }
  }
  async function disable() {
    try { await platformApi.disable2fa(pw); toast.success("Two-factor sign-in is off"); setPw(""); me.reload(); }
    catch (e) { toast.error("Not turned off", e instanceof Error ? e.message : undefined); }
  }

  return (
    <Card title="Two-factor sign-in (your account)" action={on ? <Badge tone="ok">On</Badge> : <Badge>Off</Badge>}>
      {me.loading && !me.data ? <Loading variant="text" /> : on ? (
        <div className="space-y-2">
          <p className="text-sm" style={{ color: "var(--fg-muted)" }}>Sign-in asks for a 6-digit code from your authenticator app.</p>
          <div className="flex flex-wrap gap-2">
            <input className="input sm:w-56" type="password" placeholder="Your password" aria-label="Current password" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button className="btn btn-ghost" disabled={!pw} onClick={disable}>Turn off</button>
          </div>
        </div>
      ) : setup ? (
        <div className="space-y-3">
          <p className="text-sm">1. In your authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…) choose <em>Enter a setup key</em> and type:</p>
          <p className="rounded-md px-3 py-2 font-mono text-sm tracking-wider break-all" style={{ background: "var(--neutral-soft)" }} data-testid="totp-secret">{setup.secret.match(/.{1,4}/g)?.join(" ")}</p>
          <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>Account: your email · Type: time-based · 6 digits · 30 seconds</p>
          <p className="text-sm">2. Enter the 6-digit code it shows:</p>
          <div className="flex flex-wrap gap-2">
            <input className="input sm:w-40" inputMode="numeric" maxLength={6} placeholder="123456" aria-label="Authenticator code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            <button className="btn btn-primary" disabled={code.length !== 6} onClick={enable}>Verify and turn on</button>
            <button className="btn btn-ghost" onClick={() => setSetup(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm" style={{ color: "var(--fg-muted)" }}>Protect your account with a code from your phone in addition to your password.</p>
          <button className="btn btn-primary" onClick={start}>Set up two-factor sign-in</button>
        </div>
      )}
    </Card>
  );
}

function Sessions({ admin }: { admin: boolean }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const mine = useAsync(() => platformApi.mySessions(), []);
  const all = useAsync(() => (admin ? platformApi.allSessions() : Promise.resolve([] as SessionRow[])), [admin]);

  function revoke(s: SessionRow, asAdmin: boolean) {
    confirm({
      title: s.current ? "Sign out this device?" : "Sign out that session?",
      body: s.current ? "You will be returned to the sign-in page." : "That device will have to sign in again.",
      confirmLabel: "Sign out", tone: "danger",
      onConfirm: async () => {
        await (asAdmin ? platformApi.revokeSession(s.id) : platformApi.revokeMySession(s.id));
        toast.success("Session ended");
        mine.reload(); all.reload();
      },
    });
  }

  const table = (rows: SessionRow[], asAdmin: boolean) => (
    <DataTable columns={[...(asAdmin ? [{ key: "u", label: "User" }] : []), { key: "d", label: "Device" }, { key: "ip", label: "IP" }, { key: "s", label: "Signed in" }, { key: "l", label: "Last active" }, { key: "a", label: "", align: "right" as const }]} empty="No active sessions.">
      {rows.map((s) => (
        <tr key={s.id}>
          {asAdmin && <td className="text-sm">{s.user_name}</td>}
          <td className="text-sm">{device(s.user_agent)} {s.current && <Badge tone="brand">This device</Badge>}</td>
          <td className="text-sm">{s.ip ?? "—"}</td>
          <td className="text-sm whitespace-nowrap">{new Date(s.created_at).toLocaleString("en-US")}</td>
          <td className="text-sm whitespace-nowrap">{s.last_seen_at ? new Date(s.last_seen_at).toLocaleString("en-US") : "—"}</td>
          <td className="num"><button className="btn btn-ghost btn-sm" onClick={() => revoke(s, asAdmin)}>Sign out</button></td>
        </tr>
      ))}
    </DataTable>
  );

  return (
    <>
      <Card title="Your active sessions" padded={false}>
        {mine.loading && !mine.data ? <Loading /> : mine.error ? <div className="p-5"><ErrorNote message={mine.error} /></div> : table(mine.data ?? [], false)}
      </Card>
      {admin && (
        <Card title="All active sessions" padded={false}>
          {all.loading && !all.data ? <Loading /> : all.error ? <div className="p-5"><ErrorNote message={all.error} /></div> : table(all.data ?? [], true)}
        </Card>
      )}
      {dialog}
    </>
  );
}

export default function SecurityPage() {
  const me = useAsync(() => api.me(), []);
  const admin = me.data?.role === "owner" || me.data?.role === "admin";
  return (
    <div>
      <PageHeader title="Account security" subtitle="Password rules, automatic sign-out, two-factor sign-in and active sessions." />
      <div className="space-y-6">
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Policy admin={admin} />
          <TwoFactor />
        </div>
        <Sessions admin={admin} />
      </div>
    </div>
  );
}
