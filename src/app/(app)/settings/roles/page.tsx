"use client";

/**
 * Role management (SET-02): custom roles = a base role + per-module access
 * (none / view / edit). Owners and admins always have full access. Users get a custom
 * role here or on Settings › Users; the server enforces it on every request.
 */

import { useState } from "react";

import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/feedback";
import { Badge, Card, EmptyState, ErrorNote, Field, Loading, Modal, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { CustomRole, Level } from "@/types/pkg/pkg_platform";

const BASES = ["admin", "executive", "sales", "purchasing", "accounting", "superintendent", "warranty"];
const LEVELS: Level[] = ["none", "view", "edit"];
const LEVEL_TONE = { none: "danger", view: "warn", edit: "ok" } as const;

type Draft = { id: string | null; name: string; description: string; base_role: string; permissions: Record<string, Level> };

export default function RolesPage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const me = useAsync(() => api.me(), []);
  const modules = useAsync(() => platformApi.modules(), []);
  const roles = useAsync(() => platformApi.roles(), []);
  const users = useAsync(() => api.listUsers(1, 200, { active: true }), []);
  const [edit, setEdit] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [assign, setAssign] = useState<{ role: CustomRole; userId: string } | null>(null);
  const isAdmin = me.data?.role === "owner" || me.data?.role === "admin";

  const allEdit = () => Object.fromEntries((modules.data ?? []).map((m) => [m.key, "edit" as Level]));

  async function save() {
    if (!edit || !edit.name.trim()) { toast.error("Give the role a name."); return; }
    setBusy(true);
    try {
      const body = { name: edit.name.trim(), description: edit.description || null, base_role: edit.base_role, permissions: edit.permissions };
      if (edit.id) await platformApi.updateRole(edit.id, body); else await platformApi.createRole(body);
      toast.success("Role saved");
      setEdit(null);
      roles.reload();
    } catch (e) { toast.error("Could not save role", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  async function doAssign() {
    if (!assign?.userId) return;
    try {
      await platformApi.assignRole(assign.userId, assign.role.id);
      toast.success(`Role "${assign.role.name}" assigned`);
      setAssign(null);
      roles.reload();
      users.reload();
    } catch (e) { toast.error("Could not assign", e instanceof Error ? e.message : undefined); }
  }

  const staff = (users.data?.items ?? []).filter((u) => !["owner", "trade", "homeowner", "architect"].includes(u.role) && u.id !== me.data?.id);
  const byRole = (id: string) => staff.filter((u) => (u as { custom_role_id?: string | null }).custom_role_id === id);

  return (
    <div>
      <PageHeader title="Role management" subtitle="Custom roles narrow what a base role can reach, module by module. Owners and admins always have full access."
        action={isAdmin ? <button className="btn btn-primary" disabled={!modules.data} onClick={() => setEdit({ id: null, name: "", description: "", base_role: "sales", permissions: allEdit() })}>New role</button> : undefined} />
      {roles.loading && !roles.data ? <Loading /> : roles.error ? <ErrorNote message={roles.error} /> : (roles.data ?? []).length === 0 ? (
        <Card><EmptyState title="No custom roles yet" hint="Create a role such as “Estimator” or “Field lead” and choose exactly which modules it can view or change." /></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {(roles.data ?? []).map((r) => (
            <Card key={r.id} title={r.name} action={isAdmin ? (
              <div className="flex gap-1">
                <button className="btn btn-ghost btn-sm" onClick={() => setAssign({ role: r, userId: "" })}>Assign</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setEdit({ id: r.id, name: r.name, description: r.description ?? "", base_role: r.base_role, permissions: { ...allEdit(), ...r.permissions } })}>Edit</button>
                <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => confirm({
                  title: `Delete role "${r.name}"?`, body: `${r.user_count} user(s) keep their base role (${r.base_role}).`, confirmLabel: "Delete", tone: "danger",
                  onConfirm: async () => { await platformApi.deleteRole(r.id); roles.reload(); },
                })}>Delete</button>
              </div>
            ) : undefined}>
              <p className="mb-2 text-sm" style={{ color: "var(--fg-muted)" }}>Based on <strong>{r.base_role}</strong> · {r.user_count} user{r.user_count === 1 ? "" : "s"}{r.description ? ` · ${r.description}` : ""}</p>
              <div className="flex flex-wrap gap-1.5">
                {(modules.data ?? []).filter((m) => (r.permissions[m.key] ?? "edit") !== "edit").map((m) => (
                  <Badge key={m.key} tone={LEVEL_TONE[r.permissions[m.key] as Level]}>{m.label}: {r.permissions[m.key]}</Badge>
                ))}
                {(modules.data ?? []).every((m) => (r.permissions[m.key] ?? "edit") === "edit") && <span className="text-sm" style={{ color: "var(--fg-subtle)" }}>Same as {r.base_role}</span>}
              </div>
              {byRole(r.id).length > 0 && <p className="mt-2 text-xs" style={{ color: "var(--fg-subtle)" }}>Users: {byRole(r.id).map((u) => u.full_name).join(", ")}</p>}
            </Card>
          ))}
        </div>
      )}

      <Modal open={edit !== null} title={edit?.id ? "Edit role" : "New role"} onClose={() => setEdit(null)}>
        {edit && (
          <div className="space-y-3">
            <Field label="Role name"><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Base role" hint="Sets what the account can do at all; the grid below can only narrow it.">
              <select className="input" value={edit.base_role} onChange={(e) => setEdit({ ...edit, base_role: e.target.value })}>
                {BASES.map((b) => <option key={b} value={b}>{b[0].toUpperCase() + b.slice(1)}</option>)}
              </select>
            </Field>
            <Field label="Description (optional)"><input className="input" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <div className="max-h-[45vh] overflow-auto">
              <table className="data">
                <thead><tr><th>Module</th>{LEVELS.map((l) => <th key={l} className="text-center">{l[0].toUpperCase() + l.slice(1)}</th>)}</tr></thead>
                <tbody>
                  {(modules.data ?? []).map((m) => (
                    <tr key={m.key}>
                      <td className="text-sm">{m.label}</td>
                      {LEVELS.map((l) => (
                        <td key={l} className="text-center">
                          <input type="radio" name={`perm-${m.key}`} aria-label={`${m.label}: ${l}`} checked={(edit.permissions[m.key] ?? "edit") === l}
                            onChange={() => setEdit({ ...edit, permissions: { ...edit.permissions, [m.key]: l } })} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setEdit(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={busy} onClick={save}>Save role</button>
        </div>
      </Modal>

      <Modal open={assign !== null} title={`Assign “${assign?.role.name ?? ""}”`} onClose={() => setAssign(null)}>
        <Field label="User" hint="Their role becomes the base role; the module limits apply on their next action.">
          <select className="input" value={assign?.userId ?? ""} onChange={(e) => assign && setAssign({ ...assign, userId: e.target.value })}>
            <option value="">Choose a user…</option>
            {staff.map((u) => <option key={u.id} value={u.id}>{u.full_name} — {u.email}</option>)}
          </select>
        </Field>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setAssign(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={!assign?.userId} onClick={doAssign}>Assign role</button>
        </div>
      </Modal>
      {dialog}
    </div>
  );
}
