"use client";

/**
 * Header quick-create "+" menu (GLB-10 quick-create part).
 *
 * Mounting (integrator - AppShell header, beside <GlobalSearch />):
 *   <QuickCreate />
 * Props:
 *   label?      trigger text (default "+", aria-label "Create new")
 *   jobId?      when set (e.g. on a job page) job-scoped items open on that job
 *   className?  extra classes on the trigger
 * Items are filtered by the signed-in user's role (money items for the finance roles,
 * "New job" for owners/admins, "New lead" for the sales side). Renders nothing for
 * external roles.
 */

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useUser } from "@/components/AppShell";

type Item = { key: string; label: string; href: (jobId?: string) => string; roles?: readonly string[] };

const ADMIN = ["owner", "admin"] as const;
const SALES = ["owner", "admin", "executive", "sales"] as const;
const FINANCE = ["owner", "admin", "executive", "sales", "purchasing", "accounting"] as const;
const PURCHASING = ["owner", "admin", "purchasing", "accounting"] as const;
const STAFF = new Set(["owner", "admin", "executive", "sales", "purchasing", "accounting", "superintendent", "warranty"]);

export const QUICK_CREATE_ITEMS: Item[] = [
  { key: "job", label: "New job", href: () => "/jobs?new=1", roles: ADMIN },
  { key: "job-template", label: "Job from template", href: () => "/templates", roles: ADMIN },
  { key: "lead", label: "New lead", href: () => "/leads?new=1", roles: SALES },
  { key: "task", label: "New task", href: (j) => (j ? `/jobs/${j}#tab=tasks` : "/tasks?new=1") },
  { key: "daily-log", label: "New daily log", href: (j) => (j ? `/jobs/${j}#tab=daily-logs` : "/field?new=1") },
  { key: "po", label: "New purchase order", href: (j) => (j ? `/jobs/${j}#tab=purchasing` : "/purchase-orders?new=1"), roles: PURCHASING },
  { key: "co", label: "New change order", href: (j) => (j ? `/change-orders/new?job=${j}` : "/change-orders/new"), roles: FINANCE },
  { key: "invoice", label: "New client invoice", href: () => "/client-invoices?new=1", roles: FINANCE },
  { key: "bill", label: "New bill", href: () => "/invoices?new=1", roles: PURCHASING },
  { key: "warranty", label: "New warranty claim", href: () => "/warranty?new=1" },
];

export function QuickCreate({ label = "+", jobId, className = "" }: { label?: string; jobId?: string; className?: string }) {
  const user = useUser();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user || !STAFF.has(user.role)) return null;
  const items = QUICK_CREATE_ITEMS.filter((i) => !i.roles || i.roles.includes(user.role));

  return (
    <div ref={wrap} className={`relative ${open ? "z-40" : ""}`} data-testid="quick-create">
      <button
        type="button"
        className={`btn btn-primary btn-sm ${className}`}
        aria-label="Create new"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
      </button>
      {open && (
        <div role="menu" className="card absolute right-0 z-50 mt-1 w-56 p-1.5" style={{ boxShadow: "var(--shadow-md)" }}>
          {items.map((i) => (
            <button
              key={i.key}
              type="button"
              role="menuitem"
              className="block w-full rounded-[var(--radius)] px-3 py-1.5 text-left text-sm hover:bg-[var(--neutral-soft)]"
              onClick={() => {
                setOpen(false);
                router.push(i.href(jobId));
              }}
            >
              {i.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default QuickCreate;
