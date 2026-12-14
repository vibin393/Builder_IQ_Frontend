"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ErrBox, MktgNav, errText } from "@/components/mktg/common";
import { Badge, PageHeader } from "@/components/ui";
import { mktg } from "@/lib/pkg/pkg_mktg";
import type { Template } from "@/types/pkg/pkg_mktg";

export default function TemplatesPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Template[] | null>(null);
  const [cats, setCats] = useState<string[]>([]);
  const [cat, setCat] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const load = () => mktg.templates(cat ? { category: cat } : {}).then(setRows).catch((e) => setErr(errText(e)));
  useEffect(() => { mktg.categories().then(setCats).catch(() => undefined); }, []);
  useEffect(() => { load(); }, [cat]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <PageHeader title="Email templates" subtitle="Email designer and mail-merge letter templates, by category. Merge tags fill in builder, community, lot, plan, lead and buyer details."
        action={<>
          <Link className="btn btn-ghost" href="/marketing/templates/new?kind=letter" data-testid="tpl-new-letter">New letter</Link>
          <Link className="btn btn-primary" href="/marketing/templates/new" data-testid="tpl-new">New email template</Link>
        </>} />
      <MktgNav />
      <ErrBox err={err} />
      <div className="mb-3 flex flex-wrap gap-1.5" data-testid="tpl-categories">
        {["", ...cats].map((c) => (
          <button key={c || "all"} className="btn btn-ghost btn-sm" onClick={() => setCat(c)}
            style={cat === c ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>{c || "All"}</button>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <table className="data w-full text-sm" data-testid="tpl-list">
          <thead><tr><th>Template</th><th>Category</th><th>Kind</th><th>Subject</th><th>Merge tags</th><th>Updated</th><th /></tr></thead>
          <tbody>
            {(rows ?? []).map((t) => (
              <tr key={t.id}>
                <td><Link href={`/marketing/templates/${t.id}`} className="font-medium" style={{ color: "var(--brand-fg)" }}>{t.name}</Link></td>
                <td>{t.category}</td><td>{t.kind === "letter" ? "Letter" : t.blocks ? "Email (designer)" : "Email (HTML)"}</td>
                <td className="max-w-xs truncate">{t.subject ?? "—"}</td>
                <td>{t.tags_used.length}{t.unknown_tags.length > 0 && <> <Badge tone="danger">{t.unknown_tags.length} unknown</Badge></>}</td>
                <td>{new Date(t.updated_at).toLocaleDateString()}</td>
                <td className="whitespace-nowrap">
                  <button className="btn btn-ghost btn-sm" onClick={async () => { const d = await mktg.duplicateTemplate(t.id); router.push(`/marketing/templates/${d.id}`); }}>Duplicate</button>
                  <button className="btn btn-ghost btn-sm" onClick={async () => { if (confirm(`Delete “${t.name}”?`)) { await mktg.deleteTemplate(t.id).catch((e) => setErr(errText(e))); load(); } }}>Delete</button>
                </td>
              </tr>
            ))}
            {rows && rows.length === 0 && <tr><td colSpan={7} className="py-8 text-center">No templates{cat ? ` in ${cat}` : ""} yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
