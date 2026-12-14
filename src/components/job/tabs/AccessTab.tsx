"use client";

/**
 * Who can see this job (JOB-03): Clients | Internal users | Subs/vendors.
 *
 * Clients are the sales team's shared job contacts (/jobs/{id}/contacts); this tab adds
 * the invitation email. Internal users: by default everyone on staff sees every job -
 * restricting the job limits it to owners/admins, its superintendent, its project
 * managers and the people listed here. Subs/vendors: viewing access, with "New
 * sub/vendor", "Reassign items" and "Remove sub/vendor"; invites go out on save.
 */

import { useEffect, useState } from "react";

import { useUser } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { Badge, Card, CheckboxField, DataTable, EmptyState, ErrorNote, Field, Loading, Modal, Tabs, day } from "@/components/ui";
import { api, http } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { jobsPkgApi } from "@/lib/pkg/pkg_jobs";
import type { StaffUser } from "@/types/pkg/pkg_jobs";

import { PeoplePicker } from "./SettingsTab";
import type { JobTabProps } from "./types";

type Section = "Clients" | "Internal users" | "Subs/vendors";

interface JobContactRow {
  id: string;
  role: string;
  contact: { id: string; first_name: string; last_name: string; email: string | null; phone: string | null; cell_phone?: string | null };
}

export default function AccessTab({ job }: JobTabProps) {
  const [section, setSection] = useState<Section>("Clients");
  return (
    <div className="space-y-4" data-testid="job-access">
      <Tabs tabs={["Clients", "Internal users", "Subs/vendors"] as Section[]} active={section} onChange={setSection} />
      {section === "Clients" && <ClientsSection jobId={job.id} />}
      {section === "Internal users" && <InternalSection jobId={job.id} superintendentId={job.superintendent_id} />}
      {section === "Subs/vendors" && <VendorsSection jobId={job.id} />}
    </div>
  );
}

