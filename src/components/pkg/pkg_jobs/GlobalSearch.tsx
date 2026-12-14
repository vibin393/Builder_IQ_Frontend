"use client";

/**
 * Header record search (GLB-09) - jobs, leads, contacts, POs, change orders, invoices,
 * bills, documents and subs/vendors, tenant-scoped and role-aware on the server
 * (GET /search?q=).
 *
 * Mounting (integrator - AppShell header):
 *   <GlobalSearch />                          compact header box, Ctrl+K / "/" focuses it
 *   <GlobalSearch placeholder="Search…" className="w-72" />
 * Props:
 *   placeholder?  input placeholder (default "Search jobs, leads, records…")
 *   className?    extra classes on the wrapper (width etc.)
 *   autoFocus?    focus on mount
 *   shortcut?     enable Ctrl/Cmd+K and "/" to focus (default true)
 *   onNavigate?   called after a result is opened (e.g. close a mobile drawer)
 * Renders nothing for external roles (trade, homeowner, architect).
 */

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { useUser } from "@/components/AppShell";
import { jobsPkgApi } from "@/lib/pkg/pkg_jobs";
import type { SearchHit, SearchResults } from "@/types/pkg/pkg_jobs";

const STAFF = new Set(["owner", "admin", "executive", "sales", "purchasing", "accounting", "superintendent", "warranty"]);

export function GlobalSearch({
  placeholder = "Search jobs, leads, records…",
  className = "",
  autoFocus = false,
  shortcut = true,
  onNavigate,
}: {
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  shortcut?: boolean;
  onNavigate?: () => void;
}) {
  const user = useUser();
  const router = useRouter();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [active, setActive] = useState(0);

  const flat: SearchHit[] = useMemo(() => (results ? results.groups.flatMap((g) => g.items) : []), [results]);

  // Debounced query.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = window.setTimeout(() => {
      jobsPkgApi
        .search(term)
        .then((r) => {
          if (!cancelled) {
            setResults(r);
            setActive(0);
            setError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : "Search failed");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [q]);

  // Ctrl/Cmd+K and "/" focus the box; clicking outside closes it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!shortcut) return;
      const typing = e.target instanceof HTMLElement && /input|textarea|select/i.test(e.target.tagName);
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    };
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [shortcut]);

  if (!user || !STAFF.has(user.role)) return null;

  const go = (hit: SearchHit) => {
    setOpen(false);
    setQ("");
    onNavigate?.();
    router.push(hit.href);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, Math.max(0, flat.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (flat[active]) go(flat[active]);
      else if (q.trim().length >= 2) {
        setOpen(false);
        router.push(`/search?q=${encodeURIComponent(q.trim())}`);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      input.current?.blur();
    }
  };

  let idx = -1;
  const showPanel = open && q.trim().length >= 2;

  return (
    <div ref={box} className={`relative ${showPanel ? "z-40" : ""} ${className}`} data-testid="global-search">
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-label="Search records"
        className="input w-full"
        placeholder={placeholder}
        value={q}
        autoFocus={autoFocus}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {showPanel && (
        <div
          id={listId}
          role="listbox"
          className="card absolute left-0 right-0 z-50 mt-1 max-h-[70vh] min-w-[18rem] overflow-auto p-1.5"
          style={{ boxShadow: "var(--shadow-md)" }}
        >
          {loading && !results && <p className="px-3 py-2 text-sm" style={{ color: "var(--fg-subtle)" }}>Searching…</p>}
          {error && <p className="px-3 py-2 text-sm" style={{ color: "var(--danger)" }}>{error}</p>}
          {results && results.total === 0 && !loading && (
            <p className="px-3 py-2 text-sm" style={{ color: "var(--fg-subtle)" }}>
              No matches for “{results.query}”.
            </p>
          )}
          {results?.groups.map((g) => (
            <div key={g.type} className="py-1">
              <p className="px-3 pb-1 text-[0.65rem] font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
                {g.label}
              </p>
              {g.items.map((hit) => {
                idx += 1;
                const me = idx;
                return (
                  <button
                    key={`${hit.type}:${hit.id}`}
                    type="button"
                    role="option"
                    aria-selected={active === me}
                    className="block w-full rounded-[var(--radius)] px-3 py-1.5 text-left text-sm"
                    style={active === me ? { background: "var(--brand-soft)" } : undefined}
                    onMouseEnter={() => setActive(me)}
                    onClick={() => go(hit)}
                    data-hit={hit.type}
                  >
                    <span className="block truncate font-medium">{hit.title}</span>
                    {hit.subtitle && (
                      <span className="block truncate text-xs" style={{ color: "var(--fg-muted)" }}>
                        {hit.subtitle}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
          {results && results.total > 0 && (
            <button
              type="button"
              className="mt-1 block w-full rounded-[var(--radius)] px-3 py-1.5 text-left text-xs"
              style={{ color: "var(--brand)" }}
              onClick={() => {
                setOpen(false);
                router.push(`/search?q=${encodeURIComponent(q.trim())}`);
              }}
            >
              See all results
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default GlobalSearch;
