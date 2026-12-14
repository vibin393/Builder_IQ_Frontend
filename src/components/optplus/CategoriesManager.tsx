"use client";
// Option categories (Buildtopia 77): a company table replacing the fixed enum. Owned by pkg_optplus.
import { useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, Modal } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { optplus } from "@/lib/pkg/pkg_optplus";
import type { OpCategory } from "@/types/pkg/pkg_optplus";

import { ENUM_GROUPS, errMsg } from "./common";

export function CategoriesManager() {
  const cats = useAsync(() => optplus.categories(), []);
  const [edit, setEdit] = useState<OpCategory | "new" | null>(null);
  const toast = useToast();

  async function toggle(c: OpCategory) {
    try {
      await optplus.updateCategory(c.id, { is_active: !c.is_active });
      toast.success(`${c.name} ${c.is_active ? "deactivated" : "activated"}`);
      cats.reload();
    } catch (e) {
      toast.error("Not changed", errMsg(e));
    }
  }
  async function remove(c: OpCategory) {
    try {
      await optplus.deleteCategory(c.id);
      toast.success(`${c.name} deleted`);
      cats.reload();
    } catch (e) {
      toast.error("Not deleted", errMsg(e));
    }
  }

  return (
    <Card title="Option categories" padded={false}
      action={<Button variant="primary" onClick={() => setEdit("new")}>Add category</Button>}>
      <p className="px-4 pt-3 text-sm" style={{ color: "var(--fg-subtle)" }}>
        The original categories are built in. Add your own; each one rolls up to a report group so older reports keep working.
      </p>
      {cats.loading ? <Loading /> : cats.error ? <div className="p-4"><ErrorNote message={cats.error} /></div> : (
        <DataTable columns={[
          { key: "name", label: "Category" }, { key: "group", label: "Report group" }, { key: "n", label: "Options", align: "right" },
          { key: "order", label: "Order", align: "right" }, { key: "st", label: "Status" }, { key: "a", label: "" },
        ]} empty="No categories.">
          {(cats.data ?? []).map((c) => (
            <tr key={c.id} style={c.is_active ? undefined : { opacity: 0.6 }} data-testid={`cat-${c.code}`}>
              <td className="min-w-0">
                <div className="font-medium">{c.name}</div>
                <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{c.code}{c.description ? ` · ${c.description}` : ""}</div>
              </td>
              <td>{ENUM_GROUPS.find((g) => g.value === c.maps_to)?.label ?? c.maps_to}</td>
              <td className="num">{c.option_count}</td>
              <td className="num">{c.sort_order}</td>
              <td>{c.is_system && <Badge tone="neutral">built-in</Badge>} {c.is_active ? <Badge tone="ok">active</Badge> : <Badge tone="warn">inactive</Badge>}</td>
              <td className="whitespace-nowrap text-right">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(c)}>Edit</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggle(c)}>{c.is_active ? "Deactivate" : "Activate"}</button>
                {!c.is_system && <button type="button" className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => remove(c)}>Delete</button>}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {edit && <CategoryForm cat={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); cats.reload(); }} />}
    </Card>
  );
}

function CategoryForm({ cat, onClose, onSaved }: { cat: OpCategory | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: cat?.name ?? "", maps_to: cat?.maps_to ?? "other", description: cat?.description ?? "", sort_order: String(cat?.sort_order ?? "") });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = { name: f.name.trim(), maps_to: f.maps_to, description: f.description.trim() || null,
      ...(f.sort_order !== "" ? { sort_order: Number(f.sort_order) || 0 } : {}) };
    try {
      if (cat) {
        await optplus.updateCategory(cat.id, cat.is_system ? { name: body.name, description: body.description, ...(f.sort_order !== "" ? { sort_order: Number(f.sort_order) } : {}) } : body);
      } else {
        await optplus.createCategory(body);
      }
      toast.success(cat ? "Category saved" : "Category added");
      onSaved();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title={cat ? `Edit ${cat.name}` : "New option category"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name"><input className="input" required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Category name" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Report group" hint={cat?.is_system ? "Fixed for built-in categories" : "Where it rolls up in older reports"}>
            <select className="input" value={f.maps_to} disabled={!!cat?.is_system} onChange={(e) => setF({ ...f, maps_to: e.target.value })} aria-label="Report group">
              {ENUM_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
          </Field>
          <Field label="Sort order"><input className="input" type="number" value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: e.target.value })} /></Field>
        </div>
        <Field label="Description"><input className="input" maxLength={500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </form>
    </Modal>
  );
}
