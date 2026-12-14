"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { pct, usd } from "@/components/proforma/format";
import { Modal, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { proformaApi, type PfStart } from "@/lib/pkg/pkg_proforma";
import type { Proforma } from "@/types/pkg/pkg_proforma";

export default function ProformasPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Proforma[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [communities, setCommunities] = useState<{ id: string; name: string }[]>([]);
  const [form, setForm] = useState<{ name: string; start: PfStart; community_id: string }>({ name: "", start: "tutorial", community_id: "" });
  const [busy, setBusy] = useState(false);

  const load = () => proformaApi.list().then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { load(); api.listCommunities().then((c) => setCommunities(c.map((x) => ({ id: x.id, name: x.name })))).catch(() => undefined); }, []);

  const create = async () => {
    setBusy(true); setErr(null);
    try {
      const pf = await proformaApi.create({ name: form.name.trim(), start: form.start, community_id: form.community_id || null });
      router.push(`/proformas/${pf.id}`);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Pro formas" subtitle="Tract and community feasibility models — TractFormaIQ engine, versioned scenarios, side-by-side compare and Excel export."
        action={<button className="btn btn-primary" data-testid="pf-new" onClick={() => { setForm({ name: "", start: "tutorial", community_id: "" }); setOpen(true); }}>New pro forma</button>} />
      {err && <div className="card mb-3 p-3 text-sm" style={{ color: "var(--danger)" }}>{err}</div>}
      {!rows ? <div className="card p-6 text-sm">Loading…</div> : rows.length === 0 ? (
        <div className="card p-8 text-center text-sm">No pro formas yet. Create one from a community, the tutorial deal or a blank model.</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm" data-testid="pf-list">
            <thead><tr className="text-left text-xs" style={{ color: "var(--fg-subtle)" }}>
              <th className="p-3">Name</th><th>Community</th><th>Status</th><th className="text-right">Scenarios</th><th className="text-right">Gross sales</th>
              <th className="text-right">Net profit</th><th className="text-right">Margin</th><th className="text-right">IRR</th><th className="p-3 text-right">Updated</th></tr></thead>
            <tbody>{rows.map((r) => {
              const s = r.base_summary;
              return (
                <tr key={r.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td className="p-3"><Link href={`/proformas/${r.id}`} className="font-medium" style={{ color: "var(--brand-fg)" }}>{r.name}</Link></td>
                  <td>{r.community_name ?? "—"}</td><td>{r.status}</td><td className="text-right tnum">{r.scenario_count ?? ""}</td>
                  <td className="text-right tnum">{usd(s?.grossSales)}</td><td className="text-right tnum">{usd(s?.netProfit)}</td>
                  <td className="text-right tnum">{pct(s?.profitPctSales)}</td><td className="text-right tnum">{pct(s?.irrAllCash)}</td>
                  <td className="p-3 text-right">{new Date(r.updated_at).toLocaleDateString()}</td>
                </tr>);
            })}</tbody>
          </table>
        </div>
      )}
      <Modal open={open} title="New pro forma" onClose={() => setOpen(false)}>
        <div className="space-y-3 text-sm">
          <label className="block">Name<input className="input mt-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="pf-new-name" autoFocus /></label>
          <label className="block">Start from
            <select className="input mt-1" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value as PfStart })} data-testid="pf-new-start">
              <option value="tutorial">Tutorial deal (sample 12-home tract)</option>
              <option value="community">A BuilderIQ community (lots, plans, prices)</option>
              <option value="setup">Quick setup (blank)</option>
              <option value="blank">Blank model</option>
            </select></label>
          <label className="block">Community {form.start === "community" ? "" : "(optional link)"}
            <select className="input mt-1" value={form.community_id} onChange={(e) => setForm({ ...form, community_id: e.target.value })} data-testid="pf-new-community">
              <option value="">— none —</option>
              {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></label>
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" data-testid="pf-new-create" disabled={busy || !form.name.trim() || (form.start === "community" && !form.community_id)} onClick={create}>{busy ? "Creating…" : "Create"}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
