"use client";

/**
 * Homeowner portal → Updates (CU-01): the builder's published weekly updates, each with
 * its photo collage. Photos are fetched with the session token (never public).
 */

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { Icons } from "@/components/icons";
import { Card, ErrorNote, Loading, PageHeader, day } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { portalFiles } from "@/lib/pkg/pkg_files";
import type { PortalUpdate } from "@/types/pkg/pkg_files";

function CollagePhoto({ updateId, docId, variant, onClick }: { updateId: string; docId: string; variant: "thumb" | "file"; onClick?: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    portalFiles
      .updatePhotoUrl(updateId, docId, variant)
      .then((u) => {
        if (alive) {
          made = u;
          setUrl(u);
        } else URL.revokeObjectURL(u);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [updateId, docId, variant]);
  if (failed) return <div className="h-full w-full" style={{ background: "var(--surface-2)" }} />;
  if (!url) return <div className="skeleton h-full w-full" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt="Progress photo"
      onClick={onClick}
      className={variant === "thumb" ? "h-full w-full cursor-pointer object-cover" : ""}
      style={variant === "file" ? { maxHeight: "85vh", maxWidth: "100%", objectFit: "contain" } : undefined}
    />
  );
}

function Collage({ u, onOpen }: { u: PortalUpdate; onOpen: (docId: string) => void }) {
  const ids = u.photo_ids;
  if (!ids.length) return null;
  const cols = ids.length === 1 ? 1 : ids.length === 2 || ids.length === 4 ? 2 : 3;
  return (
    <div className="mt-3 grid gap-1.5 overflow-hidden rounded-xl" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }} aria-label="Photo collage">
      {ids.map((id, i) => (
        <div key={id} style={{ aspectRatio: ids.length === 1 ? "16 / 9" : "1 / 1", gridColumn: ids.length === 3 && i === 0 ? "span 3" : undefined }}>
          <CollagePhoto updateId={u.id} docId={id} variant="thumb" onClick={() => onOpen(id)} />
        </div>
      ))}
    </div>
  );
}

export default function MyUpdatesPage() {
  const updates = useAsync(() => portalFiles.updates(), []);
  const [big, setBig] = useState<{ u: string; d: string } | null>(null);

  if (updates.loading) return <Loading label="Loading updates" />;
  if (updates.error) return <ErrorNote message={updates.error} />;

  const rows = updates.data ?? [];

  return (
    <>
      <PageHeader title="Updates" subtitle="News, progress and photos your builder has posted about your home." />

      {rows.length === 0 ? (
        <Card>
          <p className="py-8 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>
            No updates have been posted yet.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4">
          {rows.map((u) => (
            <Card key={u.id}>
              <article aria-label={u.title}>
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h3 className="text-base font-semibold">{u.title}</h3>
                  <span className="whitespace-nowrap text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {u.job_label} · {day(u.posted_on)}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm" style={{ color: "var(--fg-muted)" }}>
                  {u.body}
                </p>
                <Collage u={u} onOpen={(d) => setBig({ u: u.id, d })} />
              </article>
            </Card>
          ))}
        </div>
      )}
      {big &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Photo"
            className="fixed inset-0 flex items-center justify-center p-4"
            style={{ zIndex: 100, background: "rgba(8,12,20,0.92)" }}
            onClick={() => setBig(null)}
          >
            <button className="icon-btn absolute right-4 top-4" style={{ color: "#fff" }} aria-label="Close photo" onClick={() => setBig(null)}>
              <Icons.close size={20} />
            </button>
            <CollagePhoto updateId={big.u} docId={big.d} variant="file" />
          </div>,
          document.body,
        )}
    </>
  );
}
