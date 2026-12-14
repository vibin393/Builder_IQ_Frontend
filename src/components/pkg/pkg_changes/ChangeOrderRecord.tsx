"use client";

/**
 * A change order record: Details (editable while draft/pending) and Client preview,
 * with Send / Approve / Decline / Void, "Add to" a purchase order, an RFI or a
 * related plan/spec, approver status with copyable links, related items, files,
 * comments and history (CO-01..06).
 */

import Link from "next/link";
import { useState } from "react";

import { Attachments } from "@/components/files/Attachments";
import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { RecordComments } from "@/components/shared/RecordComments";
import { RecordHistory } from "@/components/shared/RecordHistory";
import { PrintButton } from "@/components/shared/PrintButton";
import { useToast } from "@/components/Toast";
import {
  Badge,
  Card,
  CheckboxField,
  DataTable,
  ErrorNote,
  Field,
  Loading,
  Menu,
  Modal,
  StatusBadge,
  day,
  money,
  titleCase,
} from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { coApi } from "@/lib/pkg/pkg_changes";
import { DISPLAY_OPTIONS, type ChangeOrderFull, type LinkType } from "@/types/pkg/pkg_changes";

import { ChangeOrderForm } from "./ChangeOrderForm";
import { ClientCopy } from "./ClientCopy";
import { SafeHtml, errText } from "./common";

type Tab = "details" | "preview";