function ClientsSection({ jobId }: { jobId: string }) {
  const toast = useToast();
  const rows = useAsync(() => http.get<JobContactRow[]>(`/jobs/${jobId}/contacts`).catch(() => [] as JobContactRow[]), [jobId]);
  const [busy, setBusy] = useState<string | null>(null);
  if (rows.loading) return <Loading />;
  const list = rows.data ?? [];
  return (
    <Card title={`Clients (${list.length})`} padded={false}>
      {list.length === 0 ? (
        <div className="p-5">
          <EmptyState title="No client contacts on this job" hint="Add the homeowners on the Contacts tab, then invite them from here." />
        </div>
      ) : (
        <DataTable columns={[{ key: "n", label: "Name" }, { key: "r", label: "Role" }, { key: "e", label: "Email" }, { key: "p", label: "Phone" }, { key: "a", label: "", align: "right" }]}>
          {list.map((r) => (
            <tr key={r.id}>
              <td className="font-medium">
                {r.contact.first_name} {r.contact.last_name}
              </td>
              <td>{r.role}</td>
              <td>{r.contact.email ?? "—"}</td>
              <td>{r.contact.cell_phone ?? r.contact.phone ?? "—"}</td>
              <td className="num">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!r.contact.email || busy === r.contact.id}
                  title={r.contact.email ? "Send the client invitation email" : "Add an email to invite"}
                  onClick={async () => {
                    setBusy(r.contact.id);
                    try {
                      const res = await jobsPkgApi.inviteContact(jobId, r.contact.id);
                      toast.success("Invitation sent", res.sent_to);
                    } catch (err) {
                      toast.error("Could not send the invitation", err instanceof Error ? err.message : undefined);
                    } finally {
                      setBusy(null);
                    }
                  }}
                >
                  Invite
                </Button>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </Card>
  );
}

function InternalSection({ jobId, superintendentId }: { jobId: string; superintendentId: string | null }) {
  const user = useUser();
  const toast = useToast();
  const access = useAsync(() => jobsPkgApi.access(jobId), [jobId]);
  const staff = useAsync(() => jobsPkgApi.staff().catch(() => [] as StaffUser[]), []);
  const [ids, setIds] = useState<string[]>([]);
  const [restricted, setRestricted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (access.data) {
      setIds(access.data.internal_users.map((u) => u.id));
      setRestricted(access.data.restricted);
    }
  }, [access.data]);
  if (access.loading) return <Loading />;
  if (access.error) return <ErrorNote message={access.error} />;
  const a = access.data!;
  const canManage =
    user?.role === "owner" || user?.role === "admin" || user?.id === superintendentId || a.project_managers.some((p) => p.id === user?.id);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await jobsPkgApi.setInternalUsers(jobId, ids, restricted);
      toast.success("Internal access saved");
      access.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title={`Internal users (${a.internal_users.length})`}>
      <div className="space-y-4">
        <CheckboxField
          label={
            <span>
              <strong>Restrict this job</strong> to owners and admins, its superintendent, its project managers and the people below
            </span>
          }
          name="restricted"
          checked={restricted}
          disabled={!canManage}
          onChange={(e) => setRestricted(e.target.checked)}
        />
        {!restricted && (
          <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
            Not restricted: everyone on your team can see this job.
          </p>
        )}
        <PeoplePicker label="Internal users on this job" staff={staff.data ?? []} value={ids} onChange={canManage ? setIds : () => undefined} />
        {a.project_managers.length > 0 && (
          <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
            Project managers always have access: {a.project_managers.map((p) => p.full_name).join(", ")}
          </p>
        )}
        {error && <ErrorNote message={error} />}
        {canManage ? (
          <div className="flex justify-end">
            <Button variant="primary" onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save internal users"}
            </Button>
          </div>
        ) : (
          <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
            Only owners, admins, the superintendent or a project manager can change who sees this job.
          </p>
        )}
      </div>
    </Card>
  );
}

function VendorsSection({ jobId }: { jobId: string }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const rows = useAsync(() => jobsPkgApi.vendors(jobId), [jobId]);
  const vendors = useAsync(() => api.listVendors().catch(() => []), []);
  const [adding, setAdding] = useState(false);
  const [reassign, setReassign] = useState<string | null>(null);
  if (rows.loading) return <Loading />;
  if (rows.error) return <ErrorNote message={rows.error} />;
  const list = rows.data ?? [];

  return (
    <Card
      title={`Sub/vendor viewing access (${list.length})`}
      action={
        <Button size="sm" variant="primary" onClick={() => setAdding(true)}>
          New sub/vendor
        </Button>
      }
      padded={false}
    >
      {list.length === 0 ? (
        <div className="p-5">
          <EmptyState title="No subs/vendors on this job" hint="Give a sub or supplier access to see their schedule items, purchase orders and shared files." />
        </div>
      ) : (
        <DataTable
          columns={[
            { key: "n", label: "Sub/vendor" },
            { key: "c", label: "Contact" },
            { key: "i", label: "Invited" },
            { key: "w", label: "Items", align: "right" },
            { key: "a", label: "", align: "right" },
          ]}
        >
          {list.map((v) => (
            <tr key={v.vendor_id} data-vendor={v.name}>
              <td className="font-medium">{v.name}</td>
              <td className="text-sm">{[v.contact_name, v.email, v.phone].filter(Boolean).join(" · ") || "—"}</td>
              <td className="text-sm">{v.invited_at ? day(v.invited_at) : <Badge tone="warn">Not invited</Badge>}</td>
              <td className="num text-sm">
                {v.schedule_items} schedule · {v.purchase_orders} PO
              </td>
              <td className="num">
                <div className="flex justify-end gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      try {
                        await jobsPkgApi.reinviteVendor(jobId, v.vendor_id);
                        toast.success("Invite sent", v.name);
                        rows.reload();
                      } catch (err) {
                        toast.error("Could not send", err instanceof Error ? err.message : undefined);
                      }
                    }}
                  >
                    Invite
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setReassign(v.vendor_id)}>
                    Reassign items
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() =>
                      confirm({
                        title: `Remove ${v.name}?`,
                        body: "They will no longer see this job in the trade portal. Their purchase orders and schedule items stay as they are.",
                        confirmLabel: "Remove sub/vendor",
                        tone: "danger",
                        onConfirm: async () => {
                          await jobsPkgApi.removeVendor(jobId, v.vendor_id);
                          toast.success("Removed", v.name);
                          rows.reload();
                        },
                      })
                    }
                  >
                    Remove sub/vendor
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {adding && (
        <AddVendor
          jobId={jobId}
          existing={(vendors.data ?? []).filter((v) => !list.some((x) => x.vendor_id === v.id))}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            rows.reload();
            vendors.reload();
          }}
        />
      )}
      {reassign && (
        <ReassignDialog
          jobId={jobId}
          from={reassign}
          vendors={(vendors.data ?? []).filter((v) => v.id !== reassign)}
          onClose={() => setReassign(null)}
          onDone={() => {
            setReassign(null);
            rows.reload();
          }}
        />
      )}
      {dialog}
    </Card>
  );
}

