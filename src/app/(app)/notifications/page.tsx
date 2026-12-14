"use client";

/**
 * Notification History (MSG-05) — every notification sent to you, with read state,
 * filters, archive, and your delivery preferences (in-app / email per kind).
 */

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { timeAgo } from "@/components/pkg/pkg_platform/NotificationBell";
import { ExportButton } from "@/components/shared/ExportButton";
import { SavedViewsMenu } from "@/components/shared/SavedViewsMenu";
import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, ErrorNote, Loading, PageHeader, Tabs, titleCase } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { AppNotification, NotificationPref } from "@/types/pkg/pkg_platform";

const TABS = ["history", "preferences"] as const;
type Tab = (typeof TABS)[number];
const STATES = ["all", "unread", "read", "archived"] as const;
const PAGE = 50;

function Preferences() {
  const toast = useToast();
  const prefs = useAsync(() => platformApi.prefs(), []);
  const [rows, setRows] = useState<NotificationPref[]>([]);
  useEffect(() => { if (prefs.data) setRows(prefs.data); }, [prefs.data]);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      setRows(await platformApi.savePrefs(rows.map(({ kind, in_app, email }) => ({ kind, in_app, email }))));
      toast.success("Preferences saved");
    } catch (e) {
      toast.error("Could not save", e instanceof Error ? e.message : undefined);
    } finally { setBusy(false); }
  }

  if (prefs.loading && !prefs.data) return <Loading />;
  if (prefs.error) return <ErrorNote message={prefs.error} />;
  return (
    <Card title="How you are notified" action={<button className="btn btn-primary btn-sm" disabled={busy} onClick={save}>Save preferences</button>}>
      <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
        Choose, per kind of event, whether it appears in the bell and whether it is emailed to you. &ldquo;Everything else&rdquo; covers any kind not listed.
      </p>
      <div className="overflow-auto">
        <table className="data">
          <thead><tr><th>Event</th><th>In app</th><th>Email</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.kind}>
                <td>{r.label}</td>
                <td><input type="checkbox" aria-label={`${r.label} in app`} checked={r.in_app} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, in_app: e.target.checked } : x)))} /></td>
                <td><input type="checkbox" aria-label={`${r.label} by email`} checked={r.email} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, email: e.target.checked } : x)))} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function NotificationsPage() {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("history");
  const [state, setState] = useState<(typeof STATES)[number]>("all");
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { const t = setTimeout(() => setQ(search), 300); return () => clearTimeout(t); }, [search]);
  const page = useAsync(() => platformApi.notifications({ state, kind: kind || undefined, search: q || undefined, limit }), [state, kind, q, limit]);
  const prefs = useAsync(() => platformApi.prefs(), []);

  async function openOne(n: AppNotification) {
    if (!n.read_at) await platformApi.markNotifications([n.id], true).catch(() => {});
    if (n.link) router.push(n.link);
    else page.reload();
  }
  async function toggleRead(n: AppNotification) {
    await platformApi.markNotifications([n.id], !n.read_at);
    page.reload();
  }
  async function archive(n: AppNotification) {
    await platformApi.archiveNotification(n.id, !!n.archived_at);
    toast.success(n.archived_at ? "Restored" : "Archived");
    page.reload();
  }
  async function markAll() {
    await platformApi.markNotifications(null, true);
    page.reload();
  }

  const items = page.data?.items ?? [];
  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Notification History — everything sent to you: mentions, messages, approvals, invites and more."
        action={<>
          {tab === "history" && <button className="btn btn-ghost" onClick={markAll} disabled={!page.data?.unread}>Mark all read</button>}
          {tab === "history" && (
            <ExportButton filename="notifications" rows={items} columns={[
              { key: "created_at", label: "Date" }, { key: "kind", label: "Kind" }, { key: "title", label: "Title" },
              { key: "body", label: "Detail" }, { key: "actor_name", label: "From" },
              { key: "read_at", label: "Read", value: (r: AppNotification) => (r.read_at ? "Yes" : "No") },
            ]} />
          )}
        </>}
      />
      <Tabs tabs={TABS} active={tab} onChange={setTab} counts={{ history: page.data?.unread }} />
      {tab === "preferences" ? <Preferences /> : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <select className="input w-auto" aria-label="Read state" value={state} onChange={(e) => { setState(e.target.value as typeof state); setLimit(PAGE); }}>
              {STATES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
            </select>
            <select className="input w-auto" aria-label="Kind" value={kind} onChange={(e) => { setKind(e.target.value); setLimit(PAGE); }}>
              <option value="">All kinds</option>
              {(prefs.data ?? []).filter((p) => p.kind !== "*").map((p) => <option key={p.kind} value={p.kind}>{p.label}</option>)}
            </select>
            <input className="input w-full sm:w-64" placeholder="Search notifications" aria-label="Search notifications" value={search} onChange={(e) => setSearch(e.target.value)} />
            <SavedViewsMenu listKey="notifications" current={{ filters: { state, kind, search } }}
              onApply={(cfg) => { const f = (cfg.filters ?? {}) as Record<string, string>; setState((f.state as typeof state) || "all"); setKind(f.kind || ""); setSearch(f.search || ""); }} />
            <span className="text-sm" style={{ color: "var(--fg-subtle)" }}>{page.data ? `${page.data.total} notifications` : ""}</span>
          </div>
          <Card padded={false}>
            {page.loading && !page.data ? <Loading /> : page.error ? <div className="p-5"><ErrorNote message={page.error} /></div> : items.length === 0 ? (
              <EmptyState title="No notifications" hint={state === "unread" ? "You're all caught up." : "When someone mentions you, sends you a message or something needs your attention it shows up here."} />
            ) : (
              <ul>
                {items.map((n) => (
                  <li key={n.id} className="flex flex-wrap items-start gap-3 px-4 py-3 sm:px-5" style={{ borderBottom: "1px solid var(--border)" }} data-testid="notification-row">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: n.read_at ? "transparent" : "var(--brand)" }} aria-label={n.read_at ? "Read" : "Unread"} />
                    <button className="min-w-0 flex-1 text-left" onClick={() => openOne(n)}>
                      <span className={`block text-sm ${n.read_at ? "" : "font-semibold"}`}>{n.title}</span>
                      {n.body && <span className="mt-0.5 block text-sm" style={{ color: "var(--fg-muted)" }}>{n.body}</span>}
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--fg-subtle)" }}>
                        <Badge>{titleCase(n.kind.split(".")[0])}</Badge>
                        {n.actor_name && <span>from {n.actor_name}</span>}
                        <span title={new Date(n.created_at).toLocaleString("en-US")}>{timeAgo(n.created_at)}</span>
                      </span>
                    </button>
                    <div className="flex shrink-0 gap-1">
                      <button className="btn btn-ghost btn-sm" onClick={() => toggleRead(n)}>{n.read_at ? "Mark unread" : "Mark read"}</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => archive(n)}>{n.archived_at ? "Restore" : "Archive"}</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {page.data && page.data.total > items.length && limit < 200 && (
            <div className="mt-4 text-center"><button className="btn btn-ghost" onClick={() => setLimit((l) => l + PAGE)}>Load more</button></div>
          )}
        </>
      )}
    </div>
  );
}