export function ChangeOrderRecord({ id, canApprove }: { id: string; canApprove: boolean }) {
  const co = useAsync(() => coApi.get(id), [id]);
  const [tab, setTab] = useState<Tab>("details");
  const [modal, setModal] = useState<null | "po" | "rfi" | "link">(null);
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  if (co.loading && !co.data) return <Loading label="Loading change order" />;
  if (!co.data) return <ErrorNote message={co.error ?? "Change order not found"} />;
  const c = co.data;
  const editable = c.status === "draft" || c.status === "pending_approval";
  const reload = () => co.reload();

  function send() {
    const pending = c.approvers.filter((a) => a.status === "pending");
    confirm({
      title: `Send ${c.co_number} to the client?`,
      confirmLabel: c.sent_at ? "Re-send" : "Send",
      body: pending.length ? (
        <>The required approvers ({pending.map((a) => a.name).join(", ")}) get a link to review and sign it, and see it in their client portal.</>
      ) : (
        <>Add at least one required approver first.</>
      ),
      onConfirm: async () => {
        await toast.promise(coApi.send(c.id), { success: `${c.co_number} sent`, error: "Could not send" });
        reload();
      },
    });
  }
  function approve() {
    confirm({
      title: `Approve ${c.co_number}?`,
      confirmLabel: "Approve and cascade",
      body: (
        <>
          Contract, budget and schedule move together{c.invoice_on_approval ? ", and a draft client invoice is raised" : ""}. Use this when the
          client approved outside the system.
        </>
      ),
      onConfirm: async () => {
        await toast.promise(coApi.approve(c.job_id, c.id), { success: `${c.co_number} approved`, error: "Could not approve" });
        reload();
      },
    });
  }
  function decline() {
    confirm({
      title: `Decline ${c.co_number}?`,
      tone: "danger",
      confirmLabel: "Decline",
      body: <>Nothing moves. The change order is kept as a record of what was asked for.</>,
      onConfirm: async () => {
        await toast.promise(coApi.reject(c.job_id, c.id), { success: `${c.co_number} declined`, error: "Could not decline" });
        reload();
      },
    });
  }
  function voidIt() {
    confirm({
      title: `Void ${c.co_number}?`,
      tone: "danger",
      confirmLabel: "Void",
      body: <>The change order and its client links stop working. This cannot be undone.</>,
      onConfirm: async () => {
        await toast.promise(coApi.void(c.id), { success: `${c.co_number} voided`, error: "Could not void" });
        reload();
      },
    });
  }
  async function copyLink(path: string) {
    const url = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Approval link copied", url);
    } catch {
      toast.success("Approval link", url);
    }
  }

  const header = (
    <div className="no-print mb-4">
      <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
        <Link href={`/jobs/${c.job_id}?tab=change-orders`} style={{ color: "var(--brand)" }}>{c.job_name}</Link>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">
            Change Order {c.co_number}
            {c.title ? ` — ${c.title}` : ""}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={c.status} />
            {c.approval_deadline && (
              <Badge tone={c.approval_overdue ? "danger" : "neutral"}>{c.approval_overdue ? "Overdue " : "Due "}{day(c.approval_deadline)}</Badge>
            )}
            {c.sent_at && <Badge tone="brand">Sent {day(c.sent_at)}</Badge>}
            {c.owner_invoice_id && <Badge tone="ok">Client invoice raised</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && canApprove && <Button onClick={decline}>Decline</Button>}
          {editable && canApprove && <Button onClick={approve}>Approve</Button>}
          <Menu
            label={<span>Add to ▾</span>}
            items={[
              { label: "Purchase order", run: () => setModal("po") },
              { label: "RFI", run: () => setModal("rfi") },
              { label: "Plans, specs or related item", run: () => setModal("link") },
            ]}
          />
          {editable && canApprove && (
            <Menu label={<span aria-label="More actions">⋯</span>} items={[{ label: "Void", run: voidIt, tone: "danger" }]} />
          )}
          {editable && (
            <Button variant="primary" icon="arrowUp" onClick={send}>
              {c.sent_at ? "Re-send" : "Send"}
            </Button>
          )}
        </div>
      </div>
      <div className="mt-4 flex gap-1" role="tablist">
        {(["details", "preview"] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className="btn btn-ghost btn-sm" onClick={() => setTab(t)}
            style={tab === t ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
            {t === "details" ? "Details" : "Client preview"}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <>
      {header}
      {tab === "preview" ? (
        <PreviewTab c={c} onChange={reload} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            {editable ? (
              <ChangeOrderForm key={`${c.id}-${c.status}-${c.approvers.length}`} jobId={c.job_id} existing={c} onSaved={() => reload()} />
            ) : (
              <ReadOnly c={c} />
            )}
            <RecordComments entityType="change_order" entityId={c.id} jobId={c.job_id} />
            <RecordHistory entityType="change_order" entityId={c.id} />
          </div>
          <div className="space-y-6">
            <Card title="Summary">
              <SummaryRow label="Builder cost" value={money(c.cost_delta, 2)} />
              <SummaryRow label="Client price" value={money(c.price_delta, 2)} />
              <SummaryRow label="Profit" value={<span style={{ color: Number(c.margin_impact) < 0 ? "var(--danger)" : "var(--ok)" }}>{money(c.margin_impact, 2)}</span>} />
              <SummaryRow label="Who pays" value={titleCase(c.responsible_party)} />
              <SummaryRow label="Status changed" value={day(c.status_changed_at)} />
              <SummaryRow label="Comments / RFIs / Files" value={`${c.counts.comments} / ${c.counts.rfis} / ${c.counts.files}`} />
            </Card>
            <Card title="Client approvals">
              {c.approvers.length === 0 ? (
                <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No required approvers yet.</p>
              ) : (
                <ul className="space-y-3" aria-label="Approvers">
                  {c.approvers.map((a) => (
                    <li key={a.id} className="text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{a.name}</span>
                        <StatusBadge status={a.status} />
                      </div>
                      <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                        {a.email ?? "Portal only"}
                        {a.viewed_at && ` · viewed ${day(a.viewed_at)}`}
                        {a.decided_at && ` · ${a.status} ${day(a.decided_at)} via ${a.decided_via}`}
                        {a.signature && ` · signed “${a.signature}”`}
                      </div>
                      {a.comment && <div className="text-xs">“{a.comment}”</div>}
                      {c.sent_at && a.status === "pending" && c.status === "pending_approval" && (
                        <button type="button" className="btn btn-ghost btn-sm mt-1" onClick={() => copyLink(a.share_path)}>
                          Copy approval link
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <RelatedItems c={c} onChange={reload} />
            <Card title="Attachments">
              <Attachments entityType="change_order" entityId={c.id} jobId={c.job_id} title="Files" />
            </Card>
          </div>
        </div>
      )}
      <AddPO c={c} open={modal === "po"} onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); }} />
      <AddRFI c={c} open={modal === "rfi"} onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); }} />
      <AddLink c={c} open={modal === "link"} onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); }} />
      {dialog}
    </>
  );
}

function SummaryRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1 text-sm">
      <span style={{ color: "var(--fg-subtle)" }}>{label}</span>
      <span className="tnum text-right font-medium">{value}</span>
    </div>
  );
}

