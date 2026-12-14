"use client";

import { useState } from "react";

import { Button } from "@/components/Button";
import { Badge, Card, DataTable, ErrorNote, Loading, day } from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useAsync } from "@/lib/hooks";
import { salesdesk } from "@/lib/pkg/pkg_salesdesk";

import { LeadSalesInfo } from "./LeadSalesInfo";
import { Mini, Toolbar, errMsg } from "./common";

/** Configurable prospect type codes (A-E/W) and the prospect list with type + lender pick. */
export function ProspectsTab({ cid }: { cid: string }) {
  const toast = useToast();
  const types = useAsync(() => salesdesk.types(), []);
  const cos = useAsync(() => salesdesk.companies(), []);
  const [code, setCode] = useState("");
  const [only, setOnly] = useState("");
  const [allComm, setAllComm] = useState(true);
  const leads = useAsync(() => salesdesk.leads({ type_code: only || undefined, community_id: allComm ? undefined : cid }), [only, cid, allComm]);
  const [nt, setNt] = useState({ code: "", label: "" });
  async function addType() {
    try { await salesdesk.createType(nt); setNt({ code: "", label: "" }); toast.success("Type added"); types.reload(); }
    catch (e) { toast.error("Could not add", errMsg(e)); }
  }
  return (
    <div className="space-y-5">
      <Card title="Prospect type codes">
        {types.error && <ErrorNote message={types.error} />}
        <div className="mb-3 flex flex-wrap gap-2" data-testid="pt-list">
          {(types.data ?? []).map((t) => (
            <span key={t.id} className="flex items-center gap-1 rounded border px-2 py-1 text-sm" style={{ borderColor: t.color ?? "var(--border)", opacity: t.is_active ? 1 : 0.5 }}>
              <b style={{ color: t.color ?? undefined }}>{t.code}</b> {t.label} <span className="text-xs opacity-60">({t.leads ?? 0})</span>
              <button className="text-xs opacity-60 hover:opacity-100" onClick={async () => { await salesdesk.deleteType(t.id); types.reload(); }} aria-label={`Remove ${t.code}`}>×</button>
            </span>
          ))}
        </div>
        <Toolbar>
          <Mini label="Code"><input className="input" style={{ width: 70 }} value={nt.code} onChange={(e) => setNt({ ...nt, code: e.target.value })} data-testid="pt-code" /></Mini>
          <Mini label="Label"><input className="input" value={nt.label} onChange={(e) => setNt({ ...nt, label: e.target.value })} data-testid="pt-label" /></Mini>
          <Button onClick={addType} data-testid="pt-add">Add type</Button>
        </Toolbar>
      </Card>
      <Card title="Prospects" padded={false}>
        <div className="px-4 pt-3">
          <Toolbar>
            <Mini label="Type">
              <select className="input" value={only} onChange={(e) => setOnly(e.target.value)} data-testid="pr-filter">
                <option value="">All</option><option value="none">No type</option>
                {(types.data ?? []).map((t) => <option key={t.id} value={t.code}>{t.code} {t.label}</option>)}
              </select>
            </Mini>
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={allComm} onChange={(e) => setAllComm(e.target.checked)} /> All communities</label>
            <input className="input" placeholder="Filter by name" value={code} onChange={(e) => setCode(e.target.value)} />
          </Toolbar>
        </div>
        {!leads.data || !types.data || !cos.data ? <Loading /> : (
          <DataTable empty="No prospects." columns={[{ key: "c", label: "Code" }, { key: "n", label: "Name" }, { key: "e", label: "Email" }, { key: "s", label: "Status" },
            { key: "d", label: "Date entered" }, { key: "src", label: "Source" }, { key: "x", label: "Type · lender · loan officer" }]}>
            {leads.data.filter((l) => !code || l.name.toLowerCase().includes(code.toLowerCase())).map((l) => (
              <tr key={l.lead_id} data-testid={`pr-row-${l.lead_id}`}>
                <td>{l.type_code ? <Badge tone="brand">{l.type_code}</Badge> : "—"}</td><td className="font-medium">{l.name}</td><td>{l.email ?? "—"}</td>
                <td>{l.status}</td><td>{day(l.date_entered)}</td><td>{l.source ?? "—"}</td>
                <td><LeadSalesInfo leadId={l.lead_id} compact types={types.data!} companies={cos.data!} onSaved={() => undefined} /></td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>
    </div>
  );
}
