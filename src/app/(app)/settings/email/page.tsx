"use client";

/**
 * Email settings (EXT-07 / MSG-07 / EXT-08): the outgoing mail server, a test email,
 * the outbox of everything the app tried to send, and the inbound email address that
 * files forwarded mail into Messages.
 */

import { useEffect, useState } from "react";

import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, PageHeader, Tabs } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { EmailSettings, OutboxRow } from "@/types/pkg/pkg_platform";

const TABS = ["outgoing", "outbox", "inbound"] as const;
const STATUS_TONE = { sent: "ok", queued: "warn", failed: "danger", not_configured: "neutral" } as const;

function Outgoing() {
  const toast = useToast();
  const cfg = useAsync(() => platformApi.emailSettings(), []);
  const [f, setF] = useState<Partial<EmailSettings> & { smtp_password?: string }>({});
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; detail: string } | null>(null);
  useEffect(() => { if (cfg.data) setF({ ...cfg.data, smtp_password: "" }); }, [cfg.data]);

  async function save() {
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        smtp_host: f.smtp_host || null, smtp_port: f.smtp_port ? Number(f.smtp_port) : null, smtp_tls: f.smtp_tls ?? "starttls",
        smtp_user: f.smtp_user || null, from_address: f.from_address || null, from_name: f.from_name || null,
      };
      if (f.smtp_password) body.smtp_password = f.smtp_password;
      const r = await platformApi.saveEmailSettings(body);
      setF({ ...r, smtp_password: "" });
      toast.success("Email settings saved", r.configured ? "Outgoing email is on." : "Add a server and From address to turn email on.");
    } catch (e) { toast.error("Could not save", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }
  async function clearPassword() {
    try { const r = await platformApi.saveEmailSettings({ smtp_password: "" }); setF({ ...r, smtp_password: "" }); toast.success("Password removed"); }
    catch (e) { toast.error("Could not remove", e instanceof Error ? e.message : undefined); }
  }
  async function sendTest() {
    if (!to.trim()) return;
    setBusy(true);
    setTest(null);
    try { setTest(await platformApi.testEmail(to.trim())); }
    catch (e) { toast.error("Test failed", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  if (cfg.loading && !cfg.data) return <Loading />;
  if (cfg.error) return <ErrorNote message={cfg.error} />;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <Card title="Outgoing mail server (SMTP)" action={cfg.data?.configured ? <Badge tone="ok">Email on</Badge> : <Badge>Not configured</Badge>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="SMTP host"><input className="input" placeholder="smtp.yourprovider.com" value={f.smtp_host ?? ""} onChange={(e) => setF({ ...f, smtp_host: e.target.value })} /></Field>
          <Field label="Port"><input className="input" type="number" placeholder="587" value={f.smtp_port ?? ""} onChange={(e) => setF({ ...f, smtp_port: e.target.value ? Number(e.target.value) : null })} /></Field>
          <Field label="Security">
            <select className="input" value={f.smtp_tls ?? "starttls"} onChange={(e) => setF({ ...f, smtp_tls: e.target.value as EmailSettings["smtp_tls"] })}>
              <option value="starttls">STARTTLS (port 587)</option><option value="ssl">SSL/TLS (port 465)</option><option value="none">None</option>
            </select>
          </Field>
          <Field label="Username"><input className="input" autoComplete="off" value={f.smtp_user ?? ""} onChange={(e) => setF({ ...f, smtp_user: e.target.value })} /></Field>
          <Field label="Password" hint={cfg.data?.password_set ? "A password is stored (encrypted). Leave blank to keep it." : "Stored encrypted; never shown again."}>
            <input className="input" type="password" autoComplete="new-password" value={f.smtp_password ?? ""} onChange={(e) => setF({ ...f, smtp_password: e.target.value })} />
          </Field>
          <Field label="From name"><input className="input" placeholder="Titan CR Inc" value={f.from_name ?? ""} onChange={(e) => setF({ ...f, from_name: e.target.value })} /></Field>
          <Field label="From address"><input className="input" type="email" placeholder="noreply@yourcompany.com" value={f.from_address ?? ""} onChange={(e) => setF({ ...f, from_address: e.target.value })} /></Field>
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {cfg.data?.password_set && <button className="btn btn-ghost" onClick={clearPassword}>Remove stored password</button>}
          <button className="btn btn-primary" disabled={busy} onClick={save}>Save</button>
        </div>
      </Card>
      <Card title="Send a test email">
        <Field label="Send to"><input className="input" type="email" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <button className="btn btn-primary mt-3 w-full" disabled={busy || !to.trim()} onClick={sendTest}>Send test email</button>
        {test && (
          <p role="status" className="mt-3 text-sm" style={{ color: test.ok ? "var(--ok)" : "var(--danger)" }}>
            {test.ok ? "Sent. Check the inbox." : `Not sent: ${test.detail}`}
          </p>
        )}
      </Card>
    </div>
  );
}

function Outbox() {
  const toast = useToast();
  const [status, setStatus] = useState("");
  const rows = useAsync(() => platformApi.outbox(status || undefined), [status]);
  async function retry() {
    try { const r = await platformApi.retryOutbox(); toast.success(`Retried: ${r.sent} sent, ${r.failed} failed`); rows.reload(); }
    catch (e) { toast.error("Retry failed", e instanceof Error ? e.message : undefined); }
  }
  return (
    <Card title="Outbox" padded={false} action={<div className="flex gap-2">
      <select className="input w-auto" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All</option><option value="sent">Sent</option><option value="failed">Failed</option><option value="queued">Queued</option><option value="not_configured">Not sent (no email set up)</option>
      </select>
      <button className="btn btn-ghost btn-sm" onClick={retry}>Retry unsent</button>
    </div>}>
      {rows.loading && !rows.data ? <Loading /> : rows.error ? <div className="p-5"><ErrorNote message={rows.error} /></div> : (
        <DataTable columns={[{ key: "d", label: "When" }, { key: "to", label: "To" }, { key: "s", label: "Subject" }, { key: "k", label: "Kind" }, { key: "st", label: "Status" }]} empty="Nothing has been sent yet.">
          {(rows.data ?? []).map((r: OutboxRow) => (
            <tr key={r.id}>
              <td className="text-sm whitespace-nowrap">{new Date(r.created_at).toLocaleString("en-US")}</td>
              <td className="text-sm">{r.to_email}</td>
              <td className="text-sm">{r.subject}</td>
              <td className="text-xs">{r.kind}</td>
              <td>
                <Badge tone={STATUS_TONE[r.status]}>{r.status === "not_configured" ? "Not sent — email not configured" : r.status}</Badge>
                {r.error && r.status === "failed" && <span className="block text-xs" style={{ color: "var(--danger)" }}>{r.error}</span>}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </Card>
  );
}

function Inbound() {
  const toast = useToast();
  const [reveal, setReveal] = useState(false);
  const inb = useAsync(() => platformApi.inbound(reveal), [reveal]);
  async function rotate() {
    try { await platformApi.rotateInbound(); setReveal(true); inb.reload(); toast.success("New secret generated", "Update it in your mail provider."); }
    catch (e) { toast.error("Could not rotate", e instanceof Error ? e.message : undefined); }
  }
  if (inb.loading && !inb.data) return <Loading />;
  if (inb.error) return <ErrorNote message={inb.error} />;
  const d = inb.data!;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Your inbox address">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>Forward or CC email here and it lands in Messages › Client &amp; trade, with attachments.</p>
        <p className="mt-3 break-all rounded-md px-3 py-2 font-mono text-sm" style={{ background: "var(--neutral-soft)" }}>{d.address}</p>
        <p className="mt-3 text-sm" style={{ color: "var(--fg-muted)" }}>To file it against a job, add the job number after a plus sign:</p>
        <p className="mt-1 break-all rounded-md px-3 py-2 font-mono text-sm" style={{ background: "var(--neutral-soft)" }}>{d.job_address_pattern}</p>
      </Card>
      <Card title="Mail provider webhook" action={<div className="flex gap-1">
        <button className="btn btn-ghost btn-sm" onClick={() => setReveal((v) => !v)}>{reveal ? "Hide secret" : "Show secret"}</button>
        <button className="btn btn-ghost btn-sm" onClick={rotate}>Rotate</button>
      </div>}>
        <dl className="space-y-2 text-sm">
          <div><dt className="text-xs" style={{ color: "var(--fg-subtle)" }}>Webhook URL</dt><dd className="break-all font-mono">{`<your API URL>${d.webhook_path}`}</dd></div>
          <div><dt className="text-xs" style={{ color: "var(--fg-subtle)" }}>Header</dt><dd className="font-mono">{d.secret_header}: {d.secret ?? "••••••••"}</dd></div>
        </dl>
        <p className="mt-3 text-xs" style={{ color: "var(--fg-muted)" }}>
          Point your provider&apos;s inbound-parse webhook (Postmark Inbound, SendGrid Inbound Parse, Mailgun Routes) at the URL above for the domain
          <span className="font-mono"> inbound.builderiq.app</span>, sending the secret in the header. Postmark JSON and SendGrid multipart bodies are accepted as-is.
        </p>
      </Card>
    </div>
  );
}

export default function EmailSettingsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("outgoing");
  return (
    <div>
      <PageHeader title="Email" subtitle="How BuilderIQ sends notifications and invites, what it has sent, and where incoming email goes." />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      {tab === "outgoing" ? <Outgoing /> : tab === "outbox" ? <Outbox /> : <Inbound />}
    </div>
  );
}
