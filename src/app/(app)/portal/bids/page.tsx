"use client";

/**
 * Trade portal — Bids (BID-01): the bid requests a sub/vendor has been invited to.
 * Price the package (one amount or line by line), add notes and files, or decline.
 */

import { PortalBidCard } from "@/components/pkg/pkg_finance/PortalParts";
import { Card, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";

export default function PortalBidsPage() {
  const bids = useAsync(() => fin.portalBids(), []);
  const rows = bids.data ?? [];
  const open = rows.filter((b) => b.can_respond);
  const done = rows.filter((b) => !b.can_respond);
  return (
    <>
      <PageHeader title="Bid requests" subtitle="Packages the builder has invited you to price. Submit your bid before the deadline, or decline." />
      {bids.error && <ErrorNote message={bids.error} />}
      {bids.loading ? <Loading /> : rows.length === 0 ? (
        <Card><p className="py-8 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>No bid requests yet.</p></Card>
      ) : (
        <div className="space-y-4">
          {open.map((b) => <PortalBidCard key={`${b.id}-${b.status}-${b.amount}`} bid={b} onChanged={bids.reload} />)}
          {done.length > 0 && <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--fg-subtle)" }}>Closed or decided</h2>}
          {done.map((b) => <PortalBidCard key={`${b.id}-${b.status}`} bid={b} onChanged={bids.reload} />)}
        </div>
      )}
    </>
  );
}
