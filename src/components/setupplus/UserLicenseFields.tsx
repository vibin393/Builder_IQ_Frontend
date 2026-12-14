"use client";

/**
 * #3 Buildtopia "My Profile / Edit user": licence number + expiry (with an expiry warning),
 * sales commission type (flat / percent) + amount, compensation note.
 * Controlled fields + a loader hook, so the Users dialog and the Profile panel save it
 * together with their own form.
 */

import { useEffect, useRef, useState } from "react";

import { Badge, Field } from "@/components/ui";
import { setupApi } from "@/lib/pkg/pkg_setupplus";
import type { LicenseState, UserProfileExt, UserProfileInput } from "@/types/pkg/pkg_setupplus";

export type LicenseForm = {
  license_number: string;
  license_expires_on: string;
  commission_type: "" | "flat" | "percent";
  commission_amount: string;
  compensation_description: string;
};

export const EMPTY_LICENSE: LicenseForm = {
  license_number: "", license_expires_on: "", commission_type: "", commission_amount: "", compensation_description: "",
};

export function toForm(p: UserProfileExt | null): LicenseForm {
  if (!p) return EMPTY_LICENSE;
  return {
    license_number: p.license_number ?? "",
    license_expires_on: p.license_expires_on ?? "",
    commission_type: p.commission_type ?? "",
    commission_amount: p.commission_amount == null ? "" : String(p.commission_amount),
    compensation_description: p.compensation_description ?? "",
  };
}

export function toInput(f: LicenseForm): UserProfileInput {
  return {
    license_number: f.license_number.trim() || null,
    license_expires_on: f.license_expires_on || null,
    commission_type: f.commission_type || null,
    commission_amount: f.commission_amount === "" ? null : Number(f.commission_amount),
    compensation_description: f.compensation_description.trim() || null,
  };
}

/** Client-side check mirroring the API (percent 0-100, amount needed with a type). */
export function licenseFormError(f: LicenseForm): string | null {
  if (!f.commission_type && f.commission_amount === "") return null;
  if (!f.commission_type) return "Choose a commission type.";
  if (f.commission_amount === "" || Number.isNaN(Number(f.commission_amount))) return "Enter the commission amount.";
  const n = Number(f.commission_amount);
  if (n < 0) return "The commission cannot be negative.";
  if (f.commission_type === "percent" && n > 100) return "A percent commission must be between 0 and 100.";
  return null;
}

/** Loads a user's profile extension (`"me"` for the signed-in user). */
export function useLicenseForm(userId: string | "me" | null) {
  const [form, setFormState] = useState<LicenseForm>(EMPTY_LICENSE);
  const [profile, setProfile] = useState<UserProfileExt | null>(null);
  // Once the person types, a late-arriving load must not overwrite their edits.
  const touched = useRef(false);
  const setForm = (f: LicenseForm) => {
    touched.current = true;
    setFormState(f);
  };
  useEffect(() => {
    touched.current = false;
    if (!userId) {
      setFormState(EMPTY_LICENSE);
      setProfile(null);
      return;
    }
    let live = true;
    const load = userId === "me" ? setupApi.myProfile() : setupApi.userProfile(userId);
    load.then((p) => {
      if (!live) return;
      setProfile(p);
      if (!touched.current) setFormState(toForm(p));
    }).catch(() => {});
    return () => { live = false; };
  }, [userId]);
  async function save(uid: string | "me"): Promise<UserProfileExt> {
    const body = toInput(form);
    const p = uid === "me" ? await setupApi.saveMyProfile(body) : await setupApi.saveUserProfile(uid, body);
    setProfile(p);
    return p;
  }
  return { form, setForm, profile, save };
}

export function LicenseBadge({ license }: { license: LicenseState | null | undefined }) {
  if (!license || license.status === "none" || license.status === "ok") return null;
  return (
    <span title={license.message ?? ""} data-testid="license-badge">
      <Badge tone={license.status === "expired" ? "danger" : "warn"}>
        {license.status === "expired" ? "Licence expired" : `Licence expires in ${license.days_left}d`}
      </Badge>
    </span>
  );
}

/** Warning computed from the form (so it updates as the date is typed). */
function liveState(date: string): LicenseState | null {
  if (!date) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(`${date}T00:00:00`);
  const left = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (left < 0) return { status: "expired", days_left: left, message: `Licence expired ${-left} day(s) ago.` };
  if (left <= 30) return { status: "expiring", days_left: left, message: left === 0 ? "Licence expires today." : `Licence expires in ${left} day(s).` };
  return { status: "ok", days_left: left, message: null };
}

export function UserLicenseFields({ form, onChange }: { form: LicenseForm; onChange: (f: LicenseForm) => void }) {
  const set = (k: keyof LicenseForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...form, [k]: e.target.value });
  const st = liveState(form.license_expires_on);
  const err = licenseFormError(form);
  return (
    <fieldset className="space-y-3" data-testid="license-fields">
      <legend className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
        Licence &amp; sales commission
      </legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <Field label="License number">
            <input className="input" name="license_number" value={form.license_number} onChange={set("license_number")} maxLength={64} />
          </Field>
        </div>
        <div className="min-w-0">
          <Field label="License expiration date">
            <input className="input" type="date" name="license_expires_on" value={form.license_expires_on} onChange={set("license_expires_on")} />
          </Field>
        </div>
      </div>
      {st && st.status !== "ok" && (
        <p className="text-sm" role="alert" data-testid="license-warning"
          style={{ color: st.status === "expired" ? "var(--danger)" : "var(--warn)" }}>
          {st.message}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <Field label="Sales commission type">
            <select className="input" name="commission_type" value={form.commission_type} onChange={set("commission_type")}>
              <option value="">None</option>
              <option value="flat">Flat amount ($)</option>
              <option value="percent">Percent of sale (%)</option>
            </select>
          </Field>
        </div>
        <div className="min-w-0">
          <Field label={form.commission_type === "percent" ? "Commission (%)" : "Commission ($)"}>
            <input className="input" name="commission_amount" type="number" step="0.01" min={0}
              max={form.commission_type === "percent" ? 100 : undefined}
              value={form.commission_amount} onChange={set("commission_amount")} disabled={!form.commission_type} />
          </Field>
        </div>
      </div>
      <Field label="Compensation description">
        <input className="input" name="compensation_description" value={form.compensation_description}
          onChange={set("compensation_description")} maxLength={500} />
      </Field>
      {err && <p className="text-sm" style={{ color: "var(--danger)" }}>{err}</p>}
    </fieldset>
  );
}
