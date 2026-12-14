"use client";

/**
 * The job's Summary dashboard (GLB-02) - the first thing a project manager sees on a
 * job, modelled on BuilderTrend's Job Summary: who the job is for, what is past due
 * (for you and for the team), what is due today, what is waiting on you, what the
 * team has been doing, and this week's agenda with non-workdays marked.
 */

import Link from "next/link";
import { useMemo, useState } from "react";

import { Badge, Card, EmptyState, ErrorNote, Loading, StatusBadge, titleCase } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { jobsPkgApi, openJobTab } from "@/lib/pkg/pkg_jobs";
import type { ActivityItem, AgendaDay, DashItem } from "@/types/pkg/pkg_jobs";

import { JOB_TABS } from "./index";
import type { JobTabProps } from "./types";

/** Where a dashboard link goes when its job tab is not registered on this build. */
const PAGE_FOR_TAB: Record<string, string> = {
  tasks: "/tasks",
  schedule: "/schedule",
  purchasing: "/purchase-orders",
  "change-orders": "/change-orders",
  selections: "/design-studio",
  "daily-logs": "/field",
  files: "/documents",
};

const KIND_LABEL: Record<string, string> = {
  daily_log: "Daily logs",
  file: "Files",
  change_order: "Change orders",
  purchase_order: "Purchase orders",
  comment: "Comments",
  task: "Tasks",
  selection: "Selections",
  client_update: "Client updates",
  client_invoice: "Client invoices",
  bill: "Bills",
  schedule_item: "Schedule items",
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function when(iso: string) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function SummaryTab({ job }: JobTabProps) {
  const data = useAsync(() => jobsPkgApi.summary(job.id), [job.id]);
  const [kinds, setKinds] = useState<string[] | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const activity = useAsync(
    () => (kinds === null ? Promise.resolve(null) : jobsPkgApi.activity(job.id, kinds)),
    [job.id, kinds],
  );

  if (data.loading) return <Loading label="Loading the job summary" />;
  if (data.error) return <ErrorNote message={data.error} />;
  const s = data.data;
  if (!s) return null;
  const feed: ActivityItem[] = kinds === null ? s.activity : (activity.data ?? []);

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]" data-testid="job-summary">
      {/* Flex column so the activity card (last) can stretch to the right rail's height. */}
      <div className="flex min-w-0 flex-col gap-5">
        {/* ------------------------------------------------------------ header */}
        <section className="card p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{s.job.display_name}</h2>
            <StatusBadge status={s.job.status} />
          </div>
          {s.job.display_address && (
            <a
              className="text-sm"
              style={{ color: "var(--brand)" }}
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.job.display_address)}`}
              target="_blank"
              rel="noreferrer"
            >
              {s.job.display_address}
            </a>
          )}
          <p className="mt-3 text-sm" data-testid="clocked-in">
            <strong className="tnum">{s.clocked_in.count}</strong> internal user{s.clocked_in.count === 1 ? " is" : "s are"} clocked in
            {s.clocked_in.names.length > 0 && <span style={{ color: "var(--fg-muted)" }}> — {s.clocked_in.names.join(", ")}</span>}
          </p>
          <Link href="/time-clock" className="text-sm" style={{ color: "var(--brand)" }}>
            View time sheets
          </Link>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <People title="Clients" people={s.clients.map((c) => ({ name: c.name, hint: c.email ?? c.phone ?? undefined }))} empty="No client yet" />
            <People title="Project managers" people={s.project_managers.map((p) => ({ name: p.full_name }))} empty="None assigned" />
            <People title="Superintendent" people={s.superintendent ? [{ name: s.superintendent.full_name }] : []} empty="Unassigned" />
          </div>
        </section>

        {/* ------------------------------------------------------ due / actions */}
        <section className="card grid gap-5 p-5 md:grid-cols-3">
          <div className="space-y-5">
            <DashList title="Past due for you" items={s.past_due_for_you} tone="danger" testId="past-due-you" />
            <DashList title="Past due for your team" items={s.past_due_for_team} tone="danger" testId="past-due-team" />
          </div>
          <div className="md:border-l md:pl-5" style={{ borderColor: "var(--border)" }}>
            <DashList title="Due today" items={s.due_today} tone="warn" testId="due-today" emptyText="You have nothing due today." />
          </div>
          <div className="md:border-l md:pl-5" style={{ borderColor: "var(--border)" }}>
            <DashList title="Action items for you" items={s.action_items} tone="neutral" testId="action-items" emptyText="Nothing is waiting on you." />
          </div>
        </section>

        {/* ------------------------------------------------------- activity */}
        <div className="flex flex-1 flex-col *:flex-1">
        <Card
          title="Recent activity from your team"
          action={
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((o) => !o)}
            >
              Filter{kinds ? ` (${kinds.length})` : ""}
            </button>
          }
        >
          {filterOpen && (
            <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Activity filter">
              {s.activity_kinds.map((k) => {
                const on = kinds === null || kinds.includes(k);
                return (
                  <button
                    key={k}
                    type="button"
                    className="chip"
                    aria-pressed={on}
                    style={on ? { background: "var(--brand-soft)", color: "var(--brand-fg)" } : { opacity: 0.6 }}
                    onClick={() => {
                      const base = kinds ?? s.activity_kinds;
                      const next = on ? base.filter((x) => x !== k) : [...base, k];
                      setKinds(next.length === s.activity_kinds.length ? null : next);
                    }}
                  >
                    {KIND_LABEL[k] ?? titleCase(k)}
                  </button>
                );
              })}
              {kinds !== null && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setKinds(null)}>
                  Show everything
                </button>
              )}
            </div>
          )}
          {activity.loading && kinds !== null ? (
            <Loading />
          ) : feed.length === 0 ? (
            <p className="py-6 text-center text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
              No recent activity
            </p>
          ) : (
            <ul className="divide-y" style={{ borderColor: "var(--border)" }} data-testid="activity-feed">
              {feed.map((a) => (
                <li key={`${a.kind}:${a.id}`} className="flex items-start gap-3 py-2.5 text-sm">
                  <Badge tone="neutral">{KIND_LABEL[a.kind] ?? titleCase(a.kind)}</Badge>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      className="truncate text-left font-medium hover:underline"
                      onClick={() => a.tab && go(a.tab)}
                      disabled={!a.tab}
                    >
                      {a.title}
                    </button>
                    <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
                      {a.who ? `${a.who} ${a.verb}` : titleCase(a.verb)}
                      {a.status ? ` · ${titleCase(a.status)}` : ""}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {when(a.at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        </div>
      </div>

      {/* -------------------------------------------------------- right rail */}
      <div className="space-y-5">
        <section className="card p-5 text-center">
          <p className="tnum text-3xl font-semibold" data-testid="shared-count">
            {s.shared_this_month.total}
          </p>
          <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
            Updates shared with clients this month
          </p>
          <p className="mt-2 text-xs" style={{ color: "var(--fg-subtle)" }}>
            {s.shared_this_month.client_updates} client update{s.shared_this_month.client_updates === 1 ? "" : "s"} ·{" "}
            {s.shared_this_month.daily_logs} shared daily log{s.shared_this_month.daily_logs === 1 ? "" : "s"}
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <Link href="/updates" className="btn btn-ghost btn-sm">
              Client updates
            </Link>
            <button className="btn btn-ghost btn-sm" onClick={() => go("daily-logs")}>
              Daily logs
            </button>
          </div>
        </section>
        <Card title="This week's agenda" action={<button className="text-sm" style={{ color: "var(--brand)" }} onClick={() => go("schedule")}>View schedule</button>}>
          <ul className="space-y-1" data-testid="agenda">
            {s.agenda.map((d) => (
              <AgendaRow key={d.date} day={d} />
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

/** Open a job tab when the page has it, else the module's own page. */
function go(tab: string) {
  if (JOB_TABS.some((t) => t.key === tab)) {
    openJobTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (PAGE_FOR_TAB[tab]) {
    window.location.href = PAGE_FOR_TAB[tab];
  }
}

function People({ title, people, empty }: { title: string; people: { name: string; hint?: string }[]; empty: string }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold">{title}</p>
      {people.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>
          {empty}
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {people.map((p) => (
            <span
              key={p.name}
              title={p.hint ? `${p.name} · ${p.hint}` : p.name}
              className="inline-flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2.5 text-sm"
              style={{ background: "var(--neutral-soft)" }}
            >
              <span
                className="grid h-7 w-7 place-items-center rounded-full text-xs font-semibold"
                style={{ background: "var(--brand-soft)", color: "var(--brand-fg)" }}
              >
                {initials(p.name)}
              </span>
              {p.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function DashList({
  title,
  items,
  tone,
  testId,
  emptyText,
}: {
  title: string;
  items: DashItem[];
  tone: "danger" | "warn" | "neutral";
  testId: string;
  emptyText?: string;
}) {
  const pill = useMemo(
    () =>
      tone === "danger"
        ? { background: "var(--danger-soft)", color: "var(--danger)" }
        : tone === "warn"
          ? { background: "var(--warn-soft)", color: "var(--warn)" }
          : { background: "var(--neutral-soft)", color: "var(--fg-muted)" },
    [tone],
  );
  return (
    <div data-testid={testId}>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
        {title}
      </h3>
      {items.length === 0 ? (
        emptyText ? (
          <EmptyState title={emptyText} />
        ) : (
          <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>
            Nothing past due.
          </p>
        )
      ) : (
        <ul className="space-y-1.5">
          {items.map((it) => (
            <li key={it.key} className="flex items-center justify-between gap-3 text-sm">
              {it.href ? (
                <Link href={it.href} style={{ color: "var(--brand)" }}>
                  {it.label}
                </Link>
              ) : (
                <button type="button" style={{ color: "var(--brand)" }} onClick={() => it.tab && go(it.tab)}>
                  {it.label}
                </button>
              )}
              <span className="tnum rounded-full px-2 py-0.5 text-xs font-semibold" style={pill} data-count={it.key}>
                {it.count}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AgendaRow({ day }: { day: AgendaDay }) {
  const d = new Date(`${day.date}T00:00:00`);
  const isToday = new Date().toDateString() === d.toDateString();
  return (
    <li
      className="rounded-[var(--radius)] px-3 py-2.5"
      style={!day.is_workday ? { background: "var(--neutral-soft)" } : undefined}
      data-workday={day.is_workday ? "yes" : "no"}
    >
      <div className="flex items-center gap-3">
        <span
          className="tnum grid h-9 w-9 place-items-center rounded-full text-base font-semibold"
          style={isToday ? { background: "var(--brand)", color: "white" } : {}}
        >
          {d.getDate()}
        </span>
        <div>
          <div className="text-sm font-semibold">{d.toLocaleDateString("en-US", { weekday: "long" })}</div>
          <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
            {d.toLocaleDateString("en-US", { month: "short", year: "numeric" })}
          </div>
        </div>
      </div>
      {!day.is_workday && (
        <p className="mt-1 pl-12 text-xs" style={{ color: "var(--fg-muted)" }}>
          Non-workday{day.note ? ` · ${day.note}` : ""}
        </p>
      )}
      {day.items.length > 0 && (
        <ul className="mt-1.5 space-y-1 pl-12">
          {day.items.slice(0, 6).map((it) => (
            <li key={`${it.kind}:${it.id}`} className="flex items-center gap-1.5 text-xs">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: it.kind === "task" ? "var(--warn)" : (it.color ?? "var(--brand)") }}
              />
              <span className="truncate">
                {it.title}
                {it.kind === "task" ? " (task)" : it.starts ? " · starts" : it.ends ? " · finishes" : ""}
              </span>
            </li>
          ))}
          {day.items.length > 6 && <li className="text-xs" style={{ color: "var(--fg-subtle)" }}>+{day.items.length - 6} more</li>}
        </ul>
      )}
    </li>
  );
}
