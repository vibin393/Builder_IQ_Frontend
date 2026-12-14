"use client";

/**
 * Client contacts (SAL-10): a client held once and reused — chosen on a lead
 * ("Choose from existing contacts") and carried onto the job it becomes.
 */

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import { Card, DataTable, ErrorNote, Field, Loading, Modal, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { contactsApi, US_STATES } from "@/lib/pkg/pkg_sales";
import type { ClientContact } from "@/types/pkg/pkg_sales";

export default function ContactsPage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300);
    return () => clearTimeout(t);
  }, [search]);
  const list = useAsync(() => contactsApi.list(q || undefined), [q]);
  const [edit, setEdit] = useState<ClientContact | "new" | null>(null);

  return (
    <>
      <PageHeader
        title="Client contacts"
        subtitle="Store a client's details once, then add them to leads and jobs without retyping."
        action={
          <div className="flex gap-2">
            <Link href="/leads" className="btn btn-ghost">
              Leads
            </Link>
            <ExportButton
              filename="client-contacts"
              rows={list.data ?? []}
              columns={[
                { key: "full_name", label: "Name" },
                { key: "company", label: "Company" },
                { key: "email", label: "Email" },
                { key: "phone", label: "Phone" },
                { key: "cell_phone", label: "Cell" },
                { key: "street", label: "Street" },
                { key: "city", label: "City" },
                { key: "state", label: "State" },
                { key: "zip", label: "ZIP" },
              ]}
            />
            <Button variant="primary" onClick={() => setEdit("new")}>
              New contact
            </Button>
          </div>
        }
      />
      <div className="mb-3 max-w-sm">
        <input className="input" placeholder="Search contacts…" aria-label="Search contacts" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {list.error && <ErrorNote message={list.error} />}
      <Card padded={false}>
        {list.loading && !list.data ? (
          <Loading />
        ) : (
          <DataTable
            columns={[
              { key: "n", label: "Name" },
              { key: "c", label: "Contact" },
              { key: "a", label: "Address" },
              { key: "u", label: "Used on", align: "right" },
              { key: "x", label: "", align: "right" },
            ]}
            empty="No contacts yet. Save one from a lead, or add one here."
          >
            {(list.data ?? []).map((c) => (
              <tr key={c.id}>
                <td>
                  <div className="font-medium">{c.full_name}</div>
                  {c.company && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{c.company}</div>}
                </td>
                <td className="text-sm">
                  {c.email && <div>{c.email}</div>}
                  {(c.cell_phone || c.phone) && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{c.cell_phone ?? c.phone}</div>}
                </td>
                <td className="text-sm">{[c.street, c.city, [c.state, c.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "—"}</td>
                <td className="num text-sm">
                  {c.lead_count} lead{c.lead_count === 1 ? "" : "s"} · {c.job_count} job{c.job_count === 1 ? "" : "s"}
                </td>
                <td className="num">
                  <div className="flex justify-end gap-1">
                    <button className="btn btn-sm btn-ghost" onClick={() => setEdit(c)}>
                      Edit
                    </button>
                    <button
                      className="btn btn-sm btn-ghost"
                      aria-label={`Delete ${c.full_name}`}
                      onClick={() =>
                        confirm({
                          title: `Delete ${c.full_name}?`,
                          body: "Leads keep their own copy of the details; the link to this contact is removed.",
                          confirmLabel: "Delete",
                          tone: "danger",
                          onConfirm: async () => {
                            try {
                              await contactsApi.remove(c.id);
                              toast.success("Contact deleted");
                              list.reload();
                            } catch (e) {
                              toast.error("Could not delete", e instanceof Error ? e.message : undefined);
                            }
                          },
                        })
                      }
                    >
                      ×
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>
      {edit && (
        <ContactModal
          c={edit === "new" ? null : edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            list.reload();
          }}
        />
      )}
      {dialog}
    </>
  );
}

function ContactModal({ c, onClose, onSaved }: { c: ClientContact | null; onClose: () => void; onSaved: (c: ClientContact) => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    first_name: c?.first_name ?? "",
    last_name: c?.last_name ?? "",
    company: c?.company ?? "",
    email: c?.email ?? "",
    secondary_email: c?.secondary_email ?? "",
    phone: c?.phone ?? "",
    cell_phone: c?.cell_phone ?? "",
    street: c?.street ?? "",
    city: c?.city ?? "",
    state: c?.state ?? "",
    zip: c?.zip ?? "",
    notes: c?.notes ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!f.first_name.trim()) return setError("A first name is required.");
    const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || (k === "last_name" ? "" : null)])) as typeof f;
    try {
      const saved = c ? await contactsApi.update(c.id, body) : await contactsApi.create(body);
      toast.success(c ? "Contact updated" : "Contact added");
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    }
  }
  return (
    <Modal open title={c ? "Edit contact" : "New contact"} onClose={onClose}>
      <form onSubmit={save} className="max-h-[72vh] space-y-3 overflow-y-auto pr-1">
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name">
            <input className="input" value={f.first_name} onChange={set("first_name")} aria-label="Contact first name" />
          </Field>
          <Field label="Last name">
            <input className="input" value={f.last_name} onChange={set("last_name")} aria-label="Contact last name" />
          </Field>
        </div>
        <Field label="Company">
          <input className="input" value={f.company} onChange={set("company")} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Email">
            <input type="email" className="input" value={f.email} onChange={set("email")} aria-label="Contact email" />
          </Field>
          <Field label="Secondary email">
            <input type="email" className="input" value={f.secondary_email} onChange={set("secondary_email")} />
          </Field>
          <Field label="Phone">
            <input className="input" value={f.phone} onChange={set("phone")} />
          </Field>
          <Field label="Cell phone">
            <input className="input" value={f.cell_phone} onChange={set("cell_phone")} aria-label="Contact cell phone" />
          </Field>
        </div>
        <Field label="Street">
          <input className="input" value={f.street} onChange={set("street")} />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="City">
            <input className="input" value={f.city} onChange={set("city")} />
          </Field>
          <Field label="State">
            <select className="input" value={f.state} onChange={set("state")} aria-label="Contact state">
              <option value="">—</option>
              {US_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="ZIP">
            <input className="input" value={f.zip} onChange={set("zip")} />
          </Field>
        </div>
        <Field label="Notes">
          <textarea className="input" rows={2} value={f.notes} onChange={set("notes")} />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save contact
          </button>
        </div>
      </form>
    </Modal>
  );
}
