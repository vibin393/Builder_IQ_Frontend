"use client";

/**
 * Company settings hub (SET-04): every settings screen in one place, grouped the way
 * BuilderTrend's Company Settings is (Company, Directory, Project management,
 * Messaging, Financials).
 */

import Link from "next/link";
import { useState } from "react";

import { usePermissions } from "@/components/pkg/pkg_platform/usePermissions";
import { PageHeader } from "@/components/ui";

type Item = { href: string; label: string; hint: string; admin?: boolean };
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Company",
    items: [
      { href: "/settings/company", label: "Company info", hint: "Name, address, logo and contact details" },
      { href: "/settings/security", label: "Account security", hint: "Password policy, session timeout, two-factor sign-in, active sessions" },
      { href: "/settings/email", label: "Email", hint: "Outgoing mail server, test email, outbox, inbound email address" },
      { href: "/settings/custom-fields", label: "Custom fields", hint: "Your own fields on leads, jobs, daily logs and more", admin: true },
    ],
  },
  {
    title: "Directory",
    items: [
      { href: "/settings/users", label: "Internal users", hint: "Team accounts, roles and access" },
      { href: "/settings/roles", label: "Role management", hint: "Custom roles with per-module access (none / view / edit)" },
      { href: "/directory", label: "Client contacts & subs/vendors", hint: "Contacts and portal invites (Directory › Portal access)" },
      { href: "/settings/client-portal", label: "Client portal permissions", hint: "What clients see by default, with per-job overrides" },
    ],
  },
  {
    title: "Project management",
    items: [
      { href: "/settings/jobs", label: "Jobs", hint: "Job types, statuses and job defaults" },
      { href: "/schedule", label: "Schedule", hint: "Schedule templates and workdays" },
      { href: "/field", label: "Daily logs", hint: "Daily log defaults, weather and sharing" },
      { href: "/time-clock", label: "Time clock", hint: "Overtime, breaks, geofencing and labor rates" },
      { href: "/change-orders", label: "Change orders", hint: "Change order numbering, approval and display settings" },
      { href: "/options", label: "Selections", hint: "Option catalog: categories, choices and allowances" },
      { href: "/warranty", label: "Warranty", hint: "Warranty claims and service" },
    ],
  },
  {
    title: "Messaging",
    items: [
      { href: "/notifications", label: "Notification preferences", hint: "Which events reach you in the app and by email" },
      { href: "/surveys", label: "Surveys", hint: "Custom survey questions and templates" },
      { href: "/messages", label: "Message folders", hint: "Manage your message folders" },
    ],
  },
  {
    title: "Financials",
    items: [
      { href: "/estimates", label: "Estimates", hint: "Estimate catalog and markups" },
      { href: "/accounting/taxes", label: "Taxes", hint: "Sales tax rates and groups" },
      { href: "/proposals", label: "Sales & proposal format", hint: "Proposal templates and layout" },
      { href: "/accounting", label: "Accounting", hint: "Accounting export and settings" },
      { href: "/cost-codes", label: "Cost codes", hint: "Cost code list" },
      { href: "/leads/sources", label: "Lead sources", hint: "Where leads come from" },
      { href: "/leads/forms", label: "Lead web forms", hint: "Capture leads from your website" },
    ],
  },
];

export default function SettingsHubPage() {
  const perms = usePermissions();
  const [q, setQ] = useState("");
  const query = q.toLowerCase();
  return (
    <div>
      <PageHeader title="Settings" subtitle="Every company setting in one place." action={
        <input className="input w-full sm:w-64" placeholder="Find a setting" aria-label="Find a setting" value={q} onChange={(e) => setQ(e.target.value)} />
      } />
      {/* Masonry flow: each card keeps its natural height and the two columns pack (no stretched, half-empty cards). */}
      <div className="gap-6 lg:columns-2">
        {GROUPS.map((g) => {
          const items = g.items.filter((i) => perms.canSeeHref(i.href) && (!query || `${i.label} ${i.hint}`.toLowerCase().includes(query)));
          if (!items.length) return null;
          return (
            <section key={g.title} className="card mb-6 break-inside-avoid" aria-label={g.title}>
              <h2 className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)", borderBottom: "1px solid var(--border)" }}>{g.title}</h2>
              <ul>
                {items.map((i) => (
                  <li key={i.href} style={{ borderBottom: "1px solid var(--border)" }}>
                    <Link href={i.href} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-[var(--neutral-soft)]">
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{i.label}</span>
                        <span className="block text-xs" style={{ color: "var(--fg-muted)" }}>{i.hint}</span>
                      </span>
                      <span aria-hidden style={{ color: "var(--fg-subtle)" }}>›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
