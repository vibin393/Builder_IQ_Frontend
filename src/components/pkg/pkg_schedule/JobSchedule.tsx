"use client";

/**
 * One job's schedule workspace (SCH-01..08): Schedule | Baseline | Workday Exceptions,
 * Calendar | List | Gantt views, publish online/offline, More Actions, filters and the
 * schedule item form. Used by the company /schedule page and the job Schedule tab.
 */

import { useEffect, useMemo, useState } from "react";

import { useConfirm } from "@/components/feedback";
import { ExportButton } from "@/components/shared/ExportButton";
import { PrintButton } from "@/components/shared/PrintButton";
import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, ErrorNote, Loading, Menu, StatusBadge, DataTable } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { scheduleApi } from "@/lib/pkg/pkg_schedule";
import type { ScheduleItem } from "@/types/pkg/pkg_schedule";

import { BaselinePanel } from "./BaselinePanel";
import { type CalMode, CalendarView } from "./CalendarView";
import { ExceptionsPanel } from "./ExceptionsPanel";
import { LINK_LABELS, makeCal, todayISO, usDate, usTime, variance, workdays } from "./fmt";
import { GanttView, type Zoom } from "./GanttView";
import { ItemEditor } from "./ItemEditor";
import { ConflictsModal, ImportTemplateModal, SettingsModal } from "./ScheduleDialogs";

type Section = "schedule" | "baseline" | "exceptions";
type View = "calendar" | "list" | "gantt";
const VIEW_KEY = "biq.schedule.view";

function readView(): View {
  try {
    const v = window.localStorage.getItem(VIEW_KEY);
    if (v === "calendar" || v === "list" || v === "gantt") return v;
  } catch {
    /* storage unavailable */
  }
  return "gantt";
}

