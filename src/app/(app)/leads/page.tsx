"use client";

/**
 * The sales pipeline — BuilderTrend's Lead Opportunities, with its views.
 *
 *  - **List view**: every lead with BuilderTrend's columns (age, last contacted, next
 *    activity, proposal status, sold date, related job, files, contact vs opportunity
 *    address, tags…), a column chooser and Export. The queues (open, unassigned,
 *    needs chasing) stay as tabs because they are why a manager opens the page.
 *  - **Activity view / Activity calendar**: every scheduled and logged lead activity
 *    as a list, or on a week/day time grid.
 *  - **Activity templates**: reusable activity sequences.
 *
 * Row actions, bulk assign and the duplicate-warning capture form are unchanged.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { ActivityCalendar, calendarRange, iso } from "@/components/pkg/pkg_sales/ActivityCalendar";
import { ActivityModal, ActivityTable } from "@/components/pkg/pkg_sales/Activities";
import { LeadImportModal } from "@/components/pkg/pkg_sales/LeadImport";
import { ActivityTemplatesPanel, ColumnChooser, savedColumns } from "@/components/pkg/pkg_sales/SalesAdmin";
import { downloadCsv, type ExportColumn } from "@/components/shared/ExportButton";
import {
  Badge,
  Card,
  DataTable,
  ErrorNote,
  Field,
  Loading,
  Menu,
  Modal,
  PageHeader,
  Popover,
  StatTile,
  StatusBadge,
  day,
  money,
  titleCase,
} from "@/components/ui";
import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { activityTypesApi, leadActivitiesApi, salesLeadsApi, salesSettingsApi, STATUS_LABEL, US_STATES } from "@/lib/pkg/pkg_sales";
import type {
  ActivityType,
  DuplicateMatch,
  LeadRating,
  LeadSource,
  Realtor,
  User,
} from "@/types/api";
import type { ActivityRow, LeadGridRow } from "@/types/pkg/pkg_sales";

/** What the row actions and dialogs need to know about a lead. */
type LeadLike = {
  id: string;
  full_name: string;
  status: string;
  is_open: boolean;
  rating: string | null;
  is_archived: boolean;
};

const SOURCES: LeadSource[] = [
  "website",
  "walk_in",
  "referral",
  "realtor",
  "portal",
  "campaign",
  "signage",
  "social",
  "event",
  "other",
];

const RATINGS: LeadRating[] = ["hot", "warm", "cold"];

const STATUSES = ["new", "contacted", "qualified", "appointment", "on_hold", "converted", "lost", "no_opportunity"];

const VIEWS = [
  { key: "all", label: "All leads" },
  { key: "open", label: "Open" },
  { key: "unassigned", label: "Unassigned" },
  { key: "overdue", label: "Needs chasing" },
] as const;

type View = (typeof VIEWS)[number]["key"];
type Mode = "list" | "activities" | "calendar" | "templates";
const MODES: readonly Mode[] = ["list", "activities", "calendar", "templates"] as const;
const MODE_LABEL: Record<Mode, string> = { list: "List view", activities: "Activity view", calendar: "Activity calendar", templates: "Activity templates" };

const PAGE_SIZE = 25;

/** Hot / warm / cold in the colours a salesperson already reads them in. */
function ratingColour(rating: string) {
  return rating === "hot"
    ? "var(--danger)"
    : rating === "warm"
      ? "var(--warn)"
      : "var(--fg-subtle)";
}

/* ------------------------------------------------------------- columns */

type ColKey =
  | "title" | "client" | "created" | "status" | "age" | "confidence" | "revenue" | "last_contacted"
  | "salespeople" | "source" | "proposal_status" | "proposal_viewed" | "project_type" | "cell" | "phone"
  | "email" | "street" | "city" | "state" | "zip" | "opp_street" | "opp_city" | "opp_state" | "opp_zip"
  | "next_activity" | "follow_up" | "notes" | "projected" | "related_job" | "sold" | "tags" | "files" | "external_ref";

const COLS: { key: ColKey; label: string; right?: boolean; value: (l: LeadGridRow) => unknown }[] = [
  { key: "title", label: "Title", value: (l) => l.title },
  { key: "client", label: "Client contact", value: (l) => l.full_name },
  { key: "created", label: "Created date", value: (l) => l.created_at },
  { key: "status", label: "Lead status", value: (l) => l.status_label },
  { key: "age", label: "Age", right: true, value: (l) => l.age_days },
  { key: "confidence", label: "Confidence", right: true, value: (l) => (l.confidence != null ? `${l.confidence}%` : "") },
  { key: "revenue", label: "Estimated revenue", right: true, value: (l) => [l.price_min, l.price_max].filter(Boolean).join(" - ") },
  { key: "last_contacted", label: "Last contacted", value: (l) => l.last_contacted_on },
  { key: "salespeople", label: "Salesperson", value: (l) => l.salesperson_names.join("; ") },
  { key: "source", label: "Source", value: (l) => titleCase(l.source) },
  { key: "proposal_status", label: "Proposal status", value: (l) => l.proposal_status ?? "" },
  { key: "proposal_viewed", label: "Proposal last viewed", value: (l) => l.proposal_last_viewed ?? "" },
  { key: "project_type", label: "Project type", value: (l) => l.project_type ?? "" },
  { key: "cell", label: "Cell phone", value: (l) => l.mobile ?? "" },
  { key: "phone", label: "Phone", value: (l) => l.phone ?? "" },
  { key: "email", label: "Email address", value: (l) => l.email ?? "" },
  { key: "street", label: "Street (contact)", value: (l) => l.street ?? "" },
  { key: "city", label: "City (contact)", value: (l) => l.city ?? "" },
  { key: "state", label: "State (contact)", value: (l) => l.state ?? "" },
  { key: "zip", label: "Zip code (contact)", value: (l) => l.zip ?? "" },
  { key: "opp_street", label: "Street (opportunity)", value: (l) => l.opp_street ?? "" },
  { key: "opp_city", label: "City (opportunity)", value: (l) => l.opp_city ?? "" },
  { key: "opp_state", label: "State (opportunity)", value: (l) => l.opp_state ?? "" },
  { key: "opp_zip", label: "Zip code (opportunity)", value: (l) => l.opp_zip ?? "" },
  { key: "next_activity", label: "Next activity", value: (l) => (l.next_activity_on ? `${l.next_activity_on} ${l.next_activity_title ?? ""}` : "") },
  { key: "follow_up", label: "Follow up", value: (l) => l.next_follow_up ?? "" },
  { key: "notes", label: "Notes", value: (l) => l.notes ?? "" },
  { key: "projected", label: "Projected sales date", value: (l) => l.projected_sales_date ?? "" },
  { key: "related_job", label: "Related job", value: (l) => l.job_name ?? "" },
  { key: "sold", label: "Sold date", value: (l) => l.sold_on ?? "" },
  { key: "tags", label: "Tags", value: (l) => l.tags },
  { key: "files", label: "Files", right: true, value: (l) => l.files_count },
  { key: "external_ref", label: "External reference", value: (l) => l.external_ref ?? "" },
];
const DEFAULT_COLS: ColKey[] = ["title", "client", "status", "age", "salespeople", "source", "proposal_status", "next_activity", "follow_up", "tags"];
const COLS_KEY = "builderiq.leads.columns.v1";

function viewed(v: string | null) {
  return v ? new Date(v).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";
}

