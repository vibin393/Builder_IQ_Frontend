"use client";
// pkg_optplus shared bits. Owned by the pkg_optplus agent.
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Badge } from "@/components/ui";
import type { OptionStatus } from "@/types/pkg/pkg_optplus";

export function OptStatusBadge({ status }: { status: OptionStatus }) {
  return <Badge tone={status === "active" ? "ok" : status === "inactive" ? "warn" : "neutral"}>{status}</Badge>;
}

const LINKS = [
  { href: "/options", label: "Option catalog" },
  { href: "/options/plan-codes", label: "Plan option codes" },
  { href: "/options/categories", label: "Categories" },
  { href: "/options/rooms", label: "Rooms" },
];

/** Sub-navigation across the option library screens. */
export function OptionsSubnav() {
  const path = usePathname();
  return (
    <nav className="mb-5 flex flex-wrap gap-1.5" aria-label="Option library">
      {LINKS.map((l) => {
        const on = path === l.href;
        return (
          <Link key={l.href} href={l.href} className="btn btn-ghost btn-sm"
            style={on ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : { border: "1px solid var(--border)" }}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

export const errMsg = (e: unknown, fb = "Something went wrong") => (e instanceof Error ? e.message : fb);

export const ENUM_GROUPS: { value: string; label: string }[] = [
  { value: "structural", label: "Structural" }, { value: "kitchen", label: "Kitchen" }, { value: "bathroom", label: "Bathroom" },
  { value: "interior", label: "Interior" }, { value: "flooring", label: "Flooring" }, { value: "electrical", label: "Electrical" },
  { value: "plumbing", label: "Plumbing" }, { value: "heating", label: "Heating & energy" }, { value: "technology", label: "Technology" },
  { value: "appliance", label: "Appliances" }, { value: "exterior", label: "Exterior" }, { value: "landscaping", label: "Landscaping" },
  { value: "other", label: "Other" },
];
