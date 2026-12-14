"use client";

/**
 * Company information & logo (SET-01) and company-level US localisation (GLB-03).
 *
 * What is saved here is the letterhead of every client document: proposals, change
 * orders and invoices read the logo and company details from the company record.
 */

import { useEffect, useRef, useState } from "react";

import { useUser } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, ErrorNote, Field, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { US_STATES, jobsPkgApi } from "@/lib/pkg/pkg_jobs";
import type { CompanyProfile } from "@/types/pkg/pkg_jobs";

const TIMEZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
];

type Form = Record<
  "name" | "legal_name" | "street" | "city" | "state" | "zip" | "phone" | "email" | "website" | "license_number" | "currency" | "timezone" | "date_format" | "units",
  string
>;

function toForm(p: CompanyProfile): Form {
  return {
    name: p.name,
    legal_name: p.legal_name ?? "",
    street: p.street ?? "",
    city: p.city ?? "",
    state: p.state ?? "",
    zip: p.zip ?? "",
    phone: p.phone ?? "",
    email: p.email ?? "",
    website: p.website ?? "",
    license_number: p.license_number ?? "",
    currency: p.currency,
    timezone: p.timezone,
    date_format: p.date_format,
    units: p.units,
  };
}

export default function CompanySettingsPage() {
  const user = useUser();
  const admin = user?.role === "owner" || user?.role === "admin";
  const toast = useToast();
  const profile = useAsync(() => jobsPkgApi.profile(), []);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile.data) setForm(toForm(profile.data));
  }, [profile.data]);

  if (profile.loading || (!form && !profile.error)) return <Loading label="Loading company settings" />;
  if (profile.error) return <ErrorNote message={profile.error} />;
  const p = profile.data!;
  const f = form!;
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((cur) => (cur ? { ...cur, [k]: e.target.value } : cur));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, string | null> = {};
      for (const [k, v] of Object.entries(f)) body[k] = v.trim() === "" ? null : v.trim();
      if (!body.name) throw new Error("The company name is required.");
      await jobsPkgApi.saveProfile(body as never);
      toast.success("Company information saved");
      profile.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function upload(file: File) {
    setError(null);
    setUploading(0);
    try {
      await jobsPkgApi.uploadLogo(file, (x) => setUploading(Math.round(x * 100)));
      toast.success("Logo uploaded", "It now appears on proposals, change orders and invoices.");
      profile.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the logo");
    } finally {
      setUploading(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <>
      <PageHeader title="Company settings" subtitle="Your company logo and the details printed on every client document." />
      <form onSubmit={save} className="grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card title="Company logo">
          <div className="space-y-3" data-testid="logo-card">
            <div
              className="grid h-36 place-items-center rounded-[var(--radius)] p-3"
              style={{ border: "1px dashed var(--border)", background: "var(--neutral-soft)" }}
            >
              {p.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.logo_url} alt={`${p.name} logo`} className="max-h-28 max-w-full" data-testid="company-logo" />
              ) : (
                <span className="text-sm" style={{ color: "var(--fg-subtle)" }}>
                  No logo yet
                </span>
              )}
            </div>
            <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
              PNG, JPG, WEBP or GIF up to 5 MB. A wide logo on a transparent background prints best.
            </p>
            {admin && (
              <div className="flex flex-wrap gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  aria-label="Logo file"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void upload(file);
                  }}
                />
                <Button type="button" variant="primary" size="sm" icon="upload" onClick={() => fileRef.current?.click()} disabled={uploading !== null}>
                  {uploading !== null ? `Uploading ${uploading}%` : p.has_logo ? "Replace logo" : "Upload logo"}
                </Button>
                {p.has_logo && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      await jobsPkgApi.removeLogo();
                      toast.success("Logo removed");
                      profile.reload();
                    }}
                  >
                    Remove
                  </Button>
                )}
              </div>
            )}
          </div>
        </Card>

        <div className="space-y-5">
          <Card title="Company information">
            <fieldset disabled={!admin} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Company name">
                  <input className="input" name="name" value={f.name} onChange={set("name")} required maxLength={200} />
                </Field>
                <Field label="Legal name" hint="As it appears on contracts, if different.">
                  <input className="input" name="legal_name" value={f.legal_name} onChange={set("legal_name")} maxLength={200} />
                </Field>
              </div>
              <Field label="Street address">
                <input className="input" name="street" value={f.street} onChange={set("street")} maxLength={300} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
                <Field label="City">
                  <input className="input" name="city" value={f.city} onChange={set("city")} maxLength={120} />
                </Field>
                <Field label="State">
                  <select className="input" name="state" value={f.state} onChange={set("state")}>
                    <option value="">—</option>
                    {US_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="ZIP">
                  <input className="input" name="zip" value={f.zip} onChange={set("zip")} maxLength={10} pattern="\d{5}(-\d{4})?" title="5-digit ZIP or ZIP+4" />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Phone">
                  <input className="input" name="phone" type="tel" value={f.phone} onChange={set("phone")} maxLength={40} />
                </Field>
                <Field label="Email">
                  <input className="input" name="email" type="email" value={f.email} onChange={set("email")} maxLength={320} />
                </Field>
                <Field label="Website">
                  <input className="input" name="website" value={f.website} onChange={set("website")} maxLength={300} placeholder="https://" />
                </Field>
                <Field label="License number" hint="Printed on proposals and change orders.">
                  <input className="input" name="license_number" value={f.license_number} onChange={set("license_number")} maxLength={64} />
                </Field>
              </div>
            </fieldset>
          </Card>

          <Card title="Regional settings">
            <fieldset disabled={!admin} className="grid gap-4 sm:grid-cols-2">
              <Field label="Currency">
                <select className="input" name="currency" value={f.currency} onChange={set("currency")}>
                  <option value="USD">US dollar (USD)</option>
                  <option value="CAD">Canadian dollar (CAD)</option>
                </select>
              </Field>
              <Field label="Time zone">
                <select className="input" name="timezone" value={f.timezone} onChange={set("timezone")}>
                  {[...new Set([...TIMEZONES, f.timezone])].map((t) => (
                    <option key={t} value={t}>
                      {t.replace("America/", "").replace("Pacific/", "").replace("_", " ")}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Date format">
                <select className="input" name="date_format" value={f.date_format} onChange={set("date_format")}>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                </select>
              </Field>
              <Field label="Units">
                <select className="input" name="units" value={f.units} onChange={set("units")}>
                  <option value="imperial">Imperial (sq ft, miles)</option>
                  <option value="metric">Metric (m², km)</option>
                </select>
              </Field>
            </fieldset>
          </Card>

          {error && <ErrorNote message={error} />}
          {admin ? (
            <div className="flex justify-end">
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving…" : "Save company information"}
              </Button>
            </div>
          ) : (
            <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>
              Only owners and admins can change company settings.
            </p>
          )}
        </div>
      </form>
    </>
  );
}
