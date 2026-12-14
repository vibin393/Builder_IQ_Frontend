"use client";

/**
 * One lead proposal: the builder's worksheet (SAL-04), the client document (SAL-01),
 * a print/PDF preview of exactly what the client sees, and sending it for online
 * acceptance (SAL-02) with its status, last-viewed and signature trail.
 */

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { Attachments } from "@/components/files/Attachments";
import { useConfirm } from "@/components/feedback";
import { ProposalDocument } from "@/components/pkg/pkg_sales/ProposalDocument";
import { ProposalWorksheet } from "@/components/pkg/pkg_sales/ProposalWorksheet";
import { PrintButton } from "@/components/shared/PrintButton";
import { RecordHistory } from "@/components/shared/RecordHistory";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorNote, Field, Loading, Modal, PageHeader, Tabs, day, money } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { salesProposalsApi, salesSettingsApi, salesLeadsApi, type SalesProposal } from "@/lib/pkg/pkg_sales";
import type { ProposalColumn } from "@/types/pkg/pkg_sales";

type Tab = "worksheet" | "document" | "preview";
const TABS: readonly Tab[] = ["worksheet", "document", "preview"] as const;

const COLUMN_LABEL: Record<ProposalColumn, string> = {
  item_title: "Item title",
  description: "Description",
  cost_code: "Cost code",
  qty_unit: "Qty / unit",
  unit_price: "Unit price",
  price: "Price",
};

function when(v: string | null) {
  return v ? new Date(v).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "—";
}

