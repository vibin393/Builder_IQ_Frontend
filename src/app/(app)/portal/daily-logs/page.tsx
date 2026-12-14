"use client";

/** Trade portal → Daily logs shared with subs/vendors on this trade's jobs (POR-07). */

import { PortalDailyLogs } from "@/components/pkg/pkg_field/PortalDailyLogs";

export default function PortalDailyLogsPage() {
  return <PortalDailyLogs portal="portal" />;
}
