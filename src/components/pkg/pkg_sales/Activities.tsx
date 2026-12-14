"use client";

/**
 * Lead activities (SAL-05/07): the type chip with its icon and colour, the
 * schedule / log-completed form, and the Activity view list.
 */

import Link from "next/link";
import { useState } from "react";

import { useToast } from "@/components/Toast";
import { DataTable, ErrorNote, Field, Modal, day } from "@/components/ui";
import { leadActivitiesApi } from "@/lib/pkg/pkg_sales";
import type { ActivityRow, LeadActivityType } from "@/types/pkg/pkg_sales";

const PATHS: Record<string, string> = {
  mail: "M4 6h16v12H4z M4 7l8 6 8-6",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21v-1a6 6 0 0 1 12 0v1 M16 3.5a4 4 0 0 1 0 7.5 M22 21v-1a6 6 0 0 0-4-5.6",
  flag: "M5 21V4 M5 4h12l-2 4 2 4H5",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3a14 14 0 0 1 0 18 M12 3a14 14 0 0 0 0 18",
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z M9 4v14 M15 6v14",
  note: "M5 3h10l4 4v14H5z M14 3v5h5 M8 13h8 M8 17h6",
  message: "M4 5h16v11H8l-4 4z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0",
  calendar: "M4 6h16v15H4z M4 10h16 M8 3v4 M16 3v4",
  home: "M3 11 12 4l9 7 M5 10v10h14V10",
  star: "M12 3l2.7 5.6 6.3.9-4.5 4.4 1 6.1L12 17l-5.6 3 1.1-6.1L3 9.5l6.3-.9z",
};
export const ACTIVITY_ICONS = Object.keys(PATHS);

export function ActivityIcon({ icon, color, size = 14 }: { icon: string; color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[icon] ?? PATHS.flag} />
    </svg>
  );
}

export function TypeChip({ name, icon, color }: { name: string; icon: string; color: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap"
      style={{ background: `${color}1f`, color }}
    >
      <ActivityIcon icon={icon} color={color} size={12} />
      {name}
    </span>
  );
}

