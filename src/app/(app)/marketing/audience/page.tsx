"use client";

import { useCallback, useEffect, useState } from "react";

import { ErrBox, MktgNav, RecordPicker, Section, errText } from "@/components/mktg/common";
import { Modal, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { mktg } from "@/lib/pkg/pkg_mktg";
import type { ContactGroup, EntityType, GroupFilters, GroupPreview, Recipient, Suppression } from "@/types/pkg/pkg_mktg";

const LEAD_STATUS = ["new", "contacted", "qualified", "appointment", "converted", "lost", "on_hold", "no_opportunity"];
const LEAD_RATING = ["hot", "warm", "cold"];
const LEAD_SOURCE = ["website", "walk_in", "referral", "realtor", "portal", "campaign", "signage", "social", "event", "other"];
const CONTRACT_STATUS = ["draft", "out_for_signature", "signed", "cancelled"];
const VENDOR_TYPE = ["trade", "supplier", "both"];
const nice = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

function Multi({ label, options, value, onChange, testId }: { label: string; options: string[]; value: string[] | undefined; onChange: (v: string[]) => void; testId?: string }) {
  const v = value ?? [];
  return (
    <div className="text-sm" data-testid={testId}>
      <div className="mb-1 font-medium">{label}</div>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => {
          const on = v.includes(o);
          return (
            <button key={o} type="button" className="btn btn-ghost btn-sm" style={on ? { background: "var(--brand-soft)", color: "var(--brand-fg)" } : {}}
              onClick={() => onChange(on ? v.filter((x) => x !== o) : [...v, o])}>{nice(o)}</button>
          );
        })}
      </div>
    </div>
  );
}

