"use client";

/**
 * New / edit schedule item (SCH-03) — BuilderTrend's tabs: General, Predecessors & Links,
 * Phases & Tags, Viewing, Notes, Files.
 */

import { useMemo, useState } from "react";

import { Attachments } from "@/components/files/Attachments";
import { RecordComments } from "@/components/shared/RecordComments";
import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { ErrorNote, Field } from "@/components/ui";
import { api } from "@/lib/api";
import { scheduleApi } from "@/lib/pkg/pkg_schedule";
import type {
  Assignable,
  LinkType,
  Phase,
  PredecessorInput,
  ScheduleItem,
  ScheduleItemInput,
  Tag,
} from "@/types/pkg/pkg_schedule";

import { LINK_LABELS, type WorkCal, todayISO, usDate, workdays } from "./fmt";
import { WideModal } from "./WideModal";

type TabKey = "general" | "predecessors" | "phases" | "viewing" | "notes" | "files";
const TABS: [TabKey, string][] = [
  ["general", "General"],
  ["predecessors", "Predecessors & Links"],
  ["phases", "Phases & Tags"],
  ["viewing", "Viewing"],
  ["notes", "Notes"],
  ["files", "Files"],
];
const REMINDERS: [string, string][] = [
  ["", "No reminder"],
  ["0", "On the start day"],
  ["1", "1 day before"],
  ["2", "2 days before"],
  ["3", "3 days before"],
  ["5", "5 days before"],
  ["7", "1 week before"],
  ["14", "2 weeks before"],
];

