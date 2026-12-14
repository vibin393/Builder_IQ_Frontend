"use client";

/**
 * Time clock dialogs (TC-01..08): clock in a named user or a crew, manual shift
 * create/edit, company Settings + Rates, and the per-job geofencing / job-costing
 * card.
 */

import { useEffect, useState } from "react";

import { useToast } from "@/components/Toast";
import { CheckboxField, ErrorNote, Field, Modal, money } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fieldApi } from "@/lib/pkg/pkg_field";
import type { CostCode } from "@/types/api";
import type { FieldUser, RatesRead, TcShift, TimeClockSettings } from "@/types/pkg/pkg_field";

import { errMsg, fromLocalInput, toLocalInput, WEEKDAYS } from "./util";

type JobOpt = { id: string; job_number: string; name?: string | null };
export const GENERAL = "__general";
const jobLabel = (j: JobOpt) => (j.name ? `${j.job_number} · ${j.name}` : j.job_number);

function JobSelect({
  value,
  onChange,
  jobs,
  general,
}: {
  value: string;
  onChange: (v: string) => void;
  jobs: JobOpt[];
  general: boolean;
}) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Job">
      {general && <option value={GENERAL}>General (non-job time)</option>}
      {jobs.map((j) => (
        <option key={j.id} value={j.id}>
          {jobLabel(j)}
        </option>
      ))}
    </select>
  );
}

function CostCodeSelect({ value, onChange, codes, required }: { value: string; onChange: (v: string) => void; codes: CostCode[]; required: boolean }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Cost code" required={required}>
      <option value="">{required ? "Choose…" : "—"}</option>
      {codes.map((c) => (
        <option key={c.id} value={c.id}>
          {c.code} — {c.name}
        </option>
      ))}
    </select>
  );
}

function useLocation() {
  const toast = useToast();
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const capture = () => {
    if (!navigator.geolocation) {
      toast.error("Location unavailable", "This device has no geolocation.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        toast.success("Location captured");
      },
      () => toast.error("Location denied", "Permission was not granted."),
    );
  };
  return { coords, capture };
}

/* ---------------------------------------------------------------- clock in */

