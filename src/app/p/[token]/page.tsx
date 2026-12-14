"use client";

/**
 * The client's proposal (SAL-02) — public, no login, outside the app shell.
 *
 * Reached only through the unguessable link the builder sent. The client reads the
 * branded proposal and either accepts it with a typed-name electronic signature (and
 * the binding disclaimer) or declines it with a reason. Viewing it records "Proposal
 * last viewed" for the builder.
 */

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { ProposalDocument } from "@/components/pkg/pkg_sales/ProposalDocument";
import { ApiError } from "@/lib/api";
import { publicSalesApi } from "@/lib/pkg/pkg_sales";
import type { PublicProposal } from "@/types/pkg/pkg_sales";

export default function ClientProposalPage() {
  const { token } = useParams<{ token: string }>();
  const [p, setP] = useState<PublicProposal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"idle" | "accept" | "decline">("idle");
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    publicSalesApi
      .proposal(token)
      .then((r) => live && setP(r))
      .catch((e) => {
        if (!live) return;
        const status = e instanceof ApiError ? e.status : 0;
        setError(
          status === 404
            ? "This proposal link is not valid. It may have been replaced by a newer one — check your latest email from your builder."
            : status === 410
              ? "This proposal link has expired. Ask your builder to send it again."
              : status === 429
                ? "Too many requests. Please wait a minute and refresh."
                : "We could not load this proposal. Please try again shortly.",
        );
      });
    return () => {
      live = false;
    };
  }, [token]);

  async function accept(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (name.trim().length < 2) return setFormError("Type your full name to sign.");
    if (!agree) return setFormError("Tick the box to confirm your electronic signature.");
    setBusy(true);
    try {
      setP(await publicSalesApi.accept(token, name.trim()));
      setMode("idle");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not record your acceptance.");
    } finally {
      setBusy(false);
    }
  }

  async function decline(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (reason.trim().length < 2) return setFormError("Let your builder know why, so they can follow up.");
    setBusy(true);
    try {
      setP(await publicSalesApi.decline(token, reason.trim()));
      setMode("idle");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not record your response.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen px-4 py-6 sm:py-10" style={{ background: "#f3f4f6", color: "#111827" }}>
      {error && (
        <div role="alert" className="mx-auto max-w-xl rounded-xl bg-white p-6 text-center text-sm shadow-sm">
          <h1 className="mb-2 text-lg font-semibold">Proposal unavailable</h1>
          <p>{error}</p>
        </div>
      )}
      {!error && !p && (
        <p className="py-20 text-center text-sm" style={{ color: "#6b7280" }}>
          Loading your proposal…
        </p>
      )}
      {p && (
        <div className="mx-auto max-w-3xl">
          <div className="no-print mb-3 flex justify-end">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg border bg-white px-3 py-1.5 text-sm"
              style={{ borderColor: "#d1d5db" }}
            >
              Print / save PDF
            </button>
          </div>
          <div className="print-area">
            <ProposalDocument p={p} />
          </div>

          {p.is_expired && (
            <div role="status" className="no-print mt-4 rounded-xl bg-white p-4 text-sm shadow-sm">
              This proposal expired on {p.valid_until}. Contact {p.company_name} for an updated proposal.
            </div>
          )}

          {p.can_respond && (
            <section className="no-print mt-4 rounded-xl bg-white p-5 shadow-sm" aria-label="Respond to this proposal">
              {mode === "idle" && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm">Ready to go ahead? Accept and sign online, or let us know if it is not right.</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setMode("decline")}
                      className="rounded-lg border px-4 py-2 text-sm"
                      style={{ borderColor: "#d1d5db" }}
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("accept")}
                      className="rounded-lg px-4 py-2 text-sm font-semibold text-white"
                      style={{ background: "#047857" }}
                    >
                      Accept proposal
                    </button>
                  </div>
                </div>
              )}

              {mode === "accept" && (
                <form onSubmit={accept} className="space-y-4">
                  <h2 className="text-base font-semibold">Accept &amp; sign</h2>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium">Type your full name</span>
                    <input
                      className="w-full rounded-lg border px-3 py-2 text-base"
                      style={{ borderColor: "#d1d5db", fontFamily: "cursive" }}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                      aria-label="Signature name"
                      maxLength={200}
                    />
                  </label>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                    <span>{p.disclaimer_text}</span>
                  </label>
                  {formError && (
                    <p role="alert" className="text-sm" style={{ color: "#b91c1c" }}>
                      {formError}
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setMode("idle")} className="rounded-lg border px-4 py-2 text-sm" style={{ borderColor: "#d1d5db" }}>
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                      style={{ background: "#047857" }}
                    >
                      {busy ? "Signing…" : "Sign and accept"}
                    </button>
                  </div>
                </form>
              )}

              {mode === "decline" && (
                <form onSubmit={decline} className="space-y-4">
                  <h2 className="text-base font-semibold">Decline this proposal</h2>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium">What would you like changed?</span>
                    <textarea
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                      style={{ borderColor: "#d1d5db" }}
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      aria-label="Reason for declining"
                      maxLength={1000}
                    />
                  </label>
                  {formError && (
                    <p role="alert" className="text-sm" style={{ color: "#b91c1c" }}>
                      {formError}
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setMode("idle")} className="rounded-lg border px-4 py-2 text-sm" style={{ borderColor: "#d1d5db" }}>
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                      style={{ background: "#b91c1c" }}
                    >
                      {busy ? "Sending…" : "Decline proposal"}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {p.status === "accepted" && (
            <p role="status" className="no-print mt-4 text-center text-sm" style={{ color: "#047857" }}>
              Thank you — {p.company_name} has been notified that you accepted.
            </p>
          )}
          {p.status === "declined" && (
            <p role="status" className="no-print mt-4 text-center text-sm" style={{ color: "#6b7280" }}>
              Thanks for letting us know — {p.company_name} will be in touch.
            </p>
          )}
        </div>
      )}
    </main>
  );
}
