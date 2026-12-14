"use client";

/**
 * Sales configuration: Proposal format / worksheet / calendar settings (SAL-01/04/05),
 * activity types with icon & colour (SAL-07), lead activity templates (SAL-06), and a
 * reusable column chooser for lists (SAL-15).
 */

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { Card, DataTable, EmptyState, ErrorNote, Field, Loading, Modal, Popover } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { activityTemplatesApi, activityTypesApi, salesSettingsApi } from "@/lib/pkg/pkg_sales";
import type { ActivityKind, ActivityTemplate, LeadActivityType, ProposalColumn, SalesSettings, WorksheetColumn } from "@/types/pkg/pkg_sales";
import { ACTIVITY_ICONS, ActivityIcon, TypeChip } from "./Activities";

/* ---------------------------------------------------------- column chooser */

export function ColumnChooser<K extends string>({
  all,
  visible,
  onChange,
  storageKey,
}: {
  all: { key: K; label: string }[];
  visible: K[];
  onChange: (next: K[]) => void;
  storageKey?: string;
}) {
  const set = (next: K[]) => {
    onChange(next);
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* storage unavailable: the choice lasts for this visit */
      }
    }
  };
  return (
    <Popover label="Columns" badge={visible.length} width={260}>
      <div className="max-h-[50vh] space-y-1 overflow-y-auto">
        {all.map((c) => (
          <label key={c.key} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={visible.includes(c.key)}
              onChange={(e) => set(e.target.checked ? all.map((x) => x.key).filter((k) => k === c.key || visible.includes(k)) : visible.filter((k) => k !== c.key))}
            />
            {c.label}
          </label>
        ))}
      </div>
    </Popover>
  );
}

/** Restore a saved column choice (per browser). */
export function savedColumns<K extends string>(storageKey: string, fallback: K[], allowed: K[]): K[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const v = (JSON.parse(raw) as K[]).filter((k) => allowed.includes(k));
    return v.length ? v : fallback;
  } catch {
    return fallback;
  }
}

/* ------------------------------------------------------------- settings */

const DISPLAY: { key: ProposalColumn; label: string }[] = [
  { key: "item_title", label: "Item title" },
  { key: "description", label: "Description" },
  { key: "cost_code", label: "Cost code" },
  { key: "qty_unit", label: "Qty / unit" },
  { key: "unit_price", label: "Unit price" },
  { key: "price", label: "Price" },
];
const WORKSHEET: { key: WorksheetColumn; label: string }[] = [
  { key: "quantity", label: "Quantity" },
  { key: "unit", label: "Unit" },
  { key: "unit_cost", label: "Unit cost" },
  { key: "cost_type", label: "Cost type" },
  { key: "builder_cost", label: "Builder cost" },
  { key: "markup", label: "Markup" },
  { key: "client_price", label: "Client price" },
  { key: "margin", label: "Margin" },
  { key: "profit", label: "Profit" },
  { key: "internal_notes", label: "Internal notes" },
  { key: "cost_code", label: "Cost code" },
];

