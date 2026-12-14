"use client";

/** Homeowner portal → Schedule (POR-03): the published items the builder shares with the client. */

import { PortalSchedule } from "@/components/pkg/pkg_schedule/PortalSchedule";
import { PageHeader } from "@/components/ui";

export default function MyHomeSchedulePage() {
  return (
    <>
      <PageHeader title="Schedule" subtitle="What's happening on your home, and when." />
      <PortalSchedule portal="homeowner" />
    </>
  );
}