function AddVendor({
  jobId,
  existing,
  onClose,
  onDone,
}: {
  jobId: string;
  existing: { id: string; name: string }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [mode, setMode] = useState<"existing" | "new">(existing.length ? "existing" : "new");
  const [vendorId, setVendorId] = useState("");
  const [nv, setNv] = useState({ name: "", email: "", phone: "", contact_name: "" });
  const [invite, setInvite] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await jobsPkgApi.addVendor(
        jobId,
        mode === "existing"
          ? { vendor_id: vendorId, send_invite: invite }
          : {
              new_vendor: {
                name: nv.name,
                email: nv.email || undefined,
                phone: nv.phone || undefined,
                contact_name: nv.contact_name || undefined,
              },
              send_invite: invite,
            },
      );
      toast.success("Sub/vendor added");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the sub/vendor");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="Add a sub/vendor" onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <div className="flex gap-1.5">
          <button type="button" className="btn btn-ghost btn-sm" aria-pressed={mode === "existing"} onClick={() => setMode("existing")} style={mode === "existing" ? { background: "var(--brand-soft)" } : {}}>
            Existing
          </button>
          <button type="button" className="btn btn-ghost btn-sm" aria-pressed={mode === "new"} onClick={() => setMode("new")} style={mode === "new" ? { background: "var(--brand-soft)" } : {}}>
            New sub/vendor
          </button>
        </div>
        {mode === "existing" ? (
          <Field label="Sub/vendor">
            <select className="input" aria-label="Sub/vendor" value={vendorId} onChange={(e) => setVendorId(e.target.value)} required>
              <option value="">Choose…</option>
              {existing.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <>
            <Field label="Company name">
              <input className="input" name="vendor_name" value={nv.name} onChange={(e) => setNv({ ...nv, name: e.target.value })} required maxLength={200} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Contact name">
                <input className="input" value={nv.contact_name} onChange={(e) => setNv({ ...nv, contact_name: e.target.value })} />
              </Field>
              <Field label="Phone">
                <input className="input" value={nv.phone} onChange={(e) => setNv({ ...nv, phone: e.target.value })} />
              </Field>
            </div>
            <Field label="Email" hint="Where the invitation goes.">
              <input className="input" type="email" name="vendor_email" value={nv.email} onChange={(e) => setNv({ ...nv, email: e.target.value })} />
            </Field>
          </>
        )}
        <CheckboxField label="Invites will be sent when you save" checked={invite} onChange={(e) => setInvite(e.target.checked)} />
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ReassignDialog({
  jobId,
  from,
  vendors,
  onClose,
  onDone,
}: {
  jobId: string;
  from: string;
  vendors: { id: string; name: string }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal open title="Reassign items" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          Moves this job&apos;s schedule items and draft purchase orders to another sub/vendor. Issued purchase orders stay with the original sub.
        </p>
        <Field label="Reassign to">
          <select className="input" aria-label="Reassign to" value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">Choose…</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!to || busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const r = await jobsPkgApi.reassignVendor(jobId, from, to);
                toast.success("Items reassigned", `${r.schedule_items} schedule items, ${r.draft_purchase_orders} draft POs`);
                onDone();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Could not reassign");
              } finally {
                setBusy(false);
              }
            }}
          >
            Reassign
          </Button>
        </div>
      </div>
    </Modal>
  );
}