export default function ProposalPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [tab, setTab] = useState<Tab>("worksheet");
  const proposal = useAsync(() => salesProposalsApi.get(id), [id]);
  const settings = useAsync(() => salesSettingsApi.get(), []);
  const preview = useAsync(() => (tab === "preview" ? salesProposalsApi.preview(id) : Promise.resolve(null)), [id, tab, proposal.data]);
  const lead = useAsync(
    () => (proposal.data ? salesLeadsApi.get(proposal.data.lead_id) : Promise.resolve(null)),
    [proposal.data?.lead_id],
  );
  const [sendOpen, setSendOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  if (proposal.loading && !proposal.data) return <Loading label="Loading proposal" />;
  if (proposal.error) return <ErrorNote message={proposal.error} />;
  const p = proposal.data;
  if (!p) return null;
  const locked = p.status === "accepted" || p.status === "declined";

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      proposal.reload();
    } catch (e) {
      toast.error("That did not go through", e instanceof Error ? e.message : undefined);
    }
  };

  return (
    <>
      <PageHeader
        title={p.title}
        subtitle={`Proposal for ${p.lead_name}${p.valid_until ? ` · valid until ${day(p.valid_until)}` : ""}`}
        action={
          <div className="flex flex-wrap gap-2 no-print">
            <Link href={`/leads/${p.lead_id}`} className="btn btn-ghost">
              Open lead
            </Link>
            {!locked && (
              <Button variant="primary" onClick={() => setSendOpen(true)}>
                {p.status === "sent" ? "Re-send to client" : "Send to client"}
              </Button>
            )}
            {p.status === "sent" && (
              <>
                <Button variant="ghost" onClick={() => act(() => salesProposalsApi.accept(p.id), "Marked accepted")}>
                  Mark accepted
                </Button>
                <Button variant="ghost" onClick={() => act(() => salesProposalsApi.decline(p.id), "Marked declined")}>
                  Mark declined
                </Button>
              </>
            )}
            <Button
              variant="danger"
              onClick={() =>
                confirm({
                  title: `Delete "${p.title}"?`,
                  body: "The proposal and its line items are removed. A client link already sent stops working.",
                  confirmLabel: "Delete",
                  tone: "danger",
                  onConfirm: async () => {
                    try {
                      await salesProposalsApi.remove(p.id);
                      toast.success("Proposal deleted");
                      router.push("/sales");
                    } catch (e) {
                      toast.error("Could not delete", e instanceof Error ? e.message : undefined);
                    }
                  },
                })
              }
            >
              Delete
            </Button>
          </div>
        }
      />

      <div className="no-print mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>Status</div>
          <div className="mt-1 flex items-center gap-2">
            <Badge tone={p.status === "accepted" ? "ok" : p.status === "declined" ? "danger" : p.status === "sent" ? "brand" : "neutral"}>
              {p.is_expired ? "expired" : p.status}
            </Badge>
            {p.sent_on && <span className="text-xs" style={{ color: "var(--fg-muted)" }}>sent {day(p.sent_on)}</span>}
          </div>
          {p.sent_to_email && <div className="mt-1 truncate text-xs" style={{ color: "var(--fg-muted)" }}>to {p.sent_to_email}</div>}
        </Card>
        <Card>
          <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>Proposal last viewed</div>
          <div className="mt-1 text-sm font-medium" data-testid="last-viewed">{when(p.last_viewed_at)}</div>
          <div className="text-xs" style={{ color: "var(--fg-muted)" }}>{p.view_count} view{p.view_count === 1 ? "" : "s"} by the client</div>
        </Card>
        <Card>
          <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>Client price</div>
          <div className="mt-1 text-lg font-semibold tnum">{money(p.total, 2)}</div>
          <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
            cost {money(p.total_cost, 2)} · profit {money(p.total_profit, 2)} · margin {Number(p.margin_percent).toFixed(1)}%
          </div>
        </Card>
        <Card>
          <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>Client response</div>
          {p.status === "accepted" ? (
            <div className="mt-1 text-sm" data-testid="accepted-by">
              Signed by <strong>{p.accepted_by_name ?? "staff"}</strong>
              <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
                {when(p.accepted_at)}
                {p.accepted_ip ? ` · IP ${p.accepted_ip}` : ""}
              </div>
            </div>
          ) : p.status === "declined" ? (
            <div className="mt-1 text-sm">Declined{p.decline_reason ? `: ${p.decline_reason}` : ""}</div>
          ) : (
            <div className="mt-1 text-sm" style={{ color: "var(--fg-muted)" }}>{p.has_client_link ? "Awaiting the client" : "Not sent yet"}</div>
          )}
        </Card>
      </div>

      {link && (
        <div className="no-print mb-5 rounded-[var(--radius)] px-4 py-3 text-sm" style={{ background: "var(--ok-soft)", color: "var(--ok)" }}>
          <div className="font-semibold">Client link (copy it now — it is not shown again):</div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <code className="break-all" data-testid="client-link">{link}</code>
            <button className="btn btn-sm btn-ghost" onClick={() => navigator.clipboard?.writeText(link).then(() => toast.success("Link copied"))}>
              Copy
            </button>
            <a className="btn btn-sm btn-ghost" href={link} target="_blank" rel="noreferrer">
              Open
            </a>
          </div>
        </div>
      )}

      <div className="no-print">
        <Tabs tabs={TABS} active={tab} onChange={setTab} />
      </div>

      {tab === "worksheet" && (
        <ProposalWorksheet proposal={p} settings={settings.data} locked={locked} onChange={() => proposal.reload()} />
      )}

      {tab === "document" && (
        <DocumentEditor p={p} locked={locked} defaults={settings.data?.display_columns ?? []} onSaved={() => proposal.reload()} />
      )}

      {tab === "preview" && (
        <div className="no-print mb-3 flex items-center justify-between gap-2">
          <span className="text-sm" style={{ color: "var(--fg-muted)" }}>
            Exactly what the client sees. Print it, or save it as a PDF from the print dialog.
          </span>
          <PrintButton label="Print / PDF" />
        </div>
      )}
      {tab === "preview" &&
        (preview.loading || !preview.data ? (
          <Loading variant="text" label="Rendering" />
        ) : (
          <div className="print-area">
            <ProposalDocument p={preview.data} />
          </div>
        ))}

      {tab !== "preview" && (
        <div className="no-print mt-6 space-y-6">
          <Card>
            <Attachments entityType="lead_proposal" entityId={p.id} title="Attachments" />
          </Card>
          <RecordHistory entityType="lead_proposal" entityId={p.id} />
        </div>
      )}

      {sendOpen && (
        <SendModal
          p={p}
          defaultEmail={lead.data?.email ?? ""}
          onClose={() => setSendOpen(false)}
          onSent={(sent) => {
            setSendOpen(false);
            if (sent.client_token) setLink(`${window.location.origin}/p/${sent.client_token}`);
            proposal.reload();
          }}
        />
      )}
      {dialog}
    </>
  );
}

