"use client";

/**
 * "Add contact form to website" (SAL-09): build a contact form, then put it on the
 * builder's website — a hosted page link, or an <iframe> embed snippet. Submissions
 * arrive through the intake pipeline as website leads (round-robin assigned,
 * de-duplicated), with a honeypot and rate limits in front.
 */

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, ErrorNote, Field, Loading, Modal, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { webFormsApi } from "@/lib/pkg/pkg_sales";
import type { FormField, WebForm } from "@/types/pkg/pkg_sales";

const CATALOGUE: FormField[] = [
  { key: "first_name", label: "First name", enabled: true, required: true },
  { key: "last_name", label: "Last name", enabled: true, required: true },
  { key: "email", label: "Email", enabled: true, required: true },
  { key: "phone", label: "Phone", enabled: true, required: false },
  { key: "street", label: "Street address", enabled: true, required: false },
  { key: "city", label: "City", enabled: true, required: false },
  { key: "state", label: "State", enabled: true, required: false },
  { key: "zip", label: "ZIP code", enabled: true, required: false },
  { key: "project_type", label: "Project type", enabled: true, required: false },
  { key: "budget", label: "Estimated budget", enabled: false, required: false },
  { key: "timeline", label: "When would you like to start?", enabled: false, required: false },
  { key: "message", label: "Tell us about your project", enabled: true, required: false },
];
const LOCKED = new Set(["first_name", "last_name"]);