function hhmm(t: string | null) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const d = new Date(2000, 0, 1, h, m);
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}
export function timeRange(a: { start_time: string | null; end_time: string | null }) {
  if (!a.start_time) return "All day";
  return a.end_time ? `${hhmm(a.start_time)} – ${hhmm(a.end_time)}` : hhmm(a.start_time);
}

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Schedule an activity, log a completed one, or edit an existing one. */
export function ActivityModal({
  leads,
  leadId,
  types,
  staff,
  initial,
  completed,
  defaults,
  onClose,
  onSaved,
}: {
  /** Pick-list when the activity is not for a fixed lead. */
  leads?: { id: string; name: string }[];
  leadId?: string;
  types: LeadActivityType[];
  staff: { id: string; full_name: string }[];
  initial?: ActivityRow | null;
  completed?: boolean;
  defaults?: { occurred_on?: string; start_time?: string; end_time?: string };
  onClose: () => void;
  onSaved: (row: ActivityRow) => void;
}) {
  const toast = useToast();
  const isEdit = !!initial;
  const logCompleted = isEdit ? initial!.is_completed : !!completed;
  const activeTypes = types.filter((t) => t.is_active || t.id === initial?.activity_type_id);
  const [f, setF] = useState({
    lead_id: initial?.lead_id ?? leadId ?? "",
    activity_type_id: initial?.activity_type_id ?? activeTypes[0]?.id ?? "",
    summary: initial?.summary ?? "",
    occurred_on: initial?.occurred_on ?? defaults?.occurred_on ?? todayIso(),
    start_time: initial?.start_time?.slice(0, 5) ?? defaults?.start_time ?? "",
    end_time: initial?.end_time?.slice(0, 5) ?? defaults?.end_time ?? "",
    assigned_to_id: initial?.assigned_to_id ?? "",
    attendee_ids: initial?.attendee_ids ?? ([] as string[]),
    reminder_minutes: initial?.reminder_minutes != null ? String(initial.reminder_minutes) : "",
    location: initial?.location ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!f.lead_id) return setError("Pick the lead this activity is for.");
    if (!f.summary.trim()) return setError("Describe the activity.");
    if (f.end_time && !f.start_time) return setError("Give a start time with the end time.");
    if (f.start_time && f.end_time && f.end_time <= f.start_time) return setError("The end time must be after the start time.");
    if (logCompleted && f.occurred_on > todayIso()) return setError("A completed activity cannot be in the future.");
    setBusy(true);
    const body = {
      activity_type_id: f.activity_type_id || null,
      summary: f.summary.trim(),
      occurred_on: f.occurred_on,
      start_time: f.start_time || null,
      end_time: f.end_time || null,
      assigned_to_id: f.assigned_to_id || null,
      attendee_ids: f.attendee_ids,
      reminder_minutes: f.reminder_minutes === "" ? null : Number(f.reminder_minutes),
      location: f.location.trim() || null,
    };
    try {
      const row = isEdit
        ? await leadActivitiesApi.update(initial!.id, body)
        : await leadActivitiesApi.create({ ...body, lead_id: f.lead_id, is_completed: logCompleted });
      toast.success(isEdit ? "Activity updated" : logCompleted ? "Activity logged" : "Activity scheduled");
      onSaved(row);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the activity");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={isEdit ? "Edit activity" : logCompleted ? "Log completed activity" : "Schedule lead activity"} onClose={onClose}>
      <form onSubmit={submit} className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
        {leads && !leadId && !isEdit && (
          <Field label="Lead">
            <select className="input" value={f.lead_id} onChange={set("lead_id")} aria-label="Lead">
              <option value="">Select a lead…</option>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Type">
            <select className="input" value={f.activity_type_id} onChange={set("activity_type_id")} aria-label="Activity type">
              {activeTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input type="date" className="input" value={f.occurred_on} onChange={set("occurred_on")} required aria-label="Activity date" />
          </Field>
          <Field label="Start time">
            <input type="time" className="input" value={f.start_time} onChange={set("start_time")} aria-label="Start time" />
          </Field>
          <Field label="End time">
            <input type="time" className="input" value={f.end_time} onChange={set("end_time")} aria-label="End time" />
          </Field>
        </div>
        <Field label="Title / notes">
          <textarea className="input" rows={2} value={f.summary} onChange={set("summary")} aria-label="Activity title" placeholder="Site walk with the clients" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Assigned to">
            <select className="input" value={f.assigned_to_id} onChange={set("assigned_to_id")} aria-label="Assigned to">
              <option value="">Lead owner</option>
              {staff.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </Field>
          {!logCompleted && (
            <Field label="Reminder">
              <select className="input" value={f.reminder_minutes} onChange={set("reminder_minutes")} aria-label="Reminder">
                <option value="">None</option>
                <option value="0">At start time</option>
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
                <option value="60">1 hour before</option>
                <option value="1440">1 day before</option>
              </select>
            </Field>
          )}
        </div>
        <Field label="Location">
          <input className="input" value={f.location} onChange={set("location")} aria-label="Location" />
        </Field>
        {staff.length > 0 && (
          <fieldset>
            <legend className="mb-1 text-sm font-medium">Attendees</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {staff.map((u) => (
                <label key={u.id} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={f.attendee_ids.includes(u.id)}
                    onChange={(e) =>
                      setF({ ...f, attendee_ids: e.target.checked ? [...f.attendee_ids, u.id] : f.attendee_ids.filter((x) => x !== u.id) })
                    }
                  />
                  {u.full_name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : isEdit ? "Save" : logCompleted ? "Log activity" : "Schedule"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** The Activity view: every lead activity as a list. */
export function ActivityTable({
  rows,
  showLead = true,
  onEdit,
  onChanged,
}: {
  rows: ActivityRow[];
  showLead?: boolean;
  onEdit: (a: ActivityRow) => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      onChanged();
    } catch (e) {
      toast.error("That did not go through", e instanceof Error ? e.message : undefined);
    }
  };
  return (
    <DataTable
      columns={[
        { key: "d", label: "Date" },
        { key: "t", label: "Type" },
        ...(showLead ? [{ key: "l", label: "Lead" }] : []),
        { key: "s", label: "Activity" },
        { key: "a", label: "Assigned to" },
        { key: "st", label: "Status" },
        { key: "x", label: "", align: "right" as const },
      ]}
      empty="No activities match. Schedule one, or log a completed call."
    >
      {rows.map((a) => (
        <tr key={a.id} style={a.is_overdue ? { boxShadow: "inset 3px 0 0 0 var(--danger)" } : undefined}>
          <td className="whitespace-nowrap text-sm">
            <div className="tnum">{day(a.occurred_on)}</div>
            <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
              {timeRange(a)}
            </div>
          </td>
          <td>
            <TypeChip name={a.type_name} icon={a.type_icon} color={a.type_color} />
          </td>
          {showLead && (
            <td className="text-sm">
              <Link href={`/leads/${a.lead_id}`} style={{ color: "var(--brand)" }}>
                {a.lead_name}
              </Link>
            </td>
          )}
          <td className="text-sm">
            {a.summary}
            {a.location && (
              <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                {a.location}
              </div>
            )}
          </td>
          <td className="text-sm">{a.assigned_to_name ?? "—"}</td>
          <td className="text-sm">
            {a.is_completed ? (
              <span style={{ color: "var(--ok)" }}>Completed</span>
            ) : a.is_overdue ? (
              <span style={{ color: "var(--danger)", fontWeight: 600 }}>Overdue</span>
            ) : (
              <span style={{ color: "var(--warn)" }}>Scheduled</span>
            )}
          </td>
          <td className="num">
            <div className="flex justify-end gap-1">
              {!a.is_completed && (
                <button className="btn btn-sm btn-ghost" onClick={() => run(() => leadActivitiesApi.complete(a.id), "Marked complete")} aria-label={`Complete ${a.summary}`}>
                  Complete
                </button>
              )}
              {!a.is_system && (
                <>
                  <button className="btn btn-sm btn-ghost" onClick={() => onEdit(a)} aria-label={`Edit ${a.summary}`}>
                    Edit
                  </button>
                  <button className="btn btn-sm btn-ghost" onClick={() => run(() => leadActivitiesApi.remove(a.id), "Activity deleted")} aria-label={`Delete ${a.summary}`}>
                    ×
                  </button>
                </>
              )}
            </div>
          </td>
        </tr>
      ))}
    </DataTable>
  );
}