export default function LeadsPage() {
  const [mode, setMode] = useState<Mode>("list");
  const [view, setView] = useState<View>("all");
  const [filters, setFilters] = useState<{ status: string; source: string; rating: string; salesperson_id: string; tag: string }>({
    status: "",
    source: "",
    rating: "",
    salesperson_id: "",
    tag: "",
  });
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  /** Archived leads are hidden by default. Without a way back to them, "Archive"
      is a one-way door and the Restore action has nothing to act on. */
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [cols, setCols] = useState<ColKey[]>(DEFAULT_COLS);
  /** Rows with an action in flight, so a double click cannot fire it twice. */
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setCols(savedColumns(COLS_KEY, DEFAULT_COLS, COLS.map((c) => c.key)));
    // Deep link: /leads?view=calendar opens that view (read after mount, no Suspense needed).
    const m = new URLSearchParams(window.location.search).get("view");
    if (m && (MODES as readonly string[]).includes(m)) setMode(m as Mode);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const toast = useToast();
  const { confirm, dialog: confirmDialog } = useConfirm();

  // Which modal is open, and for which lead. One piece of state rather than six
  // booleans, so two dialogs can never be open at once.
  const [dialog, setDialog] = useState<
    | { kind: "capture" }
    | { kind: "import" }
    | { kind: "log"; lead: LeadLike }
    | { kind: "lost"; lead: LeadLike }
    | { kind: "noOpp"; lead: LeadLike }
    | { kind: "followUp"; lead: LeadLike }
    | { kind: "assign"; leads: LeadLike[] }
    | { kind: "realtors" }
    | null
  >(null);

  const grid = useAsync(
    () =>
      salesLeadsApi.grid({
        search: q || undefined,
        status: filters.status || undefined,
        source: filters.source || undefined,
        tag: filters.tag || undefined,
        salesperson_id: filters.salesperson_id || undefined,
        include_archived: showArchived || undefined,
      }),
    [q, filters.status, filters.source, filters.tag, filters.salesperson_id, showArchived],
  );
  const summary = useAsync(() => api.leadSummary(), []);
  const communities = useAsync(() => api.listCommunities(), []);
  const realtors = useAsync(() => api.listRealtors(), []);
  const tags = useAsync(() => salesLeadsApi.tags(), []);
  // listUsers is paged; the picker wants the rows.
  const staff = useAsync(() => api.listUsers().then((p) => p.items), []);

  const filtered = useMemo(() => {
    let rows = grid.data ?? [];
    if (view === "open") rows = rows.filter((r) => r.is_open);
    if (view === "unassigned") rows = rows.filter((r) => r.is_open && !r.assigned_to_id);
    if (view === "overdue") rows = rows.filter((r) => r.follow_up_overdue).sort((a, b) => (a.next_follow_up ?? "").localeCompare(b.next_follow_up ?? ""));
    if (filters.rating) rows = rows.filter((r) => r.rating === filters.rating);
    return rows;
  }, [grid.data, view, filters.rating]);
  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const refresh = useCallback(() => {
    grid.reload();
    summary.reload();
    tags.reload();
    setSelected(new Set());
  }, [grid, summary, tags]);

  // A filter change must reset to page 1, or a narrowed result set leaves you
  // looking at an empty page 4 and wondering where the leads went.
  const narrow = (patch: Partial<typeof filters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };

  const changeView = (v: View) => {
    setView(v);
    setPage(1);
    setSelected(new Set());
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const allOnPageSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  /** Which filters are on, in the words they were chosen by. */
  const activeFilters = useMemo(() => {
    const owner = (staff.data ?? []).find((u) => u.id === filters.salesperson_id);
    return [
      filters.status && { key: "status" as const, label: STATUS_LABEL[filters.status] ? `${STATUS_LABEL[filters.status]} (${titleCase(filters.status)})` : titleCase(filters.status) },
      filters.source && { key: "source" as const, label: titleCase(filters.source) },
      filters.rating && { key: "rating" as const, label: `${titleCase(filters.rating)} leads` },
      filters.tag && { key: "tag" as const, label: `Tag: ${filters.tag}` },
      filters.salesperson_id && {
        key: "salesperson_id" as const,
        label: owner ? owner.full_name : "One salesperson",
      },
    ].filter(Boolean) as { key: keyof typeof filters; label: string }[];
  }, [filters, staff.data]);

  const selectedLeads = (grid.data ?? []).filter((r) => selected.has(r.id));

  /**
   * Every row action runs through here, so all of them behave the same way:
   * says what happened, shows a refusal as a message, and marks the lead busy so a
   * double click cannot fire the same transition twice.
   */
  const act = async (id: string, done: string, fn: () => Promise<unknown>) => {
    if (busyIds.has(id)) return;
    setBusyIds((b) => new Set(b).add(id));
    try {
      await fn();
      toast.success(done);
      refresh();
    } catch (err) {
      toast.error(
        "That did not go through",
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setBusyIds((b) => {
        const next = new Set(b);
        next.delete(id);
        return next;
      });
    }
  };

  const visible = COLS.filter((c) => cols.includes(c.key));
  const exportCols: ExportColumn<LeadGridRow>[] = visible.map((c) => ({ key: c.key, label: c.label, value: c.value }));

  const cell = (l: LeadGridRow, key: ColKey) => {
    switch (key) {
      case "title":
        return (
          <div>
            <div className="flex items-center gap-1.5">
              {l.rating && (
                <span
                  aria-label={`${l.rating} lead`}
                  title={`${titleCase(l.rating)} lead`}
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ background: ratingColour(l.rating) }}
                />
              )}
              <Link href={`/leads/${l.id}`} className="font-medium" style={{ color: "var(--brand)" }}>
                {l.title}
              </Link>
            </div>
            {(l.is_prequalified || l.has_home_to_sell || l.is_archived) && (
              <div className="mt-1 flex flex-wrap items-center gap-1">
                {l.is_prequalified && <Badge tone="ok">Prequalified</Badge>}
                {l.has_home_to_sell && <Badge tone="warn">Home to sell</Badge>}
                {l.is_archived && <Badge tone="neutral">Archived</Badge>}
              </div>
            )}
          </div>
        );
      case "client":
        return (
          <div className="text-sm">
            <div>{l.full_name}</div>
            {l.email ? (
              <a href={`mailto:${l.email}`} className="text-xs" style={{ color: "var(--fg-muted)" }}>
                {l.email}
              </a>
            ) : null}
            {(l.phone || l.mobile) && (
              <div className="text-xs">
                <a href={`tel:${l.mobile ?? l.phone}`} style={{ color: "var(--fg-subtle)" }}>
                  {l.mobile ?? l.phone}
                </a>
              </div>
            )}
          </div>
        );
      case "status":
        return (
          <div>
            <StatusBadge status={l.status} />
            <div className="mt-0.5 text-xs" style={{ color: "var(--fg-subtle)" }}>
              {l.status_label}
            </div>
          </div>
        );
      case "age":
        return <span className="tnum">{l.age_days} day{l.age_days === 1 ? "" : "s"}</span>;
      case "revenue":
        return l.price_min || l.price_max ? <span className="tnum">{l.price_min ? money(l.price_min) : "up to"} {l.price_max ? `– ${money(l.price_max)}` : "+"}</span> : "—";
      case "salespeople":
        return l.salesperson_names.length ? (
          l.salesperson_names.join(", ")
        ) : l.is_open ? (
          <button
            className="btn btn-ghost btn-sm"
            disabled={busyIds.has(l.id)}
            onClick={() => act(l.id, `${l.full_name} is yours`, () => api.claimLead(l.id))}
          >
            Claim
          </button>
        ) : (
          "—"
        );
      case "source":
        return <Badge tone="neutral">{titleCase(l.source)}</Badge>;
      case "proposal_status":
        return l.proposal_status ? <StatusBadge status={l.proposal_status} /> : "—";
      case "proposal_viewed":
        return viewed(l.proposal_last_viewed);
      case "next_activity":
        return l.next_activity_on ? (
          <div className="text-sm">
            <span className="tnum">{day(l.next_activity_on)}</span>
            <div className="max-w-[12rem] truncate text-xs" style={{ color: "var(--fg-subtle)" }}>
              {l.next_activity_title}
            </div>
          </div>
        ) : (
          "—"
        );
      case "follow_up":
        return l.next_follow_up ? (
          <span className="tnum" style={l.follow_up_overdue ? { color: "var(--danger)", fontWeight: 600 } : undefined}>
            {day(l.next_follow_up)}
          </span>
        ) : l.is_open ? (
          // Not a dash: a lead with no next step is the thing this column exists
          // to expose, and one click fixes it.
          <button className="btn btn-ghost btn-sm" onClick={() => setDialog({ kind: "followUp", lead: l })}>
            Set
          </button>
        ) : (
          "—"
        );
      case "related_job":
        return l.job_id ? (
          <Link href={`/jobs/${l.job_id}`} style={{ color: "var(--brand)" }}>
            {l.job_name}
          </Link>
        ) : (
          "—"
        );
      case "tags":
        return l.tags.length ? (
          <div className="flex flex-wrap gap-1">
            {l.tags.map((t) => (
              <button key={t} className="chip" onClick={() => narrow({ tag: t })} title="Filter by this tag">
                {t}
              </button>
            ))}
          </div>
        ) : (
          "—"
        );
      case "created":
      case "last_contacted":
      case "projected":
      case "sold": {
        const v = key === "created" ? l.created_at : key === "last_contacted" ? l.last_contacted_on : key === "projected" ? l.projected_sales_date : l.sold_on;
        return v ? <span className="tnum">{day(v)}</span> : "—";
      }
      default: {
        const v = COLS.find((c) => c.key === key)!.value(l);
        return v === "" || v === null || v === undefined ? "—" : String(v);
      }
    }
  };

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle="Lead opportunities before they become jobs. The source is kept through to the sale, so marketing spend can be traced to a signed job rather than only to an enquiry."
        action={
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-ghost" onClick={() => setDialog({ kind: "realtors" })}>
              Agents
            </button>
            <Link href="/leads/sources" className="btn btn-ghost">
              Lead sources
            </Link>
            <Link href="/leads/contacts" className="btn btn-ghost">
              Contacts
            </Link>
            <Link href="/leads/forms" className="btn btn-ghost">
              Add contact form to website
            </Link>
            <Link href="/reports/leads" className="btn btn-ghost">
              Reports
            </Link>
            <button className="btn btn-ghost" onClick={() => setDialog({ kind: "import" })}>
              Import leads
            </button>
            <button className="btn btn-primary" onClick={() => setDialog({ kind: "capture" })}>
              Lead opportunity
            </button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Lead views">
          {MODES.map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              className="btn btn-ghost btn-sm"
              onClick={() => setMode(m)}
              style={mode === m ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
        <span className="ml-auto flex gap-2 text-sm">
          <Link href="/sales" className="btn btn-ghost btn-sm">
            Lead proposals
          </Link>
          <Link href="/map?layer=lead" className="btn btn-ghost btn-sm">
            Map
          </Link>
        </span>
      </div>

      {mode === "activities" && <ActivitiesView staff={staff.data ?? []} leads={grid.data ?? []} />}
      {mode === "calendar" && <CalendarView staff={staff.data ?? []} leads={grid.data ?? []} />}
      {mode === "templates" && (
        <ActivityTemplatesPanel leads={(grid.data ?? []).filter((l) => l.is_open).map((l) => ({ id: l.id, name: l.title }))} staff={staff.data ?? []} />
      )}

      {mode === "list" && (
        <>
          {summary.data && (
            <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatTile label="Open" value={summary.data.open} hint="Still being worked" />
              <StatTile
                label="Unassigned"
                value={summary.data.unassigned}
                hint="Nobody owns these"
                tone={summary.data.unassigned > 0 ? "warn" : "default"}
              />
              <StatTile
                label="Needs chasing"
                value={summary.data.overdue}
                hint="Follow-up date has passed"
                tone={summary.data.overdue > 0 ? "danger" : "ok"}
              />
              <StatTile label="Due today" value={summary.data.due_today} hint="On today's call list" />
            </div>
          )}

          {/* Queues first: they are why somebody opened this page. */}
          <div className="mb-4 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Lead queues">
            {VIEWS.map((v) => {
              const count =
                v.key === "unassigned"
                  ? summary.data?.unassigned
                  : v.key === "overdue"
                    ? summary.data?.overdue
                    : v.key === "open"
                      ? summary.data?.open
                      : undefined;
              return (
                <button
                  key={v.key}
                  role="tab"
                  aria-selected={view === v.key}
                  className="btn btn-ghost btn-sm"
                  onClick={() => changeView(v.key)}
                  style={
                    view === v.key
                      ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 }
                      : {}
                  }
                >
                  {v.label}
                  {count ? (
                    <span
                      className="tnum ml-1.5 rounded-full px-1.5 py-0.5 text-[0.65rem] font-semibold"
                      style={{
                        background: v.key === "overdue" ? "var(--danger-soft)" : "var(--neutral-soft)",
                        color: v.key === "overdue" ? "var(--danger)" : "var(--fg-muted)",
                      }}
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[14rem] flex-1 sm:max-w-sm">
              <input
                className="input"
                placeholder="Search title, name, email, phone, city…"
                aria-label="Search leads"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <Popover label="Filters" badge={activeFilters.length} width={300}>
              <div className="space-y-3">
                <Field label="Status">
                  <select className="input" value={filters.status} onChange={(e) => narrow({ status: e.target.value })} aria-label="Status filter">
                    <option value="">Any status</option>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABEL[s]} — {titleCase(s)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Source">
                  <select className="input" value={filters.source} onChange={(e) => narrow({ source: e.target.value })}>
                    <option value="">Any source</option>
                    {SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {titleCase(s)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Tag">
                  <select className="input" value={filters.tag} onChange={(e) => narrow({ tag: e.target.value })} aria-label="Tag filter">
                    <option value="">Any tag</option>
                    {(tags.data ?? []).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Rating">
                  <select className="input" value={filters.rating} onChange={(e) => narrow({ rating: e.target.value })}>
                    <option value="">Any rating</option>
                    {RATINGS.map((r) => (
                      <option key={r} value={r}>
                        {titleCase(r)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Salesperson">
                  <select className="input" value={filters.salesperson_id} onChange={(e) => narrow({ salesperson_id: e.target.value })}>
                    <option value="">Anyone</option>
                    {(staff.data ?? []).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name}
                      </option>
                    ))}
                  </select>
                </Field>
                <label className="flex items-center gap-2 border-t pt-3 text-sm" style={{ borderColor: "var(--border)" }}>
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(e) => {
                      setShowArchived(e.target.checked);
                      setPage(1);
                    }}
                  />{" "}
                  Include archived leads
                </label>
              </div>
            </Popover>

            <ColumnChooser all={COLS.map((c) => ({ key: c.key, label: c.label }))} visible={cols} onChange={setCols} storageKey={COLS_KEY} />
            <button className="btn btn-ghost" disabled={!filtered.length} onClick={() => downloadCsv("leads", filtered, exportCols)}>
              Export
            </button>

            {activeFilters.map((f) => (
              <button
                key={f.key}
                className="chip"
                onClick={() => narrow({ [f.key]: "" } as Partial<typeof filters>)}
                title="Remove this filter"
              >
                {f.label}
                <span aria-hidden className="ml-1 opacity-60">
                  ×
                </span>
              </button>
            ))}

            {(search || activeFilters.length > 0) && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSearch("");
                  setFilters({ status: "", source: "", rating: "", salesperson_id: "", tag: "" });
                  setPage(1);
                }}
              >
                Clear all
              </button>
            )}

            <span className="tnum ml-auto text-sm" style={{ color: "var(--fg-muted)" }}>
              {total === 0 ? "No leads" : `${total} lead${total === 1 ? "" : "s"}`}
            </span>
          </div>

          {/* The bulk bar only exists when something is selected. */}
          {selected.size > 0 && (
            <div
              className="mb-3 flex flex-wrap items-center gap-2 rounded-[var(--radius)] px-3 py-2"
              style={{ background: "var(--brand-soft)", color: "var(--brand-fg)" }}
            >
              <span className="text-sm font-semibold">{selected.size} selected</span>
              <button className="btn btn-sm btn-ghost" onClick={() => setDialog({ kind: "assign", leads: selectedLeads })}>
                Assign to…
              </button>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() =>
                  confirm({
                    title: `Return ${selected.size} lead${selected.size === 1 ? "" : "s"} to the pool?`,
                    body: "They will have no owner and will appear in the Unassigned queue for somebody to pick up.",
                    confirmLabel: "Unassign",
                    onConfirm: async () => {
                      try {
                        const r = await api.bulkAssignLeads([...selected], null);
                        toast.success(
                          `${r.assigned} lead${r.assigned === 1 ? "" : "s"} returned to the pool`,
                          r.skipped.length ? `${r.skipped.length} skipped: ${r.skipped.join(", ")}` : undefined,
                        );
                        refresh();
                      } catch (err) {
                        toast.error("Could not unassign those", err instanceof Error ? err.message : undefined);
                      }
                    },
                  })
                }
              >
                Unassign
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => downloadCsv("leads-selected", selectedLeads, exportCols)}>
                Export selected
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => setSelected(new Set())}>
                Clear selection
              </button>
            </div>
          )}

          {grid.error && <ErrorNote message={grid.error} />}

          <Card padded={false}>
            {grid.loading && !grid.data ? (
              <Loading />
            ) : (
              <DataTable
                columns={[
                  {
                    key: "pick",
                    label: (
                      <input
                        type="checkbox"
                        aria-label="Select every lead on this page"
                        checked={allOnPageSelected}
                        onChange={() =>
                          setSelected((s) => {
                            const next = new Set(s);
                            if (allOnPageSelected) rows.forEach((r) => next.delete(r.id));
                            else rows.forEach((r) => next.add(r.id));
                            return next;
                          })
                        }
                      />
                    ),
                  },
                  ...visible.map((c) => ({ key: c.key, label: c.label, align: c.right ? ("right" as const) : undefined })),
                  { key: "actions", label: "", align: "right" },
                ]}
                empty={
                  view === "overdue"
                    ? "Nothing overdue. Every open lead has been chased on time."
                    : view === "unassigned"
                      ? "Every open lead has an owner."
                      : "No leads match this filter."
                }
              >
                {rows.map((l) => (
                  <tr
                    key={l.id}
                    style={{
                      ...(l.follow_up_overdue ? { boxShadow: "inset 3px 0 0 0 var(--danger)" } : {}),
                      ...(l.is_archived ? { opacity: 0.55 } : {}),
                    }}
                  >
                    <td style={{ width: 34 }}>
                      <input type="checkbox" aria-label={`Select ${l.full_name}`} checked={selected.has(l.id)} onChange={() => toggle(l.id)} />
                    </td>
                    {visible.map((c) => (
                      <td key={c.key} className={c.right ? "num text-sm" : "text-sm"} style={c.key === "title" ? { minWidth: "14rem" } : undefined}>
                        {cell(l, c.key)}
                      </td>
                    ))}
                    <td className="num w-px whitespace-nowrap">
                      <RowActions
                        lead={l}
                        busy={busyIds.has(l.id)}
                        onDialog={(d) =>
                          setDialog(
                            d.kind === "assign"
                              ? { kind: "assign", leads: [d.lead] }
                              : (d as { kind: "log" | "lost" | "followUp" | "noOpp"; lead: LeadLike }),
                          )
                        }
                        onAct={act}
                        onConfirm={confirm}
                      />
                    </td>
                  </tr>
                ))}
              </DataTable>
            )}
          </Card>

          <div className="mt-3 flex items-center justify-end text-sm" style={{ color: "var(--fg-muted)" }}>
            {pages > 1 && (
              <div className="flex items-center gap-2">
                <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </button>
                <span className="tnum">
                  Page {page} of {pages}
                </span>
                <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {dialog?.kind === "capture" && (
        <CaptureLead
          communities={communities.data ?? []}
          realtors={realtors.data ?? []}
          staff={staff.data ?? []}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            refresh();
          }}
        />
      )}
      {dialog?.kind === "import" && (
        <LeadImportModal
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            refresh();
          }}
        />
      )}
      {dialog?.kind === "log" && (
        <LogTouch lead={dialog.lead} onClose={() => setDialog(null)} onDone={() => { setDialog(null); refresh(); }} />
      )}
      {dialog?.kind === "lost" && (
        <MarkLost lead={dialog.lead} onClose={() => setDialog(null)} onDone={() => { setDialog(null); refresh(); }} />
      )}
      {dialog?.kind === "noOpp" && (
        <NoOpportunity lead={dialog.lead} onClose={() => setDialog(null)} onDone={() => { setDialog(null); refresh(); }} />
      )}
      {dialog?.kind === "followUp" && (
        <SetFollowUp lead={dialog.lead} onClose={() => setDialog(null)} onDone={() => { setDialog(null); refresh(); }} />
      )}
      {dialog?.kind === "assign" && (
        <AssignMany
          leads={dialog.leads}
          staff={staff.data ?? []}
          onClose={() => setDialog(null)}
          onDone={() => { setDialog(null); refresh(); }}
        />
      )}
      {dialog?.kind === "realtors" && (
        <Agents onClose={() => setDialog(null)} onChanged={() => realtors.reload()} />
      )}

      {confirmDialog}
    </>
  );
}

/* ------------------------------------------------------ activity views */

function ActivitiesView({ staff, leads }: { staff: User[]; leads: LeadGridRow[] }) {
  const [state, setState] = useState<"" | "scheduled" | "completed">("scheduled");
  const [who, setWho] = useState("");
  const [typeId, setTypeId] = useState("");
  const [range, setRange] = useState({ start: "", end: "" });
  const types = useAsync(() => activityTypesApi.list(), []);
  const list = useAsync(
    () =>
      leadActivitiesApi.list({
        completed: state === "" ? undefined : state === "completed",
        assigned_to_id: who || undefined,
        activity_type_id: typeId || undefined,
        start: range.start || undefined,
        end: range.end || undefined,
      }),
    [state, who, typeId, range.start, range.end],
  );
  const [edit, setEdit] = useState<ActivityRow | "new" | "log" | null>(null);
  const rows = useMemo(
    () => (state === "scheduled" ? [...(list.data ?? [])].sort((a, b) => (a.occurred_on ?? "").localeCompare(b.occurred_on ?? "") || (a.start_time ?? "").localeCompare(b.start_time ?? "")) : list.data ?? []),
    [list.data, state],
  );
  const exportCols: ExportColumn<ActivityRow>[] = [
    { key: "occurred_on", label: "Date" },
    { key: "start_time", label: "Start" },
    { key: "end_time", label: "End" },
    { key: "type_name", label: "Type" },
    { key: "lead_name", label: "Lead" },
    { key: "summary", label: "Activity" },
    { key: "assigned_to_name", label: "Assigned to" },
    { key: "location", label: "Location" },
    { key: "status", label: "Status", value: (a) => (a.is_completed ? "Completed" : a.is_overdue ? "Overdue" : "Scheduled") },
  ];
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
        <button className="btn btn-ghost" disabled={!rows.length} onClick={() => downloadCsv("lead-activities", rows, exportCols)}>
          Export
        </button>
        <button className="btn btn-ghost" onClick={() => setEdit("log")}>
          Log completed activity
        </button>
        <button className="btn btn-primary" onClick={() => setEdit("new")}>
          Lead activity
        </button>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select className="input input-inline" value={state} onChange={(e) => setState(e.target.value as typeof state)} aria-label="Activity state">
          <option value="scheduled">Scheduled</option>
          <option value="completed">Completed</option>
          <option value="">All</option>
        </select>
        <select className="input input-inline" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Assigned to filter">
          <option value="">Anyone</option>
          {staff.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name}
            </option>
          ))}
        </select>
        <select className="input input-inline" value={typeId} onChange={(e) => setTypeId(e.target.value)} aria-label="Type filter">
          <option value="">Any type</option>
          {(types.data ?? []).map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <input type="date" className="input input-inline" value={range.start} onChange={(e) => setRange({ ...range, start: e.target.value })} aria-label="From date" />
        <input type="date" className="input input-inline" value={range.end} onChange={(e) => setRange({ ...range, end: e.target.value })} aria-label="To date" />
      </div>
      {list.error && <ErrorNote message={list.error} />}
      <Card padded={false}>{list.loading && !list.data ? <Loading /> : <ActivityTable rows={rows} onEdit={(a) => setEdit(a)} onChanged={() => list.reload()} />}</Card>
      {edit && (
        <ActivityModal
          leads={leads.filter((l) => l.is_open || edit !== "new").map((l) => ({ id: l.id, name: l.title }))}
          types={types.data ?? []}
          staff={staff}
          initial={typeof edit === "object" ? edit : null}
          completed={edit === "log"}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            list.reload();
          }}
        />
      )}
    </>
  );
}