export function JobSchedule({
  jobId,
  onChanged,
}: {
  jobId: string;
  /** Called after any change (e.g. to refresh the job header's forecast completion). */
  onChanged?: () => void;
}) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const info = useAsync(() => scheduleApi.info(jobId), [jobId]);
  const items = useAsync(() => scheduleApi.items(jobId), [jobId]);
  const assignables = useAsync(() => scheduleApi.assignables(), []);
  const phases = useAsync(() => scheduleApi.phases(), []);
  const tags = useAsync(() => scheduleApi.tags(), []);

  const [section, setSection] = useState<Section>("schedule");
  const [view, setViewState] = useState<View>("gantt");
  const [zoom, setZoom] = useState<Zoom>("day");
  const [calMode, setCalMode] = useState<CalMode>("month");
  const [anchor, setAnchor] = useState<string>(todayISO());
  const [anchored, setAnchored] = useState(false);
  const [search, setSearch] = useState("");
  const [phaseFilter, setPhaseFilter] = useState("");
  const [who, setWho] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editor, setEditor] = useState<{ item: ScheduleItem | null; start?: string } | null>(null);
  const [modal, setModal] = useState<"settings" | "conflicts" | "import" | null>(null);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => setViewState(readView()), []);
  const setView = (v: View) => {
    setViewState(v);
    try {
      window.localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* ignore */
    }
  };

  const i = info.data;
  const cal = useMemo(() => makeCal(i), [i]);
  const all = items.data ?? [];

  // Open the calendar on today when the job is running, else on its first item.
  useEffect(() => {
    if (anchored || !i) return;
    const t = todayISO();
    if (i.start_date && (t < i.start_date || (i.end_date && t > i.end_date))) setAnchor(i.start_date);
    setAnchored(true);
  }, [i, anchored]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((it) => {
      if (q && !it.title.toLowerCase().includes(q)) return false;
      if (phaseFilter && it.phase_id !== phaseFilter) return false;
      if (who && !it.assignees.some((a) => `${a.kind}:${a.id}` === who)) return false;
      if (statusFilter === "open" && (it.status === "complete" || it.status === "skipped")) return false;
      if (statusFilter === "complete" && it.status !== "complete") return false;
      if (statusFilter === "overdue" && !it.is_overdue) return false;
      return true;
    });
  }, [all, search, phaseFilter, who, statusFilter]);

  const reload = () => {
    info.reload();
    items.reload();
    onChanged?.();
  };

  const onMove = async (item: ScheduleItem, start: string, duration?: number) => {
    try {
      const r = await scheduleApi.moveItem(item.id, { start_date: start, ...(duration ? { duration_days: duration } : {}) });
      toast.success(
        duration ? `${item.title}: ${workdays(r.item.duration_days)}` : `${item.title} moved to ${usDate(r.item.start_date)}`,
        r.shifted.length ? `${r.shifted.length} linked item${r.shifted.length === 1 ? "" : "s"} followed.` : undefined,
      );
      reload();
    } catch (err) {
      toast.error("Could not move it", err instanceof Error ? err.message : undefined);
    }
  };

  const togglePublish = async () => {
    if (!i) return;
    setPublishing(true);
    try {
      await scheduleApi.publish(jobId, !i.is_published);
      toast.success(i.is_published ? "Schedule is offline" : "Schedule is online", i.is_published ? "Subs and the client can no longer see it." : "Subs and the client now see the items they're allowed to view.");
      info.reload();
    } catch (err) {
      toast.error("Could not change it", err instanceof Error ? err.message : undefined);
    } finally {
      setPublishing(false);
    }
  };

  const actions = [
    { label: "Import From Templates", run: () => setModal("import") },
    { label: "Track Conflicts", run: () => setModal("conflicts") },
    {
      label: "Notify Assigned Users",
      run: async () => {
        try {
          const r = await scheduleApi.notify(jobId);
          toast.success(`Notified ${r.users_notified} user${r.users_notified === 1 ? "" : "s"} and ${r.vendors_notified} sub${r.vendors_notified === 1 ? "" : "s"}`, r.note || undefined);
        } catch (err) {
          toast.error("Could not notify", err instanceof Error ? err.message : undefined);
        }
      },
    },
    { label: "Export to PDF", run: () => window.print() },
    {
      label: "Delete All Items",
      tone: "danger" as const,
      run: () =>
        confirm({
          title: "Delete every schedule item?",
          body: `All ${all.length} items on this job, with their links and baseline, are permanently deleted.`,
          confirmLabel: "Delete all",
          tone: "danger",
          onConfirm: async () => {
            const r = await scheduleApi.deleteAll(jobId);
            toast.success(`${r.deleted} items deleted`);
            reload();
          },
        }),
    },
  ];

  const people = assignables.data ?? [];
  const busyFirst = (info.loading && !i) || (items.loading && !items.data);

  return (
    <div className="print-area space-y-4" data-testid="job-schedule">
      {/* Export to PDF: the global print CSS hides every top-level page block that is not
          itself a .print-area; keep the block that *contains* this schedule visible. */}
      <style>{`@media print { body:has(.print-area) .main-inner > :has(.print-area):has(.print-area) { display: block !important; } }`}</style>
      {/* Section tabs */}
      <div className="no-print flex flex-wrap gap-1.5" role="tablist" aria-label="Schedule sections">
        {(
          [
            ["schedule", "Schedule"],
            ["baseline", "Baseline"],
            ["exceptions", "Workday Exceptions"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={section === k}
            className="btn btn-ghost btn-sm"
            onClick={() => setSection(k)}
            style={section === k ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}
          >
            {l}
          </button>
        ))}
      </div>

      {i && !i.is_published && (
        <div className="no-print rounded-lg px-4 py-2.5 text-sm" style={{ background: "var(--warn-soft, #fef3c7)", color: "var(--fg)", borderLeft: "3px solid var(--warn)" }} data-testid="offline-banner">
          Your schedule is offline and is unavailable to subs and clients. Subs won&apos;t be notified.
        </div>
      )}

      {info.error && <ErrorNote message={info.error} />}
      {items.error && <ErrorNote message={items.error} />}

      {section === "baseline" && <BaselinePanel jobId={jobId} jobName={i?.job_name ?? "job"} onChanged={reload} />}
      {section === "exceptions" && <ExceptionsPanel jobId={jobId} onChanged={reload} />}

      {section === "schedule" && (
        <>
          {/* Toolbar */}
          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-[var(--radius)] p-0.5" style={{ background: "var(--neutral-soft)" }} role="tablist" aria-label="Schedule view">
              {(["calendar", "list", "gantt"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  className="btn btn-sm"
                  onClick={() => setView(v)}
                  style={view === v ? { background: "var(--surface)", boxShadow: "var(--shadow-sm)", fontWeight: 600 } : { background: "transparent", color: "var(--fg-muted)" }}
                >
                  {v === "calendar" ? "Calendar" : v === "list" ? "List" : "Gantt"}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModal("settings")}>
              Schedule Settings
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={!!i?.is_published}
              aria-label="Schedule online"
              disabled={!i || publishing}
              onClick={() => void togglePublish()}
              className="inline-flex items-center gap-2 text-sm"
            >
              <span
                className="relative inline-block h-5 w-9 rounded-full transition-colors"
                style={{ background: i?.is_published ? "var(--brand)" : "var(--border)" }}
              >
                <span
                  className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all"
                  style={{ left: i?.is_published ? "1.1rem" : "0.15rem" }}
                />
              </span>
              <span data-testid="publish-state">{i?.is_published ? "Schedule Online" : "Schedule Offline"}</span>
            </button>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Menu label="More Actions" items={actions} />
              <button type="button" className="btn btn-primary" onClick={() => setEditor({ item: null })}>
                New Schedule Item
              </button>
            </div>
          </div>

          {/* Summary */}
          {i && (
            <div className="metric-strip" data-testid="schedule-summary">
              <div className="metric">
                <span className="metric-label">Complete</span>
                <span className="metric-value" data-testid="job-percent">{i.percent_complete}%</span>
                <span className="mt-1 block h-1.5 w-full overflow-hidden rounded-full" style={{ background: "var(--neutral-soft)" }}>
                  <span className="block h-full" style={{ width: `${i.percent_complete}%`, background: "var(--brand)" }} />
                </span>
              </div>
              <div className="metric">
                <span className="metric-label">Items</span>
                <span className="metric-value">{i.item_count}</span>
              </div>
              <div className="metric">
                <span className="metric-label">Start – end</span>
                <span className="metric-value text-base">
                  {usDate(i.start_date)} – {usDate(i.end_date)}
                </span>
              </div>
              <div className="metric">
                <span className="metric-label">Vs. baseline</span>
                <span className="metric-value text-base" data-testid="baseline-variance">
                  {i.baseline_set_at && i.baseline_end && i.end_date ? variance(cal.diff(i.baseline_end, i.end_date)) : "No baseline"}
                </span>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="no-print flex flex-wrap items-center gap-2">
            <input style={{ width: "auto" }} className="input min-w-[10rem] flex-1 sm:flex-none" placeholder="Search items" aria-label="Search schedule items" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select style={{ width: "auto" }} className="input" aria-label="Filter by phase" value={phaseFilter} onChange={(e) => setPhaseFilter(e.target.value)}>
              <option value="">All phases</option>
              {(phases.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select style={{ width: "auto" }} className="input max-w-[12rem]" aria-label="Filter by assignee" value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">All assignees</option>
              {people.map((p) => (
                <option key={`${p.kind}:${p.id}`} value={`${p.kind}:${p.id}`}>
                  {p.name}
                </option>
              ))}
            </select>
            <select style={{ width: "auto" }} className="input" aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">Any status</option>
              <option value="open">Open</option>
              <option value="overdue">Overdue</option>
              <option value="complete">Complete</option>
            </select>
            {view === "gantt" && (
              <select style={{ width: "auto" }} className="input" aria-label="Gantt zoom" value={zoom} onChange={(e) => setZoom(e.target.value as Zoom)}>
                <option value="day">Days</option>
                <option value="week">Weeks</option>
                <option value="month">Months</option>
              </select>
            )}
            <div className="ml-auto flex gap-2">
              <ExportButton
                filename={`schedule-${(i?.job_name ?? "job").replace(/\W+/g, "-").toLowerCase()}`}
                rows={filtered}
                columns={[
                  { key: "title", label: "Title" },
                  { key: "start_date", label: "Start", value: (r: ScheduleItem) => usDate(r.start_date) },
                  { key: "end_date", label: "End", value: (r: ScheduleItem) => usDate(r.end_date) },
                  { key: "duration_days", label: "Duration (workdays)" },
                  { key: "progress_pct", label: "Progress %" },
                  { key: "status", label: "Status" },
                  { key: "assignees", label: "Assignees", value: (r: ScheduleItem) => r.assignees.map((a) => a.name) },
                  { key: "phase_name", label: "Phase" },
                  { key: "predecessors", label: "Predecessors", value: (r: ScheduleItem) => r.predecessors.map((p) => `${p.predecessor_name} (${p.link_type.toUpperCase()}${p.lag_days ? ` ${p.lag_days > 0 ? "+" : ""}${p.lag_days}` : ""})`) },
                  { key: "baseline_finish", label: "Baseline end", value: (r: ScheduleItem) => usDate(r.baseline_finish) },
                ]}
              />
              <PrintButton label="Export to PDF" />
            </div>
          </div>

          {busyFirst ? (
            <Loading />
          ) : !all.length ? (
            <Card>
              <EmptyState
                title="No schedule items yet"
                hint="Add items one by one, or import a schedule template."
                action={
                  <div className="flex justify-center gap-2">
                    <button type="button" className="btn btn-ghost" onClick={() => setModal("import")}>
                      Import From Templates
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => setEditor({ item: null })}>
                      New Schedule Item
                    </button>
                  </div>
                }
              />
            </Card>
          ) : view === "calendar" ? (
            <CalendarView
              items={filtered}
              cal={cal}
              mode={calMode}
              anchor={anchor}
              onAnchor={setAnchor}
              onMode={setCalMode}
              onEdit={(it) => setEditor({ item: it })}
              onNew={(d) => setEditor({ item: null, start: d })}
            />
          ) : view === "gantt" ? (
            <GanttView items={filtered} cal={cal} zoom={zoom} onEdit={(it) => setEditor({ item: it })} onMove={onMove} />
          ) : (
            <ListView items={filtered} onEdit={(it) => setEditor({ item: it })} />
          )}
        </>
      )}

      {editor && (
        <ItemEditor
          jobId={jobId}
          item={editor.item}
          defaultStart={editor.start}
          allItems={all}
          assignables={people}
          phases={phases.data ?? []}
          tags={tags.data ?? []}
          cal={cal}
          onClose={() => setEditor(null)}
          onSaved={(msg) => {
            setEditor(null);
            toast.success(msg);
            reload();
          }}
          onListsChanged={() => tags.reload()}
        />
      )}
      {modal === "settings" && i && (
        <SettingsModal
          jobId={jobId}
          workDays={i.work_days}
          phases={phases.data ?? []}
          tags={tags.data ?? []}
          onClose={() => setModal(null)}
          onChanged={() => {
            phases.reload();
            tags.reload();
            reload();
          }}
        />
      )}
      {modal === "conflicts" && (
        <ConflictsModal
          jobId={jobId}
          onClose={() => setModal(null)}
          onOpen={(id) => {
            const it = all.find((x) => x.id === id);
            setModal(null);
            if (it) setEditor({ item: it });
          }}
        />
      )}
      {modal === "import" && (
        <ImportTemplateModal
          jobId={jobId}
          hasItems={all.length > 0}
          onClose={() => setModal(null)}
          onDone={() => {
            setModal(null);
            reload();
          }}
        />
      )}
      {dialog}
    </div>
  );
}

function ListView({ items, onEdit }: { items: ScheduleItem[]; onEdit: (it: ScheduleItem) => void }) {
  return (
    <Card padded={false}>
      <DataTable
        columns={[
          { key: "t", label: "Title" },
          { key: "a", label: "Assignees" },
          { key: "s", label: "Start", align: "right" },
          { key: "e", label: "End", align: "right" },
          { key: "d", label: "Duration", align: "right" },
          { key: "p", label: "Progress" },
          { key: "l", label: "Predecessors" },
          { key: "st", label: "Status" },
        ]}
        empty="No items match the filters."
      >
        {items.map((it) => (
          <tr key={it.id} data-testid="schedule-row" style={it.is_overdue ? { boxShadow: "inset 3px 0 0 0 var(--danger)" } : undefined}>
            <td>
              <button type="button" className="text-left font-medium hover:underline" onClick={() => onEdit(it)}>
                <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: it.display_color }} />
                {it.title}
              </button>
              {it.is_milestone && (
                <span className="ml-1.5">
                  <Badge tone="brand">Milestone</Badge>
                </span>
              )}
              {(it.phase_name || it.tags.length > 0) && (
                <div className="mt-0.5 text-xs" style={{ color: "var(--fg-subtle)" }}>
                  {[it.phase_name, ...it.tags.map((t) => `#${t.name}`)].filter(Boolean).join(" · ")}
                </div>
              )}
            </td>
            <td className="text-sm">{it.assignees.length ? it.assignees.map((a) => a.name).join(", ") : <span style={{ color: "var(--fg-subtle)" }}>Unassigned</span>}</td>
            <td className="num text-sm">
              {usDate(it.start_date)}
              {it.is_hourly && it.start_time && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{usTime(it.start_time)} – {usTime(it.end_time)}</div>}
            </td>
            <td className="num text-sm">{usDate(it.end_date)}</td>
            <td className="num text-sm">{workdays(it.duration_days)}</td>
            <td className="min-w-[7rem]">
              <div className="flex items-center gap-2">
                <span className="block h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "var(--neutral-soft)" }}>
                  <span className="block h-full" style={{ width: `${it.progress_pct}%`, background: it.display_color }} />
                </span>
                <span className="tnum text-xs">{it.progress_pct}%</span>
              </div>
            </td>
            <td className="text-xs">
              {it.predecessors.map((p) => (
                <div key={p.id} title={LINK_LABELS[p.link_type]}>
                  {p.predecessor_name} · {p.link_type.toUpperCase()}
                  {p.lag_days ? ` ${p.lag_days > 0 ? "+" : ""}${p.lag_days}d` : ""}
                </div>
              ))}
            </td>
            <td>
              <StatusBadge status={it.status} />
            </td>
          </tr>
        ))}
      </DataTable>
    </Card>
  );
}
