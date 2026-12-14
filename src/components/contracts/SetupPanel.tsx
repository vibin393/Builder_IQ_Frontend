"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { errMsg } from "@/components/contracts/common";
import { useToast } from "@/components/Toast";
import { Card, DataTable, Loading } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { contracts } from "@/lib/pkg/pkg_contracts";

/** Units of measure, activity packages (payment-draw splits) and the community's PO prefix. */
export function SetupPanel({ communityId }: { communityId: string }) {
  const toast = useToast();
  const uoms = useAsync(() => contracts.uoms(), []);
  const pkgs = useAsync(() => contracts.packages(), []);
  const st = useAsync(() => contracts.settings(communityId), [communityId]);
  const [prefix, setPrefix] = useState("");
  const [ret, setRet] = useState(true);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [pn, setPn] = useState("");
  const [pname, setPname] = useState("");
  const [pdesc, setPdesc] = useState("");
  useEffect(() => { if (st.data) { setPrefix(st.data.po_prefix ?? ""); setRet(st.data.use_package_retention); } }, [st.data]);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Purchase order settings (this community)">
        {st.data ? (
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">PO prefix<br />
              <input className="input" style={{ width: 140 }} value={prefix} placeholder={st.data.default_prefix}
                onChange={(e) => setPrefix(e.target.value)} aria-label="PO prefix" /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ret} onChange={(e) => setRet(e.target.checked)} />
              Retainage from activity package</label>
            <Button variant="primary" size="sm" data-testid="save-prefix" onClick={async () => {
              try { await contracts.saveSettings(communityId, { po_prefix: prefix || null, use_package_retention: ret }); toast.success("Saved"); st.reload(); }
              catch (e) { toast.error("Could not save", errMsg(e)); }
            }}>Save</Button>
            <p className="w-full text-xs" style={{ color: "var(--fg-subtle)" }}>
              Generated POs are numbered {prefix || st.data.default_prefix}&lt;lot&gt;-01, -02 …
            </p>
          </div>
        ) : <Loading variant="text" />}
      </Card>
      <Card title={`Units of measure (${uoms.data?.length ?? 0})`}>
        <div className="mb-3 flex gap-2">
          <input className="input" style={{ width: 100 }} placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} aria-label="UOM code" />
          <input className="input" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} aria-label="UOM name" />
          <Button size="sm" disabled={!code || !name} onClick={async () => {
            try { await contracts.createUom({ code, name }); setCode(""); setName(""); uoms.reload(); } catch (e) { toast.error("Could not add", errMsg(e)); }
          }}>Add</Button>
        </div>
        {uoms.data ? (
          <DataTable maxHeight={260} columns={[{ key: "c", label: "Code" }, { key: "n", label: "Name" }, { key: "a", label: "" }]}>
            {uoms.data.map((u) => (
              <tr key={u.id}><td className="font-mono">{u.code}</td><td>{u.name}{!u.is_active && " (inactive)"}</td>
                <td><button className="btn btn-ghost btn-sm" onClick={async () => { await contracts.deleteUom(u.id); uoms.reload(); }}>Remove</button></td></tr>
            ))}
          </DataTable>
        ) : <Loading />}
      </Card>
      <div className="lg:col-span-2">
        <Card title={`Activity packages — payment draws (${pkgs.data?.length ?? 0})`}>
          <div className="mb-3 flex flex-wrap gap-2">
            <input className="input" style={{ width: 120 }} placeholder="Number" value={pn} onChange={(e) => setPn(e.target.value)} aria-label="Package number" />
            <input className="input" style={{ width: 200 }} placeholder="Name" value={pname} onChange={(e) => setPname(e.target.value)} aria-label="Package name" />
            <input className="input" style={{ width: 380 }} placeholder="Rough 40% / Trim 50% / Retention 10%" value={pdesc} onChange={(e) => setPdesc(e.target.value)} aria-label="Draws" />
            <Button size="sm" disabled={!pn || !pname} onClick={async () => {
              try { await contracts.createPackage({ number: pn, name: pname, description: pdesc }); setPn(""); setPname(""); setPdesc(""); pkgs.reload(); }
              catch (e) { toast.error("Could not add", errMsg(e)); }
            }}>Add</Button>
          </div>
          {pkgs.data ? (
            <DataTable maxHeight={420} columns={[{ key: "n", label: "Package" }, { key: "d", label: "Draws" }, { key: "r", label: "Retention", align: "right" }, { key: "a", label: "" }]}>
              {pkgs.data.map((p) => (
                <tr key={p.id} data-testid="pkg-row">
                  <td className="whitespace-nowrap"><span className="font-mono">{p.number}</span> {p.name}</td>
                  <td><div className="flex flex-wrap gap-1">{p.draws.map((d, i) => (
                    <span key={i} className="rounded px-1.5 py-0.5 text-xs" style={{ background: "var(--surface-2)" }}>{d.label} {d.pct}%</span>))}
                    {p.draws_total !== 100 && <span className="text-xs" style={{ color: "var(--danger)" }}>total {p.draws_total}%</span>}</div></td>
                  <td className="num">{p.retention_pct != null ? `${p.retention_pct}%` : "—"}</td>
                  <td><button className="btn btn-ghost btn-sm" onClick={async () => { await contracts.deletePackage(p.id); pkgs.reload(); }}>Remove</button></td>
                </tr>
              ))}
            </DataTable>
          ) : <Loading />}
        </Card>
      </div>
    </div>
  );
}
