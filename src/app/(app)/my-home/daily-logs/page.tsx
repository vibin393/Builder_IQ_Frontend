"use client";

/** Homeowner portal → Daily logs shared with the client (POR-03). */

import { PortalDailyLogs } from "@/components/pkg/pkg_field/PortalDailyLogs";

export default function MyHomeDailyLogsPage() {
  return <PortalDailyLogs portal="homeowner" />;
}
