"use client";

import Link from "next/link";

import { useUser } from "@/components/AppShell";
import { ChangeOrderList } from "@/components/pkg/pkg_changes/ChangeOrderList";
import { Card, EmptyState } from "@/components/ui";
import { canSeeFinancials } from "@/lib/roles";

import type { JobTabProps } from "./types";

/**
 * The job's change orders. Each opens its own record (/change-orders/{id}) with
 * line items, client approval, client preview, related POs/RFIs and files.
 */
export default function ChangeOrdersTab({ job }: JobTabProps) {
  const user = useUser();
  if (user && !canSeeFinancials(user.role)) {
    return (
      <Card>
        <EmptyState title="Change orders carry prices and costs" hint="Your role does not include job financials." />
      </Card>
    );
  }
  return (
    <ChangeOrderList
      jobId={job.id}
      toolbar={
        <Link href={`/change-orders/new?job=${job.id}`} className="btn btn-primary">
          New change order
        </Link>
      }
    />
  );
}
