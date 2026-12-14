"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import { BlockDesigner, insertToken, type FocusRef } from "@/components/mktg/BlockDesigner";
import { EmailFrame, ErrBox, MergeTagPicker, MktgNav, RecordPicker, errText } from "@/components/mktg/common";
import { PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { mktg } from "@/lib/pkg/pkg_mktg";
import type { Block, EntityType, Recipient, Rendered } from "@/types/pkg/pkg_mktg";

const STARTER: Block[] = [
  { type: "heading", text: "Hi {{lead_first_name}},", level: 1 },
  { type: "text", text: "Thanks for your interest in **{{community_name}}** in {{community_city}}. Homes start from {{plan_base_price}}." },
  { type: "button", text: "Book a tour", href: "https://", align: "center" },
  { type: "divider" },
  { type: "text", text: "{{sender_name}}\n{{builder_name}} · {{builder_phone}}" },
];

function Editor() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const isNew = id === "new";
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Blank");
  const [kind, setKind] = useState<"email" | "letter">(sp.get("kind") === "letter" ? "letter" : "email");
  const [subject, setSubject] = useState("");
  const [mode, setMode] = useState<"designer" | "html">(sp.get("kind") === "letter" ? "html" : "designer");
  const [blocks, setBlocks] = useState<Block[]>(isNew ? STARTER : []);
  const [html, setHtml] = useState(sp.get("kind") === "letter"
    ? "<p>{{current_date_long}}</p>\n<p>{{lead_full_name}}<br>{{lead_complete_address}}</p>\n<h2>Dear {{lead_first_name}},</h2>\n<p>Thank you for visiting {{community_name}}.</p>\n<p>Sincerely,<br>{{sender_name}}<br>{{builder_name}}</p>" : "");
  const [textBody, setTextBody] = useState("");
  const [cats, setCats] = useState<string[]>([]);
  const [focus, setFocus] = useState<FocusRef>(null);
  const [lastField, setLastField] = useState<"subject" | "html" | "text" | "blocks">("blocks");
  const [sampleType, setSampleType] = useState<EntityType>("lead");
  const [sample, setSample] = useState<Recipient | null>(null);
  const [communities, setCommunities] = useState<{ id: string; name: string }[]>([]);
  const [communityId, setCommunityId] = useState("");
  const [preview, setPreview] = useState<Rendered | null>(null);
  const [showText, setShowText] = useState(false);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const htmlRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    mktg.categories().then(setCats).catch(() => undefined);
    api.listCommunities().then((c) => setCommunities(c.map((x) => ({ id: x.id, name: x.name })))).catch(() => undefined);
    if (!isNew) {
      mktg.template(id).then((t) => {
        setName(t.name); setCategory(t.category); setKind(t.kind); setSubject(t.subject ?? ""); setTextBody(t.text_body ?? "");
        setUnknown(t.unknown_tags);
        if (t.blocks?.length) { setBlocks(t.blocks); setMode("designer"); } else { setHtml(t.html); setMode("html"); }
      }).catch((e) => setErr(errText(e)));
    }
  }, [id, isNew]);

  // live preview (debounced) against the sample record
  useEffect(() => {
    const t = setTimeout(() => {
      mktg.preview({ subject, html: mode === "html" ? html : null, blocks: mode === "designer" ? blocks : null, text_body: textBody || null,
        entity_type: sampleType, entity_id: sample?.entity_id ?? null, community_id: communityId || null, footer: kind === "email" })
        .then(setPreview).catch((e) => setErr(errText(e)));
    }, 350);
    return () => clearTimeout(t);
  }, [subject, html, blocks, textBody, mode, sample, sampleType, communityId, kind]);

  const pickTag = (tok: string) => {
    if (lastField === "subject") setSubject((s) => s + tok);
    else if (lastField === "text") setTextBody((s) => s + tok);
    else if (mode === "html") {
      const el = htmlRef.current;
      if (el) {
        const a = el.selectionStart ?? html.length, b = el.selectionEnd ?? html.length;
        setHtml(html.slice(0, a) + tok + html.slice(b));
      } else setHtml((h) => h + tok);
    } else setBlocks((bs) => insertToken(bs, focus, tok));
  };

  const save = async () => {
    setBusy(true); setErr(null); setSaved(null);
    const body = { name: name.trim(), category, kind, subject: subject || null, text_body: textBody || null,
      ...(mode === "designer" ? { blocks } : { html, blocks: null }) };
    try {
      const t = isNew ? await mktg.createTemplate(body) : await mktg.updateTemplate(id, body);
      setUnknown(t.unknown_tags);
      setSaved(t.unknown_tags.length ? "Saved — but some merge tags are not recognised (see below)." : "Saved.");
      if (isNew) router.replace(`/marketing/templates/${t.id}`);
    } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title={isNew ? (kind === "letter" ? "New letter template" : "New email template") : name || "Template"}
        subtitle="Build with blocks or paste HTML; merge tags are replaced per recipient. The preview renders against a real record."
        action={<>
          <Link className="btn btn-ghost" href="/marketing/templates">All templates</Link>
          <button className="btn btn-primary" disabled={busy || !name.trim()} onClick={save} data-testid="tpl-save">{busy ? "Saving…" : "Save template"}</button>
        </>} />
      <MktgNav />
      <ErrBox err={err} />
      {saved && <div className="card mb-3 p-3 text-sm" data-testid="tpl-saved">{saved}</div>}
      {unknown.length > 0 && (
        <div className="card mb-3 p-3 text-sm" style={{ color: "var(--danger)" }} data-testid="tpl-unknown">
          Unknown merge tags (they will be left as-is): {unknown.map((u) => `{{${u}}}`).join(", ")}
        </div>
      )}
      <div className="grid gap-4" style={{ gridTemplateColumns: "minmax(0,1.1fr) minmax(0,1fr)" }}>
        <div>
          <div className="card mb-3 grid gap-2 p-4 text-sm" style={{ gridTemplateColumns: "2fr 1fr 1fr" }}>
            <label className="block">Name<input className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} data-testid="tpl-name" /></label>
            <label className="block">Category
              <input className="input mt-1" list="mktg-cats" value={category} onChange={(e) => setCategory(e.target.value)} data-testid="tpl-category" />
              <datalist id="mktg-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></label>
            <label className="block">Kind
              <select className="input mt-1" value={kind} onChange={(e) => setKind(e.target.value as "email" | "letter")} data-testid="tpl-kind">
                <option value="email">Email</option><option value="letter">Mail-merge letter</option>
              </select></label>
            {kind === "email" && (
              <label className="block" style={{ gridColumn: "1 / -1" }}>Subject
                <input className="input mt-1" value={subject} onFocus={() => setLastField("subject")} onChange={(e) => setSubject(e.target.value)} data-testid="tpl-subject" /></label>
            )}
          </div>
          <div className="mb-2 flex gap-1.5">
            {(["designer", "html"] as const).map((m) => (
              <button key={m} className="btn btn-ghost btn-sm" data-testid={`mode-${m}`} onClick={() => {
                if (m === "html" && mode === "designer" && preview?.source_html && !html) setHtml(preview.source_html);
                setMode(m);
              }} style={mode === m ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
                {m === "designer" ? "Block designer" : "HTML"}</button>
            ))}
          </div>
          <div onFocusCapture={() => setLastField(mode === "html" ? "html" : "blocks")}>
            {mode === "designer"
              ? <BlockDesigner blocks={blocks} onChange={setBlocks} onFocus={setFocus} />
              : <textarea ref={htmlRef} className="input font-mono" rows={18} value={html} onChange={(e) => setHtml(e.target.value)} data-testid="tpl-html" />}
          </div>
          {kind === "email" && (
            <details className="card mt-3 p-3 text-sm">
              <summary className="cursor-pointer">Plain-text version (optional — generated from the HTML when empty)</summary>
              <textarea className="input mt-2" rows={6} value={textBody} onFocus={() => setLastField("text")} onChange={(e) => setTextBody(e.target.value)} data-testid="tpl-text" />
            </details>
          )}
          <div className="card mt-3 p-4"><MergeTagPicker onPick={pickTag} /></div>
        </div>
        {/* The preview follows you down while you edit a long template / pick merge tags. */}
        <div className="rail-sticky" style={{ alignSelf: "start" }}>
          <div className="card mb-3 grid gap-3 p-4" style={{ gridTemplateColumns: "minmax(0,3fr) minmax(0,2fr)" }}>
            <RecordPicker type={sampleType} onType={setSampleType} value={sample} onPick={setSample} />
            <label className="block text-sm"><div className="mb-1 font-medium">Community (optional)</div>
              <select className="input" value={communityId} onChange={(e) => setCommunityId(e.target.value)} data-testid="preview-community">
                <option value="">From the record</option>{communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>
          </div>
          <div className="card p-3">
            <div className="mb-2 flex items-center justify-between text-sm">
              <div className="min-w-0 truncate">{kind === "email" ? <><b>Subject:</b> <span data-testid="preview-subject">{preview?.subject}</span></> : <b>Letter preview</b>}</div>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowText((v) => !v)} data-testid="toggle-text">{showText ? "HTML" : "Plain text"}</button>
            </div>
            {preview?.sample && <div className="mb-2 text-xs" style={{ color: "var(--fg-subtle)" }}>Sample: {preview.sample.name} ({preview.sample.type})</div>}
            {preview?.unknown_tags.length ? <div className="mb-2 text-xs" style={{ color: "var(--danger)" }}>Unknown: {preview.unknown_tags.join(", ")}</div> : null}
            {showText
              ? <pre className="whitespace-pre-wrap text-sm" data-testid="preview-text" style={{ maxHeight: 560, overflow: "auto" }}>{preview?.text}</pre>
              : <EmailFrame html={preview?.html ?? ""} height={560} />}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TemplateEditorPage() {
  return <Suspense fallback={<div className="card p-6 text-sm">Loading…</div>}><Editor /></Suspense>;
}
