"use client";

/**
 * Read-only published schedule for outside parties (SCH-05 / POR-03):
 *  - homeowner: items marked visible to the client on their home(s)
 *  - trade: items visible to subs on published jobs they are assigned to
 * List (grouped by month) or month calendar. No costs, no internal notes.
 */

import { useState } from "react";

import { Badge, Card, EmptyState, ErrorNote, Loading, StatusBadge } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { scheduleApi } from "@/lib/pkg/pkg_schedule";
import type { PortalScheduleItem } from "@/types/pkg/pkg_schedule";

import { type CalMode, CalendarView } from "./CalendarView";
import { MONTHS_LONG, makeCal, parseISO, todayISO, usDate, usTime, workdays } from "./fmt";
import { WideModal } from "./WideModal";

export function PortalSchedule({ portal }: { portal: "homeowner" | "trade" }) {
  const [days, setDays] = useState(30);
  const [view, setView] = useState<"list" | "calendar">("list");
  const [mode, setMode] = useState<CalMode>("month");
  const [anchor, setAnchor] = useState(todayISO());
  const [open, setOpen] = useState<PortalScheduleItem | null>(null);
  const data = useAsync(() => (portal === "homeowner" ? scheduleApi.homeowner() : scheduleApi.trade(days)), [portal, days]);
  const rows = data.data ?? [];
  const cal = makeCal(null);
  const jobs = new Set(rows.map((r) => r.job_id));

  const groups = new Map<string, PortalScheduleItem[]>();
  for (const r of rows) {
    const k = r.start_date ? r.start_date.slice(0, 7) : "unscheduled";
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-[var(--radius)] p-0.5" style={{ background: "var(--neutral-soft)" }} role="tablist" aria-label="Schedule view">
          {(["list", "calendar"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              className="btn btn-sm"
              onClick={() => setView(v)}
              style={view === v ? { background: "var(--surface)", boxShadow: "var(--shadow-sm)", fontWeight: 600 } : { background: "transparent", color: "var(--fg-muted)" }}
            >
              {v === "list" ? "List" : "Calendar"}
            </button>
          ))}
        </div>
        {portal === "trade" && (
          <select style={{ width: "auto" }} className="input ml-auto" aria-label="Look-ahead window" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Next 7 days</option>
            <option value={14}>Next 14 days</option>
            <option value={30}>Next 30 days</option>
            <option value={90}>Next 90 days</option>
          </select>
        )}
      </div>
      {data.error && <ErrorNote message={data.error} />}
      {data.loading && !data.data ? (
        <Loading />
      ) : !rows.length ? (
        <Card>
          <EmptyState
            title="Nothing on the schedule yet"
            hint={
              portal === "homeowner"
                ? "Your builder will share the schedule here once it's published."
                : "Nothing is scheduled for you in this window, or the builder hasn't published the schedule yet."
            }
          />
        </Card>
      ) : view === "calendar" ? (
        <CalendarView items={rows} cal={cal} mode={mode} anchor={anchor} onAnchor={setAnchor} onMode={setMode} onEdit={setOpen} />
      ) : (
        [...groups.entries()].map(([k, list]) => (
          <Card key={k} title={k === "unscheduled" ? "Not yet scheduled" : `${MONTHS_LONG[parseISO(`${k}-01`).getMonth()]} ${k.slice(0, 4)}`} padded={false}>
            <ul>
              {list.map((r) => (
                <li key={r.id} data-testid="portal-schedule-item" className="flex items-start gap-3 px-4 py-3 sm:px-5" style={{ borderBottom: "1px solid var(--border)" }}>
                  <span className="mt-1 inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: r.display_color }} />
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(r)}>
                    <span className="font-medium">{r.title}</span>
                    {r.is_milestone && (
                      <span className="ml-1.5">
                        <Badge tone="brand">Milestone</Badge>
                      </span>
                    )}
                    {portal === "trade" && r.assigned_to_me && (
                      <span className="ml-1.5">
                        <Badge tone="brand">Assigned to you</Badge>
                      </span>
                    )}
                    <span className="block text-sm" style={{ color: "var(--fg-muted)" }}>
                      {usDate(r.start_date)}
                      {r.end_date && r.end_date !== r.start_date ? ` – ${usDate(r.end_date)}` : ""}
                      {r.is_hourly && r.start_time ? ` · ${usTime(r.start_time)} – ${usTime(r.end_time)}` : ""}
                      {jobs.size > 1 || portal === "trade" ? ` · ${r.job_name}` : ""}
                    </span>
                  </button>
                  <div className="shrink-0 text-right">
                    <StatusBadge status={r.status} />
                    <div className="tnum mt-1 text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {r.progress_pct}% done
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}
      {open && (
        <WideModal title={open.title} onClose={() => setOpen(null)} maxWidth="32rem">
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="font-medium">When</dt>
              <dd>
                {usDate(open.start_date)} – {usDate(open.end_date)} ({workdays(open.duration_days)})
                {open.is_hourly && open.start_time ? `, ${usTime(open.start_time)} – ${usTime(open.end_time)}` : ""}
              </dd>
            </div>
            <div>
              <dt className="font-medium">Job</dt>
              <dd>{open.job_name}</dd>
            </div>
            <div>
              <dt className="font-medium">Progress</dt>
              <dd>{open.progress_pct}%</dd>
            </div>
            {open.shared_notes && (
              <div>
                <dt className="font-medium">Notes</dt>
                <dd className="whitespace-pre-wrap">{open.shared_notes}</dd>
              </div>
            )}
          </dl>
        </WideModal>
      )}
    </div>
  );
}
