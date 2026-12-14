"use client";

/**
 * Public change order approval (CO-01): no login. The link carries an unguessable
 * per-approver token; the page shows the client copy only and records the
 * approver's typed-name signature.
 */

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { ClientCopy, DecisionPanel } from "@/components/pkg/pkg_changes/ClientCopy";
import { PrintButton } from "@/components/shared/PrintButton";
import { coApi } from "@/lib/pkg/pkg_changes";
import type { ClientView, DecisionResult } from "@/types/pkg/pkg_changes";

export default function PublicChangeOrderPage() {
  const { token } = useParams<{ token: string }>();
  const [cv, setCv] = useState<ClientView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<DecisionResult | null>(null);

  useEffect(() => {
    let alive = true;
    coApi
      .publicGet(token)
      .then((d) => alive && setCv(d))
      .catch((e) => alive && setError(e instanceof Error ? e.message : "This link is not valid."));
    return () => {
      alive = false;
    };
  }, [token]);

  return (
    <main className="min-h-screen px-4 py-6 sm:py-10" style={{ background: "var(--bg-subtle, #f5f5f4)" }}>
      {error ? (
        <div className="mx-auto max-w-lg rounded-lg border bg-white p-6 text-center" style={{ borderColor: "var(--border)" }} role="alert">
          <h1 className="mb-2 text-lg font-semibold">Change order unavailable</h1>
          <p className="text-sm" style={{ color: "var(--fg-muted)" }}>{error} Ask your builder to send you a new link.</p>
        </div>
      ) : !cv ? (
        <p className="text-center text-sm" style={{ color: "var(--fg-subtle)" }}>Loading change order…</p>
      ) : (
        <>
          <div className="no-print mx-auto mb-3 flex max-w-3xl justify-end">
            <PrintButton label="Print / PDF" />
          </div>
          {done && (
            <div className="no-print mx-auto mb-3 max-w-3xl rounded-lg px-4 py-3 text-sm" role="status"
              style={{ background: done.outcome === "declined" ? "var(--danger-soft)" : "var(--ok-soft)", color: done.outcome === "declined" ? "var(--danger)" : "var(--ok)" }}>
              {done.outcome === "declined"
                ? "Thank you. You declined this change order and your builder has been told."
                : done.outcome === "approved"
                  ? "Thank you. The change order is approved and your builder has been told."
                  : "Thank you. Your approval is recorded; we are waiting on the other approvers."}
            </div>
          )}
          <ClientCopy cv={cv} />
          <DecisionPanel
            cv={cv}
            onApprove={(b) => coApi.publicApprove(token, b)}
            onDecline={(b) => coApi.publicDecline(token, b)}
            onDone={(r) => {
              setDone(r);
              setCv(r.change_order);
            }}
          />
        </>
      )}
    </main>
  );
}
