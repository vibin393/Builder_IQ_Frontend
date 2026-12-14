"use client";

import Link from "next/link";
import { useState } from "react";

import { useUser } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { ChangeOrderList } from "@/components/pkg/pkg_changes/ChangeOrderList";
import { useToast } from "@/components/Toast";
import { CheckboxField, ErrorNote, Field, Modal, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { coApi } from "@/lib/pkg/pkg_changes";
import { DISPLAY_OPTIONS, type COSettings, type DisplayOption } from "@/types/pkg/pkg_changes";

/** CO-07: every change order across all jobs. */
export default function ChangeOrdersPage() {
  const jobs = useAsync(() => api.jobOptions(), []);
  const user = useUser();
  const admin = user?.role === "owner" || user?.role === "admin";
  const [settings, setSettings] = useState(false);
  return (
    <>
      <PageHeader title="Change orders" subtitle="Every change order across your jobs: cost, price, approval and related POs." />
      <ChangeOrderList
        jobs={(jobs.data ?? []).map((j) => ({ id: j.id, name: j.display_name ?? j.job_number }))}
        toolbar={
          <>
            {admin && <Button onClick={() => setSettings(true)}>Settings</Button>}
            <Link href="/change-orders/new" className="btn btn-primary">New change order</Link>
          </>
        }
      />
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </>
  );
}

function SettingsModal({ onClose }: { onClose: () => void }) {
  const s = useAsync(() => coApi.settings(), []);
  return (
    <Modal open title="Change order settings" onClose={onClose}>
      {s.data ? <SettingsForm initial={s.data} onClose={onClose} /> : s.error ? <ErrorNote message={s.error} /> : <p className="text-sm">Loading…</p>}
    </Modal>
  );
}

function SettingsForm({ initial, onClose }: { initial: COSettings; onClose: () => void }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const set = <K extends keyof COSettings>(k: K, v: COSettings[K]) => setF((x) => ({ ...x, [k]: v }));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await coApi.saveSettings({
        default_terms: f.default_terms || null,
        approval_wording: f.approval_wording || null,
        default_display_options: f.default_display_options,
        company_address: f.company_address || null,
        company_phone: f.company_phone || null,
        license_number: f.license_number || null,
      } as Partial<COSettings>);
      toast.success("Change order settings saved");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
        Shown on every client copy under <strong>{f.company_name}</strong>. A logo appears here once the company profile has one.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Company address"><input className="input" value={f.company_address ?? ""} onChange={(e) => set("company_address", e.target.value)} maxLength={300} /></Field>
        <Field label="Phone"><input className="input" value={f.company_phone ?? ""} onChange={(e) => set("company_phone", e.target.value)} maxLength={40} /></Field>
        <Field label="License #"><input className="input" value={f.license_number ?? ""} onChange={(e) => set("license_number", e.target.value)} maxLength={60} /></Field>
      </div>
      <Field label="Default Terms & Conditions" hint="Pre-filled on every new change order.">
        <textarea className="input" rows={4} value={f.default_terms ?? ""} onChange={(e) => set("default_terms", e.target.value)} maxLength={20000} />
      </Field>
      <Field label="Approval wording">
        <textarea className="input" rows={3} value={f.approval_wording} onChange={(e) => set("approval_wording", e.target.value)} maxLength={4000} />
      </Field>
      <div>
        <div className="mb-1.5 text-sm font-medium">Display to client by default</div>
        <div className="flex flex-wrap gap-3">
          {DISPLAY_OPTIONS.map((d) => (
            <CheckboxField key={d.key} label={d.label} checked={f.default_display_options.includes(d.key)}
              onChange={(e) => set("default_display_options", (e.target.checked ? [...f.default_display_options, d.key] : f.default_display_options.filter((x) => x !== d.key)) as DisplayOption[])} />
          ))}
        </div>
      </div>
      {error && <ErrorNote message={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" loading={busy}>Save settings</Button>
      </div>
    </form>
  );
}