function ReadOnly({ c }: { c: ChangeOrderFull }) {
  return (
    <Card title="Details">
      <p className="mb-3 whitespace-pre-line text-sm">{c.description}</p>
      {c.reason && <SummaryRow label="Reason" value={c.reason} />}
      <SummaryRow label="Schedule impact" value={`${c.schedule_days} days`} />
      {c.pricing_mode === "flat" && <SummaryRow label="Flat fee" value={money(c.flat_fee, 2)} />}
      {c.lines.length > 0 && (
        <div className="mt-3">
          <DataTable
            columns={[
              { key: "code", label: "Cost code" },
              { key: "item", label: "Item" },
              { key: "qty", label: "Qty", align: "right" },
              { key: "cost", label: "Builder cost", align: "right" },
              { key: "price", label: "Client price", align: "right" },
            ]}
          >
            {c.lines.map((l) => (
              <tr key={l.id}>
                <td>{l.cost_code}</td>
                <td>
                  {l.group_name && <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{l.group_name} · </span>}
                  {l.title || l.cost_code_name}
                  {l.description && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{l.description}</div>}
                </td>
                <td className="num">{Number(l.quantity)} {l.unit}</td>
                <td className="num">{money(l.amount, 2)}</td>
                <td className="num">{money(l.client_price, 2)}</td>
              </tr>
            ))}
          </DataTable>
        </div>
      )}
      {c.scope_of_work && (
        <div className="mt-4">
          <div className="mb-1 text-sm font-semibold">Scope of work</div>
          <SafeHtml html={c.scope_of_work} className="text-sm" />
        </div>
      )}
      {c.subs_only_notes && <SummaryRow label="Subs/vendors notes" value={c.subs_only_notes} />}
      {c.internal_notes && <SummaryRow label="Internal notes" value={c.internal_notes} />}
      {c.subs.length > 0 && <SummaryRow label="Subs/vendors" value={c.subs.map((s) => s.name).join(", ")} />}
    </Card>
  );
}

function PreviewTab({ c, onChange }: { c: ChangeOrderFull; onChange: () => void }) {
  const cv = useAsync(() => coApi.clientView(c.id), [c.id, c.display_options.join(","), c.status]);
  const toast = useToast();
  const editable = c.status === "draft" || c.status === "pending_approval";
  // Optimistic: the box flips at once; the saved value comes back with the reload.
  const [opts, setOpts] = useState<string[]>(c.display_options);
  async function toggle(key: string, on: boolean) {
    const next = on ? [...opts, key] : opts.filter((d) => d !== key);
    setOpts(next);
    try {
      await coApi.update(c.id, { display_options: next as ChangeOrderFull["display_options"] });
      onChange();
    } catch (e) {
      setOpts(c.display_options);
      toast.error("Could not update display options", errText(e, ""));
    }
  }
  return (
    <>
      <div className="no-print mb-4 space-y-2">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          Below is a preview of your change order. Your client can access it by emailed link or through the client portal once sent.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-sm font-medium">Display to client:</span>
          {DISPLAY_OPTIONS.map((d) => (
            <CheckboxField key={d.key} label={d.label} checked={opts.includes(d.key)} disabled={!editable} onChange={(e) => toggle(d.key, e.target.checked)} />
          ))}
          <PrintButton label="Print / PDF" />
        </div>
      </div>
      {cv.data ? <ClientCopy cv={cv.data} /> : cv.error ? <ErrorNote message={cv.error} /> : <Loading variant="text" label="Building preview" />}
    </>
  );
}

