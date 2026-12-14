"use client";

/**
 * Trade portal → My schedule. Only published (online) schedules; items visible to subs
 * that are assigned to you, plus the other visible items on those jobs for context.
 */

import { PortalSchedule } from "@/components/pkg/pkg_schedule/PortalSchedule";
import { PageHeader } from "@/components/ui";

export default function PortalSchedulePage() {
  return (
    <>
      <PageHeader title="My schedule" subtitle="Which jobs you're on, and when." />
      <PortalSchedule portal="trade" />
    </>
  );
}
