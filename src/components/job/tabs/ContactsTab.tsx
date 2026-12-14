"use client";

/**
 * Job › Contacts (SAL-10): the shared client contacts on this job — the client
 * carried over from the lead, plus co-owners, property managers and the like —
 * chosen from the company's existing contacts. (pkg_sales; registered by the integrator.)
 */

import { useEffect, useState } from "react";

import { useToast } from "@/components/Toast";
import { Card, DataTable, Field, Loading, Modal } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { contactsApi } from "@/lib/pkg/pkg_sales";

import type { JobTabProps } from "./types";

export default function ContactsTab({ job }: JobTabProps) {
  const toast = useToast();
  const links = useAsync(() => contactsApi.forJob(job.id), [job.id]);
  const [adding, setAdding] = useState(false);

  async function remove(id: string) {
    try {
      await contactsApi.removeFromJob(job.id, id);
      toast.success("Contact removed from the job");
      links.reload();
    } catch (e) {
      toast.error("Could not remove", e instanceof Error ? e.message : undefined);
    }
  }

  return (
    <Card
      title="Client contacts"
      padded={false}
      action={
        <button className="btn btn-sm btn-primary" onClick={() => setAdding(true)}>
          Add contact
        </button>
      }
    >
      {links.loading && !links.data ? (
        <Loading />
      ) : (
        <DataTable
          columns={[
            { key: "n", label: "Name" },
            { key: "r", label: "Role" },
            { key: "c", label: "Contact" },
            { key: "a", label: "Address" },
            { key: "x", label: "", align: "right" },
          ]}
          empty="No contacts on this job yet."
        >
          {(links.data ?? []).map((l) => (
            <tr key={l.id}>
              <td className="font-medium">{l.contact.full_name}</td>
              <td className="text-sm">{l.role}</td>
              <td className="text-sm">
                {l.contact.email && (
                  <a href={`mailto:${l.contact.email}`} style={{ color: "var(--brand)" }}>
                    {l.contact.email}
                  </a>
                )}
                {(l.contact.cell_phone || l.contact.phone) && (
                  <div className="text-xs">
                    <a href={`tel:${l.contact.cell_phone ?? l.contact.phone}`}>{l.contact.cell_phone ?? l.contact.phone}</a>
                  </div>
                )}
              </td>
              <td className="text-sm">
                {[l.contact.street, l.contact.city, [l.contact.state, l.contact.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "—"}
              </td>
              <td className="num">
                <button className="btn btn-sm btn-ghost" onClick={() => remove(l.id)} aria-label={`Remove ${l.contact.full_name}`}>
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {adding && (
        <AddContact
          jobId={job.id}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            links.reload();
          }}
        />
      )}
    </Card>
  );
}

function AddContact({ jobId, onClose, onDone }: { jobId: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("Client");
  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300);
    return () => clearTimeout(t);
  }, [search]);
  const list = useAsync(() => contactsApi.list(q || undefined), [q]);
  async function add(id: string) {
    try {
      await contactsApi.addToJob(jobId, id, role.trim() || "Client");
      toast.success("Contact added");
      onDone();
    } catch (e) {
      toast.error("Could not add", e instanceof Error ? e.message : undefined);
    }
  }
  return (
    <Modal open title="Choose from existing contacts" onClose={onClose}>
      <div className="space-y-3">
        <input className="input" placeholder="Search contacts…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search contacts" />
        <Field label="Role on this job">
          <input className="input" value={role} onChange={(e) => setRole(e.target.value)} />
        </Field>
        <ul className="max-h-[40vh] divide-y overflow-y-auto rounded-lg border" style={{ borderColor: "var(--border)" }}>
          {(list.data ?? []).map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 p-2.5 text-sm">
              <span>
                <span className="font-medium">{c.full_name}</span>
                <span className="ml-2 text-xs" style={{ color: "var(--fg-subtle)" }}>{c.email ?? c.cell_phone ?? ""}</span>
              </span>
              <button className="btn btn-sm btn-ghost" onClick={() => add(c.id)}>
                Add
              </button>
            </li>
          ))}
          {(list.data ?? []).length === 0 && <li className="p-3 text-sm" style={{ color: "var(--fg-subtle)" }}>No contacts found.</li>}
        </ul>
      </div>
    </Modal>
  );
}
