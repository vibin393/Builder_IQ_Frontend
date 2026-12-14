"use client";

/**
 * Custom fields (GLB-06): company-defined fields per record type — label, data type,
 * options, required, display order, include in filters, active. They appear on the
 * record wherever <CustomFields entityType=… /> is placed (leads, jobs, daily logs…).
 */

import { useState } from "react";

import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/feedback";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, Modal, PageHeader, Tabs } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { FieldDef, FieldType } from "@/types/pkg/pkg_platform";

const ENTITY_TYPES = ["lead", "job", "daily_log", "change_order", "purchase_order", "selection", "warranty_request", "todo", "vendor", "estimate"];
const ENTITY_LABEL: Record<string, string> = {
  lead: "Lead opportunities", job: "Jobs", daily_log: "Daily logs", change_order: "Change orders", purchase_order: "Purchase orders",
  selection: "Selections", warranty_request: "Warranty claims", todo: "To-dos", vendor: "Subs/vendors", estimate: "Estimates",
};
const TYPES: { key: FieldType; label: string }[] = [
  { key: "text", label: "Text" }, { key: "textarea", label: "Multi-line text" }, { key: "number", label: "Number" },
  { key: "date", label: "Date" }, { key: "checkbox", label: "Checkbox" }, { key: "select", label: "Single select" },
  { key: "multiselect", label: "Multi select" }, { key: "link", label: "Link (URL)" },
];
const TYPE_LABEL = Object.fromEntries(TYPES.map((t) => [t.key, t.label]));

type Draft = { id: string | null; label: string; data_type: FieldType; options: string; required: boolean; display_order: number; include_in_filters: boolean; is_active: boolean; help_text: string };

export default function CustomFieldsSettingsPage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [entity, setEntity] = useState("lead");
  const defs = useAsync(() => platformApi.fieldDefs(entity, true), [entity]);
  const [edit, setEdit] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  function startNew() {
    const next = Math.max(0, ...(defs.data ?? []).map((d) => d.display_order)) + 1;
    setEdit({ id: null, label: "", data_type: "text", options: "", required: false, display_order: next, include_in_filters: false, is_active: true, help_text: "" });
  }
  function startEdit(d: FieldDef) {
    setEdit({ id: d.id, label: d.label, data_type: d.data_type, options: (d.options ?? []).join("\n"), required: d.required, display_order: d.display_order, include_in_filters: d.include_in_filters, is_active: d.is_active, help_text: d.help_text ?? "" });
  }

  async function save() {
    if (!edit || !edit.label.trim()) { toast.error("A label is required."); return; }
    const options = ["select", "multiselect"].includes(edit.data_type) ? edit.options.split(/\n|\|/).map((o) => o.trim()).filter(Boolean) : null;
    const body = { label: edit.label.trim(), options, required: edit.required, display_order: edit.display_order, include_in_filters: edit.include_in_filters, is_active: edit.is_active, help_text: edit.help_text || null };
    setBusy(true);
    try {
      if (edit.id) await platformApi.updateFieldDef(edit.id, body);
      else await platformApi.createFieldDef({ ...body, entity_type: entity, data_type: edit.data_type });
      toast.success("Custom field saved");
      setEdit(null);
      defs.reload();
    } catch (e) { toast.error("Could not save", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  const rows = (defs.data ?? []).slice().sort((a, b) => a.display_order - b.display_order);
  return (
    <div>
      <PageHeader title="Custom fields" subtitle="Add your own fields to leads, jobs, daily logs and other records. They show up on the record and can be used as filters."
        action={<button className="btn btn-primary" onClick={startNew}>Add field</button>} />
      <div className="mb-3 sm:hidden">
        <select className="input" aria-label="Record type" value={entity} onChange={(e) => setEntity(e.target.value)}>
          {ENTITY_TYPES.map((t) => <option key={t} value={t}>{ENTITY_LABEL[t]}</option>)}
        </select>
      </div>
      <div className="hidden sm:block"><Tabs tabs={ENTITY_TYPES} active={entity} onChange={setEntity} /></div>
      <Card title={`${ENTITY_LABEL[entity]} custom fields`} padded={false}>
        {defs.loading && !defs.data ? <Loading /> : defs.error ? <div className="p-5"><ErrorNote message={defs.error} /></div> : (
          <DataTable columns={[
            { key: "o", label: "Order", align: "right" }, { key: "label", label: "Label" }, { key: "type", label: "Data type" },
            { key: "req", label: "Required" }, { key: "filt", label: "In filters" }, { key: "state", label: "Status" },
            { key: "used", label: "Used on", align: "right" }, { key: "act", label: "", align: "right" },
          ]} empty="No custom fields for this record type yet.">
            {rows.map((d) => (
              <tr key={d.id}>
                <td className="num">{d.display_order}</td>
                <td className="font-medium">{d.label}{d.options?.length ? <span className="block text-xs" style={{ color: "var(--fg-subtle)" }}>{d.options.join(" · ")}</span> : null}</td>
                <td className="text-sm">{TYPE_LABEL[d.data_type]}</td>
                <td>{d.required ? "Yes" : "No"}</td>
                <td>{d.include_in_filters ? "Yes" : "No"}</td>
                <td>{d.is_active ? <Badge tone="ok">Active</Badge> : <Badge>Inactive</Badge>}</td>
                <td className="num">{d.value_count}</td>
                <td className="num">
                  <div className="flex justify-end gap-1">
                    <button className="btn btn-ghost btn-sm" onClick={() => startEdit(d)}>Edit</button>
                    <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => confirm({
                      title: `Delete "${d.label}"?`, body: d.value_count ? `Values on ${d.value_count} record(s) are deleted too. Make it inactive instead to keep them.` : "This cannot be undone.",
                      confirmLabel: "Delete", tone: "danger", onConfirm: async () => { await platformApi.deleteFieldDef(d.id); defs.reload(); },
                    })}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>

      <Modal open={edit !== null} title={edit?.id ? "Edit custom field" : "Add custom field"} onClose={() => setEdit(null)}>
        {edit && (
          <div className="space-y-3">
            <Field label="Label"><input className="input" value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} /></Field>
            <Field label="Data type" hint={edit.id ? "The type cannot be changed once values exist; create a new field instead." : undefined}>
              <select className="input" disabled={!!edit.id} value={edit.data_type} onChange={(e) => setEdit({ ...edit, data_type: e.target.value as FieldType })}>
                {TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </Field>
            {["select", "multiselect"].includes(edit.data_type) && (
              <Field label="Options" hint="One per line."><textarea className="input" rows={4} value={edit.options} onChange={(e) => setEdit({ ...edit, options: e.target.value })} /></Field>
            )}
            <Field label="Help text (optional)"><input className="input" value={edit.help_text} onChange={(e) => setEdit({ ...edit, help_text: e.target.value })} /></Field>
            <Field label="Display order"><input className="input" type="number" min={0} value={edit.display_order} onChange={(e) => setEdit({ ...edit, display_order: Number(e.target.value) || 0 })} /></Field>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={edit.required} onChange={(e) => setEdit({ ...edit, required: e.target.checked })} /> Required</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={edit.include_in_filters} onChange={(e) => setEdit({ ...edit, include_in_filters: e.target.checked })} /> Include in filters</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={edit.is_active} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} /> Active</label>
            </div>
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setEdit(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={busy} onClick={save}>Save field</button>
        </div>
      </Modal>
      {dialog}
    </div>
  );
}