export default function AudiencePage() {
  const [groups, setGroups] = useState<ContactGroup[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [communities, setCommunities] = useState<{ id: string; name: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<{ name: string; group_type: "static" | "dynamic"; source: EntityType; filters: GroupFilters; description: string }>(
    { name: "", group_type: "dynamic", source: "lead", filters: {}, description: "" });
  const [preview, setPreview] = useState<GroupPreview | null>(null);
  const [sel, setSel] = useState<ContactGroup | null>(null);
  const [members, setMembers] = useState<Recipient[]>([]);
  const [pickType, setPickType] = useState<EntityType>("lead");
  const [pick, setPick] = useState<Recipient | null>(null);
  const [supp, setSupp] = useState<Suppression[]>([]);
  const [suppEmail, setSuppEmail] = useState("");

  const load = useCallback(() => {
    mktg.groups().then(setGroups).catch((e) => setErr(errText(e)));
    mktg.suppressions().then(setSupp).catch(() => undefined);
  }, []);
  useEffect(() => { load(); api.listCommunities().then((c) => setCommunities(c.map((x) => ({ id: x.id, name: x.name })))).catch(() => undefined); }, [load]);

  // live preview count while building a dynamic group
  useEffect(() => {
    if (!open || form.group_type !== "dynamic") { setPreview(null); return; }
    const t = setTimeout(() => { mktg.previewGroup(form.source, form.filters).then(setPreview).catch((e) => setErr(errText(e))); }, 250);
    return () => clearTimeout(t);
  }, [open, form.group_type, form.source, form.filters]);

  const openGroup = async (g: ContactGroup) => {
    setSel(g);
    setMembers(await mktg.members(g.id).catch(() => []));
  };
  const setF = (patch: Partial<GroupFilters>) => setForm((f) => ({ ...f, filters: { ...f.filters, ...patch } }));

  const create = async () => {
    setErr(null);
    try {
      const g = await mktg.createGroup({ name: form.name.trim(), group_type: form.group_type, source: form.source,
        filters: form.group_type === "dynamic" ? form.filters : null, description: form.description || null });
      setOpen(false); load(); openGroup(g);
    } catch (e) { setErr(errText(e)); }
  };
  const addMember = async () => {
    if (!sel || !pick) return;
    try {
      await mktg.addMembers(sel.id, [{ entity_type: pick.entity_type, entity_id: pick.entity_id }]);
      setPick(null); openGroup({ ...sel }); load();
    } catch (e) { setErr(errText(e)); }
  };
  const removeMember = async (r: Recipient) => {
    if (!sel) return;
    await mktg.removeMembers(sel.id, [{ entity_type: r.entity_type, entity_id: r.entity_id }]).catch((e) => setErr(errText(e)));
    openGroup(sel); load();
  };
  const del = async (g: ContactGroup) => {
    if (!confirm(`Delete the group “${g.name}”?`)) return;
    await mktg.deleteGroup(g.id).catch((e) => setErr(errText(e)));
    if (sel?.id === g.id) setSel(null);
    load();
  };

  return (
    <div>
      <PageHeader title="Audience" subtitle="Contact groups — a fixed list of people, or a saved filter over leads, buyers or trade partners that is re-evaluated at send time."
        action={<button className="btn btn-primary" data-testid="group-new" onClick={() => { setForm({ name: "", group_type: "dynamic", source: "lead", filters: {}, description: "" }); setOpen(true); }}>New contact group</button>} />
      <MktgNav />
      <ErrBox err={err} />
      <div className="grid gap-4" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
        <Section title="Contact groups">
          <table className="data w-full text-sm" data-testid="group-list">
            <thead><tr><th>Name</th><th>Type</th><th>Source</th><th className="num">Contacts</th><th>Created</th><th /></tr></thead>
            <tbody>
              {(groups ?? []).map((g) => (
                <tr key={g.id} style={sel?.id === g.id ? { background: "var(--brand-soft)" } : {}}>
                  <td><button className="font-medium" style={{ color: "var(--brand-fg)" }} onClick={() => openGroup(g)}>{g.name}</button></td>
                  <td>{g.group_type === "dynamic" ? "Saved filter" : "Static"}</td><td>{nice(g.source)}</td>
                  <td className="num tnum">{g.count}</td>
                  <td className="text-xs">{new Date(g.created_at).toLocaleDateString()}{g.created_by ? ` · ${g.created_by}` : ""}</td>
                  <td><button className="btn btn-ghost btn-sm" onClick={() => del(g)}>Delete</button></td>
                </tr>
              ))}
              {groups && groups.length === 0 && <tr><td colSpan={6} className="py-6 text-center">No contact groups yet.</td></tr>}
            </tbody>
          </table>
        </Section>
        <Section title={sel ? `${sel.name} — ${members.length} contacts` : "Group members"}>
          {!sel ? <div className="text-sm" style={{ color: "var(--fg-subtle)" }}>Pick a group to see who is in it.</div> : (
            <div data-testid="group-members">
              {sel.group_type === "static" ? (
                <div className="mb-3 flex items-end gap-2">
                  <div className="flex-1"><RecordPicker label="Add a contact" type={pickType} onType={setPickType} value={pick} onPick={setPick} /></div>
                  <button className="btn btn-primary btn-sm" disabled={!pick} onClick={addMember} data-testid="member-add">Add</button>
                </div>
              ) : (
                <div className="mb-3 text-xs" style={{ color: "var(--fg-muted)" }}>Saved filter: {Object.entries(sel.filters).filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)).map(([k, v]) => `${k} = ${Array.isArray(v) ? v.join(", ") : String(v)}`).join(" · ") || "everyone with an email address"}</div>
              )}
              <div className="overflow-auto" style={{ maxHeight: 420 }}>
                <table className="data w-full text-sm">
                  <thead><tr><th>Name</th><th>Email</th><th>Type</th>{sel.group_type === "static" && <th />}</tr></thead>
                  <tbody>{members.map((m) => (
                    <tr key={`${m.entity_type}-${m.entity_id}`}>
                      <td>{m.name}</td><td>{m.email ?? <span style={{ color: "var(--danger)" }}>no email</span>}</td><td>{m.entity_type}</td>
                      {sel.group_type === "static" && <td><button className="btn btn-ghost btn-sm" onClick={() => removeMember(m)}>Remove</button></td>}
                    </tr>))}</tbody>
                </table>
              </div>
            </div>
          )}
        </Section>
      </div>

      <Section title="Suppression list" action={<span className="text-xs" style={{ color: "var(--fg-subtle)" }}>Unsubscribes land here automatically; these addresses are never emailed.</span>}>
        <div className="mb-3 flex gap-2">
          <input className="input" placeholder="email@example.com" value={suppEmail} onChange={(e) => setSuppEmail(e.target.value)} data-testid="supp-email" />
          <button className="btn btn-ghost" data-testid="supp-add" onClick={async () => { try { await mktg.suppress(suppEmail.trim()); setSuppEmail(""); load(); } catch (e) { setErr(errText(e)); } }}>Add</button>
        </div>
        <table className="data w-full text-sm" data-testid="supp-list">
          <thead><tr><th>Email</th><th>Reason</th><th>Since</th><th /></tr></thead>
          <tbody>{supp.map((s) => (
            <tr key={s.id}><td>{s.email}</td><td>{nice(s.reason)}</td><td>{new Date(s.created_at).toLocaleDateString()}</td>
              <td><button className="btn btn-ghost btn-sm" onClick={async () => { await mktg.unsuppress(s.id); load(); }}>Remove</button></td></tr>))}
            {supp.length === 0 && <tr><td colSpan={4} className="py-4 text-center">Nobody has unsubscribed.</td></tr>}
          </tbody>
        </table>
      </Section>

      <Modal open={open} title="New contact group" onClose={() => setOpen(false)}>
        <div className="space-y-3 text-sm">
          <label className="block">Name<input className="input mt-1" value={form.name} autoFocus data-testid="group-name" onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <div className="flex gap-2">
            <label className="block flex-1">Type
              <select className="input mt-1" value={form.group_type} data-testid="group-type" onChange={(e) => setForm({ ...form, group_type: e.target.value as "static" | "dynamic" })}>
                <option value="dynamic">Saved filter (dynamic)</option><option value="static">Static list</option>
              </select></label>
            <label className="block flex-1">Contacts from
              <select className="input mt-1" value={form.source} data-testid="group-source" onChange={(e) => setForm({ ...form, source: e.target.value as EntityType, filters: {} })}>
                <option value="lead">Leads</option><option value="buyer">Buyers</option><option value="vendor">Trade partners</option>
              </select></label>
          </div>
          {form.group_type === "dynamic" && (
            <div className="space-y-2 rounded p-3" style={{ border: "1px solid var(--border)" }}>
              <label className="block">Name / email contains<input className="input mt-1" value={form.filters.q ?? ""} data-testid="group-q" onChange={(e) => setF({ q: e.target.value })} /></label>
              {form.source !== "vendor" && (
                <label className="block">Community
                  <select className="input mt-1" value={form.filters.community_id ?? ""} data-testid="group-community" onChange={(e) => setF({ community_id: e.target.value || undefined })}>
                    <option value="">Any</option>{communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select></label>
              )}
              {form.source === "lead" && <>
                <Multi label="Status" options={LEAD_STATUS} value={form.filters.status} onChange={(v) => setF({ status: v })} testId="group-status" />
                <Multi label="Rating" options={LEAD_RATING} value={form.filters.rating} onChange={(v) => setF({ rating: v })} />
                <Multi label="Source" options={LEAD_SOURCE} value={form.filters.source} onChange={(v) => setF({ source: v })} />
              </>}
              {form.source === "buyer" && <Multi label="Contract status" options={CONTRACT_STATUS} value={form.filters.contract_status} onChange={(v) => setF({ contract_status: v })} />}
              {form.source === "vendor" && <Multi label="Vendor type" options={VENDOR_TYPE} value={form.filters.vendor_type} onChange={(v) => setF({ vendor_type: v })} />}
              <div className="rounded p-2" style={{ background: "var(--brand-soft)" }} data-testid="group-preview">
                <b className="tnum">{preview?.count ?? "…"}</b> contacts with an email address
                {preview && preview.without_email > 0 && <span> · {preview.without_email} without one (skipped)</span>}
                {preview && preview.sample.length > 0 && <div className="mt-1 text-xs">{preview.sample.slice(0, 5).map((s) => s.name).join(", ")}{preview.count > 5 ? "…" : ""}</div>}
              </div>
            </div>
          )}
          {form.group_type === "static" && <div className="text-xs" style={{ color: "var(--fg-muted)" }}>Create the group, then add people to it one by one (or from the Mass email screen).</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" data-testid="group-create" disabled={!form.name.trim()} onClick={create}>Create</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
