"use client";

/**
 * The branded, client-facing proposal (SAL-01) — one renderer for the staff preview /
 * print page and the public client page, so what staff preview is exactly what the
 * client sees. Driven by the company's Proposal Format Settings: header layout
 * (centered / left), content layout (column / table), contact & address & company
 * info, and which columns are shown. Never receives cost, markup or internal notes —
 * the API shape it renders does not contain them.
 */

import type { PublicProposal, PublicProposalLine } from "@/types/pkg/pkg_sales";

function usd(v: string | number | null | undefined) {
  if (v === "" || v === null || v === undefined) return "";
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n.toLocaleString("en-US", { style: "currency", currency: "USD" }) : "";
}

function longDay(v: string | null | undefined) {
  if (!v) return "";
  const d = new Date(v.length === 10 ? `${v}T12:00:00` : v);
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function Paragraphs({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <>
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i} className="mb-2 whitespace-pre-line text-sm leading-relaxed">
          {p}
        </p>
      ))}
    </>
  );
}

function groupLines(lines: PublicProposalLine[]) {
  const groups: { name: string; lines: PublicProposalLine[]; total: number }[] = [];
  for (const l of lines) {
    let g = groups.find((x) => x.name === l.group_name);
    if (!g) {
      g = { name: l.group_name, lines: [], total: 0 };
      groups.push(g);
    }
    g.lines.push(l);
    g.total += Number(l.price || 0);
  }
  return groups;
}

