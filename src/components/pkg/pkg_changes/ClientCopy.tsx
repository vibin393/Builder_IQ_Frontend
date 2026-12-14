"use client";

/**
 * The client copy of a change order (CO-03): branded header, job and client,
 * scope of work, line items as the builder chose to display them, total, terms and
 * the approval wording. One component renders the staff "Client preview" tab, the
 * homeowner portal and the public approval link, so all three always agree.
 * Printable: wrapped in `.print-area`.
 */

import { useState } from "react";

import { Button } from "@/components/Button";
import { Badge, ErrorNote, Field, StatusBadge, day, money } from "@/components/ui";
import type { ClientView, DecisionResult } from "@/types/pkg/pkg_changes";

import { SafeHtml, errText } from "./common";

export function ClientCopy({ cv }: { cv: ClientView }) {
  const show = new Set(cv.display_options);
  const groups: { name: string | null; lines: ClientView["lines"] }[] = [];
  for (const ln of cv.lines) {
    const last = groups[groups.length - 1];
    if (last && last.name === ln.group_name) last.lines.push(ln);
    else groups.push({ name: ln.group_name, lines: [ln] });
  }
  const cols = [
    show.has("code") && "Code",
    show.has("item_title") && "Item",
    show.has("description") && "Description",
    show.has("price") && "Qty",
    show.has("price") && "Unit price",
    show.has("total") && "Total",
  ].filter(Boolean) as string[];

  return (
    <article className="print-area mx-auto max-w-3xl rounded-lg border bg-white p-5 text-sm sm:p-8" style={{ borderColor: "var(--border)", color: "#111" }} data-testid="co-client-copy">
      <header className="mb-6 text-center">
        {cv.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cv.logo_url} alt={cv.company_name} className="mx-auto mb-2 max-h-20" />
        ) : (
          <div className="mb-1 text-2xl font-bold tracking-wide" style={{ fontFamily: "var(--font-brand)", color: "var(--brand, #c2410c)" }}>
            {cv.company_name}
          </div>
        )}
        {cv.license_number && <div className="text-xs">Lic {cv.license_number}</div>}
        <div className="mt-2 flex flex-wrap justify-center gap-x-4 text-xs" style={{ color: "#444" }}>
          {cv.company_address && <span>{cv.company_address}</span>}
          {cv.company_phone && <span>Phone: {cv.company_phone}</span>}
        </div>
      </header>

      <section className="mb-5 grid gap-4 sm:grid-cols-2">
        <div>
          <div className="font-semibold">{cv.job_name}</div>
          {cv.client_names.length > 0 && <div className="font-semibold">{cv.client_names.join(" & ")}</div>}
          {cv.job_address && (
            <div className="mt-2">
              <div className="text-xs" style={{ color: "#555" }}>Job address</div>
              <div>{cv.job_address}</div>
            </div>
          )}
        </div>
        <div className="sm:text-right">
          <div className="text-lg font-semibold">Change Order {cv.co_number}</div>
          {cv.title && <div className="font-medium">{cv.title}</div>}
          <div className="mt-1 flex flex-wrap gap-1.5 sm:justify-end">
            <StatusBadge status={cv.status} />
            {cv.approval_deadline && (
              <Badge tone={cv.approval_overdue ? "danger" : "neutral"}>
                {cv.approval_overdue ? "Overdue" : "Respond by"} {day(cv.approval_deadline)}
              </Badge>
            )}
          </div>
        </div>
      </section>

      <p className="mb-4 whitespace-pre-line">{cv.description}</p>
      {cv.scope_of_work && (
        <section className="mb-4">
          <h3 className="mb-1 font-semibold">Scope of work</h3>
          <SafeHtml html={cv.scope_of_work} />
        </section>
      )}

      {!cv.flat_fee && cv.lines.length > 0 && cols.length > 0 && (
        <div className="mb-4 overflow-x-auto">
          <table className="w-full text-left text-sm" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #ccc" }}>
                {cols.map((c) => (
                  <th key={c} className={`py-1.5 pr-2 font-semibold ${["Qty", "Unit price", "Total"].includes(c) ? "text-right" : ""}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((g, gi) => (
                <GroupRows key={gi} name={g.name} lines={g.lines} show={show} span={cols.length} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mb-4 flex justify-end border-t pt-3" style={{ borderColor: "#ddd" }}>
        <div className="text-base">
          <span className="mr-4 font-semibold">Total price:</span>
          <span className="tnum font-semibold" data-testid="co-total">{money(cv.total_price, 2)}</span>
        </div>
      </div>
      {cv.schedule_days !== 0 && (
        <p className="mb-3">
          Schedule impact: <strong>{cv.schedule_days > 0 ? "+" : ""}{cv.schedule_days} day{Math.abs(cv.schedule_days) === 1 ? "" : "s"}</strong>
        </p>
      )}
      {cv.client_notes && <p className="mb-3 whitespace-pre-line">{cv.client_notes}</p>}
      <p className="mb-4">{cv.approval_wording}</p>
      {cv.terms && (
        <section className="mb-4">
          <h3 className="mb-1 font-semibold">Terms &amp; Conditions</h3>
          <p className="whitespace-pre-line text-xs" style={{ color: "#333" }}>{cv.terms}</p>
        </section>
      )}
      {cv.approvers.length > 0 && (
        <section className="border-t pt-3" style={{ borderColor: "#ddd" }}>
          <h3 className="mb-2 font-semibold">Approvals</h3>
          <ul className="space-y-1">
            {cv.approvers.map((a, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <span>{a.name}</span>
                <StatusBadge status={a.status} />
                {a.signature && (
                  <span className="text-xs" style={{ color: "#555" }}>
                    signed “{a.signature}”{a.decided_at ? ` on ${day(a.decided_at)}` : ""}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function GroupRows({ name, lines, show, span }: { name: string | null; lines: ClientView["lines"]; show: Set<string>; span: number }) {
  return (
    <>
      {name && (
        <tr>
          <td colSpan={span} className="pt-3 pb-1 font-semibold" style={{ color: "#333" }}>
            {name}
          </td>
        </tr>
      )}
      {lines.map((l, i) => (
        <tr key={i} style={{ borderBottom: "1px solid #eee" }}>
          {show.has("code") && <td className="py-1.5 pr-2">{l.code}</td>}
          {show.has("item_title") && <td className="py-1.5 pr-2">{l.item_title}</td>}
          {show.has("description") && <td className="py-1.5 pr-2">{l.description}</td>}
          {show.has("price") && <td className="tnum py-1.5 pr-2 text-right">{l.quantity ? `${Number(l.quantity)}${l.unit ? ` ${l.unit}` : ""}` : ""}</td>}
          {show.has("price") && <td className="tnum py-1.5 pr-2 text-right">{money(l.unit_price, 2)}</td>}
          {show.has("total") && <td className="tnum py-1.5 text-right">{money(l.total, 2)}</td>}
        </tr>
      ))}
    </>
  );
}

/** Approve / decline with a typed-name e-signature (portal and public link). */
export function DecisionPanel({
  cv,
  onApprove,
  onDecline,
  onDone,
}: {
  cv: ClientView;
  onApprove: (body: { signature: string; comment?: string | null }) => Promise<DecisionResult>;
  onDecline: (body: { signature: string; comment: string }) => Promise<DecisionResult>;
  onDone: (r: DecisionResult) => void;
}) {
  const [mode, setMode] = useState<"approve" | "decline" | null>(null);
  const [signature, setSignature] = useState("");
  const [comment, setComment] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (cv.me && cv.me.status !== "pending") {
    return (
      <div className="no-print mx-auto mt-4 max-w-3xl rounded-lg px-4 py-3 text-sm" style={{ background: cv.me.status === "approved" ? "var(--ok-soft)" : "var(--danger-soft)", color: cv.me.status === "approved" ? "var(--ok)" : "var(--danger)" }} role="status">
        You {cv.me.status} this change order{cv.me.decided_at ? ` on ${day(cv.me.decided_at)}` : ""}
        {cv.me.signature ? `, signed “${cv.me.signature}”` : ""}.
      </div>
    );
  }
  if (!cv.can_decide) {
    return cv.status === "pending_approval" ? null : (
      <div className="no-print mx-auto mt-4 max-w-3xl text-center text-sm" style={{ color: "var(--fg-subtle)" }}>
        This change order is {cv.status.replace("_", " ")}.
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r =
        mode === "approve"
          ? await onApprove({ signature: signature.trim(), comment: comment.trim() || null })
          : await onDecline({ signature: signature.trim(), comment: comment.trim() });
      setMode(null);
      onDone(r);
    } catch (err) {
      setError(errText(err, "Could not record your decision"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="no-print mx-auto mt-4 max-w-3xl rounded-lg border p-4" style={{ borderColor: "var(--border)", background: "var(--bg, #fff)" }}>
      {!mode ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            {cv.me ? `${cv.me.name}, ` : ""}please review and respond to this change order.
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setMode("decline")}>
              Decline
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setMode("approve")}>
              Approve
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <h3 className="font-semibold">{mode === "approve" ? "Approve change order" : "Decline change order"} {cv.co_number}</h3>
          {mode === "decline" && (
            <Field label="Why are you declining?">
              <textarea className="input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} required maxLength={1000} />
            </Field>
          )}
          <Field label="Type your full name to sign" hint="Your typed name is your electronic signature on this decision.">
            <input className="input" value={signature} onChange={(e) => setSignature(e.target.value)} required minLength={2} maxLength={200} autoComplete="name" />
          </Field>
          {mode === "approve" && (
            <>
              <Field label="Comment (optional)">
                <input className="input" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} />
              </Field>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
                <span>
                  I approve this change order for {money(cv.total_price, 2)} and agree to the terms above.
                </span>
              </label>
            </>
          )}
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setMode(null)}>
              Cancel
            </button>
            <Button type="submit" variant={mode === "approve" ? "primary" : "danger"} loading={busy} disabled={mode === "approve" && !agree}>
              {mode === "approve" ? "Sign and approve" : "Sign and decline"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
