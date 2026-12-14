"use client";

/**
 * Lead-page tools: tags editor (SAL-13), salespeople editor (SAL-12), the shared
 * client-contact picker (SAL-10) and "Create job" from a won lead (SAL-03).
 */

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useToast } from "@/components/Toast";
import { ErrorNote, Field, Modal, money } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { jobTypesApi } from "@/lib/pkg/found_jobs";
import { contactsApi, salesLeadsApi, US_STATES, type SalesLead } from "@/lib/pkg/pkg_sales";
import type { ClientContact } from "@/types/pkg/pkg_sales";

export function TagEditor({ lead, onSaved }: { lead: SalesLead; onSaved: () => void }) {
  const toast = useToast();
  const [tags, setTags] = useState<string[]>(lead.tags ?? []);
  const [draft, setDraft] = useState("");
  const known = useAsync(() => salesLeadsApi.tags(), []);
  useEffect(() => setTags(lead.tags ?? []), [lead.tags]);

  async function save(next: string[]) {
    try {
      await salesLeadsApi.setTags(lead.id, next);
      setTags(next);
      onSaved();
    } catch (e) {
      toast.error("Could not save tags", e instanceof Error ? e.message : undefined);
    }
  }
  const add = () => {
    const t = draft.trim();
    if (!t) return;
    setDraft("");
    if (!tags.some((x) => x.toLowerCase() === t.toLowerCase())) void save([...tags, t]);
  };
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5" aria-label="Tags">
        {tags.length === 0 && <span className="text-sm" style={{ color: "var(--fg-subtle)" }}>No tags</span>}
        {tags.map((t) => (
          <span key={t} className="chip">
            {t}
            <button type="button" className="ml-1 opacity-60" aria-label={`Remove tag ${t}`} onClick={() => save(tags.filter((x) => x !== t))}>
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          className="input"
          list="lead-tag-options"
          placeholder="Add a tag"
          aria-label="New tag"
          value={draft}
          maxLength={40}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <datalist id="lead-tag-options">
          {(known.data ?? []).map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <button type="button" className="btn btn-ghost btn-sm" onClick={add}>
          Add
        </button>
      </div>
    </div>
  );
}

export function SalespeopleEditor({
  lead,
  staff,
  onClose,
  onSaved,
}: {
  lead: SalesLead;
  staff: { id: string; full_name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [ids, setIds] = useState<string[]>(lead.salesperson_ids ?? (lead.assigned_to_id ? [lead.assigned_to_id] : []));
  async function save() {
    try {
      await salesLeadsApi.setSalespeople(lead.id, ids);
      toast.success("Salespeople updated");
      onSaved();
    } catch (e) {
      toast.error("Could not save", e instanceof Error ? e.message : undefined);
    }
  }
  return (
    <Modal open title="Salespeople" onClose={onClose}>
      <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
        Everyone working this lead. The owner stays the person it is assigned to.
      </p>
      <div className="space-y-1.5">
        {staff.map((u) => (
          <label key={u.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={ids.includes(u.id)} onChange={(e) => setIds(e.target.checked ? [...ids, u.id] : ids.filter((x) => x !== u.id))} />
            {u.full_name}
          </label>
        ))}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-primary" onClick={save}>
          Save
        </button>
      </div>
    </Modal>
  );
}

/** "Choose from existing contacts", or save this lead's client as a new shared contact. */
export function ContactPicker({ lead, onClose, onSaved }: { lead: SalesLead; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300);
    return () => clearTimeout(t);
  }, [search]);
  const list = useAsync(() => contactsApi.list(q || undefined), [q]);
  const [copy, setCopy] = useState(true);

  async function choose(c: ClientContact) {
    try {
      await contactsApi.linkToLead(lead.id, c.id, copy);
      toast.success(`${c.full_name} linked`);
      onSaved();
    } catch (e) {
      toast.error("Could not link the contact", e instanceof Error ? e.message : undefined);
    }
  }
  async function saveNew() {
    try {
      const c = await contactsApi.fromLead(lead.id);
      toast.success(`${c.full_name} saved as a contact`);
      onSaved();
    } catch (e) {
      toast.error("Could not save the contact", e instanceof Error ? e.message : undefined);
    }
  }
  return (
    <Modal open title="Client contact" onClose={onClose}>
      <div className="space-y-3">
        <input className="input" placeholder="Search contacts by name, email, phone…" aria-label="Search contacts" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} /> Copy the contact&apos;s details onto this lead
        </label>
        <ul className="max-h-[40vh] divide-y overflow-y-auto rounded-lg border" style={{ borderColor: "var(--border)" }}>
          {(list.data ?? []).length === 0 && (
            <li className="p-3 text-sm" style={{ color: "var(--fg-subtle)" }}>
              {list.loading ? "Searching…" : "No contacts found."}
            </li>
          )}
          {(list.data ?? []).map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 p-2.5 text-sm">
              <div className="min-w-0">
                <div className="font-medium">{c.full_name}</div>
                <div className="truncate text-xs" style={{ color: "var(--fg-subtle)" }}>
                  {[c.email, c.cell_phone ?? c.phone, [c.city, c.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
                </div>
              </div>
              <button className="btn btn-sm btn-ghost" onClick={() => choose(c)} aria-label={`Choose ${c.full_name}`}>
                {lead.contact_id === c.id ? "Linked" : "Choose"}
              </button>
            </li>
          ))}
        </ul>
        {!lead.contact_id && (
          <div className="flex items-center justify-between gap-2 border-t pt-3 text-sm" style={{ borderColor: "var(--border)" }}>
            <span style={{ color: "var(--fg-muted)" }}>Not in the list?</span>
            <button className="btn btn-sm btn-primary" onClick={saveNew}>
              Save {lead.full_name} as a new contact
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Create a custom job from a won lead (SAL-03). */
export function CreateJobModal({
  lead,
  acceptedTotal,
  onClose,
}: {
  lead: SalesLead;
  acceptedTotal: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const types = useAsync(() => jobTypesApi.list(false), []);
  const [f, setF] = useState({
    name: lead.display_title,
    job_type_id: "",
    street: lead.opp_street ?? lead.address ?? "",
    city: lead.opp_city ?? lead.city ?? "",
    state: lead.opp_state ?? lead.state ?? "",
    zip: lead.opp_zip ?? lead.postcode ?? "",
    use_proposal_amount: true,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  useEffect(() => {
    if (!f.job_type_id && types.data?.length) {
      const guess = types.data.find((t) => (lead.project_type ?? "").toLowerCase().includes(t.name.toLowerCase().split(" ")[0]));
      setF((x) => ({ ...x, job_type_id: (guess ?? types.data![0]).id }));
    }
  }, [types.data, f.job_type_id, lead.project_type]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await salesLeadsApi.createJob(lead.id, {
        name: f.name.trim() || undefined,
        job_type_id: f.job_type_id || null,
        street: f.street || undefined,
        city: f.city || undefined,
        state: f.state || undefined,
        zip: f.zip || undefined,
        use_proposal_amount: f.use_proposal_amount,
      });
      toast.success(`Job ${r.job_number} created`, r.contract_price ? `Contract price ${money(r.contract_price, 2)}.` : undefined);
      router.push(`/jobs/${r.job_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the job");
      setBusy(false);
    }
  }
  return (
    <Modal open title="Create job from lead" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          Creates a custom job at the project address, carries the client across (buyer, draft contract and shared contact) and marks the lead sold.
        </p>
        <Field label="Job name">
          <input className="input" value={f.name} onChange={set("name")} required aria-label="Job name" />
        </Field>
        <Field label="Job type">
          <select className="input" value={f.job_type_id} onChange={set("job_type_id")} aria-label="Job type">
            {(types.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Street">
          <input className="input" value={f.street} onChange={set("street")} aria-label="Job street" />
        </Field>
        <div className="grid grid-cols-3 gap-2">
          <Field label="City">
            <input className="input" value={f.city} onChange={set("city")} aria-label="Job city" />
          </Field>
          <Field label="State">
            <select className="input" value={f.state} onChange={set("state")} aria-label="Job state">
              <option value="">—</option>
              {US_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              {f.state && !US_STATES.includes(f.state) && <option value={f.state}>{f.state}</option>}
            </select>
          </Field>
          <Field label="ZIP">
            <input className="input" value={f.zip} onChange={set("zip")} aria-label="Job ZIP" />
          </Field>
        </div>
        {acceptedTotal && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.use_proposal_amount} onChange={(e) => setF({ ...f, use_proposal_amount: e.target.checked })} />
            Use the accepted proposal ({money(acceptedTotal, 2)}) as the contract price
          </label>
        )}
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Creating…" : "Create job"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
