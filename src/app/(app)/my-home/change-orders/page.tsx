"use client";

import { useState } from "react";

import { ClientCopy, DecisionPanel } from "@/components/pkg/pkg_changes/ClientCopy";
import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, ErrorNote, Loading, PageHeader, StatusBadge, day, money } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { coApi } from "@/lib/pkg/pkg_changes";
import type { ClientView } from "@/types/pkg/pkg_changes";

/** CO-01 / POR-09: the homeowner reviews and approves (or declines) change orders. */
export default function MyChangeOrdersPage() {
  const list = useAsync(() => coApi.homeList(), []);
  const [open, setOpen] = useState<string | null>(null);
  const toast = useToast();

  if (list.loading && !list.data) return <Loading label="Loading your change orders" />;
  if (list.error) return <ErrorNote message={list.error} />;
  const rows = list.data ?? [];
  const waiting = rows.filter((r) => r.can_decide);
  const selected = rows.find((r) => r.id === open) ?? null;

  return (
    <>
      <PageHeader title="Change orders" subtitle="Review changes to your home's scope and price, and approve them with your signature." />
      {rows.length === 0 ? (
        <Card>
          <EmptyState title="No change orders yet" hint="When your builder sends a change order for your approval it appears here." />
        </Card>
      ) : selected ? (
        <>
          <div className="no-print mb-3">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(null)}>← All change orders</button>
          </div>
          <ClientCopy cv={selected} />
          <DecisionPanel
            cv={selected}
            onApprove={(b) => coApi.homeApprove(selected.id, b)}
            onDecline={(b) => coApi.homeDecline(selected.id, b)}
            onDone={(r) => {
              toast.success(r.outcome === "declined" ? "Change order declined" : r.outcome === "approved" ? "Change order approved" : "Your approval is recorded", r.outcome === "partially_approved" ? "Waiting on the other approvers." : undefined);
              list.reload();
            }}
          />
        </>
      ) : (
        <div className="space-y-3">
          {waiting.length > 0 && (
            <p className="text-sm font-semibold" style={{ color: "var(--fg-muted)" }}>Waiting for you ({waiting.length})</p>
          )}
          {rows.map((r) => (
            <Row key={r.id} r={r} onOpen={() => setOpen(r.id)} />
          ))}
        </div>
      )}
    </>
  );
}

function Row({ r, onOpen }: { r: ClientView; onOpen: () => void }) {
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-base font-semibold">{r.co_number}{r.title ? ` — ${r.title}` : ""}</div>
          <div className="text-sm" style={{ color: "var(--fg-muted)" }}>{r.job_name}</div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <StatusBadge status={r.status} />
            {r.can_decide && <Badge tone="warn">Needs your approval</Badge>}
            {r.approval_deadline && r.status === "pending_approval" && (
              <Badge tone={r.approval_overdue ? "danger" : "neutral"}>Respond by {day(r.approval_deadline)}</Badge>
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="tnum text-lg font-semibold">{money(r.total_price, 2)}</div>
          <button type="button" className="btn btn-primary btn-sm mt-1" onClick={onOpen}>
            {r.can_decide ? "Review & sign" : "View"}
          </button>
        </div>
      </div>
    </Card>
  );
}
