"use client";

import { useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, ErrorNote, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { lotplus } from "@/lib/pkg/pkg_lotplus";
import type { LpMemberKind, LpProfile } from "@/types/pkg/pkg_lotplus";

import { F, Muted, Section, WideModal, errMsg, grid, numOrNull, nz, usd } from "./common";

const ROLES: [keyof LpProfile, string][] = [
  ["administrator_id", "Project administrator"], ["project_manager_id", "Project manager"],
  ["sales_manager_id", "Sales manager"], ["construction_manager_id", "Construction manager"],
  ["assistant_cm_id", "Assistant construction manager"], ["purchasing_manager_id", "Purchasing manager"],
];
const CONTACTS: [string, keyof LpProfile, keyof LpProfile | null, keyof LpProfile][] = [
  ["Sales", "sales_phone", "sales_fax", "sales_email"],
  ["Construction", "construction_phone", null, "construction_email"],
  ["Warranty / service", "warranty_phone", "warranty_fax", "warranty_email"],
  ["Accounting", "accounting_phone", "accounting_fax", "accounting_email"],
];
const CT_LABEL: Record<string, string> = { detached: "Detached", attached: "Attached", stacked: "Stacked" };

/** Buildtopia "Project Details" + "Add / Edit Project" (screens 56 and 57). */
export function ProjectTab({ communityId }: { communityId: string }) {
  const profile = useAsync(() => lotplus.profile(communityId), [communityId]);
  const [editing, setEditing] = useState(false);
  const p = profile.data;
  if (profile.error) return <ErrorNote message={profile.error} />;
  if (!p) return <Loading />;
  const v = (x: string | null | number) => (x === null || x === "" ? <Muted>—</Muted> : x);
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Company & accounting" action={<Button size="sm" variant="primary" onClick={() => setEditing(true)} data-testid="proj-edit">Edit project info</Button>}>
          <dl className="space-y-2 text-sm" data-testid="proj-company">
            {([
              ["Company (legal entity) name", p.legal_entity_name], ["Project accounting code", p.accounting_code],
              ["Project accounting code II", p.accounting_code_2], ["Company account code", p.company_account_code],
              ["Construction type", p.construction_type ? CT_LABEL[p.construction_type] : null],
              ["Core lot price", p.core_lot_price === null ? null : usd(p.core_lot_price)], ["Website", p.website],
            ] as [string, string | null][]).map(([k, x]) => (
              <div key={k} className="flex justify-between gap-4"><dt style={{ color: "var(--fg-muted)" }}>{k}</dt><dd className="min-w-0 text-right font-medium">{v(x)}</dd></div>
            ))}
          </dl>
        </Card>
        <Card title="Project roles">
          <dl className="space-y-2 text-sm" data-testid="proj-roles">
            {ROLES.map(([k, label]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt style={{ color: "var(--fg-muted)" }}>{label}</dt>
                <dd className="text-right font-medium">{v(p.role_names[String(k).replace(/_id$/, "")] ?? null)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
      <Card title="Department contacts" padded={false}>
        <div className="overflow-x-auto">
          <table className="data" data-testid="proj-contacts">
            <thead><tr><th>Department</th><th>Phone</th><th>Fax</th><th>Email</th></tr></thead>
            <tbody>
              {CONTACTS.map(([dept, ph, fx, em]) => (
                <tr key={dept}><td className="font-medium">{dept}</td><td>{v(p[ph] as string | null)}</td><td>{fx ? v(p[fx] as string | null) : <Muted>—</Muted>}</td><td>{v(p[em] as string | null)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {(p.secondary_company_name || p.secondary_address) && (
        <Card title="Secondary company info">
          <p className="text-sm">{[p.secondary_company_name, p.secondary_address, p.secondary_city, p.secondary_state, p.secondary_zip].filter(Boolean).join(", ")}</p>
        </Card>
      )}
      <MembersCard communityId={communityId} reloadKey={p} />
      {editing && <ProfileForm profile={p} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); profile.reload(); }} />}
    </div>
  );
}

function ProfileForm({ profile, onClose, onSaved }: { profile: LpProfile; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const users = useAsync(() => api.listUsers(1, 200, { active: true }), []);
  const [f, setF] = useState<LpProfile>(profile);
  const set = (k: keyof LpProfile, x: string | number | null) => setF((s) => ({ ...s, [k]: x }));
  const txt = (k: keyof LpProfile, label: string, span: 1 | 2 | 3 = 1) => (
    <F label={label} span={span}><input className="input" data-testid={`pf-${k}`} value={(f[k] as string | null) ?? ""} onChange={(e) => set(k, nz(e.target.value))} /></F>
  );
  async function save() {
    const body: Partial<LpProfile> = { ...f };
    delete body.role_names; delete body.name; delete body.code; delete body.status; delete body.community_id;
    try { await lotplus.saveProfile(profile.community_id, body); toast.success("Project info saved"); onSaved(); }
    catch (e) { toast.error("Not saved", errMsg(e)); }
  }
  return (
    <WideModal open title={`Edit project — ${profile.name}`} onClose={onClose} testid="pf-modal">
      <Section title="Company">
        <div style={grid(3)}>
          {txt("legal_entity_name", "Company (legal entity) name", 2)}
          {txt("company_account_code", "Company account code")}
          {txt("accounting_code", "Project accounting code")}
          {txt("accounting_code_2", "Project accounting code II")}
          <F label="Construction type">
            <select className="input" data-testid="pf-construction_type" value={f.construction_type ?? ""} onChange={(e) => set("construction_type", e.target.value || null)}>
              <option value="">—</option><option value="detached">Detached</option><option value="attached">Attached</option><option value="stacked">Stacked</option>
            </select>
          </F>
          <F label="Core lot price ($)">
            <input className="input" inputMode="decimal" data-testid="pf-core_lot_price" value={f.core_lot_price ?? ""} onChange={(e) => set("core_lot_price", numOrNull(e.target.value))} />
          </F>
          {txt("website", "Website / URL", 2)}
        </div>
      </Section>
      <Section title="Roles">
        <div style={grid(3)}>
          {ROLES.map(([k, label]) => (
            <F key={k} label={label}>
              <select className="input" data-testid={`pf-${k}`} value={(f[k] as string | null) ?? ""} onChange={(e) => set(k, e.target.value || null)}>
                <option value="">— Select —</option>
                {(users.data?.items ?? []).filter((u) => !["trade", "homeowner", "architect"].includes(String(u.role))).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
              </select>
            </F>
          ))}
        </div>
      </Section>
      <Section title="Department contacts">
        <div style={grid(3)}>
          {CONTACTS.map(([dept, ph, fx, em]) => (
            <div key={dept} className="contents">
              {txt(ph, `${dept} phone`)}
              {fx ? txt(fx, `${dept} fax`) : <span />}
              {txt(em, `${dept} email`)}
            </div>
          ))}
        </div>
      </Section>
      <Section title="Secondary company info">
        <div style={grid(3)}>
          {txt("secondary_company_name", "Company name", 2)}
          {txt("secondary_address", "Address")}
          {txt("secondary_city", "City")}
          {txt("secondary_state", "State")}
          {txt("secondary_zip", "Zip")}
        </div>
      </Section>
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={save} data-testid="pf-save">Save</Button>
      </div>
    </WideModal>
  );
}

const MEMBER_TABS: { key: LpMemberKind; label: string }[] = [
  { key: "user", label: "Users" }, { key: "trade", label: "Trade partners" },
  { key: "broker", label: "Broker agents" }, { key: "mortgage", label: "Mortgage companies" },
];

function MembersCard({ communityId, reloadKey }: { communityId: string; reloadKey: unknown }) {
  const toast = useToast();
  const [tab, setTab] = useState<LpMemberKind>("user");
  const m = useAsync(() => lotplus.members(communityId), [communityId, reloadKey]);
  const cands = useAsync(() => lotplus.candidates(communityId, tab), [communityId, tab]);
  const [pick, setPick] = useState("");
  const [position, setPosition] = useState("");
  async function add() {
    try {
      await lotplus.addMember(communityId, { kind: tab, ref_id: pick, position: nz(position) });
      toast.success("Assigned to the community"); setPick(""); setPosition(""); m.reload();
    } catch (e) { toast.error("Not added", errMsg(e)); }
  }
  async function remove(mid: string) {
    try { await lotplus.removeMember(communityId, mid); toast.success("Removed"); m.reload(); }
    catch (e) { toast.error("Not removed", errMsg(e)); }
  }
  const d = m.data;
  const counts = d ? { user: d.users.length, trade: d.trade_partners.length, broker: d.brokers.length, mortgage: d.mortgage_companies.length } : null;
  const rm = (mid: string | null) => mid ? <button className="btn btn-ghost btn-sm" onClick={() => remove(mid)} data-testid="mem-remove">Remove</button> : <Muted>auto</Muted>;
  return (
    <Card title="Project details" padded={false}>
      <div className="px-4 pt-3">
        <div className="mb-3 flex flex-wrap gap-1.5" role="tablist">
          {MEMBER_TABS.map((t) => (
            <button key={t.key} role="tab" className="btn btn-ghost btn-sm" data-testid={`mem-tab-${t.key}`} onClick={() => { setTab(t.key); setPick(""); }}
              style={tab === t.key ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
              {t.label}{counts ? ` (${counts[t.key]})` : ""}
            </button>
          ))}
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <select className="input" style={{ maxWidth: 320 }} value={pick} onChange={(e) => setPick(e.target.value)} data-testid="mem-pick">
            <option value="">Assign {MEMBER_TABS.find((t) => t.key === tab)?.label.toLowerCase()}…</option>
            {(cands.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}{c.detail ? ` — ${c.detail}` : ""}</option>)}
          </select>
          <input className="input" style={{ maxWidth: 200 }} placeholder="Position / note" value={position} onChange={(e) => setPosition(e.target.value)} data-testid="mem-position" />
          <Button size="sm" variant="primary" disabled={!pick} onClick={add} data-testid="mem-add">Assign</Button>
        </div>
      </div>
      {m.error && <ErrorNote message={m.error} />}
      {!d ? <Loading /> : (
        <div className="overflow-x-auto" data-testid={`mem-list-${tab}`}>
          <table className="data">
            {tab === "user" && (<>
              <thead><tr><th>User</th><th>Role</th><th>Project roles</th><th>Position</th><th /></tr></thead>
              <tbody>
                {d.users.length === 0 && <tr><td colSpan={5} className="py-6 text-center"><Muted>No users assigned.</Muted></td></tr>}
                {d.users.map((u) => (
                  <tr key={u.user_id}><td className="font-medium">{u.name}<div className="text-xs"><Muted>{u.email}</Muted></div></td>
                    <td>{u.role}</td><td>{u.project_roles.join(", ") || <Muted>—</Muted>}</td><td>{u.position ?? <Muted>—</Muted>}</td><td>{rm(u.member_id)}</td></tr>
                ))}
              </tbody>
            </>)}
            {tab === "trade" && (<>
              <thead><tr><th>Trade partner</th><th>Trades</th><th className="num">Contracts</th><th>Contact</th><th>Source</th><th /></tr></thead>
              <tbody>
                {d.trade_partners.length === 0 && <tr><td colSpan={6} className="py-6 text-center"><Muted>No trade partners yet. Accept trade contracts or assign one.</Muted></td></tr>}
                {d.trade_partners.map((t) => (
                  <tr key={t.vendor_id}><td className="font-medium">{t.name}{t.position && <div className="text-xs"><Muted>{t.position}</Muted></div>}</td>
                    <td className="text-sm">{t.trades.join(", ") || <Muted>—</Muted>}</td><td className="num">{t.active_contracts}/{t.contracts}</td>
                    <td className="text-sm">{[t.phone, t.email].filter(Boolean).join(" · ") || <Muted>—</Muted>}</td><td>{t.source}</td><td>{rm(t.member_id)}</td></tr>
                ))}
              </tbody>
            </>)}
            {tab === "broker" && (<>
              <thead><tr><th>Broker agent</th><th>Brokerage</th><th>Contact</th><th>Position</th><th /></tr></thead>
              <tbody>
                {d.brokers.length === 0 && <tr><td colSpan={5} className="py-6 text-center"><Muted>No broker agents assigned.</Muted></td></tr>}
                {d.brokers.map((b) => (
                  <tr key={b.member_id}><td className="font-medium">{b.name}</td><td>{b.brokerage ?? <Muted>—</Muted>}</td>
                    <td className="text-sm">{[b.phone, b.email].filter(Boolean).join(" · ") || <Muted>—</Muted>}</td><td>{b.position ?? <Muted>—</Muted>}</td><td>{rm(b.member_id)}</td></tr>
                ))}
              </tbody>
            </>)}
            {tab === "mortgage" && (<>
              <thead><tr><th>Mortgage company</th><th>Contact</th><th>Position</th><th /></tr></thead>
              <tbody>
                {d.mortgage_companies.length === 0 && <tr><td colSpan={4} className="py-6 text-center"><Muted>No mortgage companies assigned.</Muted></td></tr>}
                {d.mortgage_companies.map((x) => (
                  <tr key={x.member_id}><td className="font-medium">{x.name}</td><td className="text-sm">{[x.phone, x.email].filter(Boolean).join(" · ") || <Muted>—</Muted>}</td>
                    <td>{x.position ?? <Muted>—</Muted>}</td><td>{rm(x.member_id)}</td></tr>
                ))}
              </tbody>
            </>)}
          </table>
        </div>
      )}
    </Card>
  );
}