export function ClockInModal({
  mode,
  jobId,
  jobs,
  users,
  codes,
  settings,
  onClose,
  onDone,
}: {
  mode: "user" | "crew";
  jobId: string;
  jobs: JobOpt[];
  users: FieldUser[];
  codes: CostCode[];
  settings: TimeClockSettings | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [job, setJob] = useState(jobId);
  const [userId, setUserId] = useState("");
  const [name, setName] = useState("");
  const [crew, setCrew] = useState<string[]>([]);
  const [shiftType, setShiftType] = useState("regular");
  const [cc, setCc] = useState("");
  const { coords, capture } = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const general = !!settings?.show_general_job;
  const needCode = !!settings?.require_cost_code;

  async function go() {
    setBusy(true);
    setError(null);
    const job_id = job === GENERAL ? null : job;
    try {
      if (mode === "user") {
        if (!userId && !name.trim()) throw new Error("Choose a user, or type the worker's name.");
        const s = await fieldApi.clockIn({
          job_id,
          user_id: userId || null,
          worker_name: userId ? null : name.trim(),
          cost_code_id: cc || null,
          shift_type: shiftType,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
        });
        toast.success("Clocked in", `${s.worker_name} is now on the clock.`);
        if (s.out_of_bounds === "out_of_bounds")
          toast.error("Outside the geofence", `${s.clock_in_distance_mi} miles from the job site.`);
      } else {
        if (!crew.length) throw new Error("Choose at least one user.");
        const r = await fieldApi.clockInUsers({ job_id, user_ids: crew, cost_code_id: cc || null, lat: coords?.lat ?? null, lng: coords?.lng ?? null });
        toast.success(
          `${r.clocked_in.length} clocked in`,
          r.skipped.length ? `${r.skipped.length} already on the clock` : undefined,
        );
      }
      onDone();
    } catch (err) {
      setError(errMsg(err) ?? "Could not clock in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={mode === "user" ? "Clock in" : "Clock in users"} onClose={onClose}>
      <div className="max-h-[72vh] space-y-3 overflow-y-auto pr-1">
        <Field label="Job">
          <JobSelect value={job} onChange={setJob} jobs={jobs} general={general} />
        </Field>
        {mode === "user" ? (
          <>
            <Field label="User">
              <select className="input" value={userId} onChange={(e) => setUserId(e.target.value)} aria-label="User">
                <option value="">Someone without a login…</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </Field>
            {!userId && (
              <Field label="Worker name">
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" aria-label="Worker name" maxLength={200} />
              </Field>
            )}
            <Field label="Shift type">
              <select className="input" value={shiftType} onChange={(e) => setShiftType(e.target.value)} aria-label="Shift type">
                <option value="regular">Regular</option>
                <option value="overtime">Overtime</option>
                <option value="pto">PTO</option>
              </select>
            </Field>
          </>
        ) : (
          <fieldset>
            <legend className="mb-1 text-sm font-medium">Users</legend>
            <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2" style={{ borderColor: "var(--border)" }}>
              {users.map((u) => (
                <label key={u.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    aria-label={`Clock in ${u.full_name}`}
                    checked={crew.includes(u.id)}
                    onChange={() => setCrew((c) => (c.includes(u.id) ? c.filter((x) => x !== u.id) : [...c, u.id]))}
                  />
                  {u.full_name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <Field label="Cost code" hint={needCode ? "Required by your time clock settings." : "Optional."}>
          <CostCodeSelect value={cc} onChange={setCc} codes={codes} required={needCode} />
        </Field>
        <div className="flex items-center justify-between rounded-lg p-3" style={{ background: "var(--neutral-soft)" }}>
          <span className="text-sm">{coords ? `📍 ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}` : "No location captured"}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={capture}>
            Use my location
          </button>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={go}>
            {busy ? "Clocking in…" : mode === "user" ? "Clock in" : `Clock in ${crew.length || ""} user${crew.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------- shift form */

export function ShiftFormModal({
  shift,
  jobId,
  jobs,
  users,
  codes,
  settings,
  onClose,
  onDone,
}: {
  shift: TcShift | null;
  jobId: string;
  jobs: JobOpt[];
  users: FieldUser[];
  codes: CostCode[];
  settings: TimeClockSettings | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const editing = !!shift;
  const [job, setJob] = useState(shift ? (shift.job_id ?? GENERAL) : jobId);
  const [userId, setUserId] = useState(shift?.user_id ?? "");
  const [name, setName] = useState(shift?.worker_name ?? "");
  const [cc, setCc] = useState(shift?.cost_code_id ?? "");
  const [type, setType] = useState<string>(shift?.shift_type ?? "regular");
  const [start, setStart] = useState(toLocalInput(shift?.clock_in_at) || defaultStart());
  const [end, setEnd] = useState(toLocalInput(shift?.clock_out_at) || (shift ? "" : defaultEnd()));
  const [brk, setBrk] = useState("");
  const [notes, setNotes] = useState(shift?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const job_id = job === GENERAL ? null : job;
    try {
      if (shift) {
        await fieldApi.updateShift(shift.id, {
          job_id,
          cost_code_id: cc || null,
          shift_type: type,
          clock_in_at: fromLocalInput(start) ?? undefined,
          clock_out_at: fromLocalInput(end),
          notes: notes.trim() || null,
        });
        toast.success("Shift updated");
      } else {
        if (!userId && !name.trim()) throw new Error("Choose a user, or type the worker's name.");
        await fieldApi.createShift({
          job_id,
          user_id: userId || null,
          worker_name: userId ? null : name.trim(),
          cost_code_id: cc || null,
          shift_type: type,
          clock_in_at: fromLocalInput(start) as string,
          clock_out_at: fromLocalInput(end),
          break_minutes: brk ? Number(brk) : null,
          notes: notes.trim() || null,
        });
        toast.success("Shift added");
      }
      onDone();
    } catch (err) {
      setError(errMsg(err) ?? "Could not save the shift.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={editing ? "Edit shift" : "Add shift"} onClose={onClose}>
      <form className="max-h-[72vh] space-y-3 overflow-y-auto pr-1" onSubmit={save} aria-label="Shift form">
        {editing ? (
          <p className="text-sm font-medium">{shift?.worker_name}</p>
        ) : (
          <>
            <Field label="User">
              <select className="input" value={userId} onChange={(e) => setUserId(e.target.value)} aria-label="User">
                <option value="">Someone without a login…</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </Field>
            {!userId && (
              <Field label="Worker name">
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Worker name" maxLength={200} />
              </Field>
            )}
          </>
        )}
        <Field label="Job">
          <JobSelect value={job} onChange={setJob} jobs={jobs} general={!!settings?.show_general_job || job === GENERAL} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Clock in">
            <input type="datetime-local" className="input" value={start} onChange={(e) => setStart(e.target.value)} required aria-label="Clock in time" />
          </Field>
          <Field label="Clock out" hint="Leave empty for a shift still running.">
            <input type="datetime-local" className="input" value={end} onChange={(e) => setEnd(e.target.value)} aria-label="Clock out time" />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Shift type">
            <select className="input" value={type} onChange={(e) => setType(e.target.value)} aria-label="Shift type">
              <option value="regular">Regular</option>
              <option value="overtime">Overtime</option>
              <option value="pto">PTO</option>
            </select>
          </Field>
          {!editing && (
            <Field label="Unpaid break (minutes)">
              <input type="number" min={0} max={720} className="input" value={brk} onChange={(e) => setBrk(e.target.value)} aria-label="Break minutes" />
            </Field>
          )}
        </div>
        <Field label="Cost code">
          <CostCodeSelect value={cc} onChange={setCc} codes={codes} required={!!settings?.require_cost_code} />
        </Field>
        <Field label="Notes">
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} aria-label="Notes" />
        </Field>
        {settings?.rounding_enabled && (
          <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
            Quarter-hour rounding is on: times are rounded to the nearest 15 minutes.
          </p>
        )}
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : editing ? "Save shift" : "Add shift"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function defaultStart() {
  const d = new Date();
  d.setHours(7, 0, 0, 0);
  return toLocalInput(d.toISOString());
}
function defaultEnd() {
  const d = new Date();
  d.setHours(15, 30, 0, 0);
  if (d > new Date()) d.setDate(d.getDate() - 1);
  const s = new Date(d);
  return toLocalInput(s.toISOString());
}

/* ----------------------------------------------------------- settings/rates */

export function TimeClockSettingsModal({
  settings,
  canRates,
  onClose,
  onSaved,
}: {
  settings: TimeClockSettings;
  canRates: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [tab, setTab] = useState<"settings" | "rates">("settings");
  const [s, setS] = useState<TimeClockSettings>({ ...settings });
  const rates = useAsync(() => (canRates ? fieldApi.rates() : Promise.resolve(null as RatesRead | null)), [canRates]);
  const [mode, setMode] = useState<"user" | "cost_code">(settings.rate_mode);
  const [edits, setEdits] = useState<Record<string, { labor: string; bill: string }>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const flip = (k: keyof TimeClockSettings) => setS((v) => ({ ...v, [k]: !v[k] }));
  const num = (k: keyof TimeClockSettings, v: string) => setS((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!rates.data) return;
    const e: Record<string, { labor: string; bill: string }> = {};
    rates.data.users.forEach((u) => (e[u.user_id] = { labor: u.labor_cost ?? "", bill: u.billable_rate ?? "" }));
    rates.data.cost_codes.forEach((c) => (e[c.cost_code_id] = { labor: c.labor_cost ?? "", bill: c.billable_rate ?? "" }));
    setEdits(e);
  }, [rates.data]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (tab === "settings") {
        await fieldApi.saveTimeClockSettings({
          ...s,
          daily_ot_after: String(Number(s.daily_ot_after)),
          weekly_ot_after: String(Number(s.weekly_ot_after)),
          double_ot_after: String(Number(s.double_ot_after)),
          geofence_radius_miles: String(Number(s.geofence_radius_miles)),
        });
      } else if (rates.data) {
        const val = (v: string) => (v === "" ? null : Number(v));
        const changed = (id: string, labor: string | null, bill: string | null) =>
          (edits[id]?.labor ?? "") !== (labor ?? "") || (edits[id]?.bill ?? "") !== (bill ?? "");
        await fieldApi.saveRates({
          rate_mode: mode,
          users: rates.data.users
            .filter((u) => changed(u.user_id, u.labor_cost, u.billable_rate))
            .map((u) => ({ user_id: u.user_id, labor_cost: val(edits[u.user_id].labor), billable_rate: val(edits[u.user_id].bill) })),
          cost_codes: rates.data.cost_codes
            .filter((c) => changed(c.cost_code_id, c.labor_cost, c.billable_rate))
            .map((c) => ({ cost_code_id: c.cost_code_id, labor_cost: val(edits[c.cost_code_id].labor), billable_rate: val(edits[c.cost_code_id].bill) })),
        });
        rates.reload();
      }
      toast.success(tab === "settings" ? "Time clock settings saved" : "Rates saved");
      onSaved();
    } catch (err) {
      setError(errMsg(err) ?? "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const rateRows =
    mode === "user"
      ? (rates.data?.users ?? []).map((u) => ({ id: u.user_id, label: u.full_name ?? "" }))
      : (rates.data?.cost_codes ?? []).map((c) => ({ id: c.cost_code_id, label: `${c.code} — ${c.name}` }));

  return (
    <Modal open title="Time clock settings" onClose={onClose}>
      <div className="mb-3 flex gap-1.5" role="tablist">
        {(["settings", "rates"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className="btn btn-ghost btn-sm"
            disabled={t === "rates" && !canRates}
            onClick={() => setTab(t)}
            style={tab === t ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}
          >
            {t === "settings" ? "Settings" : "Rates"}
          </button>
        ))}
      </div>
      <div className="max-h-[64vh] space-y-4 overflow-y-auto pr-1">
        {tab === "settings" ? (
          <>
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">General defaults</h3>
              <Field label="Week start">
                <select className="input" value={s.week_start} onChange={(e) => setS({ ...s, week_start: Number(e.target.value) })} aria-label="Week start">
                  {WEEKDAYS.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </select>
              </Field>
              <CheckboxField label="Use HH:MM formatting on time clock totals" checked={s.show_hhmm} onChange={() => flip("show_hhmm")} />
              <CheckboxField label="When a job is deleted, prompt to delete its time clock shifts" checked={s.prompt_on_job_delete} onChange={() => flip("prompt_on_job_delete")} />
              <CheckboxField label={`Notify users clocked in for over ${s.long_shift_hours} hours (once)`} checked={s.notify_long_shift} onChange={() => flip("notify_long_shift")} />
              <div className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={s.auto_end_break} onChange={() => flip("auto_end_break")} aria-label="Automatically end breaks" />
                Automatically end breaks after
                <input type="number" min={1} max={480} className="input w-20" value={s.auto_end_break_minutes} onChange={(e) => setS({ ...s, auto_end_break_minutes: Number(e.target.value) })} aria-label="Break minutes before auto end" />
                minutes
              </div>
              <CheckboxField label="Show General Job (time not on a job)" checked={s.show_general_job} onChange={() => flip("show_general_job")} />
              <CheckboxField label="Require all employees to select a cost code" checked={s.require_cost_code} onChange={() => flip("require_cost_code")} />
              <Field label="Time zone" hint="Days and weeks for overtime are counted in this zone.">
                <select className="input" value={s.timezone} onChange={(e) => setS({ ...s, timezone: e.target.value })} aria-label="Time zone">
                  {["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"].map((z) => (
                    <option key={z} value={z}>
                      {z.replace("America/", "").replace("Pacific/", "").replace("_", " ")}
                    </option>
                  ))}
                </select>
              </Field>
            </section>
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Overtime defaults</h3>
              <CheckboxField label="Apply overtime rules when employees clock time or record shifts" checked={s.ot_enabled} onChange={() => flip("ot_enabled")} />
              <div className="space-y-2 pl-5" style={{ opacity: s.ot_enabled ? 1 : 0.5 }}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <input type="checkbox" checked={s.daily_ot_enabled} onChange={() => flip("daily_ot_enabled")} aria-label="Daily overtime" disabled={!s.ot_enabled} />
                  Automatically set daily overtime after
                  <input type="number" step="0.25" min={0.25} max={24} className="input w-20" value={s.daily_ot_after} onChange={(e) => num("daily_ot_after", e.target.value)} aria-label="Daily overtime hours" disabled={!s.ot_enabled} />
                  hours
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <input type="checkbox" checked={s.weekly_ot_enabled} onChange={() => flip("weekly_ot_enabled")} aria-label="Weekly overtime" disabled={!s.ot_enabled} />
                  Automatically set weekly overtime after
                  <input type="number" step="0.25" min={1} max={168} className="input w-20" value={s.weekly_ot_after} onChange={(e) => num("weekly_ot_after", e.target.value)} aria-label="Weekly overtime hours" disabled={!s.ot_enabled} />
                  hours
                </div>
                <div className="text-sm">
                  Overtime days (every hour is overtime):
                  <div className="mt-1 flex flex-wrap gap-2">
                    {WEEKDAYS.map((d, i) => (
                      <label key={d} className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          aria-label={`Overtime day ${d}`}
                          disabled={!s.ot_enabled}
                          checked={s.ot_days.includes(i)}
                          onChange={() => setS({ ...s, ot_days: s.ot_days.includes(i) ? s.ot_days.filter((x) => x !== i) : [...s.ot_days, i] })}
                        />
                        {d.slice(0, 3)}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <input type="checkbox" checked={s.double_ot_enabled} onChange={() => flip("double_ot_enabled")} aria-label="Recognize double overtime" disabled={!s.ot_enabled} />
                  Recognize double overtime after
                  <input type="number" step="0.25" min={0.25} max={24} className="input w-20" value={s.double_ot_after} onChange={(e) => num("double_ot_after", e.target.value)} aria-label="Double overtime hours" disabled={!s.ot_enabled} />
                  hours in a day
                </div>
                <CheckboxField label="Multiply cost rates by 1.5x for overtime and 2x for double overtime hours" checked={s.multiply_ot_cost} onChange={() => flip("multiply_ot_cost")} disabled={!s.ot_enabled} />
                <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                  Example: 8 regular hours × $20 + 2 OT × $30 + 2 double OT × $40 = $300 (vs. $240 without overtime).
                </p>
              </div>
            </section>
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Rounding</h3>
              <CheckboxField label="Enable quarter-hour rounding" checked={s.rounding_enabled} onChange={() => flip("rounding_enabled")} />
              <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                Examples: 7:52 AM → 7:45 AM, 7:53 AM → 8:00 AM, 5:07 PM → 5:00 PM, 5:08 PM → 5:15 PM.{" "}
                <strong>Legal compliance note:</strong> rounding is allowed under the federal FLSA only when it is neutral
                over time and does not consistently under-pay employees; some states (e.g. California) restrict it.
                Check with your payroll or legal advisor before turning it on.
              </p>
            </section>
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Geofencing</h3>
              <div className="flex items-center gap-2 text-sm">
                Radius
                <input type="number" step="0.05" min={0.05} max={50} className="input w-24" value={s.geofence_radius_miles} onChange={(e) => num("geofence_radius_miles", e.target.value)} aria-label="Geofence radius in miles" />
                miles
              </div>
              <CheckboxField label="Default Time Clock geofencing to ON for all new jobs" checked={s.geofence_new_jobs} onChange={() => flip("geofence_new_jobs")} />
            </section>
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Job costing</h3>
              <CheckboxField label="Include Time Clock labor in the Job Costing Budget" checked={s.include_labor_in_budget} onChange={() => flip("include_labor_in_budget")} />
            </section>
          </>
        ) : (
          <>
            <div className="flex items-center gap-4 text-sm">
              Hourly rate tracking:
              <label className="flex items-center gap-1">
                <input type="radio" name="rate-mode" checked={mode === "user"} onChange={() => setMode("user")} /> By user
              </label>
              <label className="flex items-center gap-1">
                <input type="radio" name="rate-mode" checked={mode === "cost_code"} onChange={() => setMode("cost_code")} /> By cost code
              </label>
            </div>
            <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
              Default labor cost and billable rate per hour. Changes apply to costing from now on.
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ color: "var(--fg-subtle)" }}>
                  <th className="py-1 text-left font-normal">{mode === "user" ? "Active users" : "Cost code"}</th>
                  <th className="py-1 text-left font-normal">Labor cost</th>
                  <th className="py-1 text-left font-normal">Billable rate</th>
                </tr>
              </thead>
              <tbody>
                {rateRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1 pr-2">{r.label}</td>
                    <td className="py-1 pr-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        className="input"
                        aria-label={`Labor cost for ${r.label}`}
                        value={edits[r.id]?.labor ?? ""}
                        onChange={(e) => setEdits({ ...edits, [r.id]: { ...(edits[r.id] ?? { bill: "" }), labor: e.target.value } })}
                      />
                    </td>
                    <td className="py-1">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        className="input"
                        aria-label={`Billable rate for ${r.label}`}
                        value={edits[r.id]?.bill ?? ""}
                        onChange={(e) => setEdits({ ...edits, [r.id]: { ...(edits[r.id] ?? { labor: "" }), bill: e.target.value } })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-primary" disabled={busy} onClick={save}>
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </Modal>
  );
}

/* --------------------------------------------------------------- job card */

export function JobTimeClockCard({ jobId, isAdmin, canMoney }: { jobId: string; isAdmin: boolean; canMoney: boolean }) {
  const toast = useToast();
  const cfg = useAsync(() => fieldApi.jobTimeClock(jobId), [jobId]);
  const labor = useAsync(() => (canMoney ? fieldApi.jobLabor(jobId) : Promise.resolve(null)), [jobId, canMoney]);

  async function set(body: { geofence_enabled?: boolean | null; include_labor_in_budget?: boolean | null }) {
    try {
      await fieldApi.saveJobTimeClock(jobId, body);
      toast.success("Job time clock settings saved");
      cfg.reload();
      labor.reload();
    } catch (err) {
      toast.error("Could not save", errMsg(err));
    }
  }

  const c = cfg.data;
  if (!c) return null;
  return (
    <div className="card mt-4 space-y-2 p-4 text-sm" data-testid="job-time-clock">
      <h3 className="font-semibold">This job</h3>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={c.geofence_enabled} disabled={!isAdmin} onChange={() => set({ geofence_enabled: !c.geofence_enabled })} aria-label="Enable geofencing on Time Clock shifts" />
        Enable geofencing on Time Clock shifts ({Number(c.geofence_radius_miles).toFixed(2)} mi radius)
      </label>
      {!c.has_site_location && (
        <p className="text-xs" style={{ color: "var(--warn)" }}>
          The job has no map location, so clock-ins cannot be checked against the site.
        </p>
      )}
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={c.include_labor_in_budget}
          disabled={!isAdmin}
          onChange={() => set({ include_labor_in_budget: !c.include_labor_in_budget })}
          aria-label="Include Time Clock labor in the Job Costing Budget"
        />
        Include Time Clock labor in the Job Costing Budget
        {c.include_labor_override === null && <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>(company default)</span>}
      </label>
      {labor.data && (
        <p style={{ color: "var(--fg-muted)" }} data-testid="job-labor-total">
          Time Clock labor on this job: <strong>{money(labor.data.total_cost, 2)}</strong>
          {labor.data.included_in_budget ? " — counted in job costing." : " — not counted in job costing."}
        </p>
      )}
    </div>
  );
}
