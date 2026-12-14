"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { EmailFrame, ErrBox, MktgNav, Section, errText } from "@/components/mktg/common";
import { PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { mktg } from "@/lib/pkg/pkg_mktg";
import type { ContactGroup, Recipient, Rendered, Template } from "@/types/pkg/pkg_mktg";

/** Selected leads -> template -> send. Accepts ?lead_ids=a,b,c from the Leads list. */
function MassEmail() {
  const sp = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [communityId, setCommunityId] = useState("");
  const [status, setStatus] = useState("");
  const [communities, setCommunities] = useState<{ id: string; name: string }[]>([]);
  const [leads, setLeads] = useState<Recipient[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set((sp.get("lead_ids") ?? "").split(",").filter(Boolean)));
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [when, setWhen] = useState("");
  const [preview, setPreview] = useState<Rendered | null>(null);
  const [groups, setGroups] = useState<ContactGroup[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    api.listCommunities().then((c) => setCommunities(c.map((x) => ({ id: x.id, name: x.name })))).catch(() => undefined);
    mktg.templates({ kind: "email" }).then(setTemplates).catch(() => undefined);
    mktg.groups().then((g) => setGroups(g.filter((x) => x.group_type === "static"))).catch(() => undefined);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      mktg.search("lead", q, 500, { community_id: communityId || undefined, status: status || undefined }).then((rows) => setLeads(rows)).catch((e) => setErr(errText(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [q, communityId, status]);
  const firstPicked = leads.find((l) => picked.has(l.entity_id));
  useEffect(() => {
    if (!templateId) { setPreview(null); return; }
    mktg.preview({ template_id: templateId, entity_type: "lead", entity_id: firstPicked?.entity_id ?? null }).then(setPreview).catch(() => undefined);
  }, [templateId, firstPicked?.entity_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const visible = leads;
  const allOn = visible.length > 0 && visible.every((l) => picked.has(l.entity_id));

  const send = async () => {
    setBusy(true); setErr(null);
    try {
      const s = await mktg.massEmail({ lead_ids: Array.from(picked), template_id: templateId, scheduled_at: when ? new Date(when).toISOString() : null });
      router.push(`/marketing/history/${s.id}`);
    } catch (e) { setErr(errText(e)); setBusy(false); }
  };
  const addToGroup = async (gid: string) => {
    if (!gid) return;
    try {
      const r = await mktg.addMembers(gid, Array.from(picked).map((id) => ({ entity_type: "lead" as const, entity_id: id })));
      setNote(`Added ${r.added} to the group (now ${r.count}).`);
    } catch (e) { setErr(errText(e)); }
  };

  return (
    <div>
      <PageHeader title="Mass email" subtitle="Pick leads, pick a template, send. Each lead gets their own merged copy; unsubscribed addresses are skipped." />
      <MktgNav />
      <ErrBox err={err} />
      {note && <div className="card mb-3 p-3 text-sm">{note}</div>}
      <div className="grid gap-4" style={{ gridTemplateColumns: "minmax(0,1.2fr) minmax(0,1fr)" }}>
        <Section title={`Leads — ${picked.size} selected`}>
          <div className="mb-2 flex gap-2">
            <input className="input" placeholder="Search name or email…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="me-search" />
            <select className="input" style={{ maxWidth: 180 }} value={communityId} onChange={(e) => setCommunityId(e.target.value)}>
              <option value="">Any community</option>{communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className="input" style={{ maxWidth: 140 }} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Any status</option>{["new", "contacted", "qualified", "appointment", "on_hold"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
            </select>
          </div>
          <div className="overflow-auto" style={{ maxHeight: 460 }}>
            <table className="data w-full text-sm" data-testid="me-leads">
              <thead><tr><th><input type="checkbox" aria-label="Select all" checked={allOn} data-testid="me-all"
                onChange={() => setPicked((p) => { const n = new Set(p); visible.forEach((l) => (allOn ? n.delete(l.entity_id) : l.email && n.add(l.entity_id))); return n; })} /></th>
                <th>Lead</th><th>Email</th><th>Status</th></tr></thead>
              <tbody>{visible.map((l) => (
                <tr key={l.entity_id}>
                  <td><input type="checkbox" disabled={!l.email} checked={picked.has(l.entity_id)} onChange={() => toggle(l.entity_id)} data-testid="me-pick" /></td>
                  <td>{l.name}</td><td>{l.email ?? <span style={{ color: "var(--fg-subtle)" }}>no email</span>}</td><td>{l.detail?.replace("_", " ") ?? ""}</td>
                </tr>))}</tbody>
            </table>
          </div>
          {picked.size > 0 && groups.length > 0 && (
            <div className="mt-2 flex items-center gap-2 text-sm">Add selected to a static group:
              <select className="input" style={{ maxWidth: 220 }} defaultValue="" onChange={(e) => addToGroup(e.target.value)}>
                <option value="">— choose —</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
          )}
        </Section>
        <Section title="Template & send">
          <label className="block text-sm">Template
            <select className="input mt-1" value={templateId} onChange={(e) => setTemplateId(e.target.value)} data-testid="me-template">
              <option value="">— choose —</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.category} · {t.name}</option>)}
            </select></label>
          <label className="mt-2 block text-sm">Send at (leave empty to send now)
            <input type="datetime-local" className="input mt-1" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
          <button className="btn btn-primary mt-3" disabled={busy || !templateId || picked.size === 0} onClick={send} data-testid="me-send">
            {busy ? "Sending…" : when ? `Schedule for ${picked.size} leads` : `Send to ${picked.size} leads`}</button>
          {preview && <div className="mt-3"><div className="mb-1 text-sm"><b>{preview.subject}</b></div><EmailFrame html={preview.html} height={380} testId="me-preview" /></div>}
        </Section>
      </div>
    </div>
  );
}

export default function MassEmailPage() {
  return <Suspense fallback={<div className="card p-6 text-sm">Loading…</div>}><MassEmail /></Suspense>;
}
