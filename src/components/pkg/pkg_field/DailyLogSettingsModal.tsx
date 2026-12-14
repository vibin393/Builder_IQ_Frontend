"use client";

/** Daily Log settings (company defaults): share/notify audience, stamp location,
 *  default notes template, weather toggles. Owners and admins only. */

import { useState } from "react";

import { useToast } from "@/components/Toast";
import { CheckboxField, ErrorNote, Field, Modal } from "@/components/ui";
import { fieldApi } from "@/lib/pkg/pkg_field";
import type { DailyLogSettings } from "@/types/pkg/pkg_field";

import { errMsg } from "./util";

const ROWS = [
  { key: "internal", label: "Internal users" },
  { key: "subs", label: "Subs / vendors" },
  { key: "owner", label: "Client" },
] as const;

export function DailyLogSettingsModal({
  settings,
  onClose,
  onSaved,
}: {
  settings: DailyLogSettings;
  onClose: () => void;
  onSaved: (s: DailyLogSettings) => void;
}) {
  const toast = useToast();
  const [s, setS] = useState<DailyLogSettings>({ ...settings });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const flip = (k: keyof DailyLogSettings) => setS((v) => ({ ...v, [k]: !v[k] }));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const saved = await fieldApi.saveLogSettings({ ...s, default_notes: s.default_notes?.trim() || null });
      toast.success("Daily log settings saved");
      onSaved(saved);
    } catch (err) {
      setError(errMsg(err) ?? "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="Daily log settings" onClose={onClose}>
      <div className="max-h-[72vh] space-y-4 overflow-y-auto pr-1">
        <div>
          <h3 className="mb-1 text-sm font-semibold">Default daily log share settings</h3>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ color: "var(--fg-subtle)" }}>
                <th className="py-1 text-left font-normal">Audience</th>
                <th className="py-1 font-normal">Share</th>
                <th className="py-1 font-normal">Notify</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => {
                const sk = `share_${r.key}` as keyof DailyLogSettings;
                const nk = `notify_${r.key}` as keyof DailyLogSettings;
                return (
                  <tr key={r.key}>
                    <td className="py-1">{r.label}</td>
                    <td className="py-1 text-center">
                      <input type="checkbox" aria-label={`Default share with ${r.label}`} checked={!!s[sk]} onChange={() => flip(sk)} />
                    </td>
                    <td className="py-1 text-center">
                      <input type="checkbox" aria-label={`Default notify ${r.label}`} checked={!!s[nk]} onChange={() => flip(nk)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <CheckboxField label="Stamp location (GPS) on new logs" checked={s.stamp_location} onChange={() => flip("stamp_location")} />
        <CheckboxField label="Include weather conditions (default)" checked={s.include_weather} onChange={() => flip("include_weather")} />
        <CheckboxField label="Include weather condition notes (default)" checked={s.include_weather_notes} onChange={() => flip("include_weather_notes")} />
        <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
          Weather is filled in automatically from the job site&rsquo;s location (Open-Meteo): high/low in °F,
          wind in mph and precipitation in inches.
        </p>
        <Field label="Default daily log notes" hint="Pre-fills the Notes box on every new log.">
          <textarea
            className="input"
            rows={4}
            aria-label="Default daily log notes"
            value={s.default_notes ?? ""}
            onChange={(e) => setS((v) => ({ ...v, default_notes: e.target.value }))}
            maxLength={4000}
          />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={save}>
            {busy ? "Saving…" : "Save settings"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default DailyLogSettingsModal;
