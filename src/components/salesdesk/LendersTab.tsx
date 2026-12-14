"use client";

import { useState } from "react";

import { Button } from "@/components/Button";
import { Card, DataTable, ErrorNote, Loading } from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useAsync } from "@/lib/hooks";
import { salesdesk } from "@/lib/pkg/pkg_salesdesk";
import type { MortgageCompany } from "@/types/pkg/pkg_salesdesk";

import { Mini, Muted, SubTabs, Toolbar, errMsg } from "./common";

/** Buildtopia "Mortgage Company List": companies, loan officers, loan programs. */
export function LendersTab() {
  const toast = useToast();
  const [arch, setArch] = useState<"active" | "archived">("active");
  const list = useAsync(() => salesdesk.companies(arch === "archived"), [arch]);
  const [f, setF] = useState({ name: "", phone: "", fax: "", email: "" });
  async function add() {
    try { await salesdesk.createCompany(f); setF({ name: "", phone: "", fax: "", email: "" }); toast.success("Mortgage company added"); list.reload(); }
    catch (e) { toast.error("Could not add", errMsg(e)); }
  }
  return (
    <div className="space-y-5">
      <Card title="Add a mortgage company">
        <Toolbar>
          {(["name", "phone", "fax", "email"] as const).map((k) => (
            <Mini key={k} label={k[0].toUpperCase() + k.slice(1)}>
              <input className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} data-testid={`mc-${k}`} />
            </Mini>
          ))}
          <Button variant="primary" onClick={add} data-testid="mc-add">Add</Button>
        </Toolbar>
      </Card>
      <SubTabs testid="mc-tab" tabs={[{ key: "active", label: "Active" }, { key: "archived", label: "Archived" }] as const} active={arch} onChange={setArch} />
      {list.error && <ErrorNote message={list.error} />}
      {!list.data ? <Loading /> : list.data.length === 0 ? <Muted>No mortgage companies listed.</Muted> : list.data.map((c) => (
        <CompanyCard key={c.id} c={c} onChange={list.reload} />
      ))}
    </div>
  );
}

function CompanyCard({ c, onChange }: { c: MortgageCompany; onChange: () => void }) {
  const toast = useToast();
  const [lo, setLo] = useState({ name: "", phone: "", email: "", nmls: "" });
  const [lp, setLp] = useState({ name: "", loan_type: "", term_months: "", rate_pct: "" });
  async function run(p: Promise<unknown>, msg: string) {
    try { await p; toast.success(msg); onChange(); } catch (e) { toast.error("Failed", errMsg(e)); }
  }
  return (
    <Card title={c.name} action={<div className="flex gap-1">
      <Muted>{c.leads} prospect(s)</Muted>
      <Button size="sm" variant="ghost" onClick={() => run(c.is_active ? salesdesk.deleteCompany(c.id) : salesdesk.patchCompany(c.id, { is_active: true }), c.is_active ? "Archived / removed" : "Restored")}>{c.is_active ? "Archive" : "Restore"}</Button>
    </div>}>
      <div data-testid={`mc-card-${c.name}`}>
        <p className="mb-2 text-xs" style={{ color: "var(--fg-muted)" }}>{[c.phone && `Phone ${c.phone}`, c.fax && `Fax ${c.fax}`, c.email].filter(Boolean).join(" · ") || "No contact details"}</p>
        <DataTable empty="No loan officers." columns={[{ key: "n", label: "Loan officer" }, { key: "p", label: "Phone" }, { key: "e", label: "Email" }, { key: "m", label: "NMLS" }, { key: "x", label: "" }]}>
          {c.officers.map((o) => (
            <tr key={o.id}><td>{o.name}</td><td>{o.phone ?? "—"}</td><td>{o.email ?? "—"}</td><td>{o.nmls ?? "—"}</td>
              <td><Button size="sm" variant="ghost" onClick={() => run(salesdesk.deleteOfficer(o.id), "Removed")}>Remove</Button></td></tr>
          ))}
        </DataTable>
        <Toolbar>
          {(["name", "phone", "email", "nmls"] as const).map((k) => (
            <input key={k} className="input" placeholder={k === "name" ? "Loan officer name" : k.toUpperCase()} value={lo[k]} style={{ width: 150 }}
              onChange={(e) => setLo({ ...lo, [k]: e.target.value })} data-testid={`lo-${k}`} />
          ))}
          <Button size="sm" data-testid="lo-add" onClick={() => run(salesdesk.createOfficer({ company_id: c.id, ...lo }).then(() => setLo({ name: "", phone: "", email: "", nmls: "" })), "Loan officer added")}>Add officer</Button>
        </Toolbar>
        <DataTable empty="No loan programs." columns={[{ key: "n", label: "Loan program" }, { key: "t", label: "Type" }, { key: "m", label: "Term (months)", align: "right" }, { key: "r", label: "Rate %", align: "right" }, { key: "x", label: "" }]}>
          {c.programs.map((p) => (
            <tr key={p.id}><td>{p.name}</td><td>{p.loan_type ?? "—"}</td><td className="num">{p.term_months ?? "—"}</td><td className="num">{p.rate_pct ?? "—"}</td>
              <td><Button size="sm" variant="ghost" onClick={() => run(salesdesk.deleteProgram(p.id), "Removed")}>Remove</Button></td></tr>
          ))}
        </DataTable>
        <Toolbar>
          <input className="input" placeholder="Program name" value={lp.name} onChange={(e) => setLp({ ...lp, name: e.target.value })} data-testid="lp-name" />
          <select className="input" value={lp.loan_type} onChange={(e) => setLp({ ...lp, loan_type: e.target.value })}>
            <option value="">Type</option>{["Conventional", "FHA", "VA", "USDA", "Jumbo", "ARM"].map((t) => <option key={t}>{t}</option>)}
          </select>
          <input className="input" placeholder="Term months" style={{ width: 110 }} value={lp.term_months} onChange={(e) => setLp({ ...lp, term_months: e.target.value })} />
          <input className="input" placeholder="Rate %" style={{ width: 90 }} value={lp.rate_pct} onChange={(e) => setLp({ ...lp, rate_pct: e.target.value })} data-testid="lp-rate" />
          <Button size="sm" data-testid="lp-add" onClick={() => run(salesdesk.createProgram({
            company_id: c.id, name: lp.name, loan_type: lp.loan_type || null,
            term_months: lp.term_months ? Number(lp.term_months) : null, rate_pct: lp.rate_pct ? Number(lp.rate_pct) : null,
          }).then(() => setLp({ name: "", loan_type: "", term_months: "", rate_pct: "" })), "Loan program added")}>Add program</Button>
        </Toolbar>
      </div>
    </Card>
  );
}
