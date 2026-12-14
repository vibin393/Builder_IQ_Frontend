"use client";

/**
 * In-app plan viewer (PLN-01): PDF sheets in the browser's PDF viewer, image sheets
 * with zoom, CAD/other files offered as a download. Files are fetched with the session
 * token into a blob: URL (plans are never public).
 *
 *   <PlanViewer sheets={set.drawings} index={i} audience={undefined|"owner"|"trade"} onIndex onClose />
 */

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/Button";
import { Icons } from "@/components/icons";
import { Loading } from "@/components/ui";
import { http } from "@/lib/api";
import { filesPkg } from "@/lib/pkg/pkg_files";
import type { PlanSheet, PortalAudience } from "@/types/pkg/pkg_files";

function kindOf(s: PlanSheet): "pdf" | "image" | "other" {
  const ct = (s.content_type ?? "").toLowerCase();
  const ext = (s.file_name ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (ct === "application/pdf" || ext === "pdf") return "pdf";
  if (/^image\/(png|jpeg|webp|gif)$/.test(ct) || ["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "image";
  return "other";
}

export function PlanViewer({
  sheets,
  index,
  audience,
  title,
  onIndex,
  onClose,
}: {
  sheets: PlanSheet[];
  index: number;
  audience?: PortalAudience;
  title?: string;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const sheet = sheets[index];
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const path = sheet ? filesPkg.sheetPath(sheet.id, audience) : "";
  const kind = sheet ? kindOf(sheet) : "other";

  useEffect(() => {
    if (!sheet) return;
    let alive = true;
    let made: string | null = null;
    setUrl(null);
    setError(null);
    setZoom(1);
    if (!sheet.has_file) {
      setError("No plan file has been uploaded for this sheet.");
      return;
    }
    if (kind === "other") return;
    http
      .objectUrl(path)
      .then((u) => {
        if (alive) {
          made = u;
          setUrl(u);
        } else URL.revokeObjectURL(u);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Could not load the plan"));
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [sheet, kind, path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && index < sheets.length - 1) onIndex(index + 1);
      if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, sheets.length, onClose, onIndex]);

  if (!sheet) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Plan viewer: ${sheet.sheet_number} ${sheet.title}`}
      className="fixed inset-0 flex flex-col"
      style={{ zIndex: 100, background: "rgba(8, 12, 20, 0.94)" }}
    >
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm text-white">
        <span className="min-w-0 flex-1 truncate font-medium">
          {title ? `${title} · ` : ""}
          {sheet.sheet_number} — {sheet.title}
        </span>
        <span className="opacity-70">
          Sheet {index + 1} / {sheets.length}
        </span>
        <button className="icon-btn" style={{ color: "#fff" }} disabled={index === 0} onClick={() => onIndex(index - 1)} aria-label="Previous sheet">
          <Icons.chevron size={18} className="rotate-180" />
        </button>
        <button className="icon-btn" style={{ color: "#fff" }} disabled={index >= sheets.length - 1} onClick={() => onIndex(index + 1)} aria-label="Next sheet">
          <Icons.chevron size={18} />
        </button>
        {kind === "image" && (
          <>
            <button className="icon-btn px-2 font-bold" style={{ color: "#fff" }} onClick={() => setZoom((z) => Math.max(0.25, z / 1.25))} aria-label="Zoom out">
              −
            </button>
            <span className="w-12 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
            <button className="icon-btn px-2 font-bold" style={{ color: "#fff" }} onClick={() => setZoom((z) => Math.min(6, z * 1.25))} aria-label="Zoom in">
              +
            </button>
            <button className="icon-btn px-2 text-xs" style={{ color: "#fff" }} onClick={() => setZoom(1)} aria-label="Fit to screen">
              Fit
            </button>
          </>
        )}
        {sheet.has_file && (
          <button className="icon-btn" style={{ color: "#fff" }} onClick={() => void http.download(path)} aria-label="Download plan">
            <Icons.upload size={17} className="rotate-180" />
          </button>
        )}
        <button className="icon-btn" style={{ color: "#fff" }} onClick={onClose} aria-label="Close viewer">
          <Icons.close size={18} />
        </button>
      </div>
      <div className="relative min-h-0 flex-1 overflow-auto px-2 pb-2">
        {error ? (
          <div className="mx-auto mt-16 max-w-md rounded-xl p-6 text-center text-white" style={{ background: "rgba(255,255,255,0.08)" }}>
            {error}
          </div>
        ) : kind === "other" ? (
          <div className="mx-auto mt-16 max-w-md rounded-xl p-6 text-center text-white" style={{ background: "rgba(255,255,255,0.08)" }}>
            <p className="font-medium">This file ({sheet.file_name}) can&apos;t be previewed in the browser.</p>
            <p className="mt-1 text-sm opacity-70">Download it to open in your CAD viewer.</p>
            <div className="mt-4">
              <Button variant="primary" onClick={() => void http.download(path)}>
                Download
              </Button>
            </div>
          </div>
        ) : !url ? (
          <div className="mt-16 text-white">
            <Loading label="Loading plan" />
          </div>
        ) : kind === "pdf" ? (
          <iframe title={`${sheet.sheet_number} ${sheet.title}`} src={url} className="h-full w-full rounded-md bg-white" />
        ) : (
          <div className="flex min-h-full items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={`${sheet.sheet_number} ${sheet.title}`}
              style={
                zoom === 1
                  ? { maxWidth: "100%", maxHeight: "calc(100vh - 70px)", objectFit: "contain", background: "#fff" }
                  : { width: `${zoom * 100}%`, maxWidth: "none", background: "#fff" }
              }
            />
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export default PlanViewer;