function CalendarView({ staff, leads }: { staff: User[]; leads: LeadGridRow[] }) {
  const settings = useAsync(() => salesSettingsApi.get(), []);
  const [view, setView] = useState<"week" | "day" | null>(null);
  const [anchor, setAnchor] = useState(() => new Date());
  const [who, setWho] = useState("");
  const effective = view ?? settings.data?.activity_calendar_view ?? "week";
  const { days } = calendarRange(effective, anchor);
  const start = iso(days[0]);
  const end = iso(days[days.length - 1]);
  const types = useAsync(() => activityTypesApi.list(), []);
  const list = useAsync(() => leadActivitiesApi.list({ start, end, assigned_to_id: who || undefined }), [start, end, who]);
  const [edit, setEdit] = useState<{ row?: ActivityRow; date?: string; time?: string } | null>(null);
  const step = (n: number) => setAnchor((a) => new Date(a.getFullYear(), a.getMonth(), a.getDate() + n * (effective === "week" ? 7 : 1)));
  const label =
    effective === "week"
      ? `${days[0].toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${days[6].toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
      : days[0].toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className="btn btn-ghost btn-sm" onClick={() => step(-1)} aria-label="Previous">
          ‹
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => setAnchor(new Date())}>
          Today
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => step(1)} aria-label="Next">
          ›
        </button>
        <span className="text-sm font-semibold" data-testid="calendar-range">
          {label}
        </span>
        <span className="ml-auto flex flex-wrap gap-2">
          <select className="input input-inline" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Calendar assigned to filter">
            <option value="">Everyone</option>
            {staff.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name}
              </option>
            ))}
          </select>
          {(["week", "day"] as const).map((v) => (
            <button
              key={v}
              className="btn btn-sm btn-ghost"
              aria-pressed={effective === v}
              style={effective === v ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : undefined}
              onClick={() => setView(v)}
            >
              {titleCase(v)}
            </button>
          ))}
          <button className="btn btn-primary btn-sm" onClick={() => setEdit({ date: iso(anchor) })}>
            Lead activity
          </button>
        </span>
      </div>
      {list.error && <ErrorNote message={list.error} />}
      <Card padded={false}>
        <ActivityCalendar
          view={effective}
          anchor={anchor}
          rows={list.data ?? []}
          onSelect={(row) => setEdit({ row })}
          onSlot={(date, time) => setEdit({ date, time })}
        />
      </Card>
      {edit && (
        <ActivityModal
          leads={leads.filter((l) => l.is_open).map((l) => ({ id: l.id, name: l.title }))}
          types={types.data ?? []}
          staff={staff}
          initial={edit.row ?? null}
          defaults={{ occurred_on: edit.date, start_time: edit.time, end_time: edit.time ? `${String(Math.min(23, Number(edit.time.slice(0, 2)) + 1)).padStart(2, "0")}:00` : undefined }}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            list.reload();
          }}
        />
      )}
    </>
  );
}

/* --------------------------------------------------------- no opportunity */

function NoOpportunity({ lead, onClose, onDone }: { lead: LeadLike; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.setLeadStatus(lead.id, { status: "no_opportunity" as never, reason: reason || undefined });
      toast.info(`${lead.full_name} closed as no opportunity`);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not close the lead");
    }
  }
  return (
    <Modal open title={`No opportunity — ${lead.full_name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          For enquiries that were never a job — a vendor pitch, outside the service area. Kept apart from lost leads so the win rate stays honest. It can be reopened.
        </p>
        <Field label="Why (optional)">
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="No opportunity reason" />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Close as no opportunity
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------ row actions */

/**
 * What a salesperson does to a lead without leaving the list.
 *
 * Which actions appear depends on where the lead is. Offering "Convert" on a new
 * lead would be a button whose only purpose is to produce an error message, so
 * the menu is built from the lead's current status rather than being a fixed list
 * with half of it disabled.
 *
 * Rendered through `Menu`, which portals the panel to the body. The previous
 * hand-rolled version was absolutely positioned inside the row, and `DataTable`
 * wraps its table in `overflow: auto` - so the panel was clipped by the scroller
 * and drew itself across the rows below instead of beside its own button.
 */
function RowActions({
  lead,
  busy,
  onDialog,
  onAct,
  onConfirm,
}: {
  lead: LeadLike;
  busy: boolean;
  onDialog: (d: { kind: "log" | "lost" | "followUp" | "assign" | "noOpp"; lead: LeadLike }) => void;
  onAct: (id: string, done: string, fn: () => Promise<unknown>) => Promise<void>;
  onConfirm: (opts: {
    title: string;
    body: React.ReactNode;
    confirmLabel?: string;
    tone?: "primary" | "danger";
    onConfirm: () => void | Promise<unknown>;
  }) => void;
}) {
  const items: { label: string; run: () => void; tone?: "danger" }[] = [];
  const who = lead.full_name;

  if (lead.is_open) {
    items.push({ label: "Log a call or visit", run: () => onDialog({ kind: "log", lead }) });
    items.push({ label: "Schedule follow-up", run: () => onDialog({ kind: "followUp", lead }) });
    items.push({ label: "Assign to…", run: () => onDialog({ kind: "assign", lead }) });

    if (lead.status === "new" || lead.status === "on_hold") {
      items.push({
        label: lead.status === "on_hold" ? "Resume (contacted)" : "Mark contacted",
        run: () =>
          onAct(lead.id, `${who} marked contacted`, () =>
            api.setLeadStatus(lead.id, { status: "contacted" }),
          ),
      });
    }
    if (lead.status === "new" || lead.status === "contacted" || lead.status === "on_hold") {
      items.push({
        label: "Qualify",
        run: () =>
          onAct(lead.id, `${who} qualified`, () =>
            api.setLeadStatus(lead.id, { status: "qualified" }),
          ),
      });
    }
    if (lead.status === "contacted" || lead.status === "qualified") {
      items.push({
        label: "Book appointment",
        run: () =>
          onAct(lead.id, `Appointment booked for ${who}`, () =>
            api.setLeadStatus(lead.id, { status: "appointment" }),
          ),
      });
    }
    if (lead.status === "qualified" || lead.status === "appointment") {
      items.push({
        label: "Convert to buyer",
        run: () =>
          // Confirmed because it creates the buyer record a contract is written
          // against, and it cannot be undone from this screen.
          onConfirm({
            title: `Convert ${who} to a buyer?`,
            body: "This creates the buyer record the contract is written against, and keeps the link back to this lead so the sale can be traced to its source. The lead stops being worked.",
            confirmLabel: "Convert",
            onConfirm: () =>
              onAct(lead.id, `${who} is now a buyer`, () => api.convertLead(lead.id)),
          }),
      });
    }

    // One rating entry rather than three, so the menu does not triple in length
    // for something read at a glance from the row anyway.
    const nextRating: LeadRating =
      lead.rating === "hot" ? "warm" : lead.rating === "warm" ? "cold" : "hot";
    items.push({
      label: `Rate ${nextRating}`,
      run: () =>
        onAct(lead.id, `${who} rated ${nextRating}`, () =>
          api.setLeadRating(lead.id, nextRating),
        ),
    });

    if (lead.status !== "on_hold") {
      items.push({
        label: "Put on hold",
        run: () =>
          onAct(lead.id, `${who} is on hold`, () =>
            api.setLeadStatus(lead.id, { status: "on_hold" as never }),
          ),
      });
    }
    items.push({ label: "Mark lost…", run: () => onDialog({ kind: "lost", lead }), tone: "danger" });
    items.push({ label: "No opportunity…", run: () => onDialog({ kind: "noOpp", lead }), tone: "danger" });
    items.push({
      label: "Archive as junk",
      tone: "danger",
      run: () =>
        onConfirm({
          title: `Archive ${who}?`,
          body: "For bot submissions and wrong numbers. The record is kept but disappears from this list. You can restore it later.",
          confirmLabel: "Archive",
          tone: "danger",
          onConfirm: () =>
            onAct(lead.id, `${who} archived`, () => api.archiveLead(lead.id, "Junk enquiry")),
        }),
    });
  } else if (lead.status === "lost" || lead.status === "no_opportunity") {
    items.push({
      label: "Reopen",
      run: () =>
        onAct(lead.id, `${who} reopened`, () => api.reopenLead(lead.id, "Came back to us")),
    });
  }

  if (lead.is_archived) {
    items.push({
      label: "Restore from archive",
      run: () => onAct(lead.id, `${who} restored`, () => api.restoreLead(lead.id)),
    });
  }

  if (!items.length) {
    return (
      <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
        Buyer
      </span>
    );
  }
  return <Menu label={busy ? "Working…" : "Actions"} items={items} disabled={busy} />;
}

/* ---------------------------------------------------------------- capture */

function CaptureLead({
  communities,
  realtors,
  staff,
  onClose,
  onDone,
}: {
  communities: { id: string; name: string }[];
  realtors: Realtor[];
  staff: User[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [form, setForm] = useState({
    title: "",
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    mobile: "",
    preferred_contact: "",
    best_time_to_call: "",
    address: "",
    city: "",
    state: "",
    postcode: "",
    opp_street: "",
    opp_city: "",
    opp_state: "",
    opp_zip: "",
    tags: "",
    external_ref: "",
    source: "website" as LeadSource,
    campaign: "",
    realtor_id: "",
    referred_by: "",
    community_id: "",
    price_min: "",
    price_max: "",
    bedrooms_needed: "",
    desired_move_in: "",
    project_type: "",
    confidence: "",
    projected_sales_date: "",
    is_prequalified: false,
    lender_name: "",
    financing_type: "",
    has_home_to_sell: false,
    rating: "",
    assigned_to_id: "",
    next_follow_up: "",
    notes: "",
  });
  const toast = useToast();
  const [dupes, setDupes] = useState<DuplicateMatch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => ({
        ...f,
        [k]: e.target instanceof HTMLInputElement && e.target.type === "checkbox" ? e.target.checked : e.target.value,
      }));

  // Duplicate check while they type, debounced. Deliberately a warning and never
  // a block: the same family enquiring about two plans is legitimate, and
  // refusing a walk-in at the desk is worse than a duplicate row.
  useEffect(() => {
    const { email, phone, mobile } = form;
    if (!email && !phone && !mobile) {
      setDupes([]);
      return;
    }
    const timer = setTimeout(() => {
      api
        .checkLeadDuplicates({ email: email || undefined, phone: phone || undefined, mobile: mobile || undefined })
        .then(setDupes)
        .catch(() => setDupes([]));
    }, 450);
    return () => clearTimeout(timer);
  }, [form.email, form.phone, form.mobile]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // Empty strings are "not supplied", not "clear it" - the API treats them
      // differently and an empty date string is a validation error.
      const body = Object.fromEntries(
        Object.entries(form).filter(([, v]) => v !== "" && v !== null),
      ) as Record<string, unknown>;
      if (typeof body.tags === "string")
        body.tags = (body.tags as string).split(",").map((t) => t.trim()).filter(Boolean);
      await api.createLead(body as never);
      toast.success(`${form.first_name} ${form.last_name} captured`);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not capture the lead");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="New lead opportunity" onClose={onClose}>
      <form onSubmit={submit} className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
        <section className="space-y-4">
          <p className="text-[0.7rem] font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
            Who they are
          </p>
          <Field label="Opportunity title" hint="e.g. ADU & Remodel — Gene residence. Defaults to the client's name.">
            <input className="input" value={form.title} onChange={set("title")} aria-label="Opportunity title" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name">
              <input className="input" value={form.first_name} onChange={set("first_name")} required />
            </Field>
            <Field label="Last name">
              <input className="input" value={form.last_name} onChange={set("last_name")} required />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Email">
              <input type="email" className="input" value={form.email} onChange={set("email")} />
            </Field>
            <Field label="Phone">
              <input className="input" value={form.phone} onChange={set("phone")} />
            </Field>
            <Field label="Mobile">
              <input className="input" value={form.mobile} onChange={set("mobile")} />
            </Field>
          </div>

          {dupes.length > 0 && (
            <div
              className="rounded-[var(--radius)] px-3 py-2 text-sm"
              style={{ background: "var(--warn-soft)", color: "var(--warn)" }}
            >
              <p className="font-semibold">
                {dupes.length === 1 ? "This looks like an existing lead" : "These look like existing leads"}
              </p>
              <ul className="mt-1 space-y-0.5">
                {dupes.map((d) => (
                  <li key={d.id}>
                    <Link href={`/leads/${d.id}`} className="underline">
                      {d.full_name}
                    </Link>{" "}
                    — {titleCase(d.status)}, {titleCase(d.source)}
                    {d.created_at ? `, ${day(d.created_at)}` : ""}
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs">
                Capture it anyway if this is a genuinely new enquiry — a family asking about two plans is not a
                duplicate.
              </p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Prefers">
              <select className="input" value={form.preferred_contact} onChange={set("preferred_contact")}>
                <option value="">No preference</option>
                <option value="email">Email</option>
                <option value="phone">Phone</option>
                <option value="text">Text</option>
              </select>
            </Field>
            <Field label="Best time to call">
              <input className="input" value={form.best_time_to_call} onChange={set("best_time_to_call")} placeholder="Evenings" />
            </Field>
            <Field label="External reference">
              <input className="input" value={form.external_ref} onChange={set("external_ref")} aria-label="External reference" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Field label="Street (contact)">
              <input className="input" value={form.address} onChange={set("address")} aria-label="Street" />
            </Field>
            <Field label="City">
              <input className="input" value={form.city} onChange={set("city")} aria-label="City" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="State">
              <select className="input" value={form.state} onChange={set("state")} aria-label="State">
                <option value="">—</option>
                {US_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="ZIP code">
              <input className="input" value={form.postcode} onChange={set("postcode")} inputMode="numeric" aria-label="ZIP code" />
            </Field>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer" style={{ color: "var(--brand)" }}>Project address is different</summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Field label="Street (opportunity)">
                <input className="input" value={form.opp_street} onChange={set("opp_street")} aria-label="Opportunity street" />
              </Field>
              <Field label="City (opportunity)">
                <input className="input" value={form.opp_city} onChange={set("opp_city")} aria-label="Opportunity city" />
              </Field>
              <Field label="State (opportunity)">
                <select className="input" value={form.opp_state} onChange={set("opp_state")} aria-label="Opportunity state">
                  <option value="">—</option>
                  {US_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="ZIP (opportunity)">
                <input className="input" value={form.opp_zip} onChange={set("opp_zip")} aria-label="Opportunity ZIP" />
              </Field>
            </div>
          </details>
        </section>

        <section className="space-y-4">
          <p className="text-[0.7rem] font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
            How they found us
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Source">
              <select className="input" value={form.source} onChange={set("source")}>
                {SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {titleCase(s)}
                  </option>
                ))}
              </select>
            </Field>
            {form.source === "realtor" ? (
              <Field label="Agent" hint="Commission is tracked against the agent record.">
                <select className="input" value={form.realtor_id} onChange={set("realtor_id")}>
                  <option value="">Unknown</option>
                  {realtors.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                      {r.brokerage ? ` — ${r.brokerage}` : ""}
                    </option>
                  ))}
                </select>
              </Field>
            ) : form.source === "referral" ? (
              <Field label="Referred by">
                <input className="input" value={form.referred_by} onChange={set("referred_by")} />
              </Field>
            ) : (
              <Field label="Campaign">
                <input className="input" value={form.campaign} onChange={set("campaign")} placeholder="spring-parade" />
              </Field>
            )}
          </div>
        </section>

        <section className="space-y-4">
          <p className="text-[0.7rem] font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
            What they want
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Community of interest">
              <select className="input" value={form.community_id} onChange={set("community_id")}>
                <option value="">None yet</option>
                {communities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Bedrooms needed">
              <input type="number" min={0} className="input" value={form.bedrooms_needed} onChange={set("bedrooms_needed")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Budget from">
              <input type="number" step="1000" className="input" value={form.price_min} onChange={set("price_min")} />
            </Field>
            <Field label="Budget to">
              <input type="number" step="1000" className="input" value={form.price_max} onChange={set("price_max")} />
            </Field>
            <Field label="Wants to move in" hint="A school-year deadline outranks price.">
              <input type="date" className="input" value={form.desired_move_in} onChange={set("desired_move_in")} />
            </Field>
            <Field label="Project type" hint="New build, remodel, addition, ADU…">
              <input className="input" value={form.project_type} onChange={set("project_type")} />
            </Field>
            <Field label="Confidence %" hint="Win probability — weights the forecast.">
              <input type="number" min={0} max={100} className="input" value={form.confidence} onChange={set("confidence")} />
            </Field>
            <Field label="Projected sales date" hint="When the sale is expected to close.">
              <input type="date" className="input" value={form.projected_sales_date} onChange={set("projected_sales_date")} />
            </Field>
          </div>
        </section>

        <section className="space-y-4">
          <p className="text-[0.7rem] font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
            Can they buy
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Financing">
              <select className="input" value={form.financing_type} onChange={set("financing_type")}>
                <option value="">Unknown</option>
                <option value="cash">Cash</option>
                <option value="conventional">Conventional</option>
                <option value="fha">FHA</option>
                <option value="va">VA</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field label="Lender">
              <input className="input" value={form.lender_name} onChange={set("lender_name")} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.is_prequalified} onChange={set("is_prequalified")} />{" "}
              Prequalified
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.has_home_to_sell} onChange={set("has_home_to_sell")} />{" "}
              Has a home to sell
            </label>
          </div>
          <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
            A buyer with a house to sell has a timeline somebody else controls, so the pipeline flags them separately.
          </p>
        </section>

        <section className="space-y-4">
          <p className="text-[0.7rem] font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
            Working it
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Rating">
              <select className="input" value={form.rating} onChange={set("rating")}>
                <option value="">Not rated</option>
                {RATINGS.map((r) => (
                  <option key={r} value={r}>
                    {titleCase(r)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Assign to">
              <select className="input" value={form.assigned_to_id} onChange={set("assigned_to_id")}>
                <option value="">Nobody yet</option>
                {staff.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Follow up on">
              <input type="date" className="input" value={form.next_follow_up} onChange={set("next_follow_up")} />
            </Field>
          </div>
          <Field label="Tags" hint="Comma separated.">
            <input className="input" value={form.tags} onChange={set("tags")} aria-label="Tags" placeholder="ADU, Spring 2027" />
          </Field>
          <Field label="Notes">
            <textarea className="input" rows={2} value={form.notes} onChange={set("notes")} />
          </Field>
        </section>

        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Capture"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------- log a touch */

const TOUCHES: { type: ActivityType; label: string }[] = [
  { type: "call", label: "Call" },
  { type: "email", label: "Email" },
  { type: "text", label: "Text" },
  { type: "visit", label: "Site visit" },
  { type: "appointment", label: "Appointment" },
  { type: "note", label: "Note" },
];

function LogTouch({ lead, onClose, onDone }: { lead: LeadLike; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [type, setType] = useState<ActivityType>("call");
  const [outcome, setOutcome] = useState("reached");
  const [summary, setSummary] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.logLeadActivity(lead.id, {
        activity_type: type,
        summary,
        outcome: outcome as never,
        next_follow_up: next || undefined,
      });
      toast.success(
        `Logged against ${lead.full_name}`,
        next ? `Next follow-up set for ${next}.` : undefined,
      );
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log that");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={`Log a touch — ${lead.full_name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What happened">
            <select className="input" value={type} onChange={(e) => setType(e.target.value as ActivityType)}>
              {TOUCHES.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Outcome" hint="Booking an appointment moves the lead on by itself.">
            <select className="input" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
              <option value="reached">Reached them</option>
              <option value="no_answer">No answer</option>
              <option value="left_message">Left a message</option>
              <option value="booked">Booked an appointment</option>
              <option value="not_interested">Not interested</option>
              <option value="none">Not applicable</option>
            </select>
          </Field>
        </div>
        <Field label="Summary">
          <textarea
            className="input"
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Talked through the Maple; sending the brochure."
            required
          />
        </Field>
        <Field label="Next follow-up" hint="Logging the call and booking the next one is one action.">
          <input type="date" className="input" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Log it"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------- mark lost */

const LOST_REASONS = [
  "Beaten on price",
  "Timing did not work",
  "Went with another builder",
  "Could not get financing",
  "Wanted a specification we do not offer",
  "Stopped responding",
];

function MarkLost({ lead, onClose, onDone }: { lead: LeadLike; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState(LOST_REASONS[0]);
  const [detail, setDetail] = useState("");
  const [lostTo, setLostTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.markLeadLost(lead.id, {
        reason: detail ? `${reason} — ${detail}` : reason,
        lost_to: lostTo || undefined,
      });
      toast.info(`${lead.full_name} marked lost`, lostTo ? `Lost to ${lostTo}.` : reason);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not close the lead");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={`Mark lost — ${lead.full_name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          A reason is required. A pipeline of unexplained losses tells the business nothing; the same pipeline
          annotated with why shows where it is losing.
        </p>
        <Field label="Reason">
          <select className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
            {LOST_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Anything more">
          <input className="input" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="15k under our price on the Maple" />
        </Field>
        <Field label="Lost to" hint="Which builder won it, if you know.">
          <input className="input" value={lostTo} onChange={(e) => setLostTo(e.target.value)} />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Mark lost"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* --------------------------------------------------------- schedule / assign */

function SetFollowUp({ lead, onClose, onDone }: { lead: LeadLike; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [when, setWhen] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const quick = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    setWhen(d.toISOString().slice(0, 10));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.setLeadFollowUp(lead.id, { next_follow_up: when, note: note || undefined });
      toast.success(`${lead.full_name} will be chased on ${when}`);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not set that");
    }
  }

  return (
    <Modal open title={`Follow up — ${lead.full_name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            { label: "Tomorrow", days: 1 },
            { label: "In 3 days", days: 3 },
            { label: "Next week", days: 7 },
            { label: "In a month", days: 30 },
          ].map((q) => (
            <button key={q.label} type="button" className="btn btn-ghost btn-sm" onClick={() => quick(q.days)}>
              {q.label}
            </button>
          ))}
        </div>
        <Field label="Date">
          <input type="date" className="input" value={when} onChange={(e) => setWhen(e.target.value)} required />
        </Field>
        <Field label="Note">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ring after their survey" />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Set follow-up
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AssignMany({
  leads,
  staff,
  onClose,
  onDone,
}: {
  leads: LeadLike[];
  staff: User[];
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [who, setWho] = useState("");
  const [result, setResult] = useState<{ assigned: number; skipped: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const r = await api.bulkAssignLeads(
        leads.map((l) => l.id),
        who || null,
      );
      // Shown rather than swallowed: a bulk action that reports only success is
      // lying the moment one row was skipped.
      // Only interrupt with a dialog when something was skipped; a clean run
      // just says so and gets out of the way.
      if (r.skipped.length) setResult(r);
      else {
        toast.success(`${r.assigned} lead${r.assigned === 1 ? "" : "s"} assigned`);
        onDone();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign those");
    }
  }

  if (result) {
    return (
      <Modal open title="Assigned" onClose={onDone}>
        <p className="text-sm">
          {result.assigned} lead{result.assigned === 1 ? "" : "s"} assigned. {result.skipped.length} skipped:
        </p>
        <ul className="mt-2 space-y-0.5 text-sm" style={{ color: "var(--fg-muted)" }}>
          {result.skipped.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs" style={{ color: "var(--fg-subtle)" }}>
          A lead that has converted or been lost is no longer being worked, so it cannot have an owner.
        </p>
        <div className="mt-4 flex justify-end">
          <button className="btn btn-primary" onClick={onDone}>
            Done
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open title={`Assign ${leads.length} lead${leads.length === 1 ? "" : "s"}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Assign to">
          <select className="input" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Nobody — return to the pool</option>
            {staff.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name}
              </option>
            ))}
          </select>
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Assign
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------------------------------------------------------------- agents */

/**
 * The referring agents, ranked by what they have actually delivered.
 *
 * Ranked by conversions rather than enquiries: the agent who sends three buyers
 * is worth more than the one who sends thirty browsers, and a raw enquiry count
 * would put them the wrong way round.
 */
function Agents({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const table = useAsync(() => api.realtorPerformance(), []);

  /**
   * Editing an agent, with the refusal surfaced.
   *
   * Retiring one is refused while they still hold open leads - there is a
   * commission riding on each - and that message is the useful part, so it goes
   * to a toast rather than being swallowed.
   */
  const run = async (done: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      toast.success(done);
      table.reload();
      onChanged();
    } catch (err) {
      toast.error("That did not go through", err instanceof Error ? err.message : undefined);
    }
  };
  const [adding, setAdding] = useState(false);
  /** The agent being corrected, or null when the form is adding a new one. */
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ code: "", name: "", brokerage: "", email: "", phone: "", commission_percent: "" });
  const [error, setError] = useState<string | null>(null);

  const blank = { code: "", name: "", brokerage: "", email: "", phone: "", commission_percent: "" };

  const closeForm = () => {
    setAdding(false);
    setEditingId(null);
    setForm(blank);
    setError(null);
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const body = {
      code: form.code,
      name: form.name,
      brokerage: form.brokerage || undefined,
      email: form.email || undefined,
      phone: form.phone || undefined,
      commission_percent: form.commission_percent || undefined,
    };
    try {
      if (editingId) await api.updateRealtor(editingId, body as never);
      else await api.createRealtor(body as never);
      toast.success(`${form.name} ${editingId ? "updated" : "added"}`);
      closeForm();
      table.reload();
      onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Could not ${editingId ? "save" : "add"} the agent`,
      );
    }
  }

  return (
    <Modal open title="Referring agents" onClose={onClose}>
      <div className="max-h-[70vh] overflow-y-auto pr-1">
        {table.loading ? (
          <Loading variant="text" />
        ) : (
          <DataTable
            columns={[
              { key: "name", label: "Agent" },
              { key: "sent", label: "Sent", align: "right" },
              { key: "won", label: "Buyers", align: "right" },
              { key: "rate", label: "Rate", align: "right" },
              { key: "fee", label: "Fee", align: "right" },
              { key: "actions", label: "", align: "right" },
            ]}
            empty="No agents yet. Add the ones who send you business."
          >
            {(table.data ?? []).map((r) => (
              <tr key={r.id}>
                <td>
                  <span className="font-medium">{r.name}</span>
                  {r.brokerage && (
                    <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {r.brokerage}
                    </div>
                  )}
                </td>
                <td className="num tnum">{r.leads_sent}</td>
                <td className="num tnum">{r.leads_converted}</td>
                <td className="num tnum">
                  {/* Null, not zero: a new agent has no rate yet. */}
                  {r.conversion_rate === null ? "—" : `${r.conversion_rate}%`}
                </td>
                <td className="num tnum">{r.commission_percent}%</td>
                <td className="num">
                  <Menu
                    label="Edit"
                    items={[
                      {
                        label: "Edit details",
                        run: () => {
                          setForm({
                            code: r.code,
                            name: r.name,
                            brokerage: r.brokerage ?? "",
                            email: r.email ?? "",
                            phone: r.phone ?? "",
                            commission_percent: r.commission_percent,
                          });
                          setEditingId(r.id);
                          setAdding(true);
                        },
                      },
                      {
                        label: "Retire this agent",
                        tone: "danger",
                        run: () =>
                          // Refused while they hold open leads - there is a
                          // commission riding on each. The refusal explains that.
                          run(`${r.name} retired`, () =>
                            api.archiveRealtor(r.id, "No longer sending us business"),
                          ),
                      },
                    ]}
                  />
                </td>
              </tr>
            ))}
          </DataTable>
        )}

        {adding ? (
          <form onSubmit={save} className="mt-4 space-y-3 border-t pt-4" style={{ borderColor: "var(--border)" }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Code">
                <input className="input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
              </Field>
              <Field label="Name">
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Brokerage">
                <input className="input" value={form.brokerage} onChange={(e) => setForm({ ...form, brokerage: e.target.value })} />
              </Field>
              <Field label="Commission %" hint="Negotiated per agent, so it lives on their record.">
                <input
                  type="number"
                  step="0.25"
                  className="input"
                  value={form.commission_percent}
                  onChange={(e) => setForm({ ...form, commission_percent: e.target.value })}
                />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Email">
                <input type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </Field>
              <Field label="Phone">
                <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </Field>
            </div>
            {error && <ErrorNote message={error} />}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={closeForm}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                {editingId ? "Save changes" : "Add agent"}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 flex justify-end">
            <button className="btn btn-primary" onClick={() => setAdding(true)}>
              Add an agent
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
