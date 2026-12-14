"use client";

/**
 * Full search results (GLB-09) - where the header search's "See all results" goes.
 * Reads ?q= from the URL in an effect (no useSearchParams on a static page).
 */

import Link from "next/link";
import { useEffect, useState } from "react";

import { Card, EmptyState, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { jobsPkgApi } from "@/lib/pkg/pkg_jobs";
import type { SearchResults } from "@/types/pkg/pkg_jobs";

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setQ(new URLSearchParams(window.location.search).get("q") ?? "");
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults(null);
      return;
    }
    setLoading(true);
    setError(null);
    jobsPkgApi
      .search(q.trim(), undefined, 20)
      .then(setResults)
      .catch((err) => setError(err instanceof Error ? err.message : "Search failed"))
      .finally(() => setLoading(false));
  }, [q]);

  return (
    <>
      <PageHeader
        title="Search"
        subtitle="Jobs, leads, contacts, purchase orders, change orders, invoices, documents and subs/vendors."
      />
      <form
        className="mb-5 flex max-w-xl gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = String(new FormData(e.currentTarget).get("q") ?? "");
          window.history.pushState(null, "", `/search?q=${encodeURIComponent(v)}`);
          setQ(v);
        }}
      >
        <input key={q} name="q" defaultValue={q} className="input flex-1" placeholder="Search everything…" aria-label="Search everything" />
        <button className="btn btn-primary">Search</button>
      </form>
      <p className="mb-6 text-xs" style={{ color: "var(--fg-subtle)" }}>
        Tip: the search box in the header (Ctrl+K) shows quick results from any page.
      </p>
      {loading && <Loading label="Searching" />}
      {error && <ErrorNote message={error} />}
      {!loading && results && results.total === 0 && <EmptyState title={`No matches for “${results.query}”`} />}
      {!loading && !results && !error && <EmptyState title="Type at least two characters to search" />}
      <div className="grid gap-4 lg:grid-cols-2">
        {results?.groups.map((g) => (
          <Card key={g.type} title={`${g.label} (${g.items.length})`}>
            <ul className="space-y-2">
              {g.items.map((h) => (
                <li key={h.id}>
                  <Link href={h.href} className="font-medium" style={{ color: "var(--brand)" }}>
                    {h.title}
                  </Link>
                  {h.subtitle && (
                    <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
                      {h.subtitle}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
