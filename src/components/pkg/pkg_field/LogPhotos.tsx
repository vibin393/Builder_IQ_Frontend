"use client";

/**
 * Photo strip for a daily log card. Images are fetched with the user's token and
 * shown as blob: URLs (the files are not public). `portal` switches to the scoped
 * homeowner / trade file routes.
 */

import { useEffect, useState } from "react";

import { filesApi } from "@/lib/pkg/found_files";
import { fieldApi } from "@/lib/pkg/pkg_field";
import type { LogFile } from "@/types/pkg/pkg_field";

function Thumb({ file, portal }: { file: LogFile; portal?: "homeowner" | "portal" }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    const load = portal ? fieldApi.portalFileUrl(portal, file.id, "thumb") : filesApi.objectUrl(file.id, "thumb");
    load
      .then((u) => {
        if (alive) {
          made = u;
          setUrl(u);
        } else URL.revokeObjectURL(u);
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [file.id, portal]);
  const open = () => (portal ? fieldApi.openPortalFile(portal, file.id) : filesApi.open(file.id)).catch(() => {});
  return (
    <button
      type="button"
      onClick={open}
      className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border"
      style={{ borderColor: "var(--border)", background: "var(--neutral-soft)" }}
      title={file.name}
      aria-label={`Open photo ${file.name}`}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={file.name} className="h-full w-full object-cover" />
      ) : (
        <span className="text-[10px]" style={{ color: "var(--fg-subtle)" }}>
          photo
        </span>
      )}
    </button>
  );
}

export function LogPhotos({ files, portal }: { files: LogFile[]; portal?: "homeowner" | "portal" }) {
  const photos = files.filter((f) => f.is_image);
  const others = files.filter((f) => !f.is_image);
  if (!files.length) return null;
  return (
    <div className="mt-3">
      {photos.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1" data-testid="log-photos">
          {photos.map((f) => (
            <Thumb key={f.id} file={f} portal={portal} />
          ))}
        </div>
      )}
      {others.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {others.map((f) => (
            <button
              key={f.id}
              type="button"
              className="rounded-full px-2.5 py-1 text-xs"
              style={{ background: "var(--neutral-soft)", color: "var(--fg-muted)" }}
              onClick={() =>
                (portal ? fieldApi.openPortalFile(portal, f.id) : filesApi.open(f.id)).catch(() => {})
              }
            >
              📎 {f.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default LogPhotos;
