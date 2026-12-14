"use client";

/**
 * Time clock & employee locator.
 *
 * "On the clock" is presence — who is clocked in right now, on a break or not, and
 * whether they clocked in inside the job's geofence. The map plots those locations.
 * Shifts are the history: regular / overtime / double-overtime split by the company
 * overtime rules, breaks, manual entry and editing, approval. Settings (general,
 * overtime, rounding, geofencing) and Rates live behind More → Settings
 * (TC-01..09).
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { useUser } from "@/components/AppShell";
import { useConfirm } from "@/components/feedback";
import {
  ClockInModal,
  GENERAL,
  JobTimeClockCard,
  ShiftFormModal,
  TimeClockSettingsModal,
} from "@/components/pkg/pkg_field/TimeClockDialogs";
import { dateTime, errMsg, hoursLabel, minutesLabel } from "@/components/pkg/pkg_field/util";
import { ExportButton } from "@/components/shared/ExportButton";
import { useToast } from "@/components/Toast";
import {
  Badge,
  Card,
  CheckboxField,
  DataTable,
  EmptyState,
  ErrorNote,
  Loading,
  Menu,
  PageHeader,
  StatTile,
  Tabs,
  Tone,
} from "@/components/ui";
import { api } from "@/lib/api";
import { byId, useAsync } from "@/lib/hooks";
import { fieldApi } from "@/lib/pkg/pkg_field";
import { canSeeFinancials } from "@/lib/roles";
import type { Job, ShiftMapPoint } from "@/types/api";
import type { TcShift } from "@/types/pkg/pkg_field";

type Tab = "shifts" | "on_the_clock" | "map";
const TABS: readonly Tab[] = ["on_the_clock", "shifts", "map"] as const;

function statusToneFor(s: TcShift["status"]): Tone {
  return s === "active" ? "brand" : s === "completed" ? "ok" : "danger";
}
function oobTone(s: string): Tone {
  return s === "out_of_bounds" ? "danger" : s === "in_bounds" ? "ok" : "neutral";
}
function jobLabel(j: Job): string {
  // A custom job's name, else the plot home's elevation label.
  const name = j.name || j.elevation;
  return name ? `${j.job_number} · ${name}` : j.job_number;
}
function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

/* ---- the locator map (Leaflet from CDN, with a pin-list fallback) ---- */
function LocatorMap({ points }: { points: ShiftMapPoint[] }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<unknown>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Load Leaflet once from CDN.
  useEffect(() => {
    let cancelled = false;
    const L = (window as unknown as { L?: unknown }).L;
    if (L) {
      setReady(true);
      return;
    }
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    css.integrity = "sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H";
    css.crossOrigin = "anonymous";
    document.head.appendChild(css);
    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.async = true;
    script.integrity = "sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH";
    script.crossOrigin = "anonymous";
    script.onload = () => !cancelled && setReady(true);
    script.onerror = () => !cancelled && setFailed(true);
    document.body.appendChild(script);
    return () => {
      cancelled = true;
    };
  }, []);

  // Render / update markers.
  useEffect(() => {
    if (!ready || !ref.current) return;
    const L = (window as unknown as { L?: any }).L;
    if (!L) return;
    const pts = points.filter((p) => p.lat && p.lng);
    if (!mapRef.current) {
      const center = pts.length ? [Number(pts[0].lat), Number(pts[0].lng)] : [39.5, -98.35];
      mapRef.current = L.map(ref.current).setView(center, pts.length ? 12 : 4);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap",
        maxZoom: 19,
      }).addTo(mapRef.current);
    }
    const map = mapRef.current as any;
    map._iqMarkers?.forEach((m: any) => map.removeLayer(m));
    map._iqMarkers = [];
    const latlngs: [number, number][] = [];
    pts.forEach((p) => {
      const ll: [number, number] = [Number(p.lat), Number(p.lng)];
      latlngs.push(ll);
      const marker = L.marker(ll).addTo(map);
      marker.bindPopup(
        `<strong>${p.worker_name}</strong><br>Clocked in ${fmtTime(p.clock_in_at)}` +
          (p.out_of_bounds === "out_of_bounds" ? "<br>⚠ Out of bounds" : ""),
      );
      map._iqMarkers.push(marker);
    });
    if (latlngs.length) map.fitBounds(latlngs, { padding: [40, 40], maxZoom: 15 });
    setTimeout(() => map.invalidateSize(), 50);
  }, [ready, points]);

  if (failed) {
    return (
      <div className="p-5">
        <ErrorNote message="Map tiles could not be loaded. Locations are listed below instead." />
        <PinList points={points} />
      </div>
    );
  }

  return (
    <div>
      <div
        ref={ref}
        style={{ height: 420, width: "100%", borderRadius: 12, overflow: "hidden", background: "var(--neutral-soft)" }}
      />
      {!ready && (
        <p className="p-3 text-sm" style={{ color: "var(--fg-subtle)" }}>
          Loading map…
        </p>
      )}
      <PinList points={points} />
    </div>
  );
}

