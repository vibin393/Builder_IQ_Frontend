"use client";

/**
 * Create / edit a daily log (DL-01..06): title, tags, narrative, crew, weather from
 * Open-Meteo with weather notes, GPS stamp, the share/notify audience (or Private),
 * and photos. New logs take the company defaults from Daily Log settings.
 */

import { useEffect, useRef, useState } from "react";

import { Attachments } from "@/components/files/Attachments";
import { useToast } from "@/components/Toast";
import { CheckboxField, ErrorNote, Field, Modal } from "@/components/ui";
import { filesApi } from "@/lib/pkg/found_files";
import { fieldApi } from "@/lib/pkg/pkg_field";
import type { DailyLogInput, DailyLogSettings, FieldDailyLog, WeatherPreview } from "@/types/pkg/pkg_field";

import { errMsg, parseTags, todayISO, weatherLine } from "./util";

type Audience = "internal" | "subs" | "owner";
const AUDIENCE: { key: Audience; label: string }[] = [
  { key: "internal", label: "Internal users" },
  { key: "subs", label: "Subs / vendors" },
  { key: "owner", label: "Client" },
];

export function DailyLogForm({
  log,
  jobs,
  fixedJobId,
  settings,
  onClose,
  onSaved,
}: {
  log?: FieldDailyLog | null;
  jobs: { id: string; job_number: string; name?: string | null }[];
  fixedJobId?: string;
  settings: DailyLogSettings | null;
  onClose: () => void;
  onSaved: (log: FieldDailyLog) => void;
}) {
  const toast = useToast();
  const editing = !!log;
  const [jobId, setJobId] = useState(log?.job_id ?? fixedJobId ?? "");
  const [when, setWhen] = useState(log?.log_date ?? todayISO());
  const [title, setTitle] = useState(log?.title ?? "");
  const [tags, setTags] = useState((log?.tags ?? []).join(", "));
  const [work, setWork] = useState(log?.work_performed ?? "");
  const [trades, setTrades] = useState(log?.trades_on_site ?? "");
  const [crew, setCrew] = useState(log?.crew_count != null ? String(log.crew_count) : "");
  const [delays, setDelays] = useState(log?.delays ?? "");
  const [notes, setNotes] = useState(log?.notes ?? settings?.default_notes ?? "");
  const [manualWeather, setManualWeather] = useState(log?.weather ?? "");
  const [incWeather, setIncWeather] = useState(log?.include_weather ?? settings?.include_weather ?? true);
  const [incNotes, setIncNotes] = useState(log?.include_weather_notes ?? settings?.include_weather_notes ?? false);
  const [weatherNotes, setWeatherNotes] = useState(log?.weather_notes ?? "");
  const [isPrivate, setPrivate] = useState(log?.is_private ?? false);
  const [share, setShare] = useState<Record<string, boolean>>({
    share_internal: log?.share_internal ?? settings?.share_internal ?? true,
    notify_internal: log?.notify_internal ?? settings?.notify_internal ?? false,
    share_subs: log?.share_subs ?? settings?.share_subs ?? false,
    notify_subs: log?.notify_subs ?? settings?.notify_subs ?? false,
    share_owner: log?.share_owner ?? settings?.share_owner ?? false,
    notify_owner: log?.notify_owner ?? settings?.notify_owner ?? false,
  });
  const [gps, setGps] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [stamp, setStamp] = useState(!editing && !!settings?.stamp_location);
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [preview, setPreview] = useState<WeatherPreview | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(false);

  // GPS stamp on create, when the company turned "Stamp location" on (DL-04).
  useEffect(() => {
    if (editing || !stamp || asked.current) return;
    asked.current = true;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsNote("This device cannot share its location.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => setGps({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy) }),
      () => setGpsNote("Location permission was not granted — the log will save without it."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, [editing, stamp]);

  // Weather preview for the chosen home and day (best effort, never blocks saving).
  useEffect(() => {
    if (!incWeather || !jobId || !when || editing) {
      setPreview(null);
      return;
    }
    let alive = true;
    fieldApi
      .weather(jobId, when)
      .then((w) => alive && setPreview(w))
      .catch(() => alive && setPreview(null));
    return () => {
      alive = false;
    };
  }, [incWeather, jobId, when, editing]);

  const toggle = (k: string) => setShare((s) => ({ ...s, [k]: !s[k] }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!jobId) {
      setError("Choose a home.");
      return;
    }
    setBusy(true);
    setError(null);
    const body: DailyLogInput = {
      log_date: when,
      title: title.trim() || null,
      tags: parseTags(tags),
      work_performed: work.trim() || null,
      trades_on_site: trades.trim() || null,
      crew_count: crew ? Number(crew) : null,
      delays: delays.trim() || null,
      notes: notes.trim() || null,
      weather: incWeather ? undefined : manualWeather.trim() || null,
      include_weather: incWeather,
      include_weather_notes: incNotes,
      weather_notes: incNotes ? weatherNotes.trim() || null : null,
      is_private: isPrivate,
      ...share,
    };
    try {
      let saved: FieldDailyLog;
      if (editing && log) {
        saved = await fieldApi.updateLog(log.id, body);
      } else {
        if (body.weather === undefined) delete body.weather;
        saved = await fieldApi.createLog({
          ...body,
          job_id: jobId,
          location_lat: stamp && gps ? Number(gps.lat.toFixed(6)) : null,
          location_lng: stamp && gps ? Number(gps.lng.toFixed(6)) : null,
          location_accuracy_m: stamp && gps ? gps.acc : null,
        });
        if (photos.length) {
          await filesApi.upload(photos, { entityType: "daily_log", entityId: saved.id, jobId });
          saved = await fieldApi.log(saved.id);
        }
      }
      toast.success(editing ? "Log updated" : "Log filed");
      onSaved(saved);
    } catch (err) {
      setError(errMsg(err) ?? "Could not save the log.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={editing ? "Edit daily log" : "New daily log"} onClose={onClose}>
      <div className="max-h-[72vh] space-y-4 overflow-y-auto pr-1">
      <form id="daily-log-form" className="space-y-4" onSubmit={submit} aria-label="Daily log form">
        <div className="grid gap-4 sm:grid-cols-2">
          {!fixedJobId && !editing ? (
            <Field label="Home">
              <select className="input" value={jobId} onChange={(e) => setJobId(e.target.value)} required aria-label="Home">
                <option value="">Choose…</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name ? `${j.job_number} · ${j.name}` : j.job_number}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label="Date" hint={editing ? undefined : "Filing again for a day adds to that entry."}>
            <input type="date" className="input" value={when} max={todayISO()} onChange={(e) => setWhen(e.target.value)} required aria-label="Date" />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title">
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} aria-label="Title" placeholder="Framing inspection day" />
          </Field>
          <Field label="Tags" hint="Comma separated.">
            <input className="input" value={tags} onChange={(e) => setTags(e.target.value)} aria-label="Tags" placeholder="framing, inspection" />
          </Field>
        </div>
        <Field label="Work performed">
          <textarea className="input" rows={3} value={work} onChange={(e) => setWork(e.target.value)} maxLength={4000} aria-label="Work performed" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Field label="Trades on site">
            <input className="input" value={trades} onChange={(e) => setTrades(e.target.value)} maxLength={500} aria-label="Trades on site" />
          </Field>
          <Field label="Crew on site">
            <input type="number" min={0} className="input" value={crew} onChange={(e) => setCrew(e.target.value)} aria-label="Crew on site" />
          </Field>
        </div>
        <Field label="Delays" hint="What stopped work, and why.">
          <input className="input" value={delays} onChange={(e) => setDelays(e.target.value)} maxLength={2000} aria-label="Delays" />
        </Field>
        <Field label="Notes">
          <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} aria-label="Notes" />
        </Field>

        <fieldset className="space-y-2 rounded-lg p-3" style={{ background: "var(--neutral-soft)" }}>
          <legend className="sr-only">Weather</legend>
          <CheckboxField label="Include weather conditions" checked={incWeather} onChange={() => setIncWeather((v) => !v)} />
          {incWeather ? (
            <p className="text-xs" style={{ color: "var(--fg-muted)" }} data-testid="weather-preview">
              {editing
                ? weatherLine(log?.weather_data) ?? "Weather is fetched for the job site when you save."
                : preview?.available
                  ? `Auto weather: ${weatherLine(preview.weather)}`
                  : jobId
                    ? "Weather will be added automatically if the job site can be located."
                    : "Choose a home to see the weather."}
            </p>
          ) : (
            <input className="input" value={manualWeather} onChange={(e) => setManualWeather(e.target.value)} placeholder="Sunny, 72°F" aria-label="Weather" maxLength={120} />
          )}
          <CheckboxField label="Include weather notes" checked={incNotes} onChange={() => setIncNotes((v) => !v)} />
          {incNotes && (
            <input className="input" value={weatherNotes} onChange={(e) => setWeatherNotes(e.target.value)} maxLength={1000} aria-label="Weather notes" placeholder="Rain stopped work at 2 PM" />
          )}
        </fieldset>

        <fieldset className="rounded-lg border p-3" style={{ borderColor: "var(--border)" }}>
          <legend className="px-1 text-sm font-medium">Sharing</legend>
          <CheckboxField label="Private — only me and admins can see this log" checked={isPrivate} onChange={() => setPrivate((v) => !v)} />
          <table className="mt-2 w-full text-sm" style={{ opacity: isPrivate ? 0.45 : 1 }}>
            <thead>
              <tr style={{ color: "var(--fg-subtle)" }}>
                <th className="py-1 text-left font-normal">Audience</th>
                <th className="py-1 font-normal">Share</th>
                <th className="py-1 font-normal">Notify</th>
              </tr>
            </thead>
            <tbody>
              {AUDIENCE.map((a) => (
                <tr key={a.key}>
                  <td className="py-1">{a.label}</td>
                  <td className="py-1 text-center">
                    <input type="checkbox" aria-label={`Share with ${a.label}`} disabled={isPrivate} checked={share[`share_${a.key}`]} onChange={() => toggle(`share_${a.key}`)} />
                  </td>
                  <td className="py-1 text-center">
                    <input type="checkbox" aria-label={`Notify ${a.label}`} disabled={isPrivate || !share[`share_${a.key}`]} checked={share[`notify_${a.key}`] && share[`share_${a.key}`]} onChange={() => toggle(`notify_${a.key}`)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </fieldset>

        {!editing && (
          <div className="space-y-2">
            <CheckboxField label="Stamp my location (GPS)" checked={stamp} onChange={() => { asked.current = false; setStamp((v) => !v); }} />
            {stamp && (
              <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
                {gps ? `📍 ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)} (±${gps.acc} m)` : gpsNote ?? "Getting your location…"}
              </p>
            )}
            <Field label="Photos & files">
              <input type="file" multiple className="input" aria-label="Photos and files" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,video/*" onChange={(e) => setPhotos(Array.from(e.target.files ?? []))} />
            </Field>
          </div>
        )}
      </form>
        {/* Outside the <form>: React events bubble through portals, and the file
            rename dialog's submit must not also submit the log. */}
        {editing && log && <Attachments entityType="daily_log" entityId={log.id} jobId={log.job_id} title="Photos & files" />}

        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="daily-log-form" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : editing ? "Save log" : "File log"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default DailyLogForm;
