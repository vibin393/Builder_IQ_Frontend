"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ErrBox, MktgNav, SendBadge, errText, when } from "@/components/mktg/common";
import { PageHeader } from "@/components/ui";
import { mktg } from "@/lib/pkg/pkg_mktg";
import type { Send } from "@/types/pkg/pkg_mktg";

const STATUSES = ["", "scheduled", "draft", "in_progress", "completed", "errors", "cancelled"];

export default function HistoryPage() {
  const [rows, setRows] = useState<Send[] | null>(null);
  const [st, setSt] = useState("");
  const [kind, setKind] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const load = () => mktg.sends({ status: st || undefined, kind: kind || undefined }).then(setRows).catch((e) => setErr(errText(e)));
  useEffect(() => { load(); }, [st, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <PageHeader title="Send history" subtitle="Every campaign send, mass email and letter batch, with per-recipient results."
        action={<button className="btn btn-ghost" onClick={async () => { await mktg.runDue(); load(); }}>Run due now</button>} />
      <MktgNav />
      <ErrBox err={err} />
      <div className="mb-3 flex gap-2">
        <select className="input" style={{ maxWidth: 200 }} value={st} onChange={(e) => setSt(e.target.value)} data-testid="hist-status">
          {STATUSES.map((s) => <option key={s} value={s}>{s ? s.replace("_", " ") : "Any status"}</option>)}
        </select>
        <select className="input" style={{ maxWidth: 200 }} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Any kind</option><option value="campaign">Campaign</option><option value="mass_email">Mass email</option><option value="letters">Letters</option>
        </select>
      </div>
      <div className="card overflow-x-auto">
        <table className="data w-full text-sm" data-testid="hist-list">
          <thead><tr><th>Name</th><th>Kind</th><th>Status</th><th>Audience</th><th>Template</th><th>Scheduled</th><th>Executed</th>
            <th className="num">Total</th><th className="num">Sent / outbox</th><th className="num">Suppressed</th><th className="num">Skipped</th><th>By</th></tr></thead>
          <tbody>
            {(rows ?? []).map((s) => (
              <tr key={s.id}>
                <td style={{ minWidth: "13rem" }}><Link href={`/marketing/history/${s.id}`} style={{ color: "var(--brand-fg)" }} className="font-medium">{s.name}</Link></td>
                <td className="whitespace-nowrap">{s.kind.replace("_", " ")}</td><td><SendBadge status={s.status} /></td>
                <td>{s.group_name ?? "Selected records"}</td><td>{s.template_name ?? "—"}</td>
                <td className="whitespace-nowrap">{when(s.scheduled_at)}</td><td className="whitespace-nowrap">{when(s.executed_at)}</td>
                <td className="num tnum">{s.total}</td><td className="num tnum">{s.kind === "letters" ? "—" : `${s.sent} / ${s.held}`}</td>
                <td className="num tnum">{s.suppressed}</td><td className="num tnum">{s.skipped}</td><td>{s.created_by ?? ""}</td>
              </tr>
            ))}
            {rows && rows.length === 0 && <tr><td colSpan={12} className="py-8 text-center">Nothing here.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
