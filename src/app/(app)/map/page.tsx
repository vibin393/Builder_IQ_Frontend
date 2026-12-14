"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ErrorNote, Loading, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { Job, Lead } from "@/types/api";

/* eslint-disable @typescript-eslint/no-explicit-any */

const LEAFLET_VERSION = "1.9.4";
const CLUSTER_VERSION = "1.5.3";

// Free base layers (no API key). Terrain = OpenTopoMap, Satellite = Esri World Imagery.
const TILES: Record<string, { url: string; attr: string }> = {
  street: { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attr: "&copy; OpenStreetMap contributors" },
  terrain: { url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", attr: "&copy; OpenTopoMap (CC-BY-SA)" },
  satellite: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", attr: "&copy; Esri" },
};

// Load Leaflet (CSS + JS) from the CDN once, resolving when window.L is ready.
let leafletPromise: Promise<any> | null = null;
function loadLeaflet(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if ((window as any).L) return Promise.resolve((window as any).L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    // SRI hashes below pin Leaflet 1.9.4 (cdnjs minified build). If
    // LEAFLET_VERSION changes, regenerate both from the cdnjs SRI metadata.
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = `https://cdnjs.cloudflare.com/ajax/libs/leaflet/${LEAFLET_VERSION}/leaflet.min.css`;
    css.integrity = "sha512-h9FcoyWjHcOcmEVkxOfTLnmZFWIH0iZhZT1H2TbOq55xssQGEJHEaIm+PgoUaZbRvQTNTluNOEfb1ZRy6D3BOw==";
    css.crossOrigin = "anonymous";
    document.head.appendChild(css);
    const js = document.createElement("script");
    js.src = `https://cdnjs.cloudflare.com/ajax/libs/leaflet/${LEAFLET_VERSION}/leaflet.min.js`;
    js.async = true;
    js.integrity = "sha512-puJW3E/qXDqYp9IfhAI54BJEaWIfloJ7JWs7OeD5i6ruC9JZL1gERT1wjtwXFlh7CjE7ZJ+/vcRZRkIYIb6p4g==";
    js.crossOrigin = "anonymous";
    js.onload = () => resolve((window as any).L);
    js.onerror = () => reject(new Error("Could not load the map library."));
    document.head.appendChild(js);
  });
  return leafletPromise;
}

// Leaflet.markercluster (SAL-18), loaded after Leaflet. Resolves false if the CDN is
// unreachable, in which case the map simply shows unclustered pins.
let clusterPromise: Promise<boolean> | null = null;
function loadCluster(): Promise<boolean> {
  if ((window as any).L?.markerClusterGroup) return Promise.resolve(true);
  if (clusterPromise) return clusterPromise;
  clusterPromise = new Promise((resolve) => {
    const base = `https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/${CLUSTER_VERSION}`;
    for (const f of ["MarkerCluster.css", "MarkerCluster.Default.min.css"]) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = `${base}/${f}`;
      css.crossOrigin = "anonymous";
      document.head.appendChild(css);
    }
    const js = document.createElement("script");
    js.src = `${base}/leaflet.markercluster.js`;
    js.async = true;
    js.crossOrigin = "anonymous";
    js.onload = () => resolve(!!(window as any).L?.markerClusterGroup);
    js.onerror = () => resolve(false);
    document.head.appendChild(js);
  });
  return clusterPromise;
}

type Pin = {
  kind: "home" | "lead";
  id: string;
  lat: number;
  lng: number;
  title: string;
  sub: string;
  status: string;
  href: string;
};

