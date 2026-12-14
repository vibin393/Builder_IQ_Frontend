"use client";

/**
 * A builder's website contact form (SAL-09) — the hosted page, also what the embed
 * <iframe> shows. Public, no login, outside the app shell. Submissions go through the
 * intake pipeline and become leads. A hidden honeypot field catches bots.
 */

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { ApiError } from "@/lib/api";
import { publicSalesApi, US_STATES } from "@/lib/pkg/pkg_sales";
import type { FormField, PublicForm } from "@/types/pkg/pkg_sales";

export default function HostedContactForm() {
  const { token } = useParams<{ token: string }>();
  const [form, setForm] = useState<PublicForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [embedded, setEmbedded] = useState(false);

  useEffect(() => {
    // Read after mount (not during render) so server and client markup agree.
    setEmbedded(window.self !== window.top);
  }, []);

  useEffect(() => {
    let live = true;
    publicSalesApi
      .form(token)
      .then((f) => live && setForm(f))
      .catch((e) => live && setError(e instanceof ApiError && e.status === 404 ? "This form is not available." : "The form could not be loaded."));
    return () => {
      live = false;
    };
  }, [token]);

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setFormError(null);
    const missing = form.fields.filter((f) => f.required && !(values[f.key] || "").trim()).map((f) => f.label);
    if (missing.length) return setFormError(`Please fill in: ${missing.join(", ")}.`);
    setBusy(true);
    try {
      const r = await publicSalesApi.submitForm(token, values);
      setDone(r.message);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not send. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const accent = form?.accent_color ?? "#2563eb";

  return (
    <main className={`min-h-screen px-4 ${embedded ? "py-3" : "py-8"}`} style={{ background: embedded ? "#fff" : "#f3f4f6", color: "#111827" }}>
      <div className="mx-auto max-w-xl rounded-xl bg-white p-5 sm:p-8" style={embedded ? {} : { boxShadow: "0 1px 3px rgba(0,0,0,.08)" }}>
        {error && (
          <p role="alert" className="text-center text-sm">
            {error}
          </p>
        )}
        {!error && !form && <p className="text-center text-sm" style={{ color: "#6b7280" }}>Loading…</p>}
        {form && done && (
          <div role="status" className="py-6 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full text-white" style={{ background: accent }} aria-hidden>
              ✓
            </div>
            <p className="text-base font-medium">{done}</p>
          </div>
        )}
        {form && !done && (
          <form onSubmit={submit} noValidate className="space-y-4" aria-label={form.heading}>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#6b7280" }}>
                {form.company_name}
              </div>
              <h1 className="text-xl font-semibold">{form.heading}</h1>
              {form.intro_text && <p className="mt-1 whitespace-pre-line text-sm" style={{ color: "#4b5563" }}>{form.intro_text}</p>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {form.fields.map((f) => (
                <FieldInput key={f.key} f={f} value={values[f.key] ?? ""} onChange={set(f.key)} projectTypes={form.project_types} />
              ))}
            </div>
            {/* Honeypot: invisible to people, irresistible to bots. */}
            <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
              <label>
                Website
                <input tabIndex={-1} autoComplete="off" name={form.honeypot_field} value={values[form.honeypot_field] ?? ""} onChange={set(form.honeypot_field)} />
              </label>
            </div>
            {formError && (
              <p role="alert" className="text-sm" style={{ color: "#b91c1c" }}>
                {formError}
              </p>
            )}
            <button type="submit" disabled={busy} className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" style={{ background: accent }}>
              {busy ? "Sending…" : form.submit_label}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

function FieldInput({
  f,
  value,
  onChange,
  projectTypes,
}: {
  f: FormField;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
  projectTypes: string[] | null;
}) {
  const cls = "w-full rounded-lg border px-3 py-2 text-sm";
  const style = { borderColor: "#d1d5db" };
  const wide = f.key === "message" || f.key === "street" || f.key === "timeline";
  const label = `${f.label}${f.required ? " *" : ""}`;
  let input: React.ReactNode;
  if (f.key === "message") input = <textarea className={cls} style={style} rows={4} value={value} onChange={onChange} aria-label={f.label} required={f.required} />;
  else if (f.key === "state")
    input = (
      <select className={cls} style={style} value={value} onChange={onChange} aria-label={f.label} required={f.required}>
        <option value="">Select…</option>
        {US_STATES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    );
  else if (f.key === "project_type" && projectTypes?.length)
    input = (
      <select className={cls} style={style} value={value} onChange={onChange} aria-label={f.label} required={f.required}>
        <option value="">Select…</option>
        {projectTypes.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    );
  else
    input = (
      <input
        className={cls}
        style={style}
        value={value}
        onChange={onChange}
        aria-label={f.label}
        required={f.required}
        type={f.key === "email" ? "email" : f.key === "phone" ? "tel" : "text"}
        inputMode={f.key === "zip" ? "numeric" : undefined}
        autoComplete={
          ({ first_name: "given-name", last_name: "family-name", email: "email", phone: "tel", street: "street-address", city: "address-level2", zip: "postal-code" } as Record<string, string>)[f.key]
        }
      />
    );
  return (
    <label className={`block text-sm ${wide ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block font-medium">{label}</span>
      {input}
    </label>
  );
}