function SendModal({
  p,
  defaultEmail,
  onClose,
  onSent,
}: {
  p: SalesProposal;
  defaultEmail: string;
  onClose: () => void;
  onSent: (p: SalesProposal) => void;
}) {
  const toast = useToast();
  const [email, setEmail] = useState(p.sent_to_email ?? defaultEmail);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const sent = await salesProposalsApi.send(p.id, { email: email.trim() || undefined, message: message.trim() || undefined });
      toast.success("Proposal sent", email ? `Emailed to ${email}.` : "Copy the client link below.");
      onSent(sent);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title="Send proposal to the client" onClose={onClose}>
      <form onSubmit={send} className="space-y-4">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          The client gets a private link to review and accept the proposal online with an electronic signature.
          {p.status === "sent" ? " Re-sending issues a new link; the previous one stops working." : ""}
        </p>
        <Field label="Client email">
          <input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="client@example.com" />
        </Field>
        <Field label="Message (optional)">
          <textarea className="input" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Sending…" : "Send"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DocumentEditor({
  p,
  locked,
  defaults,
  onSaved,
}: {
  p: SalesProposal;
  locked: boolean;
  defaults: ProposalColumn[];
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    intro_text: p.intro_text ?? "",
    closing_text: p.closing_text ?? "",
    release_text: p.release_text ?? "",
  });
  const [cols, setCols] = useState<ProposalColumn[] | null>(p.display_columns);
  const effective = useMemo(() => cols ?? defaults, [cols, defaults]);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await salesProposalsApi.update(p.id, {
        intro_text: form.intro_text || null,
        closing_text: form.closing_text || null,
        release_text: form.release_text || null,
        display_columns: cols,
      });
      toast.success("Proposal document saved");
      onSaved();
    } catch (e) {
      toast.error("Could not save", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Client document">
      <div className="space-y-4">
        <Field label="Introductory text">
          <textarea className="input" rows={4} disabled={locked} value={form.intro_text} onChange={(e) => setForm({ ...form, intro_text: e.target.value })} />
        </Field>
        <Field label="Closing text">
          <textarea className="input" rows={3} disabled={locked} value={form.closing_text} onChange={(e) => setForm({ ...form, closing_text: e.target.value })} />
        </Field>
        <Field label="Release text" hint="Terms, exclusions, payment schedule — shown in small print.">
          <textarea className="input" rows={3} disabled={locked} value={form.release_text} onChange={(e) => setForm({ ...form, release_text: e.target.value })} />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">What the client sees</legend>
          <div className="flex flex-wrap gap-4 text-sm">
            {(Object.keys(COLUMN_LABEL) as ProposalColumn[]).map((c) => (
              <label key={c} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={locked}
                  checked={effective.includes(c)}
                  onChange={(e) => {
                    const next = e.target.checked ? [...effective, c] : effective.filter((x) => x !== c);
                    setCols(next.length ? next : effective);
                  }}
                />
                {COLUMN_LABEL[c]}
              </label>
            ))}
          </div>
          {cols && (
            <button type="button" className="btn btn-sm btn-ghost mt-2" disabled={locked} onClick={() => setCols(null)}>
              Use company default
            </button>
          )}
        </fieldset>
        {!locked && (
          <div className="flex justify-end">
            <Button variant="primary" onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Save document"}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