export function ProposalDocument({ p }: { p: PublicProposal }) {
  const show = new Set(p.columns);
  const centered = p.header_layout !== "left";
  const groups = groupLines(p.lines);
  const companyBits = [p.company_address, p.company_phone, p.company_email, p.company_website].filter(Boolean);

  return (
    <article
      className="proposal-doc mx-auto w-full max-w-3xl rounded-xl p-5 sm:p-10"
      style={{ background: "#fff", color: "#111827", border: "1px solid #e5e7eb" }}
      aria-label={`Proposal: ${p.title}`}
    >
      {/* Header: company block (logo slot filled when the company record has one). */}
      <header
        className={`mb-8 flex flex-col gap-4 border-b pb-6 ${centered ? "items-center text-center" : "sm:flex-row sm:items-start sm:justify-between"}`}
        style={{ borderColor: "#e5e7eb" }}
      >
        <div className={`flex items-center gap-3 ${centered ? "flex-col" : ""}`}>
          {p.company_logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.company_logo_url} alt={`${p.company_name} logo`} style={{ maxHeight: 64, maxWidth: 220 }} />
          ) : (
            <span
              aria-hidden
              className="inline-flex h-12 w-12 items-center justify-center rounded-lg text-lg font-bold"
              style={{ background: "#1f2937", color: "#fff" }}
            >
              {p.company_name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div>
            <div className="text-xl font-bold" style={{ fontFamily: "var(--font-brand, inherit)" }}>
              {p.company_name}
            </div>
            {companyBits.length > 0 && (
              <div className="mt-0.5 text-xs" style={{ color: "#4b5563" }}>
                {companyBits.join(" · ")}
              </div>
            )}
            {p.company_license && (
              <div className="text-xs" style={{ color: "#6b7280" }}>
                License {p.company_license}
              </div>
            )}
          </div>
        </div>
        <div className={centered ? "" : "sm:text-right"}>
          <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#6b7280" }}>
            Proposal
          </div>
          {p.sent_on && <div className="text-sm">{longDay(p.sent_on)}</div>}
          {p.valid_until && (
            <div className="text-xs" style={{ color: "#6b7280" }}>
              Valid until {longDay(p.valid_until)}
            </div>
          )}
        </div>
      </header>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:justify-between">
        <h1 className="text-2xl font-semibold">{p.title}</h1>
        {(p.client_name || p.client_address) && (
          <div className="text-sm sm:text-right" aria-label="Prepared for">
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#6b7280" }}>
              Prepared for
            </div>
            {p.client_name && <div className="font-medium">{p.client_name}</div>}
            {p.client_phone && <div>{p.client_phone}</div>}
            {p.client_email && <div>{p.client_email}</div>}
            {p.client_address && <div style={{ color: "#4b5563" }}>{p.client_address}</div>}
          </div>
        )}
      </div>

      {p.intro_text && (
        <section className="mb-6">
          <Paragraphs text={p.intro_text} />
        </section>
      )}

      {p.lines.length > 0 &&
        (p.content_layout === "table" ? (
          <div className="mb-6 overflow-x-auto">
            <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #111827" }}>
                  {show.has("item_title") && <th className="py-2 pr-3 text-left">Item</th>}
                  {show.has("cost_code") && <th className="py-2 pr-3 text-left">Cost code</th>}
                  {show.has("qty_unit") && <th className="py-2 pr-3 text-right">Qty</th>}
                  {show.has("unit_price") && <th className="py-2 pr-3 text-right">Unit price</th>}
                  {show.has("price") && <th className="py-2 text-right">Price</th>}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <GroupRows key={g.name} g={g} show={show} showGroup={groups.length > 1} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mb-6 space-y-5">
            {groups.map((g) => (
              <section key={g.name}>
                {groups.length > 1 && (
                  <h2 className="mb-2 flex justify-between border-b pb-1 text-sm font-semibold" style={{ borderColor: "#e5e7eb" }}>
                    <span>{g.name}</span>
                    {show.has("price") && <span className="tabular-nums">{usd(g.total)}</span>}
                  </h2>
                )}
                <ul className="space-y-2">
                  {g.lines.map((l, i) => (
                    <li key={i} className="flex flex-wrap justify-between gap-2 text-sm">
                      <div>
                        {show.has("item_title") && <div className="font-medium">{l.title}</div>}
                        <div className="text-xs" style={{ color: "#6b7280" }}>
                          {[
                            show.has("cost_code") && l.cost_code,
                            show.has("qty_unit") && l.quantity && `${l.quantity}${l.unit ? ` ${l.unit}` : ""}`,
                            show.has("unit_price") && l.unit_price && `@ ${usd(l.unit_price)}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </div>
                      {show.has("price") && <div className="tabular-nums">{usd(l.price)}</div>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ))}

      <div className="mb-8 flex justify-end border-t pt-4" style={{ borderColor: "#111827" }}>
        <div className="text-right">
          <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#6b7280" }}>
            Total
          </div>
          <div className="text-2xl font-bold tabular-nums" data-testid="proposal-total">
            {usd(p.total)}
          </div>
        </div>
      </div>

      {p.closing_text && (
        <section className="mb-6">
          <Paragraphs text={p.closing_text} />
        </section>
      )}
      {p.release_text && (
        <section className="mb-6 rounded-lg p-4 text-xs" style={{ background: "#f9fafb", color: "#374151" }}>
          <Paragraphs text={p.release_text} />
        </section>
      )}

      {p.status === "accepted" && (
        <section className="rounded-lg border p-4 text-sm" style={{ borderColor: "#10b981", background: "#ecfdf5" }}>
          <div className="font-semibold" style={{ color: "#047857" }}>
            Accepted{p.accepted_at ? ` on ${longDay(p.accepted_at)}` : ""}
          </div>
          <div className="mt-1">
            Electronically signed by <span className="font-semibold italic">{p.accepted_by_name}</span>
          </div>
          <div className="mt-1 text-xs" style={{ color: "#4b5563" }}>
            {p.disclaimer_text}
          </div>
        </section>
      )}
      {p.status === "declined" && (
        <section className="rounded-lg border p-4 text-sm" style={{ borderColor: "#ef4444", background: "#fef2f2" }}>
          <div className="font-semibold" style={{ color: "#b91c1c" }}>
            Declined{p.decided_on ? ` on ${longDay(p.decided_on)}` : ""}
          </div>
          {p.decline_reason && <div className="mt-1">{p.decline_reason}</div>}
        </section>
      )}
    </article>
  );
}

function GroupRows({
  g,
  show,
  showGroup,
}: {
  g: { name: string; lines: PublicProposalLine[]; total: number };
  show: Set<string>;
  showGroup: boolean;
}) {
  const span = ["item_title", "cost_code", "qty_unit", "unit_price", "price"].filter((c) => show.has(c)).length || 1;
  return (
    <>
      {showGroup && (
        <tr>
          <td colSpan={span} className="pt-3 pb-1 text-xs font-semibold uppercase tracking-wider" style={{ color: "#6b7280" }}>
            {g.name}
          </td>
        </tr>
      )}
      {g.lines.map((l, i) => (
        <tr key={i} style={{ borderBottom: "1px solid #f3f4f6" }}>
          {show.has("item_title") && <td className="py-2 pr-3">{l.title}</td>}
          {show.has("cost_code") && <td className="py-2 pr-3 text-xs">{l.cost_code ?? ""}</td>}
          {show.has("qty_unit") && (
            <td className="py-2 pr-3 text-right tabular-nums">
              {l.quantity}
              {l.unit ? ` ${l.unit}` : ""}
            </td>
          )}
          {show.has("unit_price") && <td className="py-2 pr-3 text-right tabular-nums">{usd(l.unit_price)}</td>}
          {show.has("price") && <td className="py-2 text-right tabular-nums">{usd(l.price)}</td>}
        </tr>
      ))}
    </>
  );
}

export default ProposalDocument;