export function SalesSettingsPanel() {
  const toast = useToast();
  const s = useAsync(() => salesSettingsApi.get(), []);
  const [f, setF] = useState<SalesSettings | null>(null);
  useEffect(() => {
    if (s.data) setF(s.data);
  }, [s.data]);
  if (s.loading && !f) return <Loading variant="text" />;
  if (s.error) return <ErrorNote message={s.error} />;
  if (!f) return null;
  const set = <K extends keyof SalesSettings>(k: K, v: SalesSettings[K]) => setF({ ...f, [k]: v });
  const toggle = <K extends string>(list: K[], k: K) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);

  async function save() {
    try {
      const { company_name: _n, company_logo_url: _l, ...body } = f!;
      void _n;
      void _l;
      const r = await salesSettingsApi.update({
        ...body,
        default_title: body.default_title || null,
        intro_text: body.intro_text || null,
        closing_text: body.closing_text || null,
        release_text: body.release_text || null,
      });
      setF(r);
      toast.success("Sales settings saved");
    } catch (e) {
      toast.error("Could not save settings", e instanceof Error ? e.message : undefined);
    }
  }

  return (
    <div className="space-y-6">
      <Card title="Proposal format">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Header">
            <select className="input" value={f.header_layout} onChange={(e) => set("header_layout", e.target.value as SalesSettings["header_layout"])} aria-label="Header layout">
              <option value="centered">Centered</option>
              <option value="left">Left aligned</option>
            </select>
          </Field>
          <Field label="Content">
            <select className="input" value={f.content_layout} onChange={(e) => set("content_layout", e.target.value as SalesSettings["content_layout"])} aria-label="Content layout">
              <option value="column">Column</option>
              <option value="table">Table</option>
            </select>
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-5 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={f.show_contact} onChange={(e) => set("show_contact", e.target.checked)} /> Show contact name &amp; phone
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={f.show_address} onChange={(e) => set("show_address", e.target.checked)} /> Show address
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={f.show_company_info} onChange={(e) => set("show_company_info", e.target.checked)} /> Show company information
          </label>
        </div>
        <fieldset className="mt-4">
          <legend className="mb-1.5 text-sm font-medium">Default &ldquo;What to display&rdquo;</legend>
          <div className="flex flex-wrap gap-4 text-sm">
            {DISPLAY.map((c) => (
              <label key={c.key} className="flex items-center gap-1.5">
                <input type="checkbox" checked={f.display_columns.includes(c.key)} onChange={() => set("display_columns", toggle(f.display_columns, c.key))} />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>
        {f.show_company_info && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label={`Company (from your account): ${f.company_name}`}>
              <input className="input" placeholder="Company address" value={f.company_address ?? ""} onChange={(e) => set("company_address", e.target.value)} aria-label="Company address" />
            </Field>
            <Field label="Company phone">
              <input className="input" value={f.company_phone ?? ""} onChange={(e) => set("company_phone", e.target.value)} aria-label="Company phone" />
            </Field>
            <Field label="Company email">
              <input className="input" value={f.company_email ?? ""} onChange={(e) => set("company_email", e.target.value)} aria-label="Company email" />
            </Field>
            <Field label="Website">
              <input className="input" value={f.company_website ?? ""} onChange={(e) => set("company_website", e.target.value)} aria-label="Company website" />
            </Field>
            <Field label="Contractor license #">
              <input className="input" value={f.company_license ?? ""} onChange={(e) => set("company_license", e.target.value)} aria-label="Contractor license" />
            </Field>
          </div>
        )}
        <div className="mt-4 grid gap-3">
          <Field label="Default title">
            <input className="input" value={f.default_title ?? ""} onChange={(e) => set("default_title", e.target.value)} aria-label="Default title" />
          </Field>
          <Field label="Default introductory text">
            <textarea className="input" rows={3} value={f.intro_text ?? ""} onChange={(e) => set("intro_text", e.target.value)} aria-label="Default introductory text" />
          </Field>
          <Field label="Default closing text">
            <textarea className="input" rows={2} value={f.closing_text ?? ""} onChange={(e) => set("closing_text", e.target.value)} aria-label="Default closing text" />
          </Field>
          <Field label="Default release text">
            <textarea className="input" rows={2} value={f.release_text ?? ""} onChange={(e) => set("release_text", e.target.value)} aria-label="Default release text" />
          </Field>
          <Field label="Proposal disclaimer" hint="Shown beside the client's typed signature when they accept online.">
            <textarea className="input" rows={2} value={f.disclaimer_text} onChange={(e) => set("disclaimer_text", e.target.value)} aria-label="Proposal disclaimer" />
          </Field>
          <Field label="Client link valid for (days)">
            <input type="number" min={1} max={365} className="input" value={f.link_valid_days} onChange={(e) => set("link_valid_days", Number(e.target.value) || 30)} />
          </Field>
        </div>
      </Card>

      <Card title="Proposal worksheet">
        <Field label="Default grouping">
          <select className="input" value={f.worksheet_grouping} onChange={(e) => set("worksheet_grouping", e.target.value as SalesSettings["worksheet_grouping"])} aria-label="Default grouping">
            <option value="custom">Custom (the line&apos;s group)</option>
            <option value="cost_code">Cost code</option>
            <option value="cost_type">Cost type</option>
            <option value="none">None</option>
          </select>
        </Field>
        <fieldset className="mt-4">
          <legend className="mb-1.5 text-sm font-medium">Default columns</legend>
          <div className="flex flex-wrap gap-4 text-sm">
            {WORKSHEET.map((c) => (
              <label key={c.key} className="flex items-center gap-1.5">
                <input type="checkbox" checked={f.worksheet_columns.includes(c.key)} onChange={() => set("worksheet_columns", toggle(f.worksheet_columns, c.key))} />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>
      </Card>

      <Card title="Lead activity calendar">
        <Field label="Default view">
          <select className="input" value={f.activity_calendar_view} onChange={(e) => set("activity_calendar_view", e.target.value as SalesSettings["activity_calendar_view"])} aria-label="Default calendar view">
            <option value="week">Week</option>
            <option value="day">Day</option>
          </select>
        </Field>
      </Card>

      <div className="flex justify-end">
        <Button variant="primary" onClick={save}>
          Save settings
        </Button>
      </div>

      <ActivityTypesPanel />
    </div>
  );
}

/* --------------------------------------------------------- activity types */

const KINDS: { key: ActivityKind; label: string }[] = [
  { key: "call", label: "Counts as a call" },
  { key: "email", label: "Counts as an email" },
  { key: "text", label: "Counts as a text" },
  { key: "visit", label: "Counts as a visit" },
  { key: "appointment", label: "Counts as a meeting" },
  { key: "note", label: "Not contact (note / to-do)" },
];

export function ActivityTypesPanel() {
  const toast = useToast();
  const types = useAsync(() => activityTypesApi.list(), []);
  const [edit, setEdit] = useState<LeadActivityType | "new" | null>(null);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      types.reload();
    } catch (e) {
      toast.error("That did not go through", e instanceof Error ? e.message : undefined);
    }
  };
  return (
    <Card
      title="Activity types"
      padded={false}
      action={
        <Button size="sm" variant="primary" onClick={() => setEdit("new")}>
          New activity type
        </Button>
      }
    >
      {types.loading ? (
        <Loading />
      ) : (
        <DataTable columns={[{ key: "i", label: "Icon" }, { key: "t", label: "Type" }, { key: "k", label: "Counts as" }, { key: "x", label: "", align: "right" }]}>
          {(types.data ?? []).map((t) => (
            <tr key={t.id} style={t.is_active ? undefined : { opacity: 0.5 }}>
              <td>
                <ActivityIcon icon={t.icon} color={t.color} size={18} />
              </td>
              <td>
                <TypeChip name={t.name} icon={t.icon} color={t.color} />
                {!t.is_active && <span className="ml-2 text-xs">(inactive)</span>}
              </td>
              <td className="text-sm">{KINDS.find((k) => k.key === t.kind)?.label ?? t.kind}</td>
              <td className="num">
                <div className="flex justify-end gap-1">
                  <button className="btn btn-sm btn-ghost" onClick={() => setEdit(t)}>
                    Edit
                  </button>
                  {t.is_active ? (
                    <button className="btn btn-sm btn-ghost" onClick={() => run(() => activityTypesApi.remove(t.id), "Activity type removed")} aria-label={`Remove ${t.name}`}>
                      Remove
                    </button>
                  ) : (
                    <button className="btn btn-sm btn-ghost" onClick={() => run(() => activityTypesApi.update(t.id, { is_active: true }), "Activity type restored")}>
                      Restore
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {edit && (
        <TypeModal
          t={edit === "new" ? null : edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            types.reload();
          }}
        />
      )}
    </Card>
  );
}

function TypeModal({ t, onClose, onSaved }: { t: LeadActivityType | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ name: t?.name ?? "", icon: t?.icon ?? "flag", color: t?.color ?? "#64748b", kind: (t?.kind ?? "note") as ActivityKind });
  const [error, setError] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return setError("Name the type.");
    try {
      if (t) await activityTypesApi.update(t.id, { ...f, name: f.name.trim() });
      else await activityTypesApi.create({ ...f, name: f.name.trim() });
      toast.success(t ? "Activity type updated" : "Activity type added");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    }
  }
  return (
    <Modal open title={t ? "Edit activity type" : "New activity type"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="Name">
          <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Activity type name" maxLength={80} />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Icon</legend>
          <div className="flex flex-wrap gap-1.5">
            {ACTIVITY_ICONS.map((i) => (
              <button
                key={i}
                type="button"
                aria-label={`Icon ${i}`}
                aria-pressed={f.icon === i}
                onClick={() => setF({ ...f, icon: i })}
                className="rounded-lg border p-2"
                style={{ borderColor: f.icon === i ? f.color : "var(--border)", background: f.icon === i ? `${f.color}1f` : undefined }}
              >
                <ActivityIcon icon={i} color={f.color} size={18} />
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Colour">
            <input type="color" className="input h-10" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} aria-label="Colour" />
          </Field>
          <Field label="Counts as">
            <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as ActivityKind })}>
              {KINDS.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------ activity templates */

type ItemDraft = { title: string; activity_type_id: string; day_offset: string; start_time: string; duration_minutes: string; reminder_minutes: string };
const blankItem = (typeId = ""): ItemDraft => ({ title: "", activity_type_id: typeId, day_offset: "0", start_time: "", duration_minutes: "", reminder_minutes: "" });

export function ActivityTemplatesPanel({
  leads,
  staff,
}: {
  leads: { id: string; name: string }[];
  staff: { id: string; full_name: string }[];
}) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const list = useAsync(() => activityTemplatesApi.list(), []);
  const types = useAsync(() => activityTypesApi.list(false), []);
  const [edit, setEdit] = useState<ActivityTemplate | "new" | null>(null);
  const [applying, setApplying] = useState<ActivityTemplate | null>(null);
  const typeName = (id: string | null) => (types.data ?? []).find((t) => t.id === id)?.name ?? "Activity";

  return (
    <Card
      title="Activity templates"
      padded={false}
      action={
        <Button size="sm" variant="primary" onClick={() => setEdit("new")}>
          Activity template
        </Button>
      }
    >
      {list.loading ? (
        <Loading />
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState title="Save time with lead activity templates" hint="A template is a sequence of activities — a call today, an email tomorrow, a follow-up in three days — scheduled on a lead in one click." />
      ) : (
        <DataTable columns={[{ key: "n", label: "Template" }, { key: "s", label: "Activities" }, { key: "x", label: "", align: "right" }]}>
          {(list.data ?? []).map((t) => (
            <tr key={t.id}>
              <td>
                <div className="font-medium">{t.name}</div>
                {t.description && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{t.description}</div>}
              </td>
              <td className="text-sm">
                {t.items.map((i) => `Day ${i.day_offset}: ${typeName(i.activity_type_id)} — ${i.title}`).join(" · ")}
              </td>
              <td className="num">
                <div className="flex justify-end gap-1">
                  <button className="btn btn-sm btn-primary" onClick={() => setApplying(t)}>
                    Apply to lead
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => setEdit(t)}>
                    Edit
                  </button>
                  <button
                    className="btn btn-sm btn-ghost"
                    aria-label={`Delete ${t.name}`}
                    onClick={() =>
                      confirm({
                        title: `Delete "${t.name}"?`,
                        body: "Activities already scheduled from it stay on their leads.",
                        confirmLabel: "Delete",
                        tone: "danger",
                        onConfirm: async () => {
                          try {
                            await activityTemplatesApi.remove(t.id);
                            toast.success("Template deleted");
                            list.reload();
                          } catch (e) {
                            toast.error("Could not delete", e instanceof Error ? e.message : undefined);
                          }
                        },
                      })
                    }
                  >
                    ×
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {edit && (
        <TemplateModal
          t={edit === "new" ? null : edit}
          types={types.data ?? []}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            list.reload();
          }}
        />
      )}
      {applying && <ApplyModal t={applying} leads={leads} staff={staff} onClose={() => setApplying(null)} />}
      {dialog}
    </Card>
  );
}

function TemplateModal({ t, types, onClose, onSaved }: { t: ActivityTemplate | null; types: LeadActivityType[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(t?.name ?? "");
  const [description, setDescription] = useState(t?.description ?? "");
  const [items, setItems] = useState<ItemDraft[]>(
    t
      ? t.items.map((i) => ({
          title: i.title,
          activity_type_id: i.activity_type_id ?? "",
          day_offset: String(i.day_offset),
          start_time: i.start_time?.slice(0, 5) ?? "",
          duration_minutes: i.duration_minutes ? String(i.duration_minutes) : "",
          reminder_minutes: i.reminder_minutes != null ? String(i.reminder_minutes) : "",
        }))
      : [blankItem(types[0]?.id)],
  );
  const [error, setError] = useState<string | null>(null);
  const setItem = (n: number, k: keyof ItemDraft, v: string) => setItems(items.map((it, i) => (i === n ? { ...it, [k]: v } : it)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Name the template.");
    const clean = items.filter((i) => i.title.trim());
    if (!clean.length) return setError("Add at least one activity.");
    const body = {
      name: name.trim(),
      description: description.trim() || null,
      items: clean.map((i) => ({
        title: i.title.trim(),
        activity_type_id: i.activity_type_id || null,
        day_offset: Number(i.day_offset) || 0,
        start_time: i.start_time || null,
        duration_minutes: i.duration_minutes ? Number(i.duration_minutes) : null,
        reminder_minutes: i.reminder_minutes === "" ? null : Number(i.reminder_minutes),
      })),
    };
    try {
      if (t) await activityTemplatesApi.update(t.id, body);
      else await activityTemplatesApi.create(body);
      toast.success(t ? "Template updated" : "Template created");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the template");
    }
  }

  return (
    <Modal open title={t ? "Edit activity template" : "New activity template"} onClose={onClose}>
      <form onSubmit={save} className="max-h-[72vh] space-y-3 overflow-y-auto pr-1">
        <Field label="Template name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Template name" />
        </Field>
        <Field label="Description">
          <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="space-y-3">
          {items.map((it, n) => (
            <div key={n} className="rounded-lg border p-3" style={{ borderColor: "var(--border)" }}>
              <div className="grid gap-2 sm:grid-cols-2">
                <input className="input sm:col-span-2" placeholder="Activity title" aria-label={`Activity ${n + 1} title`} value={it.title} onChange={(e) => setItem(n, "title", e.target.value)} />
                <select className="input" aria-label={`Activity ${n + 1} type`} value={it.activity_type_id} onChange={(e) => setItem(n, "activity_type_id", e.target.value)}>
                  <option value="">Note</option>
                  {types.map((ty) => (
                    <option key={ty.id} value={ty.id}>
                      {ty.name}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-2 text-sm">
                  Day
                  <input className="input" type="number" min={0} max={365} aria-label={`Activity ${n + 1} day offset`} value={it.day_offset} onChange={(e) => setItem(n, "day_offset", e.target.value)} />
                </label>
                <input className="input" type="time" aria-label={`Activity ${n + 1} start time`} value={it.start_time} onChange={(e) => setItem(n, "start_time", e.target.value)} />
                <input className="input" type="number" min={5} placeholder="Duration (min)" aria-label={`Activity ${n + 1} duration`} value={it.duration_minutes} onChange={(e) => setItem(n, "duration_minutes", e.target.value)} />
              </div>
              {items.length > 1 && (
                <button type="button" className="btn btn-sm btn-ghost mt-2" onClick={() => setItems(items.filter((_, i) => i !== n))}>
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => setItems([...items, blankItem(types[0]?.id)])}>
          + Add activity
        </button>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save template
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ApplyModal({
  t,
  leads,
  staff,
  onClose,
}: {
  t: ActivityTemplate;
  leads: { id: string; name: string }[];
  staff: { id: string; full_name: string }[];
  onClose: () => void;
}) {
  const toast = useToast();
  const today = new Date();
  const [f, setF] = useState({
    lead_id: "",
    start_on: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
    assigned_to_id: "",
  });
  const [error, setError] = useState<string | null>(null);
  async function apply(e: React.FormEvent) {
    e.preventDefault();
    if (!f.lead_id) return setError("Pick a lead.");
    try {
      const r = await activityTemplatesApi.apply(t.id, { lead_id: f.lead_id, start_on: f.start_on, assigned_to_id: f.assigned_to_id || null });
      toast.success(`${r.created} activities scheduled`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not apply the template");
    }
  }
  return (
    <Modal open title={`Apply "${t.name}"`} onClose={onClose}>
      <form onSubmit={apply} className="space-y-3">
        <Field label="Lead">
          <select className="input" value={f.lead_id} onChange={(e) => setF({ ...f, lead_id: e.target.value })} aria-label="Lead to apply to">
            <option value="">Select a lead…</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Starting on">
          <input type="date" className="input" value={f.start_on} onChange={(e) => setF({ ...f, start_on: e.target.value })} />
        </Field>
        <Field label="Assign to">
          <select className="input" value={f.assigned_to_id} onChange={(e) => setF({ ...f, assigned_to_id: e.target.value })}>
            <option value="">Lead owner</option>
            {staff.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name}
              </option>
            ))}
          </select>
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Schedule activities
          </button>
        </div>
      </form>
    </Modal>
  );
}