export function ItemEditor({
  jobId,
  item,
  defaultStart,
  allItems,
  assignables,
  phases,
  tags,
  cal,
  onClose,
  onSaved,
  onListsChanged,
}: {
  jobId: string;
  item: ScheduleItem | null;
  defaultStart?: string;
  allItems: ScheduleItem[];
  assignables: Assignable[];
  phases: Phase[];
  tags: Tag[];
  cal: WorkCal;
  onClose: () => void;
  onSaved: (message: string) => void;
  onListsChanged: () => void;
}) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const editing = !!item;
  const [tab, setTab] = useState<TabKey>("general");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState(item?.title ?? "");
  const [start, setStart] = useState(item?.start_date ?? defaultStart ?? todayISO());
  const [duration, setDuration] = useState(String(item?.duration_days ?? 1));
  const [hourly, setHourly] = useState(item?.is_hourly ?? false);
  const [startTime, setStartTime] = useState(item?.start_time?.slice(0, 5) ?? "08:00");
  const [endTime, setEndTime] = useState(item?.end_time?.slice(0, 5) ?? "12:00");
  const [userIds, setUserIds] = useState<string[]>(item?.assignees.filter((a) => a.kind === "user").map((a) => a.id) ?? []);
  const [vendorIds, setVendorIds] = useState<string[]>(item?.assignees.filter((a) => a.kind === "vendor").map((a) => a.id) ?? []);
  const [progress, setProgress] = useState(item?.progress_pct ?? 0);
  const [reminder, setReminder] = useState(item?.reminder_days === null || item?.reminder_days === undefined ? "" : String(item.reminder_days));
  const [useColor, setUseColor] = useState(!!item?.color);
  const [color, setColor] = useState(item?.color ?? item?.display_color ?? "#2563eb");
  const [milestone, setMilestone] = useState(item?.is_milestone ?? false);
  const [phaseId, setPhaseId] = useState(item?.phase_id ?? "");
  const [tagIds, setTagIds] = useState<string[]>(item?.tags.map((t) => t.id) ?? []);
  const [newTag, setNewTag] = useState("");
  const [vInternal, setVInternal] = useState(item?.visible_internal ?? true);
  const [vSubs, setVSubs] = useState(item?.visible_to_subs ?? true);
  const [vClient, setVClient] = useState(item?.visible_to_client ?? false);
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [shared, setShared] = useState(item?.shared_notes ?? "");
  const [preds, setPreds] = useState<PredecessorInput[]>(
    item?.predecessors.map((p) => ({ predecessor_id: p.predecessor_id, link_type: p.link_type, lag_days: p.lag_days })) ?? [],
  );
  const [search, setSearch] = useState("");

  const dur = Math.max(1, Number(duration) || 1);
  const end = start ? cal.addWorkdays(start, hourly ? 1 : dur) : "";
  const frozen = item?.status === "complete" || item?.status === "skipped";
  const others = useMemo(() => allItems.filter((i) => i.id !== item?.id), [allItems, item]);
  const linked = preds.length > 0;
  const assignFilter = search.trim().toLowerCase();
  const people = assignables.filter((a) => !assignFilter || a.name.toLowerCase().includes(assignFilter));

  const toggle = (list: string[], set: (v: string[]) => void, id: string) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const predsChanged =
    JSON.stringify(preds) !==
    JSON.stringify(item?.predecessors.map((p) => ({ predecessor_id: p.predecessor_id, link_type: p.link_type, lag_days: p.lag_days })) ?? []);

  async function save() {
    setError(null);
    if (!title.trim()) {
      setTab("general");
      setError("Give the item a title.");
      return;
    }
    if (preds.some((p) => !p.predecessor_id)) {
      setTab("predecessors");
      setError("Pick an item for every predecessor row, or remove the empty row.");
      return;
    }
    if (hourly && endTime <= startTime) {
      setError("End time must be after the start time.");
      return;
    }
    const body: ScheduleItemInput = {
      title: title.trim(),
      is_hourly: hourly,
      start_time: hourly ? startTime : null,
      end_time: hourly ? endTime : null,
      assignee_user_ids: userIds,
      assignee_vendor_ids: vendorIds,
      progress_pct: progress,
      reminder_days: reminder === "" ? null : Number(reminder),
      color: useColor ? color : null,
      phase_id: phaseId || null,
      tag_ids: tagIds,
      visible_internal: vInternal,
      visible_to_subs: vSubs,
      visible_to_client: vClient,
      notes: notes || null,
      shared_notes: shared || null,
      is_milestone: milestone,
    };
    if (!editing) {
      body.start_date = start;
      body.duration_days = hourly ? 1 : dur;
      if (preds.length) body.predecessors = preds;
    } else {
      if (start !== item!.start_date) body.start_date = start;
      if (!hourly && dur !== item!.duration_days) body.duration_days = dur;
      if (predsChanged) body.predecessors = preds;
    }
    setBusy(true);
    try {
      if (editing) await scheduleApi.updateItem(item!.id, body);
      else await scheduleApi.createItem(jobId, body);
      onSaved(editing ? `${title.trim()} saved` : `${title.trim()} added`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not save.");
    } finally {
      setBusy(false);
    }
  }

  async function addTag() {
    const name = newTag.trim();
    if (!name) return;
    try {
      const t = await scheduleApi.addTag(name);
      setTagIds((ids) => [...ids, t.id]);
      setNewTag("");
      onListsChanged();
    } catch (err) {
      toast.error("Could not add the tag", err instanceof Error ? err.message : undefined);
    }
  }

  const tabStyle = (k: TabKey) =>
    tab === k ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {};

  return (
    <WideModal title={editing ? `Edit ${item!.title}` : "New Schedule Item"} onClose={onClose}>
      <div className="mb-4 flex flex-wrap gap-1" role="tablist" aria-label="Schedule item sections">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="btn btn-ghost btn-sm" style={tabStyle(k)} onClick={() => setTab(k)}>
            {label}
            {k === "predecessors" && preds.length ? ` (${preds.length})` : ""}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="max-h-[60vh] overflow-y-auto pr-1">
          {tab === "general" && (
            <div className="space-y-4">
              <Field label="Title">
                <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus />
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Start date" hint={linked ? "Set by its predecessors — moving it changes the lag." : "Moved to the next workday if needed."}>
                  <input type="date" className="input" value={start} disabled={frozen} onChange={(e) => setStart(e.target.value)} required />
                </Field>
                <Field label="Duration (workdays)">
                  <input type="number" min={1} max={2000} className="input" value={hourly ? "1" : duration} disabled={hourly || frozen} onChange={(e) => setDuration(e.target.value)} />
                </Field>
                <Field label="End date" hint="Workdays only — weekends, holidays and exceptions are skipped.">
                  <input
                    type="date"
                    className="input"
                    aria-label="End date"
                    value={end}
                    min={start}
                    disabled={hourly || frozen}
                    onChange={(e) => e.target.value && start && setDuration(String(Math.max(1, cal.count(start, e.target.value))))}
                  />
                </Field>
              </div>
              <p className="text-xs" style={{ color: "var(--fg-subtle)" }} data-testid="item-span">
                {usDate(start)} – {usDate(end)} · {workdays(hourly ? 1 : dur)}
              </p>
              <div className="flex flex-wrap items-end gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={hourly} onChange={(e) => setHourly(e.target.checked)} /> Hourly
                </label>
                {hourly && (
                  <>
                    <Field label="Start time">
                      <input type="time" className="input" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                    </Field>
                    <Field label="End time">
                      <input type="time" className="input" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                    </Field>
                  </>
                )}
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={milestone} onChange={(e) => setMilestone(e.target.checked)} /> Milestone
                </label>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">Assignees</span>
                  <input className="input max-w-[12rem]" placeholder="Search people" aria-label="Search assignees" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <div className="grid max-h-44 gap-x-4 overflow-y-auto rounded-[var(--radius)] p-2 sm:grid-cols-2" style={{ border: "1px solid var(--border)" }}>
                  {people.map((p) => {
                    const on = p.kind === "user" ? userIds.includes(p.id) : vendorIds.includes(p.id);
                    return (
                      <label key={`${p.kind}${p.id}`} className="flex items-center gap-2 py-0.5 text-sm">
                        <input
                          type="checkbox"
                          checked={on}
                          aria-label={`Assign ${p.name}`}
                          onChange={() => (p.kind === "user" ? toggle(userIds, setUserIds, p.id) : toggle(vendorIds, setVendorIds, p.id))}
                        />
                        <span className="truncate">{p.name}</span>
                        <span className="ml-auto shrink-0 text-xs" style={{ color: "var(--fg-subtle)" }}>
                          {p.kind === "vendor" ? "Sub/Vendor" : p.detail}
                        </span>
                      </label>
                    );
                  })}
                  {!people.length && <span className="text-sm" style={{ color: "var(--fg-subtle)" }}>No one matches.</span>}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={`Progress — ${progress}%`}>
                  <input type="range" min={0} max={100} step={5} aria-label="Progress percent" value={progress} onChange={(e) => setProgress(Number(e.target.value))} className="w-full" />
                </Field>
                <Field label="Reminder" hint="Assigned users are notified.">
                  <select className="input" value={reminder} onChange={(e) => setReminder(e.target.value)}>
                    {REMINDERS.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Display color">
                  <div className="flex items-center gap-2">
                    <input type="color" aria-label="Display color" value={color} disabled={!useColor} onChange={(e) => setColor(e.target.value)} className="h-9 w-12 cursor-pointer rounded" />
                    <label className="flex items-center gap-1.5 text-xs">
                      <input type="checkbox" checked={useColor} onChange={(e) => setUseColor(e.target.checked)} /> Custom
                    </label>
                  </div>
                </Field>
              </div>
            </div>
          )}

          {tab === "predecessors" && (
            <div className="space-y-3">
              <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
                A linked item&apos;s dates follow its predecessors. Lag is in workdays and can be negative
                (start before the predecessor finishes). Move or extend a predecessor and this item moves with it.
              </p>
              {preds.map((p, i) => (
                <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_11rem_6rem_auto]" data-testid="pred-row">
                  <Field label="Predecessor">
                    <select
                      className="input"
                      aria-label={`Predecessor ${i + 1}`}
                      value={p.predecessor_id}
                      onChange={(e) => setPreds(preds.map((x, j) => (j === i ? { ...x, predecessor_id: e.target.value } : x)))}
                    >
                      <option value="">Choose an item…</option>
                      {others.map((o) => (
                        <option key={o.id} value={o.id} disabled={preds.some((x, j) => j !== i && x.predecessor_id === o.id)}>
                          {o.title} ({usDate(o.start_date)})
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Type">
                    <select
                      className="input"
                      aria-label={`Link type ${i + 1}`}
                      value={p.link_type}
                      onChange={(e) => setPreds(preds.map((x, j) => (j === i ? { ...x, link_type: e.target.value as LinkType } : x)))}
                    >
                      {Object.entries(LINK_LABELS).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Lag">
                    <input
                      type="number"
                      min={-365}
                      max={365}
                      className="input"
                      aria-label={`Lag ${i + 1}`}
                      value={p.lag_days}
                      onChange={(e) => setPreds(preds.map((x, j) => (j === i ? { ...x, lag_days: Number(e.target.value) || 0 } : x)))}
                    />
                  </Field>
                  <button type="button" className="btn btn-ghost btn-sm mb-0.5" onClick={() => setPreds(preds.filter((_, j) => j !== i))}>
                    Remove
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={!others.length}
                onClick={() => setPreds([...preds, { predecessor_id: "", link_type: "fs", lag_days: 0 }])}
              >
                + Add predecessor
              </button>
              {!others.length && (
                <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                  Add another item to this schedule first.
                </p>
              )}
            </div>
          )}

          {tab === "phases" && (
            <div className="space-y-4">
              <Field label="Phase" hint="Manage phases in Schedule settings.">
                <select className="input" value={phaseId} onChange={(e) => setPhaseId(e.target.value)}>
                  <option value="">No phase</option>
                  {phases.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <div>
                <span className="mb-1.5 block text-sm font-medium">Tags</span>
                <div className="flex flex-wrap gap-2">
                  {tags.map((t) => (
                    <label key={t.id} className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs" style={{ border: "1px solid var(--border)" }}>
                      <input type="checkbox" checked={tagIds.includes(t.id)} onChange={() => toggle(tagIds, setTagIds, t.id)} /> {t.name}
                    </label>
                  ))}
                  {!tags.length && <span className="text-sm" style={{ color: "var(--fg-subtle)" }}>No tags yet.</span>}
                </div>
                <div className="mt-2 flex gap-2">
                  <input className="input max-w-xs" placeholder="New tag" aria-label="New tag" value={newTag} maxLength={60} onChange={(e) => setNewTag(e.target.value)} />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void addTag()} disabled={!newTag.trim()}>
                    Add tag
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "viewing" && (
            <div className="space-y-3">
              <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
                Who can see this item once the schedule is online. While it is offline only your team sees it.
              </p>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={vInternal} onChange={(e) => setVInternal(e.target.checked)} /> Internal users
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={vSubs} onChange={(e) => setVSubs(e.target.checked)} /> Subs/Vendors
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={vClient} onChange={(e) => setVClient(e.target.checked)} /> Client (homeowner)
              </label>
            </div>
          )}

          {tab === "notes" && (
            <div className="space-y-4">
              <Field label="Internal notes" hint="Only your team sees these.">
                <textarea className="input min-h-24" value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
              </Field>
              <Field label="Shared notes" hint="Subs/vendors and the client see these when they can view the item.">
                <textarea className="input min-h-24" value={shared} maxLength={4000} onChange={(e) => setShared(e.target.value)} />
              </Field>
            </div>
          )}

          {tab === "files" &&
            (editing ? (
              <div className="space-y-4">
                <Attachments entityType="schedule_item" entityId={item!.id} jobId={jobId} />
                <RecordComments entityType="schedule_item" entityId={item!.id} jobId={jobId} />
              </div>
            ) : (
              <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
                Save the item first, then attach plans, photos or documents here.
              </p>
            ))}
        </div>

        {error && (
          <div className="mt-3">
            <ErrorNote message={error} />
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2 pt-1" style={{ borderTop: "1px solid var(--border)", paddingTop: "0.75rem" }}>
          {editing && (
            <>
              <button
                type="button"
                className="btn btn-ghost btn-sm mr-auto"
                style={{ color: "var(--danger)" }}
                onClick={() =>
                  confirm({
                    title: `Delete ${item!.title}?`,
                    body: "Items linked to it lose that link and keep their current dates.",
                    confirmLabel: "Delete",
                    tone: "danger",
                    onConfirm: async () => {
                      await scheduleApi.deleteItem(item!.id);
                      onSaved(`${item!.title} deleted`);
                    },
                  })
                }
              >
                Delete
              </button>
              {!frozen && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    confirm({
                      title: `Mark ${item!.title} complete?`,
                      body: "Finished today. Items that depend on it move to follow the actual finish.",
                      confirmLabel: "Complete",
                      onConfirm: async () => {
                        await api.completeTask(item!.id);
                        onSaved(`${item!.title} complete`);
                      },
                    })
                  }
                >
                  Mark complete
                </button>
              )}
            </>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : editing ? "Save" : "Create"}
          </button>
        </div>
      </form>
      {dialog}
    </WideModal>
  );
}
