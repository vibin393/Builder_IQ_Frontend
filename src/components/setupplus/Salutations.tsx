"use client";

/** #68 Company Setup > General > Salutations (editable list) + the picker used on contact forms. */

import { useEffect, useState } from "react";

import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Loading } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { setupApi } from "@/lib/pkg/pkg_setupplus";
import type { Salutation } from "@/types/pkg/pkg_setupplus";

const err = (e: unknown) => (e instanceof Error ? e.message : undefined);

export function SalutationsAdmin() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const list = useAsync(() => setupApi.salutations(), []);
  const tags = useAsync(() => setupApi.salutationTags(), []);
  const [label, setLabel] = useState("");
  const [edit, setEdit] = useState<{ id: string; label: string } | null>(null);
  const rows = list.data ?? [];

  async function run(p: Promise<unknown>, ok: string) {
    try {
      await p;
      toast.success(ok);
      list.reload();
    } catch (e) {
      toast.error("Not saved", err(e));
    }
  }
  function move(i: number, d: -1 | 1) {
    const ids = rows.map((r) => r.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void run(setupApi.reorderSalutations(ids), "Order saved");
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-3" data-testid="salutations-admin">
      <div className="min-w-0 lg:col-span-2">
        <Card title="Salutations" action={
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (label.trim()) void run(setupApi.addSalutation(label.trim()).then(() => setLabel("")), "Salutation added"); }}>
            <input className="input" style={{ maxWidth: 160 }} placeholder="e.g. Hon." value={label} onChange={(e) => setLabel(e.target.value)} name="new_salutation" maxLength={40} />
            <button className="btn btn-primary btn-sm" type="submit">Add</button>
          </form>
        } padded={false}>
          {list.loading ? <Loading /> : list.error ? <div className="p-4"><ErrorNote message={list.error} /></div> : (
            <DataTable columns={[{ key: "o", label: "Order" }, { key: "l", label: "Salutation" }, { key: "u", label: "Used by", align: "right" },
              { key: "s", label: "Status" }, { key: "a", label: "", align: "right" }]}>
              {rows.map((r: Salutation, i) => (
                <tr key={r.id} data-testid="salutation-row">
                  <td className="whitespace-nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => move(i, -1)} aria-label={`Move ${r.label} up`}>↑</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => move(i, 1)} aria-label={`Move ${r.label} down`}>↓</button>
                  </td>
                  <td>
                    {edit?.id === r.id ? (
                      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(setupApi.patchSalutation(r.id, { label: edit.label }).then(() => setEdit(null)), "Renamed"); }}>
                        <input className="input" style={{ maxWidth: 140 }} value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} autoFocus />
                        <button className="btn btn-primary btn-sm" type="submit">Save</button>
                      </form>
                    ) : <span className="font-medium">{r.label}</span>}
                  </td>
                  <td className="num">{r.used}</td>
                  <td>{r.is_active ? <Badge tone="ok">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}</td>
                  <td className="num whitespace-nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => setEdit({ id: r.id, label: r.label })}>Rename</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => run(setupApi.patchSalutation(r.id, { is_active: !r.is_active }), r.is_active ? "Made inactive" : "Made active")}>
                      {r.is_active ? "Deactivate" : "Activate"}
                    </button>
                    <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => confirm({
                      title: `Delete ${r.label}?`, confirmLabel: "Delete", tone: "danger",
                      body: "Only an unused salutation can be deleted; deactivate it otherwise.",
                      onConfirm: () => run(setupApi.deleteSalutation(r.id), "Deleted"),
                    })}>Delete</button>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </Card>
      </div>
      {/* Side reference card: natural height, stays in view beside a long salutations list. */}
      <div className="min-w-0 lg:sticky lg:top-20">
        <Card title="Merge tags">
          <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
            Use these in marketing templates and to-do letters/emails. Buildtopia names work too ({"{{prospect_salutation}}"}).
          </p>
          <ul className="space-y-2 text-sm" data-testid="salutation-tags">
            {(tags.data ?? []).map((t) => (
              <li key={t.tag}><code>{t.token}</code><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{t.group} · {t.label}</div></li>
            ))}
          </ul>
        </Card>
      </div>
      {dialog}
    </div>
  );
}

/** Salutation picker bound to a person (lead, buyer, realtor, loan officer…); saves on change. */
export function SalutationSelect({ entityType, entityId, label = "Salutation", onSaved }: {
  entityType: string; entityId: string; label?: string; onSaved?: (v: string | null) => void;
}) {
  const toast = useToast();
  const opts = useAsync(() => setupApi.salutations(true), []);
  const [value, setValue] = useState<string>("");
  useEffect(() => {
    setupApi.personSalutation(entityType, entityId).then((r) => setValue(r.salutation ?? "")).catch(() => {});
  }, [entityType, entityId]);
  async function change(v: string) {
    setValue(v);
    try {
      await setupApi.setPersonSalutation(entityType, entityId, v || null);
      toast.success("Salutation saved");
      onSaved?.(v || null);
    } catch (e) {
      toast.error("Not saved", err(e));
    }
  }
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <select className="input" value={value} onChange={(e) => change(e.target.value)} name={`salutation_${entityType}`}>
        <option value="">—</option>
        {(opts.data ?? []).map((s) => <option key={s.id} value={s.label}>{s.label}</option>)}
      </select>
    </label>
  );
}
