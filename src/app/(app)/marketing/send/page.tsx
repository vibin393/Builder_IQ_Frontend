"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { EmailFrame, ErrBox, MktgNav, Steps, errText } from "@/components/mktg/common";
import { PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { mktg } from "@/lib/pkg/pkg_mktg";
import type { ContactGroup, Recipient, Rendered, Template } from "@/types/pkg/pkg_mktg";

const STEPS = ["Audience", "Template", "Schedule", "Review"];

function Wizard() {
  const sp = useSearchParams();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [channel, setChannel] = useState<"email" | "letters">(sp.get("channel") === "letters" ? "letters" : "email");
  const [groups, setGroups] = useState<ContactGroup[]>([]);
  const [groupId, setGroupId] = useState(sp.get("group") ?? "");
  const [members, setMembers] = useState<Recipient[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState(sp.get("template") ?? "");
  const [campaigns, setCampaigns] = useState<{ id: string; name: string; community_id?: string | null }[]>([]);
  const [campaignId, setCampaignId] = useState(sp.get("campaign") ?? "");
  const [communities, setCommunities] = useState<{ id: string; name: string }[]>([]);
  const [communityId, setCommunityId] = useState("");
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [timing, setTiming] = useState<"now" | "later">("now");
  const [at, setAt] = useState("");
  const [preview, setPreview] = useState<Rendered | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    mktg.groups().then(setGroups).catch((e) => setErr(errText(e)));
    api.listCommunities().then((c) => setCommunities(c.map((x) => ({ id: x.id, name: x.name })))).catch(() => undefined);
    api.listCampaigns({ size: 100 }).then((p) => setCampaigns(p.items.map((c) => ({ id: c.id, name: c.name, community_id: (c as { community_id?: string | null }).community_id })))).catch(() => undefined);
  }, []);
  useEffect(() => { mktg.templates({ kind: channel === "letters" ? "letter" : "email" }).then(setTemplates).catch(() => setTemplates([])); }, [channel]);
  useEffect(() => { if (groupId) mktg.members(groupId).then(setMembers).catch(() => setMembers([])); else setMembers([]); }, [groupId]);
  const tpl = templates.find((t) => t.id === templateId);
  const group = groups.find((g) => g.id === groupId);
  const withEmail = members.filter((m) => m.email);
  useEffect(() => {
    if (!templateId) { setPreview(null); return; }
    const first = members[0];
    mktg.preview({ template_id: templateId, subject: subject || null, entity_type: first?.entity_type ?? "lead", entity_id: first?.entity_id ?? null,
      community_id: communityId || campaigns.find((c) => c.id === campaignId)?.community_id || null, footer: channel === "email" })
      .then(setPreview).catch((e) => setErr(errText(e)));
  }, [templateId, members, subject, communityId, campaignId, campaigns, channel]);
  useEffect(() => { if (tpl && !name) setName(`${tpl.name} — ${new Date().toLocaleDateString()}`); }, [tpl]); // eslint-disable-line react-hooks/exhaustive-deps

  const can = [Boolean(groupId), Boolean(templateId), timing === "now" || Boolean(at) || channel === "letters", true][step];

  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      if (channel === "letters") {
        const s = await mktg.letters({ template_id: templateId, group_id: groupId, community_id: communityId || null, name: name || null });
        router.push(`/marketing/history/${s.id}`);
        return;
      }
      const s = await mktg.createSend({ name: name.trim() || "Campaign send", template_id: templateId, group_id: groupId,
        campaign_id: campaignId || null, community_id: communityId || null, subject: subject || null,
        scheduled_at: timing === "later" ? new Date(at).toISOString() : null, send_now: timing === "now" });
      router.push(`/marketing/history/${s.id}`);
    } catch (e) { setErr(errText(e)); setBusy(false); }
  };

  return (
    <div>
      <PageHeader title={channel === "letters" ? "Generate letters" : "Send a campaign"} subtitle="Audience → template → schedule → review. Each recipient gets their own merged copy, recorded in the email outbox." />
      <MktgNav />
      <Steps steps={STEPS} active={step} />
      <ErrBox err={err} />
      <div className="card p-5 text-sm" data-testid={`wizard-step-${step}`}>
        {step === 0 && (
          <div className="space-y-3">
            <div className="flex gap-2">
              {(["email", "letters"] as const).map((c) => (
                <button key={c} className="btn btn-ghost btn-sm" data-testid={`channel-${c}`} onClick={() => { setChannel(c); setTemplateId(""); }}
                  style={channel === c ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
                  {c === "email" ? "Email" : "Mail-merge letters (PDF)"}</button>
              ))}
            </div>
            <label className="block">Contact group
              <select className="input mt-1" value={groupId} onChange={(e) => setGroupId(e.target.value)} data-testid="wiz-group">
                <option value="">— choose —</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.count})</option>)}
              </select></label>
            {group && <div data-testid="wiz-audience-count"><b>{members.length}</b> contacts · <b>{withEmail.length}</b> with an email address
              <div className="mt-1 text-xs" style={{ color: "var(--fg-subtle)" }}>{members.slice(0, 8).map((m) => m.name).join(", ")}{members.length > 8 ? "…" : ""}</div></div>}
            <Link href="/marketing/audience" className="text-xs" style={{ color: "var(--brand-fg)" }}>Manage contact groups</Link>
          </div>
        )}
        {step === 1 && (
          <div className="grid gap-4" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1.4fr)" }}>
            <div className="space-y-3">
              <label className="block">Template
                <select className="input mt-1" value={templateId} onChange={(e) => setTemplateId(e.target.value)} data-testid="wiz-template">
                  <option value="">— choose —</option>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.category} · {t.name}</option>)}
                </select></label>
              {channel === "email" && <label className="block">Subject override (optional)
                <input className="input mt-1" value={subject} placeholder={tpl?.subject ?? ""} onChange={(e) => setSubject(e.target.value)} /></label>}
              <label className="block">Community for merge tags (optional)
                <select className="input mt-1" value={communityId} onChange={(e) => setCommunityId(e.target.value)}>
                  <option value="">From each record / the campaign</option>{communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select></label>
              {tpl?.unknown_tags.length ? <div style={{ color: "var(--danger)" }}>This template has unknown tags: {tpl.unknown_tags.join(", ")}</div> : null}
              <Link href={`/marketing/templates/new${channel === "letters" ? "?kind=letter" : ""}`} className="text-xs" style={{ color: "var(--brand-fg)" }}>Create a template</Link>
            </div>
            <div>{preview && <><div className="mb-1"><b>{channel === "email" ? preview.subject : "Letter"}</b> <span className="text-xs">— for {preview.sample?.name ?? "sample"}</span></div>
              <EmailFrame html={preview.html} height={420} testId="wiz-preview" /></>}</div>
          </div>
        )}
        {step === 2 && (
          <div className="space-y-3">
            <label className="block">Send name<input className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} data-testid="wiz-name" /></label>
            {channel === "email" ? <>
              <label className="block">Link to a marketing campaign (optional — counts sends against it)
                <select className="input mt-1" value={campaignId} onChange={(e) => setCampaignId(e.target.value)} data-testid="wiz-campaign">
                  <option value="">— none —</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select></label>
              <div className="flex gap-4">
                <label><input type="radio" checked={timing === "now"} onChange={() => setTiming("now")} data-testid="wiz-now" /> Send now</label>
                <label><input type="radio" checked={timing === "later"} onChange={() => setTiming("later")} data-testid="wiz-later" /> Schedule</label>
              </div>
              {timing === "later" && <input type="datetime-local" className="input" value={at} onChange={(e) => setAt(e.target.value)} data-testid="wiz-at" />}
            </> : <div>Letters are generated straight away as one PDF (one letter per contact) and filed under Documents.</div>}
          </div>
        )}
        {step === 3 && (
          <div className="space-y-1" data-testid="wiz-review">
            <div><b>Channel:</b> {channel === "email" ? "Email" : "Mail-merge letters (PDF)"}</div>
            <div><b>Audience:</b> {group?.name} — {channel === "email" ? `${withEmail.length} with email` : `${members.length} contacts`}</div>
            <div><b>Template:</b> {tpl?.name}</div>
            {channel === "email" && <div><b>When:</b> {timing === "now" ? "Now" : new Date(at).toLocaleString()}</div>}
            {campaignId && <div><b>Campaign:</b> {campaigns.find((c) => c.id === campaignId)?.name}</div>}
            <div className="pt-2 text-xs" style={{ color: "var(--fg-muted)" }}>Suppressed (unsubscribed) addresses are skipped automatically. Every message is recorded in the email outbox; delivery follows Settings › Email.</div>
          </div>
        )}
      </div>
      <div className="mt-4 flex justify-between">
        <button className="btn btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
        {step < 3
          ? <button className="btn btn-primary" disabled={!can} onClick={() => setStep(step + 1)} data-testid="wiz-next">Next</button>
          : <button className="btn btn-primary" disabled={busy} onClick={submit} data-testid="wiz-submit">
              {busy ? "Working…" : channel === "letters" ? "Generate all letters" : timing === "now" ? "Send now" : "Schedule send"}</button>}
      </div>
    </div>
  );
}

export default function SendWizardPage() {
  return <Suspense fallback={<div className="card p-6 text-sm">Loading…</div>}><Wizard /></Suspense>;
}
