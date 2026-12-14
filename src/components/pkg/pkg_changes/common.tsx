"use client";

/**
 * Small shared pieces for pkg_changes: a protected image, a minimal rich-text
 * editor (for the change order Scope of Work) and a safe HTML viewer.
 */

import { useEffect, useRef, useState } from "react";

/** An <img> for a protected file: loads it with the session token, revokes on unmount. */
export function BlobImage({
  load,
  alt,
  className,
  style,
}: {
  load: () => Promise<string>;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const loader = useRef(load);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    loader
      .current()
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
  }, []);
  if (failed) {
    return (
      <div className={className} style={{ ...style, display: "grid", placeItems: "center", background: "var(--bg-subtle, #f3f4f6)", color: "var(--fg-subtle)", fontSize: 12 }}>
        No image
      </div>
    );
  }
  if (!url) return <div className={className} style={{ ...style, background: "var(--bg-subtle, #f3f4f6)" }} aria-busy="true" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={className} style={{ objectFit: "cover", ...style }} />;
}

/**
 * HTML that the server has already sanitised to a small allowlist
 * (b/i/u/p/br/ul/ol/li/h3/h4). Never pass anything else here.
 */
export function SafeHtml({ html, className }: { html: string | null; className?: string }) {
  if (!html) return null;
  return <div className={`${RICH} ${className ?? ""}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

const RICH =
  "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h3]:font-semibold [&_h4]:font-semibold [&_p]:mb-1.5";

const TOOLS: { cmd: string; label: string; title: string; arg?: string }[] = [
  { cmd: "bold", label: "B", title: "Bold" },
  { cmd: "italic", label: "I", title: "Italic" },
  { cmd: "underline", label: "U", title: "Underline" },
  { cmd: "insertUnorderedList", label: "• List", title: "Bulleted list" },
  { cmd: "insertOrderedList", label: "1. List", title: "Numbered list" },
  { cmd: "formatBlock", label: "H", title: "Heading", arg: "h4" },
];

/** A minimal rich-text editor. The server sanitises whatever it sends. */
export function RichTextEditor({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (html: string) => void;
  label: string;
  placeholder?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const initial = useRef(value);
  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== initial.current) ref.current.innerHTML = initial.current;
  }, []);
  function run(cmd: string, arg?: string) {
    ref.current?.focus();
    document.execCommand(cmd, false, arg);
    onChange(ref.current?.innerHTML ?? "");
  }
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <div className="rounded-md border" style={{ borderColor: "var(--border)" }}>
        <div className="flex flex-wrap gap-1 border-b p-1" style={{ borderColor: "var(--border)" }} role="toolbar" aria-label={`${label} formatting`}>
          {TOOLS.map((t) => (
            <button
              key={t.title}
              type="button"
              className="btn btn-ghost btn-sm"
              title={t.title}
              aria-label={t.title}
              onMouseDown={(e) => {
                e.preventDefault();
                run(t.cmd, t.arg);
              }}
              style={{ fontWeight: t.cmd === "bold" ? 700 : undefined, fontStyle: t.cmd === "italic" ? "italic" : undefined, textDecoration: t.cmd === "underline" ? "underline" : undefined }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div
          ref={ref}
          role="textbox"
          aria-multiline="true"
          aria-label={label}
          contentEditable
          suppressContentEditableWarning
          data-placeholder={placeholder}
          className={`${RICH} min-h-[110px] px-3 py-2 text-sm outline-none`}
          onInput={(e) => onChange((e.target as HTMLDivElement).innerHTML)}
        />
      </div>
    </div>
  );
}

export function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
        {label}
      </div>
      <div className="tnum font-medium">{value}</div>
    </div>
  );
}

export const COST_TYPES = ["labor", "material", "subcontractor", "equipment", "other"] as const;

export function errText(e: unknown, fallback: string) {
  return e instanceof Error ? e.message : fallback;
}