export default function ContactFormsPage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const forms = useAsync(() => webFormsApi.list(), []);
  const [edit, setEdit] = useState<WebForm | "new" | null>(null);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      forms.reload();
    } catch (e) {
      toast.error("That did not go through", e instanceof Error ? e.message : undefined);
    }
  };

  return (
    <>
      <PageHeader
        title="Website contact forms"
        subtitle="Add a contact form to your website. Every submission becomes a website lead, assigned round-robin and checked for duplicates."
        action={
          <div className="flex gap-2">
            <Link href="/leads" className="btn btn-ghost">
              Leads
            </Link>
            <Button variant="primary" onClick={() => setEdit("new")}>
              New contact form
            </Button>
          </div>
        }
      />
      {forms.error && <ErrorNote message={forms.error} />}
      {forms.loading && !forms.data ? (
        <Loading />
      ) : (forms.data ?? []).length === 0 ? (
        <Card>
          <EmptyState title="No contact forms yet" hint="Create one, then paste the embed code into your website (or link to the hosted page)." action={<Button variant="primary" onClick={() => setEdit("new")}>New contact form</Button>} />
        </Card>
      ) : (
        <div className="space-y-5">
          {(forms.data ?? []).map((f) => {
            const url = `${origin}/f/${f.public_token}`;
            const snippet = `<iframe src="${url}" title="${f.heading.replace(/"/g, "&quot;")}" style="width:100%;max-width:640px;height:760px;border:0" loading="lazy"></iframe>`;
            return (
              <Card
                key={f.id}
                title={f.name}
                action={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={f.is_active ? "ok" : "neutral"}>{f.is_active ? "Live" : "Paused"}</Badge>
                    <span className="text-xs" style={{ color: "var(--fg-muted)" }}>
                      {f.submission_count} submission{f.submission_count === 1 ? "" : "s"}
                    </span>
                    <a href={url} target="_blank" rel="noreferrer" className="btn btn-sm btn-ghost">
                      Open form
                    </a>
                    <button className="btn btn-sm btn-ghost" onClick={() => setEdit(f)}>
                      Edit
                    </button>
                    <button className="btn btn-sm btn-ghost" onClick={() => run(() => webFormsApi.update(f.id, { is_active: !f.is_active }), f.is_active ? "Form paused" : "Form live")}>
                      {f.is_active ? "Pause" : "Resume"}
                    </button>
                    <button
                      className="btn btn-sm btn-ghost"
                      aria-label={`Delete ${f.name}`}
                      onClick={() =>
                        confirm({
                          title: `Delete "${f.name}"?`,
                          body: "The form stops working on your website. Leads it already captured stay.",
                          confirmLabel: "Delete",
                          tone: "danger",
                          onConfirm: () => run(() => webFormsApi.remove(f.id), "Form deleted"),
                        })
                      }
                    >
                      Delete
                    </button>
                  </div>
                }
              >
                <div className="space-y-3 text-sm">
                  <div>
                    <div className="mb-1 font-medium">Hosted page link</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="break-all" data-testid="form-url">{url}</code>
                      <button className="btn btn-sm btn-ghost" onClick={() => navigator.clipboard?.writeText(url).then(() => toast.success("Link copied"))}>
                        Copy link
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 font-medium">Embed code (paste into your website&apos;s HTML)</div>
                    <textarea className="input font-mono text-xs" rows={3} readOnly value={snippet} aria-label={`Embed code for ${f.name}`} onFocus={(e) => e.currentTarget.select()} />
                    <button className="btn btn-sm btn-ghost mt-1" onClick={() => navigator.clipboard?.writeText(snippet).then(() => toast.success("Embed code copied"))}>
                      Copy embed code
                    </button>
                  </div>
                  <div style={{ color: "var(--fg-muted)" }}>
                    Fields: {f.fields.filter((x) => x.enabled).map((x) => `${x.label}${x.required ? "*" : ""}`).join(", ")}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {edit && (
        <FormEditor
          form={edit === "new" ? null : edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            forms.reload();
          }}
        />
      )}
      {dialog}
    </>
  );
}

function FormEditor({ form, onClose, onSaved }: { form: WebForm | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    name: form?.name ?? "Website contact form",
    heading: form?.heading ?? "Start your project",
    intro_text: form?.intro_text ?? "",
    submit_label: form?.submit_label ?? "Send",
    thank_you_text: form?.thank_you_text ?? "Thanks — we will be in touch shortly.",
    accent_color: form?.accent_color ?? "#2563eb",
    project_types: (form?.project_types ?? []).join(", "),
  });
  const [fields, setFields] = useState<FormField[]>(() => {
    const existing = form?.fields ?? [];
    return CATALOGUE.map((c) => existing.find((e) => e.key === c.key) ?? { ...c, enabled: form ? false : c.enabled });
  });
  const [error, setError] = useState<string | null>(null);
  const setField = (key: string, patch: Partial<FormField>) => setFields(fields.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const body = {
      name: f.name.trim(),
      heading: f.heading.trim(),
      intro_text: f.intro_text.trim() || null,
      submit_label: f.submit_label.trim() || "Send",
      thank_you_text: f.thank_you_text.trim(),
      accent_color: f.accent_color,
      project_types: f.project_types.split(",").map((x) => x.trim()).filter(Boolean),
      fields,
    };
    if (!body.name) return setError("Name the form.");
    try {
      if (form) await webFormsApi.update(form.id, { ...body, project_types: body.project_types.length ? body.project_types : null });
      else await webFormsApi.create({ ...body, project_types: body.project_types.length ? body.project_types : null });
      toast.success(form ? "Form saved" : "Form created");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the form");
    }
  }

  return (
    <Modal open title={form ? "Edit contact form" : "New contact form"} onClose={onClose}>
      <form onSubmit={save} className="max-h-[72vh] space-y-3 overflow-y-auto pr-1">
        <Field label="Form name (internal)">
          <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Form name" />
        </Field>
        <Field label="Heading">
          <input className="input" value={f.heading} onChange={(e) => setF({ ...f, heading: e.target.value })} aria-label="Form heading" />
        </Field>
        <Field label="Introduction">
          <textarea className="input" rows={2} value={f.intro_text} onChange={(e) => setF({ ...f, intro_text: e.target.value })} />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Fields</legend>
          <div className="space-y-1.5">
            {fields.map((x) => (
              <div key={x.key} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 text-sm">
                <input type="checkbox" aria-label={`Show ${x.key}`} checked={x.enabled} disabled={LOCKED.has(x.key)} onChange={(e) => setField(x.key, { enabled: e.target.checked, required: e.target.checked && x.required })} />
                <input className="input" value={x.label} onChange={(e) => setField(x.key, { label: e.target.value })} aria-label={`Label for ${x.key}`} />
                <label className="flex items-center gap-1 text-xs whitespace-nowrap">
                  <input type="checkbox" checked={x.required} disabled={!x.enabled || LOCKED.has(x.key)} onChange={(e) => setField(x.key, { required: e.target.checked })} aria-label={`Require ${x.key}`} />
                  Required
                </label>
              </div>
            ))}
          </div>
        </fieldset>
        <Field label="Project types offered" hint="Comma separated. Leave blank for a free-text box.">
          <input className="input" value={f.project_types} onChange={(e) => setF({ ...f, project_types: e.target.value })} placeholder="New home, Remodel, ADU, Kitchen" aria-label="Project types" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Button label">
            <input className="input" value={f.submit_label} onChange={(e) => setF({ ...f, submit_label: e.target.value })} />
          </Field>
          <Field label="Accent colour">
            <input type="color" className="input h-10" value={f.accent_color} onChange={(e) => setF({ ...f, accent_color: e.target.value })} />
          </Field>
        </div>
        <Field label="Thank-you message">
          <input className="input" value={f.thank_you_text} onChange={(e) => setF({ ...f, thank_you_text: e.target.value })} />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            {form ? "Save form" : "Create form"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