function RelatedItems({ c, onChange }: { c: ChangeOrderFull; onChange: () => void }) {
  const toast = useToast();
  const href = (l: ChangeOrderFull["links"][number]) =>
    l.entity_type === "purchase_order" ? `/purchase-orders/${l.entity_id}` : l.entity_type === "rfi" ? `/rfis/${l.entity_id}` : null;
  return (
    <Card title="Related items">
      {c.links.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>Nothing related yet. Use “Add to” to raise a PO or RFI, or link plans & specs.</p>
      ) : (
        <ul className="space-y-2" aria-label="Related items">
          {c.links.map((l) => {
            const h = href(l);
            return (
              <li key={l.id} className="flex items-start justify-between gap-2 text-sm">
                <div>
                  <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{titleCase(l.entity_type)}</div>
                  {h ? <Link href={h} style={{ color: "var(--brand)" }}>{l.label}</Link> : <span>{l.label}</span>}
                  {l.status && <span className="ml-1.5"><StatusBadge status={l.status} /></span>}
                  {l.amount && <span className="tnum ml-1.5">{money(l.amount, 2)}</span>}
                </div>
                <button type="button" className="btn btn-ghost btn-sm" aria-label={`Unlink ${l.label}`}
                  onClick={async () => {
                    try {
                      await coApi.removeLink(c.id, l.id);
                      onChange();
                    } catch (e) {
                      toast.error("Could not unlink", errText(e, ""));
                    }
                  }}>✕</button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function AddPO({ c, open, onClose, onDone }: { c: ChangeOrderFull; open: boolean; onClose: () => void; onDone: () => void }) {
  const vendors = useAsync(() => (open ? api.listVendors() : Promise.resolve([])), [open]);
  const [vendor, setVendor] = useState("");
  const [picked, setPicked] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const costLines = c.lines.filter((l) => Number(l.amount) > 0);
  const chosen = picked ?? costLines.map((l) => l.id);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const po = await coApi.createPO(c.id, { vendor_id: vendor, line_ids: chosen });
      toast.success(`Purchase order ${po.po_number} drafted`);
      onDone();
    } catch (err) {
      setError(errText(err, "Could not create the purchase order"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={open} title={`Add purchase order from ${c.co_number}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Sub / vendor">
          <select className="input" value={vendor} onChange={(e) => setVendor(e.target.value)} required>
            <option value="">Choose…</option>
            {(vendors.data ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </Field>
        <div>
          <div className="mb-1.5 text-sm font-medium">Lines to put on the PO</div>
          {costLines.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>This change order has no costed lines.</p>
          ) : (
            costLines.map((l) => (
              <CheckboxField key={l.id} label={`${l.cost_code ?? ""} ${l.title || l.cost_code_name || ""} — ${money(l.amount, 2)}`} checked={chosen.includes(l.id)}
                onChange={(e) => setPicked(e.target.checked ? [...chosen, l.id] : chosen.filter((x) => x !== l.id))} />
            ))
          )}
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!vendor || chosen.length === 0}>Create draft PO</Button>
        </div>
      </form>
    </Modal>
  );
}

function AddRFI({ c, open, onClose, onDone }: { c: ChangeOrderFull; open: boolean; onClose: () => void; onDone: () => void }) {
  const [subject, setSubject] = useState(`${c.co_number}: ${c.title || c.description}`.slice(0, 300));
  const [question, setQuestion] = useState("");
  const [due, setDue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await coApi.createRFI(c.id, { subject, question, due_on: due || null });
      toast.success(`${r.rfi_number} raised`);
      setQuestion("");
      onDone();
    } catch (err) {
      setError(errText(err, "Could not raise the RFI"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={open} title={`Create RFI from ${c.co_number}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Subject"><input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} required maxLength={300} /></Field>
        <Field label="Question"><textarea className="input" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} required maxLength={4000} /></Field>
        <Field label="Response due (optional)"><input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Create RFI</Button>
        </div>
      </form>
    </Modal>
  );
}

const KINDS: { key: LinkType; label: string }[] = [
  { key: "drawing", label: "Plan sheet" },
  { key: "specification", label: "Specification" },
  { key: "selection", label: "Selection" },
  { key: "purchase_order", label: "Purchase order" },
  { key: "rfi", label: "RFI" },
];

function AddLink({ c, open, onClose, onDone }: { c: ChangeOrderFull; open: boolean; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<LinkType>("drawing");
  const items = useAsync(() => (open ? coApi.linkables(c.job_id, kind) : Promise.resolve([])), [open, kind, c.job_id]);
  const [pick, setPick] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const linked = new Set(c.links.map((l) => `${l.entity_type}:${l.entity_id}`));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await coApi.addLink(c.id, kind, pick);
      setPick("");
      onDone();
    } catch (err) {
      setError(errText(err, "Could not link"));
    } finally {
      setBusy(false);
    }
  }
  const avail = (items.data ?? []).filter((i) => !linked.has(`${kind}:${i.id}`));
  return (
    <Modal open={open} title="Link plans, specs or related items" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Type">
          <select className="input" value={kind} onChange={(e) => { setKind(e.target.value as LinkType); setPick(""); }}>
            {KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
        </Field>
        <Field label="Item">
          <select className="input" value={pick} onChange={(e) => setPick(e.target.value)} required>
            <option value="">{items.loading ? "Loading…" : avail.length ? "Choose…" : "Nothing available on this job"}</option>
            {avail.map((i) => <option key={i.id} value={i.id}>{i.group ? `${i.group} · ` : ""}{i.label}</option>)}
          </select>
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!pick}>Link</Button>
        </div>
      </form>
    </Modal>
  );
}