function esc(s: string): string {
  return (s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
}

const pressed = { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 };
const plain = { background: "var(--surface-2)", color: "var(--fg-muted)" };

export default function MapPage() {
  const [layer, setLayer] = useState<"all" | "home" | "lead">("all");
  const [base, setBase] = useState<"street" | "terrain" | "satellite">("street");
  const [cluster, setCluster] = useState(true);
  const [clusterOk, setClusterOk] = useState(true);
  const [full, setFull] = useState(false);
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const tileRef = useRef<any>(null);
  const layerGroups = useRef<{ home: any; lead: any } | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    const l = new URLSearchParams(window.location.search).get("layer");
    if (l === "home" || l === "lead") setLayer(l);
  }, []);

  const communities = useAsync(() => api.listCommunities(), []);
  const jobs = useAsync(() => api.listJobs({ size: 200 } as any).then((p) => p.items), []);
  const leads = useAsync(() => api.listLeads({ size: 200 } as any).then((p) => p.items), []);

  const pins = useMemo<Pin[]>(() => {
    const out: Pin[] = [];
    // Every job with a position: a custom job's own geocoded address, else its plot's
    // (the server resolves which into display_latitude / display_longitude).
    (jobs.data ?? []).forEach((j: Job) => {
      if (j.display_latitude == null || j.display_longitude == null) return;
      out.push({
        kind: "home",
        id: j.id,
        lat: Number(j.display_latitude),
        lng: Number(j.display_longitude),
        title: j.display_name,
        sub: j.display_address || "",
        status: j.status,
        href: `/jobs/${j.id}`,
      });
    });
    (leads.data ?? []).forEach((l: Lead) => {
      if (l.latitude == null || l.longitude == null) return;
      out.push({
        kind: "lead",
        id: l.id,
        lat: Number(l.latitude),
        lng: Number(l.longitude),
        title: l.full_name,
        sub: [l.city, l.project_type].filter(Boolean).join(" · "),
        status: l.status,
        href: `/leads/${l.id}`,
      });
    });
    return out;
  }, [jobs.data, leads.data]);

  const loading = communities.loading || jobs.loading || leads.loading;
  const homeCount = pins.filter((p) => p.kind === "home").length;
  const leadCount = pins.filter((p) => p.kind === "lead").length;

  /** Zoom to every pin currently shown ("Map all"). */
  const mapAll = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const shown = pins.filter((p) => layer === "all" || p.kind === layer);
    if (shown.length) map.fitBounds(shown.map((p) => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 14 });
  }, [pins, layer]);

  // Build the map once the data and the library are both ready; rebuild the marker
  // groups when clustering is switched.
  useEffect(() => {
    if (loading || !mapEl.current) return;
    let disposed = false;
    loadLeaflet()
      .then(async (L) => {
        const haveCluster = await loadCluster();
        if (disposed || !mapEl.current) return;
        setClusterOk(haveCluster);
        if (!mapRef.current) {
          mapRef.current = L.map(mapEl.current, { scrollWheelZoom: true }).setView([32.9, -117.1], 9);
          tileRef.current = L.tileLayer(TILES[base].url, { maxZoom: 19, attribution: TILES[base].attr }).addTo(mapRef.current);
        }
        const map = mapRef.current;
        if (layerGroups.current) {
          map.removeLayer(layerGroups.current.home);
          map.removeLayer(layerGroups.current.lead);
        }
        const useCluster = cluster && haveCluster;
        const make = (kind: string) =>
          useCluster
            ? L.markerClusterGroup({
                showCoverageOnHover: false,
                maxClusterRadius: 50,
                iconCreateFunction: (c: any) =>
                  L.divIcon({
                    className: "",
                    html: `<span data-cluster="${kind}" style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;background:${kind === "home" ? "#2563eb" : "#d97706"};color:#fff;font-weight:700;font-size:12px;border:3px solid rgba(255,255,255,.85);box-shadow:0 1px 4px rgba(0,0,0,.4)">${c.getChildCount()}</span>`,
                    iconSize: [34, 34],
                  }),
              })
            : L.layerGroup();
        layerGroups.current = { home: make("home"), lead: make("lead") };
        const groups = layerGroups.current;
        const color = (k: string) => (k === "home" ? "#2563eb" : "#d97706");
        const bounds: [number, number][] = [];
        pins.forEach((p) => {
          const icon = L.divIcon({
            className: "",
            html: `<span style="display:block;width:16px;height:16px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color(p.kind)};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></span>`,
            iconSize: [16, 16],
            iconAnchor: [8, 16],
          });
          const m = L.marker([p.lat, p.lng], { icon, title: p.title });
          m.bindPopup(
            `<div style="min-width:160px"><strong>${esc(p.title)}</strong><br>${esc(p.sub)}<br>` +
              `<span style="text-transform:capitalize;color:#666">${esc(p.status)}</span><br>` +
              `<a href="${p.href}" style="color:#2563eb;font-weight:600">Open ${p.kind === "home" ? "job" : "lead"} →</a></div>`,
          );
          groups[p.kind].addLayer(m);
          bounds.push([p.lat, p.lng]);
        });
        (["home", "lead"] as const).forEach((k) => {
          if (layer === "all" || layer === k) map.addLayer(groups[k]);
        });
        if (bounds.length) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
      })
      .catch((e) => setMapError(e instanceof Error ? e.message : "Map failed to load"));
    return () => {
      disposed = true;
    };
    // `layer` and `base` are applied by their own effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, pins, cluster]);

  // Toggle which marker groups are shown.
  useEffect(() => {
    const groups = layerGroups.current;
    const map = mapRef.current;
    if (!groups || !map) return;
    [["home", groups.home], ["lead", groups.lead]].forEach(([k, g]: any) => {
      const show = layer === "all" || layer === k;
      if (show && !map.hasLayer(g)) map.addLayer(g);
      if (!show && map.hasLayer(g)) map.removeLayer(g);
    });
  }, [layer]);

  // Swap the base map layer (street / terrain / satellite).
  useEffect(() => {
    const L = (window as any).L;
    const map = mapRef.current;
    if (!L || !map || !tileRef.current) return;
    map.removeLayer(tileRef.current);
    tileRef.current = L.tileLayer(TILES[base].url, { maxZoom: 19, attribution: TILES[base].attr }).addTo(map);
    if (tileRef.current.bringToBack) tileRef.current.bringToBack();
  }, [base]);

  // Fullscreen: resize the map to its new box, and leave with Escape.
  useEffect(() => {
    const t = setTimeout(() => mapRef.current?.invalidateSize(), 60);
    if (!full) return () => clearTimeout(t);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [full]);

  const err = communities.error || jobs.error || leads.error || mapError;

  const controls = (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {([
        ["all", `All (${pins.length})`],
        ["home", `Jobs (${homeCount})`],
        ["lead", `Leads (${leadCount})`],
      ] as const).map(([v, label]) => (
        <button key={v} onClick={() => setLayer(v)} className="btn btn-sm" aria-pressed={layer === v} style={layer === v ? pressed : plain}>
          {label}
        </button>
      ))}
      <span className="ml-2 inline-flex items-center gap-1.5 text-xs" style={{ color: "var(--fg-subtle)" }}>
        <span style={{ width: 10, height: 10, borderRadius: 9999, background: "#2563eb", display: "inline-block" }} /> Jobs{" "}
        <span style={{ width: 10, height: 10, borderRadius: 9999, background: "#d97706", display: "inline-block", marginLeft: 8 }} /> Leads
      </span>
      <span className="ml-auto inline-flex flex-wrap gap-1">
        <button className="btn btn-sm" onClick={() => setCluster((c) => !c)} aria-pressed={cluster} disabled={!clusterOk} title={clusterOk ? "Group nearby pins" : "Clustering is unavailable offline"} style={cluster && clusterOk ? pressed : plain}>
          Cluster
        </button>
        <button className="btn btn-sm" onClick={mapAll} style={plain}>
          Map all
        </button>
        {(["street", "terrain", "satellite"] as const).map((b) => (
          <button key={b} onClick={() => setBase(b)} className="btn btn-sm" aria-pressed={base === b} style={{ ...(base === b ? pressed : plain), textTransform: "capitalize" }}>
            {b}
          </button>
        ))}
        <button className="btn btn-sm" onClick={() => setFull((f) => !f)} aria-pressed={full} aria-label="Toggle fullscreen view" style={full ? pressed : plain}>
          {full ? "Exit fullscreen" : "Fullscreen"}
        </button>
      </span>
    </div>
  );

  return (
    <>
      <PageHeader title="Map" subtitle="Every job and lead across the region, plotted from its address. Nearby pins cluster; click a cluster to zoom in." />
      {err && <ErrorNote message={err} />}
      {loading ? (
        <Loading label="Loading map" />
      ) : (
        <div
          data-testid="map-wrap"
          style={
            full
              ? { position: "fixed", inset: 0, zIndex: 60, background: "var(--bg, #fff)", padding: 12, display: "flex", flexDirection: "column" }
              : undefined
          }
        >
          {controls}
          <div
            ref={mapEl}
            style={{
              height: full ? undefined : "70vh",
              flex: full ? 1 : undefined,
              width: "100%",
              borderRadius: 12,
              overflow: "hidden",
              border: "1px solid var(--border)",
              zIndex: 0,
            }}
          />
        </div>
      )}
    </>
  );
}