function PinList({ points }: { points: ShiftMapPoint[] }) {
  if (!points.length) return null;
  return (
    <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {points.map((p) => (
        <div key={p.id} className="card p-3">
          <div className="flex items-center justify-between">
            <span className="font-medium">{p.worker_name}</span>
            {p.out_of_bounds !== "unknown" && (
              <Badge tone={oobTone(p.out_of_bounds)}>{p.out_of_bounds.replaceAll("_", " ")}</Badge>
            )}
          </div>
          <p className="mt-1 text-xs" style={{ color: "var(--fg-subtle)" }}>
            Clocked in {fmtTime(p.clock_in_at)}
          </p>
          <a
            href={`https://www.google.com/maps?q=${p.lat},${p.lng}`}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block text-xs"
            style={{ color: "var(--brand)" }}
          >
            {Number(p.lat).toFixed(4)}, {Number(p.lng).toFixed(4)} ↗
          </a>
        </div>
      ))}
    </div>
  );
}

export default function TimeClockPage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const me = useUser();
  const isAdmin = me?.role === "owner" || me?.role === "admin";
  const canMoney = canSeeFinancials(me?.role);

  const jobs = useAsync(() => api.jobOptions(), []);
  const costCodes = useAsync(() => api.listCostCodes(), []);
  const users = useAsync(() => fieldApi.users(), []);
  const settings = useAsync(() => fieldApi.timeClockSettings(), []);
  const [jobId, setJobId] = useState<string>("");
  const [tab, setTab] = useState<Tab>("on_the_clock");
  const [unapprovedOnly, setUnapprovedOnly] = useState(false);
  const [modal, setModal] = useState<
    | { kind: "clock"; mode: "user" | "crew" }
    | { kind: "shift"; shift: TcShift | null }
    | { kind: "settings" }
    | null
  >(null);

  useEffect(() => {
    if (!jobId && jobs.data?.length) setJobId(jobs.data[0].id);
  }, [jobs.data, jobId]);

  const general = jobId === GENERAL;
  const jobParam = jobId && !general ? jobId : undefined;
  const hhmm = !!settings.data?.show_hhmm;
  const summary = useAsync(() => (general || !jobId ? Promise.resolve(null) : api.timeClockSummary(jobParam)), [jobId]);
  const active = useAsync(
    () =>
      !jobId
        ? Promise.resolve([] as TcShift[])
        : general
          ? fieldApi.activeShifts().then((rows) => rows.filter((r) => r.job_id === null))
          : fieldApi.activeShifts(jobParam),
    [jobId],
  );
  const shifts = useAsync(
    () =>
      !jobId
        ? Promise.resolve({ items: [] as TcShift[], total: 0, page: 1, size: 100 })
        : fieldApi.shifts({ job_id: jobParam, general: general || undefined, unapproved: unapprovedOnly || undefined, size: 100 }),
    [jobId, unapprovedOnly],
  );
  const mapPts = useAsync(
    () => (tab === "map" && jobId && !general ? api.shiftMap(jobParam) : Promise.resolve([] as ShiftMapPoint[])),
    [jobId, tab],
  );

  const reloadAll = useCallback(() => {
    summary.reload();
    active.reload();
    shifts.reload();
    mapPts.reload();
  }, [summary, active, shifts, mapPts]);

  const ccById = byId(costCodes.data);

  async function act(label: string, fn: () => Promise<unknown>) {
    try {
      await fn();
      toast.success(label);
      reloadAll();
    } catch (err) {
      toast.error("Could not do that", errMsg(err));
    }
  }

  function removeShift(s: TcShift) {
    confirm({
      title: "Delete shift?",
      body: `${s.worker_name}'s shift will be permanently removed.`,
      confirmLabel: "Delete",
      tone: "danger",
      onConfirm: () => act("Shift deleted", () => api.deleteShift(s.id)),
    });
  }

  const s = summary.data;
  const counts = s ? ({ on_the_clock: s.on_the_clock } as Partial<Record<Tab, number>>) : undefined;
  const shiftRows = shifts.data?.items ?? [];

  return (
    <div>
      <PageHeader
        title="Time clock"
        subtitle="Clock your team in and out, track breaks and overtime, check clock-ins against the job site, and approve shifts."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select className="input w-auto max-w-[16rem]" value={jobId} onChange={(e) => setJobId(e.target.value)} aria-label="Home">
              {settings.data?.show_general_job && <option value={GENERAL}>General (non-job time)</option>}
              {(jobs.data ?? []).map((j) => (
                <option key={j.id} value={j.id}>
                  {jobLabel(j)}
                </option>
              ))}
            </select>
            <button className="btn btn-primary" disabled={!jobId} onClick={() => setModal({ kind: "clock", mode: "user" })}>
              Clock in
            </button>
            <Menu
              label="More"
              disabled={!jobId}
              items={[
                { label: "Clock in users", run: () => setModal({ kind: "clock", mode: "crew" }) },
                { label: "Add shift", run: () => setModal({ kind: "shift", shift: null }) },
                ...(isAdmin ? [{ label: "Settings", run: () => setModal({ kind: "settings" }) }] : []),
              ]}
            />
          </div>
        }
      />

      {jobs.error && <ErrorNote message={jobs.error} />}

      {s && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatTile label="On the clock" value={s.on_the_clock} tone={s.on_the_clock ? "ok" : "default"} />
          <StatTile label="Workers today" value={s.workers_today} />
          <StatTile label="Hours today" value={hoursLabel(s.hours_today, hhmm)} />
          <StatTile label="Unapproved shifts" value={s.pending_approval} tone={s.pending_approval ? "warn" : "default"} />
          <StatTile label="Out of bounds" value={s.out_of_bounds} tone={s.out_of_bounds ? "danger" : "default"} />
        </div>
      )}

      <Tabs tabs={TABS} active={tab} onChange={setTab} counts={counts} />

      {/* ON THE CLOCK */}
      {tab === "on_the_clock" && (
        <Card padded={false}>
          {active.loading ? (
            <Loading />
          ) : active.error ? (
            <div className="p-5">
              <ErrorNote message={active.error} />
            </div>
          ) : (active.data ?? []).length === 0 ? (
            <EmptyState title="Nobody is on the clock" hint="Clock a user in, or clock in a whole crew from More." />
          ) : (
            <DataTable
              columns={[
                { key: "w", label: "Worker" },
                { key: "since", label: "Since" },
                { key: "dur", label: "Paid time" },
                { key: "loc", label: "Location" },
                { key: "cc", label: "Cost code" },
                { key: "act", label: "" },
              ]}
            >
              {(active.data ?? []).map((sh) => (
                <tr key={sh.id} aria-label={`On the clock ${sh.worker_name}`}>
                  <td className="font-medium">
                    {sh.worker_name}
                    {sh.on_break && (
                      <span className="ml-2">
                        <Badge tone="warn">On break</Badge>
                      </span>
                    )}
                  </td>
                  <td className="text-sm" style={{ color: "var(--fg-muted)" }}>
                    {dateTime(sh.clock_in_at)}
                  </td>
                  <td className="tnum">{minutesLabel(sh.paid_minutes, hhmm)} h</td>
                  <td>
                    {sh.clock_in_lat ? (
                      <Badge tone={oobTone(sh.out_of_bounds)}>
                        {sh.out_of_bounds === "unknown" ? "located" : sh.out_of_bounds.replaceAll("_", " ")}
                        {sh.clock_in_distance_mi ? ` · ${Number(sh.clock_in_distance_mi).toFixed(2)} mi` : ""}
                      </Badge>
                    ) : (
                      <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                        no location
                      </span>
                    )}
                  </td>
                  <td className="text-sm">{sh.cost_code_id ? (ccById.get(sh.cost_code_id)?.code ?? "—") : "—"}</td>
                  <td className="num">
                    <div className="flex justify-end gap-1.5">
                      {sh.on_break ? (
                        <button className="btn btn-sm btn-ghost" onClick={() => act("Break ended", () => fieldApi.endBreak(sh.id))}>
                          End break
                        </button>
                      ) : (
                        <button className="btn btn-sm btn-ghost" onClick={() => act("Break started", () => fieldApi.startBreak(sh.id))}>
                          Start break
                        </button>
                      )}
                      <button className="btn btn-sm btn-primary" onClick={() => act(`${sh.worker_name} clocked out`, () => fieldApi.clockOut(sh.id))}>
                        Clock out
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </Card>
      )}

      {/* SHIFTS */}
      {tab === "shifts" && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <CheckboxField label="Unapproved only" checked={unapprovedOnly} onChange={() => setUnapprovedOnly((v) => !v)} />
            <div className="ml-auto">
              <ExportButton
                filename="shifts"
                rows={shiftRows}
                columns={[
                  { key: "worker_name", label: "Worker" },
                  { key: "status", label: "Status" },
                  { key: "clock_in_at", label: "Clock in" },
                  { key: "clock_out_at", label: "Clock out" },
                  { key: "break_minutes", label: "Break (min)" },
                  { key: "regular_hours", label: "Regular hours" },
                  { key: "overtime_hours", label: "Overtime hours" },
                  { key: "double_overtime_hours", label: "Double overtime hours" },
                  { key: "paid", label: "Total paid hours", value: (r: TcShift) => (r.paid_minutes / 60).toFixed(2) },
                  { key: "shift_type", label: "Type" },
                  { key: "cost_code", label: "Cost code", value: (r: TcShift) => (r.cost_code_id ? ccById.get(r.cost_code_id)?.code : "") },
                  { key: "out_of_bounds", label: "Geofence" },
                  { key: "is_approved", label: "Approved" },
                  { key: "notes", label: "Notes" },
                ]}
              />
            </div>
          </div>
          <Card padded={false}>
            {shifts.loading ? (
              <Loading />
            ) : shifts.error ? (
              <div className="p-5">
                <ErrorNote message={shifts.error} />
              </div>
            ) : (
              <DataTable
                columns={[
                  { key: "w", label: "Worker" },
                  { key: "in", label: "Clock in" },
                  { key: "out", label: "Clock out" },
                  { key: "reg", label: "Regular", align: "right" },
                  { key: "ot", label: "OT", align: "right" },
                  { key: "dot", label: "Double OT", align: "right" },
                  { key: "brk", label: "Breaks", align: "right" },
                  { key: "appr", label: "Approval" },
                  { key: "act", label: "" },
                ]}
                empty={unapprovedOnly ? "No unapproved shifts." : "No shifts for this job yet."}
              >
                {shiftRows.map((sh) => (
                  <tr key={sh.id} aria-label={`Shift ${sh.worker_name}`}>
                    <td>
                      <div className="font-medium">{sh.worker_name}</div>
                      <div className="flex flex-wrap gap-1 text-xs">
                        <Badge tone={statusToneFor(sh.status)}>{sh.status}</Badge>
                        {sh.shift_type !== "regular" && <Badge>{sh.shift_type}</Badge>}
                        {sh.out_of_bounds === "out_of_bounds" && <Badge tone="danger">out of bounds</Badge>}
                      </div>
                    </td>
                    <td className="text-sm" style={{ color: "var(--fg-muted)" }}>
                      {dateTime(sh.clock_in_at)}
                    </td>
                    <td className="text-sm" style={{ color: "var(--fg-muted)" }}>
                      {dateTime(sh.clock_out_at)}
                    </td>
                    <td className="num tnum">{hoursLabel(sh.regular_hours, hhmm)}</td>
                    <td className="num tnum">{hoursLabel(sh.overtime_hours, hhmm)}</td>
                    <td className="num tnum">{hoursLabel(sh.double_overtime_hours, hhmm)}</td>
                    <td className="num tnum">{sh.break_minutes ? `${sh.break_minutes} min` : "—"}</td>
                    <td>
                      {sh.is_approved ? (
                        <Badge tone="ok">approved</Badge>
                      ) : sh.status === "completed" ? (
                        <Badge tone="warn">unapproved</Badge>
                      ) : (
                        <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                          —
                        </span>
                      )}
                    </td>
                    <td className="num">
                      <div className="flex justify-end gap-1.5">
                        {sh.status === "active" && (
                          <button className="btn btn-sm btn-ghost" onClick={() => act(`${sh.worker_name} clocked out`, () => fieldApi.clockOut(sh.id))}>
                            Clock out
                          </button>
                        )}
                        {sh.status === "completed" && !sh.is_approved && (
                          <button className="btn btn-sm btn-primary" onClick={() => act("Shift approved", () => api.approveShift(sh.id))}>
                            Approve
                          </button>
                        )}
                        <Menu
                          label="⋯"
                          items={
                            sh.is_approved
                              ? [{ label: "Withdraw approval", run: () => act("Approval withdrawn", () => api.unapproveShift(sh.id)) }]
                              : [
                                  { label: "Edit shift", run: () => setModal({ kind: "shift", shift: sh }) },
                                  { label: "Delete", run: () => removeShift(sh), tone: "danger" as const },
                                ]
                          }
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </DataTable>
            )}
          </Card>
        </>
      )}

      {/* MAP */}
      {tab === "map" && (
        <Card padded={false}>
          {mapPts.loading ? (
            <Loading variant="text" label="Loading locations" />
          ) : mapPts.error ? (
            <div className="p-5">
              <ErrorNote message={mapPts.error} />
            </div>
          ) : (mapPts.data ?? []).length === 0 ? (
            <EmptyState title="No located workers" hint="Workers appear here once they clock in with location sharing on." />
          ) : (
            <div className="p-4">
              <LocatorMap points={mapPts.data ?? []} />
            </div>
          )}
        </Card>
      )}

      {jobId && !general && <JobTimeClockCard jobId={jobId} isAdmin={isAdmin} canMoney={canMoney} />}

      {modal?.kind === "clock" && (
        <ClockInModal
          mode={modal.mode}
          jobId={jobId}
          jobs={jobs.data ?? []}
          users={users.data ?? []}
          codes={costCodes.data ?? []}
          settings={settings.data}
          onClose={() => setModal(null)}
          onDone={() => {
            setModal(null);
            reloadAll();
          }}
        />
      )}
      {modal?.kind === "shift" && (
        <ShiftFormModal
          shift={modal.shift}
          jobId={jobId}
          jobs={jobs.data ?? []}
          users={users.data ?? []}
          codes={costCodes.data ?? []}
          settings={settings.data}
          onClose={() => setModal(null)}
          onDone={() => {
            setModal(null);
            setTab("shifts");
            reloadAll();
          }}
        />
      )}
      {modal?.kind === "settings" && settings.data && (
        <TimeClockSettingsModal
          settings={settings.data}
          canRates={canMoney}
          onClose={() => setModal(null)}
          onSaved={() => {
            settings.reload();
            reloadAll();
          }}
        />
      )}

      {dialog}
    </div>
  );
}
