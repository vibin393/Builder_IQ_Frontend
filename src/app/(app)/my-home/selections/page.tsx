"use client";

import { useState } from "react";

import { BlobImage } from "@/components/pkg/pkg_changes/common";
import { useToast } from "@/components/Toast";
import {
  Badge,
  Card,
  EmptyState,
  ErrorNote,
  Field,
  Loading,
  Modal,
  PageHeader,
  StatusBadge,
  day,
  money,
} from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { homeFileUrl, selApi } from "@/lib/pkg/pkg_changes";
import type { BoardChoice, BoardSelection } from "@/types/pkg/pkg_changes";

/**
 * The homeowner's selections: everything the builder has released (or sent for
 * approval), each with its menu of choices — photos, price, vendor and product
 * link — and the price against the allowance. The client picks a choice and
 * approves it with a typed signature. Never shows the builder's cost.
 */
export default function MySelectionsPage() {
  const sel = useAsync(() => selApi.homeBoard(), []);
  const toast = useToast();
  const [decision, setDecision] = useState<{ row: BoardSelection; mode: "approve" | "decline" } | null>(null);
  const [photo, setPhoto] = useState<BoardChoice | null>(null);

  if (sel.loading && !sel.data) return <Loading label="Loading your selections" />;
  if (sel.error) return <ErrorNote message={sel.error} />;

  const rows = sel.data ?? [];
  const open = rows.filter((r) => r.status === "pending" && r.approval_status !== "approved");
  const decided = rows.filter((r) => !open.includes(r));

  async function pick(c: BoardChoice) {
    try {
      await api.homeownerPickChoice(c.id);
      toast.success("Choice recorded", c.description);
      sel.reload();
    } catch (e) {
      toast.error("Could not record your choice", e instanceof Error ? e.message : undefined);
    }
  }

  return (
    <>
      <PageHeader title="My selections" subtitle="Choose the finishes for your home and approve them." />
      {rows.length === 0 ? (
        <Card>
          <EmptyState title="Nothing to choose right now" hint="When your builder releases selections for your home they appear here." />
        </Card>
      ) : (
        <>
          {open.length > 0 && (
            <Section title={`To choose / approve (${open.length})`}>
              {open.map((r) => <SelectionCard key={r.id} row={r} onPick={pick} onDecide={setDecision} onPhoto={setPhoto} />)}
            </Section>
          )}
          {decided.length > 0 && (
            <Section title={`Decided (${decided.length})`}>
              {decided.map((r) => <SelectionCard key={r.id} row={r} onPick={pick} onDecide={setDecision} onPhoto={setPhoto} />)}
            </Section>
          )}
        </>
      )}
      {decision && (
        <DecisionModal row={decision.row} mode={decision.mode} onClose={() => setDecision(null)} onDone={() => { setDecision(null); sel.reload(); }} />
      )}
      {photo && (
        <Modal open title={photo.description} onClose={() => setPhoto(null)}>
          <div className="grid gap-3">
            {photo.image_ids.map((id) => (
              <BlobImage key={id} load={() => homeFileUrl(id)} alt={photo.description} className="w-full rounded" style={{ objectFit: "contain", maxHeight: 480 }} />
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h2 className="mb-3 text-sm font-semibold" style={{ color: "var(--fg-muted)" }}>{title}</h2>
      <div className="grid gap-4">{children}</div>
    </div>
  );
}

function SelectionCard({
  row,
  onPick,
  onDecide,
  onPhoto,
}: {
  row: BoardSelection;
  onPick: (c: BoardChoice) => void;
  onDecide: (d: { row: BoardSelection; mode: "approve" | "decline" }) => void;
  onPhoto: (c: BoardChoice) => void;
}) {
  const canChoose = row.status === "pending" && row.approval_status !== "approved";
  const picked = row.choices.find((c) => c.is_selected);
  const deadline = row.approval_deadline ?? row.due_date;
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-base font-semibold">{row.title}</div>
          <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
            {[row.category, row.location, row.job_name].filter(Boolean).join(" · ")}
          </div>
          {row.description && <p className="mt-1 text-sm">{row.description}</p>}
        </div>
        <div className="flex flex-wrap gap-1">
          {row.approval_status !== "not_submitted" ? <StatusBadge status={row.approval_status} /> : <Badge tone="brand">Ready to choose</Badge>}
          {row.status === "confirmed" && <Badge tone="ok">Confirmed</Badge>}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-6 text-sm">
        <Stat label="Price" value={money(row.price, 2)} />
        {row.allowance_amount !== null && <Stat label="Allowance" value={money(row.allowance_amount, 2)} />}
        {row.remaining !== null && (
          <Stat
            label={Number(row.remaining) < 0 ? "Over allowance" : "Remaining"}
            value={<span style={{ color: Number(row.remaining) < 0 ? "var(--danger)" : undefined }}>{money(Math.abs(Number(row.remaining)), 2)}</span>}
          />
        )}
        {deadline && <Stat label="Please choose by" value={day(deadline)} />}
      </div>

      {row.choices.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label={`Choices for ${row.title}`}>
          {row.choices.map((c) => (
            <div key={c.id} className="rounded-md border p-3 text-sm" style={{ borderColor: c.is_selected ? "var(--brand)" : "var(--border)" }} data-testid="home-choice">
              {c.image_ids[0] && (
                <button type="button" className="mb-2 block w-full" onClick={() => onPhoto(c)} aria-label={`Photos of ${c.description}`}>
                  <BlobImage load={() => homeFileUrl(c.image_ids[0])} alt={c.description} className="h-36 w-full rounded" />
                </button>
              )}
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium">{c.description}</span>
                {c.is_selected && <Badge tone="ok">Selected</Badge>}
              </div>
              <div className="tnum">{money(c.price, 2)}</div>
              <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                {[c.vendor_name, c.model_sku].filter(Boolean).join(" · ")}
                {c.product_url && (
                  <> · <a href={c.product_url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--brand)" }}>View product</a></>
                )}
              </div>
              {c.details && <p className="mt-1 text-xs">{c.details}</p>}
              {canChoose && !c.is_selected && (
                <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => onPick(c)}>Choose this</button>
              )}
            </div>
          ))}
        </div>
      )}

      {row.buyer_signature && (
        <p className="mt-3 text-xs" style={{ color: "var(--fg-subtle)" }}>Signed “{row.buyer_signature}”{row.decided_at ? ` on ${day(row.decided_at)}` : ""}</p>
      )}
      {row.decline_reason && <p className="mt-2 text-xs" style={{ color: "var(--danger)" }}>Declined: {row.decline_reason}</p>}

      {canChoose && (row.choices.length === 0 || picked) && row.approval_status !== "declined" && (
        <div className="mt-4 flex gap-2">
          <button className="btn btn-primary" onClick={() => onDecide({ row, mode: "approve" })}>Approve{picked ? ` “${picked.description}”` : ""}</button>
          <button className="btn btn-ghost" onClick={() => onDecide({ row, mode: "decline" })}>Decline</button>
        </div>
      )}
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{label}</div>
      <div className="tnum font-medium">{value}</div>
    </div>
  );
}

function DecisionModal({ row, mode, onClose, onDone }: { row: BoardSelection; mode: "approve" | "decline"; onClose: () => void; onDone: () => void }) {
  const [signature, setSignature] = useState("");
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "approve") await api.homeownerApproveSelection(row.id, { signature, comment: comment || undefined });
      else await api.homeownerDeclineSelection(row.id, { reason, signature: signature || undefined, comment: comment || undefined });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record your decision");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title={`${mode === "approve" ? "Approve" : "Decline"}: ${row.title}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {mode === "decline" && (
          <Field label="Why are you declining?">
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} required placeholder="I'd like a different color" />
          </Field>
        )}
        <Field label={mode === "approve" ? "Type your full name to sign" : "Type your name (optional)"} hint={mode === "approve" ? "This is your signature on this selection." : undefined}>
          <input className="input" value={signature} onChange={(e) => setSignature(e.target.value)} required={mode === "approve"} autoComplete="name" />
        </Field>
        <Field label="Anything to add? (optional)">
          <input className="input" value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : mode === "approve" ? "Approve selection" : "Decline selection"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
