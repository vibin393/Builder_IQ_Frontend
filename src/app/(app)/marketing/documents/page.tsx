"use client";

import { useEffect, useState } from "react";

import { ErrBox, MktgNav, Section, errText } from "@/components/mktg/common";
import { PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { mktg } from "@/lib/pkg/pkg_mktg";
import type { MktgDocument } from "@/types/pkg/pkg_mktg";

const CATEGORIES = ["other", "plan", "specification", "contract", "addendum", "permit", "inspection", "warranty", "insurance", "lien_waiver", "photo"];

/** Buildtopia "Mass Associate / Unassociate Documents" + multi-community upload. */
export default function MktgDocumentsPage() {
  const [communities, setCommunities] = useState<{ id: string; name: string }[]>([]);
  const [project, setProject] = useState("");
  const [tab, setTab] = useState<"associated" | "unassociated">("associated");
  const [q, setQ] = useState("");
  const [docs, setDocs] = useState<MktgDocument[] | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [targets, setTargets] = useState<Set<string>>(new Set());
  const [files, setFiles] = useState<File[]>([]);
  const [upTargets, setUpTargets] = useState<Set<string>>(new Set());
  const [cat, setCat] = useState("other");
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    api.listCommunities().then((c) => {
      const list = c.map((x) => ({ id: x.id, name: x.name }));
      setCommunities(list);
      if (list[0]) setProject(list[0].id);
    }).catch((e) => setErr(errText(e)));
  }, []);
  const load = () => {
    if (!project) return;
    mktg.documents({ community_id: project, associated: tab === "associated", q: q || undefined }).then((d) => { setDocs(d); setSel(new Set()); })
      .catch((e) => setErr(errText(e)));
  };
  useEffect(load, [project, tab, q]); // eslint-disable-line react-hooks/exhaustive-deps

  const flip = (s: Set<string>, id: string) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; };
  const run = async (action: "associate" | "unassociate") => {
    setErr(null); setNote(null);
    const comms = action === "unassociate" ? [project] : Array.from(targets.size ? targets : new Set([project]));
    try {
      const r = await mktg.massAssociate(Array.from(sel), comms, action);
      setNote(`${action === "associate" ? "Associated" : "Unassociated"} ${sel.size} document(s) — ${r.changed} link(s) changed.`);
      load();
    } catch (e) { setErr(errText(e)); }
  };
  const upload = async () => {
    setErr(null); setNote(null); setProgress(0);
    try {
      const r = await mktg.upload(files, Array.from(upTargets), cat, setProgress);
      setNote(`Uploaded ${r.documents.length} file(s) to ${r.communities} communities.`);
      setFiles([]); load();
    } catch (e) { setErr(errText(e)); } finally { setProgress(null); }
  };
  const name = (id: string) => communities.find((c) => c.id === id)?.name ?? "";

  return (
    <div>
      <PageHeader title="Community documents" subtitle="Upload a document once to many communities, and mass associate or unassociate existing documents with communities." />
      <MktgNav />
      <ErrBox err={err} />
      {note && <div className="card mb-3 p-3 text-sm" data-testid="doc-note">{note}</div>}

      <Section title="Upload to many communities">
        <div className="grid gap-3 text-sm" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <div>
            <input type="file" multiple data-testid="doc-files" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
            <div className="mt-1 text-xs">{files.map((f) => f.name).join(", ")}</div>
            <label className="mt-2 block">Type
              <select className="input mt-1" value={cat} onChange={(e) => setCat(e.target.value)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace("_", " ")}</option>)}
              </select></label>
          </div>
          <div>
            <div className="mb-1 font-medium">Communities</div>
            {communities.map((c) => (
              <label key={c.id} className="mr-3 inline-flex items-center gap-1">
                <input type="checkbox" checked={upTargets.has(c.id)} onChange={() => setUpTargets((s) => flip(s, c.id))} data-testid="doc-up-community" /> {c.name}
              </label>
            ))}
            <div className="mt-3">
              <button className="btn btn-primary" disabled={!files.length || !upTargets.size || progress !== null} onClick={upload} data-testid="doc-upload">
                {progress !== null ? `Uploading ${Math.round(progress * 100)}%` : `Upload to ${upTargets.size} communities`}</button>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Mass associate / unassociate">
        <div className="mb-3 flex flex-wrap items-end gap-3 text-sm">
          <label>Community
            <select className="input mt-1" value={project} onChange={(e) => setProject(e.target.value)} data-testid="doc-project">
              {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></label>
          <div className="flex gap-1.5">
            {(["associated", "unassociated"] as const).map((t) => (
              <button key={t} className="btn btn-ghost btn-sm" data-testid={`doc-tab-${t}`} onClick={() => setTab(t)}
                style={tab === t ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>{t === "associated" ? "Associated" : "Unassociated"}</button>
            ))}
          </div>
          <input className="input" style={{ maxWidth: 240 }} placeholder="Search name…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="doc-search" />
        </div>
        {tab === "unassociated" && (
          <div className="mb-3 text-sm">Associate the selected documents with:{" "}
            {communities.map((c) => (
              <label key={c.id} className="mr-3 inline-flex items-center gap-1">
                <input type="checkbox" checked={targets.has(c.id) || (!targets.size && c.id === project)} onChange={() => setTargets((s) => flip(s.size ? s : new Set([project]), c.id))} data-testid="doc-target" /> {c.name}
              </label>
            ))}
          </div>
        )}
        <div className="overflow-auto" style={{ maxHeight: 460 }}>
          <table className="data w-full text-sm" data-testid="doc-list">
            <thead><tr><th><input type="checkbox" aria-label="Select all" checked={!!docs?.length && docs.every((d) => sel.has(d.id))}
              onChange={(e) => setSel(e.target.checked ? new Set((docs ?? []).map((d) => d.id)) : new Set())} data-testid="doc-all" /></th>
              <th>Name</th><th>Type</th><th>Communities</th><th>Added</th></tr></thead>
            <tbody>
              {(docs ?? []).map((d) => (
                <tr key={d.id}>
                  <td><input type="checkbox" checked={sel.has(d.id)} onChange={() => setSel((s) => flip(s, d.id))} data-testid="doc-pick" /></td>
                  <td>{d.name}</td><td>{d.category.replace("_", " ")}</td>
                  <td className="text-xs">{d.communities.map((c) => c.name).join(", ") || "—"}</td>
                  <td>{new Date(d.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
              {docs && docs.length === 0 && <tr><td colSpan={5} className="py-6 text-center">No {tab} documents{project ? ` for ${name(project)}` : ""}.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-3">
          {tab === "associated"
            ? <button className="btn btn-ghost" disabled={!sel.size} onClick={() => run("unassociate")} data-testid="doc-unassociate">Unassociate selected document(s)</button>
            : <button className="btn btn-primary" disabled={!sel.size} onClick={() => run("associate")} data-testid="doc-associate">Associate selected document(s)</button>}
        </div>
      </Section>
    </div>
  );
}
