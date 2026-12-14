"use client";

/**
 * One lead, in full.
 *
 * The list is for scanning a pipeline; this is for working one person, and it
 * answers a different question - "what do I need to know before I ring them". So
 * the layout follows a phone call rather than the database:
 *
 *  - **the header carries what you say out loud**: their name, whether they are
 *    hot, whether they can actually buy, and the number to dial.
 *  - **the trail is the main column**, because the first thing anybody does before
 *    ringing is read what happened last time. Logging a touch sits at the top of
 *    it rather than in a separate card, since reading and adding are one motion.
 *  - **what they want and whether they can pay are side panels**, read once and
 *    referred back to.
 *  - **the endings are explained, not just flagged.** A lost lead shows the reason
 *    and who won it; a converted one shows what its source is now attributed to.
 */

import { Attachments } from "@/components/files/Attachments";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { ActivityModal, ActivityTable } from "@/components/pkg/pkg_sales/Activities";
import { ContactPicker, CreateJobModal, SalespeopleEditor, TagEditor } from "@/components/pkg/pkg_sales/LeadTools";
import { CustomFields } from "@/components/shared/CustomFields";
import { LeadSalesInfo } from "@/components/salesdesk/LeadSalesInfo";
import { LeadSetupPanel } from "@/components/setupplus/Questions";
import { RecordComments } from "@/components/shared/RecordComments";
import { RecordHistory } from "@/components/shared/RecordHistory";
import {
  activityTemplatesApi,
  activityTypesApi,
  leadActivitiesApi,
  salesLeadsApi,
  salesProposalsApi,
  STATUS_LABEL,
  US_STATES,
  type SalesLead,
} from "@/lib/pkg/pkg_sales";
import type { ActivityRow } from "@/types/pkg/pkg_sales";

import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import {
  Badge,
  Card,
  ErrorNote,
  Field,
  Loading,
  Menu,
  Modal,
  PageHeader,
  StatusBadge,
  day,
  money,
  titleCase,
} from "@/components/ui";
import { api } from "@/lib/api";
import { byId, useAsync } from "@/lib/hooks";
import type { ActivityType, LeadRating, LeadSource } from "@/types/api";

const TOUCHES: { type: ActivityType; label: string }[] = [
  { type: "call", label: "Call" },
  { type: "email", label: "Email" },
  { type: "text", label: "Text" },
  { type: "visit", label: "Site visit" },
  { type: "appointment", label: "Appointment" },
  { type: "note", label: "Note" },
];

const SOURCES: LeadSource[] = [
  "website",
  "walk_in",
  "referral",
  "realtor",
  "portal",
  "campaign",
  "signage",
  "social",
  "event",
  "other",
];

