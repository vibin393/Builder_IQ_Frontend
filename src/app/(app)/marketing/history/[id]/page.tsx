"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { EmailFrame, ErrBox, MktgNav, SendBadge, errText, when } from "@/components/mktg/common";
import { Modal, PageHeader } from "@/components/ui";
import { mktg } from "@/lib/pkg/pkg_mktg";
import type { Send, SendRecipientRow } from "@/types/pkg/pkg_mktg";

export default function SendDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [s, setS] = useState<Send | null>(null);
  const [rows, setRows] = useState<SendRecipientRow[]>([]);
  const [filter, setFilter] = useState("");
  const [view, setView] = useState<{ html: string; name: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => {
    mktg.send(id).then(setS).catch((e) => setErr(errText(e)));
    mktg.recipients(id).then(setRows).catch(() => undefined);
  };
  useEffect(load, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); load(); } catch (e) { setErr(errText(e)); } };
  const shown = filter ? rows.filter((r) => r.status === filter) : rows;
  const statuses = Array.from(new Set(rows.map((r) => r.status)));
  const tiles = s ? [["Recipients", s.total], ["Sent", s.sent], ["In outbox", s.held], ["Suppressed", s.suppressed], ["Skipped", s.skipped], ["Failed", s.failed]] : [];
  return (
    <div>
      <PageHeader title={s?.name ?? "Send"} subtitle={s ? `${s.kind.replace("_", " ")} · template ${s.template_name ?? "—"} · audience ${s.group_name ?? "selected records"}${s.campaign_name ? ` · campaign ${s.campaign_name}` : ""}` : undefined}
        action={<>
          <Link className="btn btn-ghost" href="/marketing/history">All sends</Link>
          {s?.kind === "letters" && s.document_id && <button className="btn btn-primary" data-testid="open-letters" onClick={() => mktg.openLetters(s.id)}>Open letters PDF</button>}
          {s && (s.status === "draft" || s.status === "scheduled") && s.kind !== "letters" && <>
            <button className="btn btn-primary" data-testid="send-execute" onClick={() => act(() => mktg.execute(s.id))}>Send now</button>
            <button className="btn btn-ghost" data-testid="send-cancel" onClick={() => act(() => mktg.cancel(s.id))}>Cancel</button>
          </>}
        </>} />
      <MktgNav />
      <ErrBox err={err} />
      {s && <>
        <div className="mb-3 flex flex-wrap items-center gap-3 text-sm" data-testid="send-status">
          <SendBadge status={s.status} /> <span>Scheduled {when(s.scheduled_at)}</span> · <span>Executed {when(s.executed_at)}</span>
          {s.error && <span style={{ color: "var(--danger)" }}>{s.error}</span>}
        </div>
        {s.kind !== "letters" && (
          <div className="mb-4 grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))" }} data-testid="send-tiles">
            {tiles.map(([l, v]) => <div key={l} className="card p-3"><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{l}</div><div className="tnum text-xl font-semibold">{v}</div></div>)}
          </div>
        )}
        {s.held > 0 && <div className="card mb-3 p-3 text-xs" style={{ color: "var(--fg-muted)" }}>“In outbox” messages are recorded in the email outbox but were not delivered: marketing delivery is off on this server (set up Settings › Email and enable it to deliver).</div>}
      </>}
      <div className="mb-2 flex flex-wrap gap-1.5">
        {["", ...statuses].map((x) => <button key={x || "all"} className="btn btn-ghost btn-sm" onClick={() => setFilter(x)}
          style={filter === x ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>{x ? x : "All"} ({x ? rows.filter((r) => r.status === x).length : rows.length})</button>)}
      </div>
      <div className="card overflow-x-auto">
        <table className="data w-full text-sm" data-testid="recipient-list">
          <thead><tr><th>Recipient</th><th>Email</th><th>Type</th><th>Status</th><th>Subject</th><th>Outbox</th><th>Note</th><th /></tr></thead>
          <tbody>{shown.map((r) => (
            <tr key={r.id}>
              <td>{r.name}</td><td>{r.email ?? "—"}</td><td>{r.entity_type}</td><td><SendBadge status={r.status} /></td>
              <td className="max-w-xs truncate">{r.subject ?? ""}</td><td className="text-xs">{r.outbox_status ?? ""}</td>
              <td className="text-xs" style={{ color: "var(--fg-subtle)" }}>{r.error ?? ""}</td>
              <td>{s?.kind !== "letters" && r.subject && <button className="btn btn-ghost btn-sm" data-testid="view-email" onClick={async () => {
                const url = await mktg.recipientHtml(id, r.id); const html = await (await fetch(url)).text(); URL.revokeObjectURL(url);
                setView({ html, name: r.name ?? "" }); }}>View</button>}</td>
            </tr>))}
            {shown.length === 0 && <tr><td colSpan={8} className="py-6 text-center">{s?.status === "scheduled" || s?.status === "draft" ? "Recipients are created when the send runs." : "No recipients."}</td></tr>}
          </tbody>
        </table>
      </div>
      <Modal open={Boolean(view)} title={`Email to ${view?.name ?? ""}`} onClose={() => setView(null)}>
        {view && <EmailFrame html={view.html} height={480} testId="sent-email-frame" />}
      </Modal>
    </div>
  );
}
