"use client";

/**
 * Header notification bell (GLB-10 / MSG-05).
 *
 * Mount once in the header, e.g. in AppShell's top bar next to the user menu:
 *
 *   import { NotificationBell } from "@/components/pkg/pkg_platform/NotificationBell";
 *   <NotificationBell />
 *
 * Unread badge (polled every 60 s and when the tab regains focus), a dropdown of the
 * latest notifications, click = mark read + go to the record, "Mark all read", and a
 * link to the full Notification History (/notifications). Works for every role,
 * including homeowner and trade portal users.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { platformApi } from "@/lib/pkg/pkg_platform";
import type { AppNotification } from "@/types/pkg/pkg_platform";

const POLL_MS = 60_000;

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

export function NotificationBell({ historyHref = "/notifications" }: { historyHref?: string }) {
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const refreshCount = useCallback(async () => {
    try {
      setUnread((await platformApi.unreadCount()).unread);
    } catch {
      /* signed out or offline: keep the last count */
    }
  }, []);

  const loadList = useCallback(async () => {
    try {
      const page = await platformApi.notifications({ state: "all", limit: 12 });
      setItems(page.items);
      setUnread(page.unread);
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => {
    void refreshCount();
    const id = window.setInterval(() => { if (document.visibilityState === "visible") void refreshCount(); }, POLL_MS);
    const onFocus = () => void refreshCount();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(id); window.removeEventListener("focus", onFocus); };
  }, [refreshCount]);

  const close = useCallback(() => setAt(null), []);
  useEffect(() => {
    if (!at) return;
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !trigger.current?.contains(t)) close();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
    };
  }, [at, close]);

  function toggle() {
    if (at) return close();
    const box = trigger.current?.getBoundingClientRect();
    if (!box) return;
    setAt({ top: box.bottom + 6, right: Math.max(8, window.innerWidth - box.right) });
    void loadList();
  }

  async function open(n: AppNotification) {
    close();
    if (!n.read_at) {
      setUnread((u) => Math.max(0, u - 1));
      try { await platformApi.markNotifications([n.id], true); } catch { /* best effort */ }
    }
    if (n.link) router.push(n.link);
  }

  async function markAll() {
    try {
      await platformApi.markNotifications(null, true);
      setUnread(0);
      setItems((xs) => (xs ?? []).map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })));
    } catch { /* keep state */ }
  }

  const label = unread ? `Notifications, ${unread} unread` : "Notifications";
  return (
    <>
      <button ref={trigger} type="button" className="btn btn-ghost btn-sm relative" aria-label={label} title={label}
        aria-haspopup="dialog" aria-expanded={!!at} onClick={toggle} data-testid="notification-bell">
        <BellIcon />
        {unread > 0 && (
          <span className="tnum absolute -right-0.5 -top-0.5 min-w-[1.1rem] rounded-full px-1 text-center text-[0.65rem] font-semibold leading-[1.1rem]"
            style={{ background: "var(--danger)", color: "#fff" }} data-testid="notification-badge">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {at && createPortal(
        <div ref={panel} role="dialog" aria-label="Notifications" className="card"
          style={{ position: "fixed", top: at.top, right: at.right, width: "min(380px, calc(100vw - 16px))", zIndex: 90, boxShadow: "var(--shadow-lg)" }}>
          <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
            <span className="text-sm font-semibold">Notifications</span>
            <button className="text-xs font-medium" style={{ color: "var(--brand)" }} onClick={markAll} disabled={!unread}>Mark all read</button>
          </div>
          <div style={{ maxHeight: "min(60vh, 440px)", overflowY: "auto" }}>
            {items === null ? (
              <p className="px-4 py-6 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>Loading…</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>You&apos;re all caught up.</p>
            ) : items.map((n) => (
              <button key={n.id} className="flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--neutral-soft)]"
                style={{ borderBottom: "1px solid var(--border)" }} onClick={() => open(n)}>
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: n.read_at ? "transparent" : "var(--brand)" }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm ${n.read_at ? "" : "font-semibold"}`}>{n.title}</span>
                  {n.body && <span className="mt-0.5 block truncate text-xs" style={{ color: "var(--fg-muted)" }}>{n.body}</span>}
                  <span className="mt-0.5 block text-xs" style={{ color: "var(--fg-subtle)" }}>{timeAgo(n.created_at)}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="px-4 py-2.5 text-center">
            <Link href={historyHref} className="text-xs font-medium" style={{ color: "var(--brand)" }} onClick={close}>View all notifications</Link>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

export default NotificationBell;