function ratingColour(rating: LeadRating) {
  return rating === "hot" ? "var(--danger)" : rating === "warm" ? "var(--warn)" : "var(--fg-subtle)";
}

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { confirm, dialog: confirmDialog } = useConfirm();

  const router = useRouter();
  const lead = useAsync(() => salesLeadsApi.get(id), [id]);
  const activities = useAsync(() => api.listLeadActivities(id), [id]);
  const scheduled = useAsync(() => leadActivitiesApi.list({ lead_id: id, completed: false }), [id]);
  const proposals = useAsync(() => salesProposalsApi.list({ lead_id: id }), [id]);
  const types = useAsync(() => activityTypesApi.list(), []);
  const templates = useAsync(() => activityTemplatesApi.list(), []);
  const dupes = useAsync(() => api.leadDuplicates(id), [id]);
  const communities = useAsync(() => api.listCommunities(), []);
  const realtors = useAsync(() => api.listRealtors(), []);
  const staff = useAsync(() => api.listUsers().then((p) => p.items), []);

  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<
    | { kind: "activity"; row?: ActivityRow; completed?: boolean }
    | { kind: "contact" }
    | { kind: "salespeople" }
    | { kind: "job" }
    | { kind: "template" }
    | { kind: "noOpp" }
    | null
  >(null);

  if (lead.loading) return <Loading label="Loading lead" />;
  if (lead.error) return <ErrorNote message={lead.error} />;
  if (!lead.data) return null;

  const l = lead.data;
  const comm = byId(communities.data);
  const agents = byId(realtors.data);
  const people = byId(staff.data);

  const refresh = () => {
    lead.reload();
    activities.reload();
    dupes.reload();
    scheduled.reload();
    proposals.reload();
  };
  const accepted = (proposals.data ?? []).find((p) => p.status === "accepted") ?? null;
  const canCreateJob =
    !l.job_id &&
    (["qualified", "appointment", "converted"].includes(l.status) || accepted !== null);
  async function newProposal() {
    try {
      const p = await salesProposalsApi.create({ lead_id: id, title: `${l.display_title} proposal` });
      router.push(`/proposals/${p.id}`);
    } catch (e) {
      toast.error("Could not create the proposal", e instanceof Error ? e.message : undefined);
    }
  }

  const act = async (done: string, fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      refresh();
    } catch (err) {
      toast.error(
        "That did not go through",
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setBusy(false);
    }
  };

  /* Same rule as the list: an action that would always be refused is not offered,
     so no button here exists only to produce an error message. */
  const actions: { label: string; run: () => void; tone?: "danger" }[] = [];
  if (l.is_open) {
    actions.push({ label: "Schedule activity", run: () => setModal({ kind: "activity" }) });
    actions.push({ label: "Log completed activity", run: () => setModal({ kind: "activity", completed: true }) });
    actions.push({ label: "Apply activity template", run: () => setModal({ kind: "template" }) });
    if (l.status === "new" || l.status === "on_hold")
      actions.push({
        label: l.status === "on_hold" ? "Resume (contacted)" : "Mark contacted",
        run: () => act("Marked contacted", () => api.setLeadStatus(id, { status: "contacted" })),
      });
    if (l.status !== "on_hold")
      actions.push({
        label: "Put on hold",
        run: () => act("Put on hold", () => api.setLeadStatus(id, { status: "on_hold" as never })),
      });
    if (l.status === "new" || l.status === "contacted" || l.status === "on_hold")
      actions.push({
        label: "Qualify",
        run: () => act("Qualified", () => api.setLeadStatus(id, { status: "qualified" })),
      });
    if (l.status === "contacted" || l.status === "qualified")
      actions.push({
        label: "Book appointment",
        run: () =>
          act("Appointment booked", () => api.setLeadStatus(id, { status: "appointment" })),
      });
    if (l.status === "qualified" || l.status === "appointment")
      actions.push({
        label: "Convert to buyer",
        run: () =>
          confirm({
            title: `Convert ${l.full_name} to a buyer?`,
            body: "This creates the buyer record the contract is written against, and keeps the link back to this lead so the sale can be traced to its source. The lead stops being worked.",
            confirmLabel: "Convert",
            onConfirm: () => act("Converted to buyer", () => api.convertLead(id)),
          }),
      });
    for (const r of ["hot", "warm", "cold"] as LeadRating[])
      if (l.rating !== r)
        actions.push({
          label: `Rate ${r}`,
          run: () => act(`Rated ${r}`, () => api.setLeadRating(id, r)),
        });
    actions.push({ label: "No opportunity…", tone: "danger", run: () => setModal({ kind: "noOpp" }) });
    actions.push({
      label: "Archive as junk",
      tone: "danger",
      run: () =>
        confirm({
          title: `Archive ${l.full_name}?`,
          body: "For bot submissions and wrong numbers. The record is kept and can be restored from here afterwards.",
          confirmLabel: "Archive",
          tone: "danger",
          onConfirm: () => act("Archived", () => api.archiveLead(id, "Junk enquiry")),
        }),
    });
  } else if (l.status === "lost" || l.status === "no_opportunity") {
    actions.push({
      label: "Reopen",
      run: () => act("Reopened", () => api.reopenLead(id, "Came back to us")),
    });
  }
  if (l.is_archived)
    actions.push({
      label: "Restore from archive",
      run: () => act("Restored", () => api.restoreLead(id)),
    });

  return (
    <>
      <PageHeader
        title={l.display_title}
        subtitle={
          [l.display_title !== l.full_name ? l.full_name : null, l.email, l.mobile ?? l.phone, [l.city, l.state].filter(Boolean).join(", ")]
            .filter(Boolean)
            .join(" · ") || "No contact details on file"
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/leads" className="btn btn-ghost">
              All leads
            </Link>
            <button className="btn btn-ghost" onClick={() => setEditing(true)}>
              Edit
            </button>
            {l.is_open && (
              <button
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => act("Assigned to you", () => api.claimLead(id))}
              >
                {l.assigned_to_id ? "Take over" : "Claim"}
              </button>
            )}
            {canCreateJob && (
              <button className="btn btn-primary" onClick={() => setModal({ kind: "job" })}>
                Create job
              </button>
            )}
            {l.job_id && (
              <Link href={`/jobs/${l.job_id}`} className="btn btn-ghost">
                Related job
              </Link>
            )}
            <Menu label={busy ? "Working…" : "Actions"} items={actions} disabled={busy} />
          </div>
        }
      />

      {/* The state of the lead said in one line, rather than inferred from badges
          scattered over three cards. */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <StatusBadge status={l.status} />
        <span className="text-sm" style={{ color: "var(--fg-muted)" }}>
          {STATUS_LABEL[l.status] && STATUS_LABEL[l.status].toLowerCase() !== l.status.replace("_", " ") ? STATUS_LABEL[l.status] : ""}
        </span>
        {l.rating && (
          <span className="inline-flex items-center gap-1.5 text-sm">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: ratingColour(l.rating) }}
            />
            {titleCase(l.rating)}
          </span>
        )}
        {l.is_prequalified && <Badge tone="ok">Prequalified</Badge>}
        {l.is_contingent && <Badge tone="warn">Has a home to sell</Badge>}
        {l.follow_up_overdue && <Badge tone="danger">Follow-up overdue</Badge>}
        {l.is_archived && <Badge tone="neutral">Archived</Badge>}
        {l.days_since_contact !== null && (
          <span className="text-sm" style={{ color: "var(--fg-muted)" }}>
            Last contacted {l.days_since_contact} day{l.days_since_contact === 1 ? "" : "s"} ago
          </span>
        )}
      </div>

      {/* How it ended, and why. A status badge alone throws away the only part
          anybody needs six months later. */}
      {l.status === "lost" && (
        <div
          className="mb-5 rounded-[var(--radius)] px-4 py-3 text-sm"
          style={{ background: "var(--danger-soft)", color: "var(--danger)" }}
        >
          <strong>Lost{l.lost_on ? ` on ${day(l.lost_on)}` : ""}.</strong> {l.lost_reason}
          {l.lost_to && ` Went to ${l.lost_to}.`}
        </div>
      )}
      {l.status === "no_opportunity" && (
        <div className="mb-5 rounded-[var(--radius)] px-4 py-3 text-sm" style={{ background: "var(--neutral-soft)", color: "var(--fg-muted)" }}>
          <strong>No opportunity{l.lost_on ? ` (closed ${day(l.lost_on)})` : ""}.</strong> {l.lost_reason ?? ""}
        </div>
      )}
      {l.job_id && (
        <div className="mb-5 rounded-[var(--radius)] px-4 py-3 text-sm" style={{ background: "var(--ok-soft)", color: "var(--ok)" }} data-testid="sold-banner">
          <strong>Sold{l.sold_on ? ` on ${day(l.sold_on)}` : ""}.</strong> Related job:{" "}
          <Link href={`/jobs/${l.job_id}`} className="underline">
            open the job
          </Link>
          .
        </div>
      )}
      {l.converted_buyer_id && !l.job_id && (
        <div
          className="mb-5 rounded-[var(--radius)] px-4 py-3 text-sm"
          style={{ background: "var(--ok-soft)", color: "var(--ok)" }}
        >
          <strong>Converted{l.converted_on ? ` on ${day(l.converted_on)}` : ""}.</strong> The buyer
          record keeps this lead&apos;s source, so the sale is attributed to {titleCase(l.source)}{" "}
          rather than disappearing from the marketing report.
        </div>
      )}

      {(dupes.data ?? []).length > 0 && (
        <div
          className="mb-5 rounded-[var(--radius)] px-4 py-3 text-sm"
          style={{ background: "var(--warn-soft)", color: "var(--warn)" }}
        >
          <strong>Possible duplicate.</strong> These share an email or phone number:{" "}
          {(dupes.data ?? []).map((d, i) => (
            <span key={d.id}>
              {i > 0 && ", "}
              <Link href={`/leads/${d.id}`} className="underline">
                {d.full_name}
              </Link>{" "}
              ({titleCase(d.status)})
            </span>
          ))}
          . Worth checking before you ring - they may already have been spoken to.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card
            title="Scheduled activities"
            padded={false}
            action={
              l.is_open ? (
                <div className="flex gap-1.5">
                  <button className="btn btn-sm btn-ghost" onClick={() => setModal({ kind: "template" })}>
                    Apply template
                  </button>
                  <button className="btn btn-sm btn-primary" onClick={() => setModal({ kind: "activity" })}>
                    Schedule activity
                  </button>
                </div>
              ) : undefined
            }
          >
            {scheduled.loading && !scheduled.data ? (
              <Loading />
            ) : (
              <ActivityTable rows={scheduled.data ?? []} showLead={false} onEdit={(row) => setModal({ kind: "activity", row })} onChanged={refresh} />
            )}
          </Card>

          <Card
            title="Proposals"
            padded={false}
            action={
              <button className="btn btn-sm btn-primary" onClick={newProposal}>
                New proposal
              </button>
            }
          >
            {(proposals.data ?? []).length === 0 ? (
              <p className="p-5 text-sm" style={{ color: "var(--fg-subtle)" }}>
                No proposals yet.
              </p>
            ) : (
              <ul>
                {(proposals.data ?? []).map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
                    <div>
                      <Link href={`/proposals/${p.id}`} className="font-medium" style={{ color: "var(--brand)" }}>
                        {p.title}
                      </Link>
                      <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                        {p.sent_on ? `Sent ${day(p.sent_on)}` : "Not sent"} · Last viewed{" "}
                        {p.last_viewed_at ? new Date(p.last_viewed_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "never"}
                        {p.accepted_by_name ? ` · signed by ${p.accepted_by_name}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="tnum text-sm">{money(p.total)}</span>
                      <StatusBadge status={p.is_expired ? "expired" : p.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Files on the lead — upload, drag-and-drop, view, download all (GLB-01). Also
              lists documents linked the older way (lead_id), e.g. the BuilderTrend imports. */}
          <Card>
            <Attachments entityType="lead" entityId={id} title="Attachments" />
          </Card>

          <CustomFields entityType="lead" entityId={id} />

          {/* Sales desk (P6): prospect type code (A–E/W) and lender pick. */}
          <Card title="Prospect type & lender">
            <LeadSalesInfo leadId={id} />
          </Card>

          {/* Setup extras (P9): salutation and the company's sales survey questions. */}
          <LeadSetupPanel leadId={id} />

          <LogTouch leadId={id} open={l.is_open} onDone={refresh} />

          <Card title="History" padded={false}>
            {activities.loading ? (
              <Loading />
            ) : (activities.data ?? []).length === 0 ? (
              <p className="p-5 text-sm" style={{ color: "var(--fg-subtle)" }}>
                Nothing logged yet.
              </p>
            ) : (
              <ul>
                {(activities.data ?? []).map((a) => (
                  <li
                    key={a.id}
                    className="px-5 py-3"
                    style={{ borderBottom: "1px solid var(--border)" }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {/* System entries look different from what a person did. A
                            trail that cannot tell "Priya rang them" from "status
                            moved to qualified" is hard to read at speed. */}
                        <Badge tone={a.is_system ? "neutral" : "brand"}>
                          {titleCase(a.activity_type)}
                        </Badge>
                        {a.outcome !== "none" && (
                          <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                            {titleCase(a.outcome)}
                          </span>
                        )}
                        {a.user_id && (
                          <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                            {people.get(a.user_id)?.full_name ?? ""}
                          </span>
                        )}
                      </div>
                      <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                        {day(a.occurred_on)}
                      </span>
                    </div>
                    <p
                      className="mt-1.5 text-sm"
                      style={a.is_system ? { color: "var(--fg-muted)" } : undefined}
                    >
                      {a.summary}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <RecordComments entityType="lead" entityId={id} title="Comments" />
        </div>

        <div className="space-y-6">
          <Card title="Contact">
            <dl className="space-y-3 text-sm">
              <Detail label="Name" value={l.full_name} />
              <Detail
                label="Email"
                value={
                  l.email ? (
                    <a href={`mailto:${l.email}`} className="hover:underline" style={{ color: "var(--brand)" }}>{l.email}</a>
                  ) : "—"
                }
              />
              <Detail
                label="Phone"
                value={
                  l.phone ? (
                    <a href={`tel:${l.phone}`} className="hover:underline" style={{ color: "var(--brand)" }}>{l.phone}</a>
                  ) : "—"
                }
              />
              <Detail
                label="Mobile"
                value={
                  l.mobile ? (
                    <a href={`tel:${l.mobile}`} className="hover:underline" style={{ color: "var(--brand)" }}>{l.mobile}</a>
                  ) : "—"
                }
              />
              <Detail label="Street" value={l.address ?? "—"} />
              <Detail label="City" value={l.city ?? "—"} />
              <Detail label="State" value={l.state ?? "—"} />
              <Detail label="ZIP" value={l.postcode ?? "—"} />
            </dl>
            <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3 text-sm" style={{ borderColor: "var(--border)" }}>
              <span style={{ color: "var(--fg-muted)" }}>{l.contact_id ? "Linked to a shared contact" : "Not a shared contact yet"}</span>
              <button className="btn btn-sm btn-ghost" onClick={() => setModal({ kind: "contact" })}>
                {l.contact_id ? "Change contact" : "Choose from existing contacts"}
              </button>
            </div>
          </Card>

          <Card title="Opportunity">
            <dl className="space-y-3 text-sm">
              <Detail label="Street" value={l.opp_street ?? "Same as contact"} />
              <Detail label="City" value={l.opp_city ?? "—"} />
              <Detail label="State" value={l.opp_state ?? "—"} />
              <Detail label="ZIP" value={l.opp_zip ?? "—"} />
              <Detail label="Project type" value={l.project_type ?? "—"} />
              <Detail label="Confidence" value={l.confidence != null ? `${l.confidence}%` : "—"} />
              <Detail label="Projected sales date" value={l.projected_sales_date ? day(l.projected_sales_date) : "—"} />
              <Detail label="External reference" value={l.external_ref ?? "—"} />
              <Detail label="Sold date" value={l.sold_on ? day(l.sold_on) : "—"} />
              <Detail
                label="Related job"
                value={
                  l.job_id ? (
                    <Link href={`/jobs/${l.job_id}`} style={{ color: "var(--brand)" }}>
                      Open job
                    </Link>
                  ) : (
                    "—"
                  )
                }
              />
            </dl>
          </Card>

          <Card title="Tags">
            <TagEditor lead={l} onSaved={() => lead.reload()} />
          </Card>

          <Card title="What they want">
            <dl className="space-y-3 text-sm">
              <Detail
                label="Community"
                value={l.community_id ? (comm.get(l.community_id)?.name ?? "—") : "—"}
              />
              <Detail
                label="Budget"
                value={
                  l.price_min || l.price_max
                    ? `${l.price_min ? money(l.price_min) : "up to"}${
                        l.price_max ? ` – ${money(l.price_max)}` : "+"
                      }`
                    : "Not stated"
                }
              />
              <Detail label="Bedrooms" value={l.bedrooms_needed ? String(l.bedrooms_needed) : "—"} />
              <Detail
                label="Wants to move in"
                value={l.desired_move_in ? day(l.desired_move_in) : "No deadline given"}
              />
            </dl>
          </Card>

          <Card title="Can they buy">
            <dl className="space-y-3 text-sm">
              <Detail label="Prequalified" value={l.is_prequalified ? "Yes" : "Not yet"} />
              <Detail
                label="Financing"
                value={l.financing_type ? titleCase(l.financing_type) : "—"}
              />
              <Detail label="Lender" value={l.lender_name ?? "—"} />
              <Detail label="Home to sell" value={l.has_home_to_sell ? "Yes" : "No"} />
            </dl>
            {l.has_home_to_sell && (
              <p className="mt-3 text-xs" style={{ color: "var(--fg-subtle)" }}>
                Their timeline depends on somebody else&apos;s sale completing, so a move-in date
                from them is an intention rather than a commitment.
              </p>
            )}
          </Card>

          <Card title="Where they came from">
            <dl className="space-y-3 text-sm">
              <Detail label="Source" value={titleCase(l.source)} />
              {l.realtor_id && (
                <Detail label="Agent" value={agents.get(l.realtor_id)?.name ?? "—"} />
              )}
              {l.referred_by && <Detail label="Referred by" value={l.referred_by} />}
              <Detail label="Campaign" value={l.campaign ?? "—"} />
            </dl>
          </Card>

          <Card
            title="Working it"
            action={
              <button className="btn btn-sm btn-ghost" onClick={() => setModal({ kind: "salespeople" })}>
                Salespeople
              </button>
            }
          >
            <dl className="space-y-3 text-sm">
              <Detail
                label="Owner"
                value={l.assigned_to_id ? (people.get(l.assigned_to_id)?.full_name ?? "—") : "Nobody"}
              />
              <Detail
                label="Salespeople"
                value={(l.salesperson_ids ?? []).map((u) => people.get(u)?.full_name).filter(Boolean).join(", ") || "—"}
              />
              <Detail
                label="Next follow-up"
                value={l.next_follow_up ? day(l.next_follow_up) : "Not scheduled"}
              />
              <Detail
                label="Prefers"
                value={l.preferred_contact ? titleCase(l.preferred_contact) : "No preference"}
              />
              <Detail label="Best time" value={l.best_time_to_call ?? "—"} />
            </dl>
          </Card>

          <RecordHistory entityType="lead" entityId={id} />

        </div>
      </div>

      {modal?.kind === "activity" && (
        <ActivityModal
          leadId={id}
          types={types.data ?? []}
          staff={staff.data ?? []}
          initial={modal.row ?? null}
          completed={modal.completed}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            refresh();
          }}
        />
      )}
      {modal?.kind === "contact" && <ContactPicker lead={l} onClose={() => setModal(null)} onSaved={() => { setModal(null); refresh(); }} />}
      {modal?.kind === "salespeople" && (
        <SalespeopleEditor lead={l} staff={staff.data ?? []} onClose={() => setModal(null)} onSaved={() => { setModal(null); refresh(); }} />
      )}
      {modal?.kind === "job" && <CreateJobModal lead={l} acceptedTotal={accepted?.total ?? null} onClose={() => setModal(null)} />}
      {modal?.kind === "template" && (
        <ApplyTemplate
          leadId={id}
          templates={(templates.data ?? []).map((t) => ({ id: t.id, name: t.name, count: t.items.length }))}
          onClose={() => setModal(null)}
          onDone={() => {
            setModal(null);
            refresh();
          }}
        />
      )}
      {modal?.kind === "noOpp" && (
        <NoOpportunity
          name={l.full_name}
          onClose={() => setModal(null)}
          onSubmit={(reason) =>
            act("Closed as no opportunity", async () => {
              await api.setLeadStatus(id, { status: "no_opportunity" as never, reason: reason || undefined });
              setModal(null);
            })
          }
        />
      )}

      {editing && (
        <EditLead
          lead={l}
          communities={communities.data ?? []}
          realtors={realtors.data ?? []}
          onClose={() => setEditing(false)}
          onDone={() => {
            setEditing(false);
            refresh();
          }}
        />
      )}
      {confirmDialog}
    </>
  );
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt style={{ color: "var(--fg-muted)" }}>{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}

function ApplyTemplate({
  leadId,
  templates,
  onClose,
  onDone,
}: {
  leadId: string;
  templates: { id: string; name: string; count: number }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [tid, setTid] = useState("");
  const [start, setStart] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  async function apply(e: React.FormEvent) {
    e.preventDefault();
    if (!tid) return;
    try {
      const r = await activityTemplatesApi.apply(tid, { lead_id: leadId, start_on: start });
      toast.success(`${r.created} activities scheduled`);
      onDone();
    } catch (err) {
      toast.error("Could not apply the template", err instanceof Error ? err.message : undefined);
    }
  }
  return (
    <Modal open title="Apply activity template" onClose={onClose}>
      <form onSubmit={apply} className="space-y-3">
        {templates.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
            No activity templates yet. Create one under Leads › Activity templates.
          </p>
        ) : (
          <Field label="Template">
            <select className="input" value={tid} onChange={(e) => setTid(e.target.value)} aria-label="Activity template">
              <option value="">Select…</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.count} activities)
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Starting on">
          <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!tid}>
            Schedule activities
          </button>
        </div>
      </form>
    </Modal>
  );
}

function NoOpportunity({ name, onClose, onSubmit }: { name: string; onClose: () => void; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <Modal open title={`No opportunity — ${name}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(reason);
        }}
        className="space-y-4"
      >
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          For enquiries that were never a job. Kept apart from lost leads; it can be reopened.
        </p>
        <Field label="Why (optional)">
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="No opportunity reason" />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Close as no opportunity
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* --------------------------------------------------------------- log a touch */

function LogTouch({ leadId, open, onDone }: { leadId: string; open: boolean; onDone: () => void }) {
  const toast = useToast();
  const [type, setType] = useState<ActivityType>("call");
  const [outcome, setOutcome] = useState("reached");
  const [summary, setSummary] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);

  // A closed lead is not being worked, and the API refuses the follow-up anyway.
  if (!open) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.logLeadActivity(leadId, {
        activity_type: type,
        summary,
        outcome: outcome as never,
        next_follow_up: next || undefined,
      });
      toast.success("Logged", next ? `Next follow-up set for ${next}.` : undefined);
      setSummary("");
      setNext("");
      onDone();
    } catch (err) {
      toast.error("Could not log that", err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Log a touch">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="What happened">
            <select
              className="input"
              value={type}
              onChange={(e) => setType(e.target.value as ActivityType)}
            >
              {TOUCHES.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Outcome" hint="Booking moves the lead on by itself.">
            <select className="input" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
              <option value="reached">Reached them</option>
              <option value="no_answer">No answer</option>
              <option value="left_message">Left a message</option>
              <option value="booked">Booked an appointment</option>
              <option value="not_interested">Not interested</option>
              <option value="none">Not applicable</option>
            </select>
          </Field>
          <Field label="Next follow-up">
            <input
              type="date"
              className="input"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Summary">
          <input
            className="input"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            required
            placeholder="Talked through the Maple; sending the brochure."
          />
        </Field>
        <div className="flex justify-end">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Log it"}
          </button>
        </div>
      </form>
    </Card>
  );
}

/* ------------------------------------------------------------------- editing */

/**
 * Correcting a lead.
 *
 * There was no way to do this at all until now. A mistyped email meant the lead
 * was permanently uncontactable, and the only route to a correct record was to
 * capture a second one - creating exactly the duplicate the system spends its
 * time warning about.
 *
 * Status is deliberately absent. It moves through its own routes, which check the
 * transition and write the history entry; a form that set it directly would route
 * round both.
 */
function EditLead({
  lead,
  communities,
  realtors,
  onClose,
  onDone,
}: {
  lead: SalesLead;
  communities: { id: string; name: string }[];
  realtors: { id: string; name: string }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    title: lead.title ?? "",
    state: lead.state ?? "",
    opp_street: lead.opp_street ?? "",
    opp_city: lead.opp_city ?? "",
    opp_state: lead.opp_state ?? "",
    opp_zip: lead.opp_zip ?? "",
    external_ref: lead.external_ref ?? "",
    project_type: lead.project_type ?? "",
    confidence: lead.confidence?.toString() ?? "",
    projected_sales_date: lead.projected_sales_date ?? "",
    first_name: lead.first_name,
    last_name: lead.last_name,
    email: lead.email ?? "",
    phone: lead.phone ?? "",
    mobile: lead.mobile ?? "",
    preferred_contact: lead.preferred_contact ?? "",
    best_time_to_call: lead.best_time_to_call ?? "",
    address: lead.address ?? "",
    city: lead.city ?? "",
    postcode: lead.postcode ?? "",
    source: lead.source as string,
    campaign: lead.campaign ?? "",
    realtor_id: lead.realtor_id ?? "",
    referred_by: lead.referred_by ?? "",
    community_id: lead.community_id ?? "",
    price_min: lead.price_min ?? "",
    price_max: lead.price_max ?? "",
    bedrooms_needed: lead.bedrooms_needed?.toString() ?? "",
    desired_move_in: lead.desired_move_in ?? "",
    is_prequalified: lead.is_prequalified,
    lender_name: lead.lender_name ?? "",
    financing_type: lead.financing_type ?? "",
    has_home_to_sell: lead.has_home_to_sell,
    notes: lead.notes ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => ({
        ...f,
        [k]:
          e.target instanceof HTMLInputElement && e.target.type === "checkbox"
            ? e.target.checked
            : e.target.value,
      }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // Only what actually changed is sent. A PATCH that resends every field would
      // stamp `updated_by` on a record nobody edited, and would fight anyone else
      // working the same lead.
      const changed = Object.fromEntries(
        Object.entries(form).filter(([k, v]) => {
          const was = (lead as unknown as Record<string, unknown>)[k];
          return v !== (was ?? "") && !(v === "" && was == null);
        }),
      );
      if (!Object.keys(changed).length) {
        onClose();
        return;
      }
      await api.updateLead(lead.id, changed as never);
      toast.success(`${form.first_name} ${form.last_name} updated`);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the changes");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={`Edit ${lead.full_name}`} onClose={onClose}>
      <form onSubmit={submit} className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
        <section className="space-y-4">
          <p
            className="text-[0.7rem] font-semibold uppercase tracking-wider"
            style={{ color: "var(--fg-subtle)" }}
          >
            Who they are
          </p>
          <Field label="Opportunity title">
            <input className="input" value={form.title} onChange={set("title")} aria-label="Opportunity title" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name">
              <input
                className="input"
                value={form.first_name}
                onChange={set("first_name")}
                required
              />
            </Field>
            <Field label="Last name">
              <input className="input" value={form.last_name} onChange={set("last_name")} required />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Email">
              <input type="email" className="input" value={form.email} onChange={set("email")} />
            </Field>
            <Field label="Phone">
              <input className="input" value={form.phone} onChange={set("phone")} />
            </Field>
            <Field label="Mobile">
              <input className="input" value={form.mobile} onChange={set("mobile")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Prefers">
              <select
                className="input"
                value={form.preferred_contact}
                onChange={set("preferred_contact")}
              >
                <option value="">No preference</option>
                <option value="email">Email</option>
                <option value="phone">Phone</option>
                <option value="text">Text</option>
              </select>
            </Field>
            <Field label="Best time">
              <input
                className="input"
                value={form.best_time_to_call}
                onChange={set("best_time_to_call")}
              />
            </Field>
            <Field label="External reference">
              <input className="input" value={form.external_ref} onChange={set("external_ref")} aria-label="External reference" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Field label="Street (contact)">
              <input className="input" value={form.address} onChange={set("address")} aria-label="Street" />
            </Field>
            <Field label="City">
              <input className="input" value={form.city} onChange={set("city")} aria-label="City" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="State">
              <StateSelect value={form.state} onChange={set("state")} label="State" />
            </Field>
            <Field label="ZIP code">
              <input className="input" value={form.postcode} onChange={set("postcode")} placeholder="92009" aria-label="ZIP code" />
            </Field>
          </div>
          <p className="text-[0.7rem] font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
            Opportunity (project) address
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Street">
              <input className="input" value={form.opp_street} onChange={set("opp_street")} aria-label="Opportunity street" />
            </Field>
            <Field label="City">
              <input className="input" value={form.opp_city} onChange={set("opp_city")} aria-label="Opportunity city" />
            </Field>
            <Field label="State">
              <StateSelect value={form.opp_state} onChange={set("opp_state")} label="Opportunity state" />
            </Field>
            <Field label="ZIP code">
              <input className="input" value={form.opp_zip} onChange={set("opp_zip")} aria-label="Opportunity ZIP" />
            </Field>
          </div>
        </section>

        <section className="space-y-4">
          <p
            className="text-[0.7rem] font-semibold uppercase tracking-wider"
            style={{ color: "var(--fg-subtle)" }}
          >
            Where they came from
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Source">
              <select className="input" value={form.source} onChange={set("source")}>
                {SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {titleCase(s)}
                  </option>
                ))}
              </select>
            </Field>
            {form.source === "realtor" ? (
              <Field label="Agent">
                <select className="input" value={form.realtor_id} onChange={set("realtor_id")}>
                  <option value="">Unknown</option>
                  {realtors.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : form.source === "referral" ? (
              <Field label="Referred by">
                <input className="input" value={form.referred_by} onChange={set("referred_by")} />
              </Field>
            ) : (
              <Field label="Campaign">
                <input className="input" value={form.campaign} onChange={set("campaign")} />
              </Field>
            )}
          </div>
        </section>

        <section className="space-y-4">
          <p
            className="text-[0.7rem] font-semibold uppercase tracking-wider"
            style={{ color: "var(--fg-subtle)" }}
          >
            What they want
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Community of interest">
              <select className="input" value={form.community_id} onChange={set("community_id")}>
                <option value="">None yet</option>
                {communities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Bedrooms needed">
              <input
                type="number"
                min={0}
                className="input"
                value={form.bedrooms_needed}
                onChange={set("bedrooms_needed")}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Budget from">
              <input
                type="number"
                className="input"
                value={form.price_min}
                onChange={set("price_min")}
              />
            </Field>
            <Field label="Budget to">
              <input
                type="number"
                className="input"
                value={form.price_max}
                onChange={set("price_max")}
              />
            </Field>
            <Field label="Wants to move in">
              <input
                type="date"
                className="input"
                value={form.desired_move_in}
                onChange={set("desired_move_in")}
              />
            </Field>
            <Field label="Project type">
              <input className="input" value={form.project_type} onChange={set("project_type")} aria-label="Project type" />
            </Field>
            <Field label="Confidence %">
              <input type="number" min={0} max={100} className="input" value={form.confidence} onChange={set("confidence")} aria-label="Confidence" />
            </Field>
            <Field label="Projected sales date">
              <input type="date" className="input" value={form.projected_sales_date} onChange={set("projected_sales_date")} aria-label="Projected sales date" />
            </Field>
          </div>
        </section>

        <section className="space-y-4">
          <p
            className="text-[0.7rem] font-semibold uppercase tracking-wider"
            style={{ color: "var(--fg-subtle)" }}
          >
            Can they buy
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Financing">
              <select
                className="input"
                value={form.financing_type}
                onChange={set("financing_type")}
              >
                <option value="">Unknown</option>
                <option value="cash">Cash</option>
                <option value="conventional">Conventional</option>
                <option value="fha">FHA</option>
                <option value="va">VA</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field label="Lender">
              <input className="input" value={form.lender_name} onChange={set("lender_name")} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_prequalified}
                onChange={set("is_prequalified")}
              />{" "}
              Prequalified
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.has_home_to_sell}
                onChange={set("has_home_to_sell")}
              />{" "}
              Has a home to sell
            </label>
          </div>
        </section>

        <Field label="Notes">
          <textarea className="input" rows={3} value={form.notes} onChange={set("notes")} />
        </Field>

        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function StateSelect({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  label: string;
}) {
  return (
    <select className="input" value={value} onChange={onChange} aria-label={label}>
      <option value="">—</option>
      {US_STATES.map((st) => (
        <option key={st} value={st}>
          {st}
        </option>
      ))}
      {value && !US_STATES.includes(value) && <option value={value}>{value}</option>}
    </select>
  );
}
