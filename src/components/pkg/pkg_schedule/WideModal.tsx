"use client";

import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Same look as the UI-kit Modal, wider (schedule item form, conflicts table). */
export function WideModal({
  title,
  onClose,
  children,
  maxWidth = "52rem",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!mounted) return null;
  return createPortal(
    <div className="overlay" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card overlay-panel p-4 sm:p-6" role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth }}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="truncate text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-sm" aria-label="Close">
            Close
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
