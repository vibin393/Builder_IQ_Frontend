"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { MktgNav, SendBadge, when } from "@/components/mktg/common";
import { PageHeader } from "@/components/ui";
import { mktg } from "@/lib/pkg/pkg_mktg";
import type { ContactGroup, Send, Template } from "@/types/pkg/pkg_mktg";

export default function MarketingHome() {
  const [groups, setGroups] = useState<ContactGroup[] | null>(null);
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [sends, setSends] = useState<Send[] | null>(null);
  useEffect(() => {
    mktg.groups().then(setGroups).catch(() => setGroups([]));
    mktg.templates().then(setTemplates).catch(() => setTemplates([]));
    mktg.sends().then(setSends).catch(() => setSends([]));
  }, []);
  const tiles = [
    { label: "Contact groups", value: groups?.length, href: "/marketing/audience" },
    { label: "Templates", value: templates?.length, href: "/marketing/templates" },
    { label: "Sends", value: sends?.length, href: "/marketing/history" },
    { label: "Scheduled", value: sends?.filter((s) => s.status === "scheduled").length, href: "/marketing/history" },
  ];
  return (
    <div>
      <PageHeader title="Marketing" subtitle="Contact groups, email templates with merge tags, campaign sends, mass email, mail-merge letters and community documents."
        action={<Link className="btn btn-primary" href="/marketing/send" data-testid="mktg-new-send">New campaign send</Link>} />
      <MktgNav />
      <div className="mb-5 grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))" }}>
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="card p-4">
            <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{t.label}</div>
            <div className="tnum text-2xl font-semibold">{t.value ?? "…"}</div>
          </Link>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <div className="p-3 font-semibold">Recent sends</div>
        <table className="data w-full text-sm">
          <thead><tr><th>Name</th><th>Kind</th><th>Status</th><th>Audience</th><th className="num">Recipients</th><th>Run</th></tr></thead>
          <tbody>
            {(sends ?? []).slice(0, 8).map((s) => (
              <tr key={s.id}>
                <td><Link href={`/marketing/history/${s.id}`} style={{ color: "var(--brand-fg)" }}>{s.name}</Link></td>
                <td>{s.kind.replace("_", " ")}</td><td><SendBadge status={s.status} /></td>
                <td>{s.group_name ?? (s.kind === "campaign" ? "—" : "Selected records")}</td>
                <td className="num tnum">{s.total}</td><td>{when(s.executed_at ?? s.scheduled_at)}</td>
              </tr>
            ))}
            {sends && sends.length === 0 && <tr><td colSpan={6} className="py-8 text-center" style={{ color: "var(--fg-subtle)" }}>Nothing sent yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
