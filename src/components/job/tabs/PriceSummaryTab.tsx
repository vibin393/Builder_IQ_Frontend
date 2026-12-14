"use client";

/**
 * Job Price Summary (JOB-06): original price, change orders and selections rolling up
 * to the contract price, against payments received and what remains to pay. For an
 * open-book (cost-plus) job the contract price is actual cost plus markup (JOB-02).
 */

import { PrintButton } from "@/components/shared/PrintButton";
import { Badge, Card, DataTable, EmptyState, ErrorNote, Loading, day, money, titleCase } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { jobsPkgApi } from "@/lib/pkg/pkg_jobs";

import type { JobTabProps } from "./types";

export default function PriceSummaryTab({ job }: JobTabProps) {
  const ps = useAsync(() => jobsPkgApi.priceSummary(job.id), [job.id]);
  if (ps.loading) return <Loading label="Loading the price summary" />;
  if (ps.error) return <ErrorNote message={ps.error} />;
  const p = ps.data;
  if (!p) return null;
  const openBook = p.contract_type === "open_book";
  const paidPct = Math.max(0, Math.min(100, p.percent_paid));
  const nothing = !p.change_orders.length && !p.selections.length && !p.payments.length;

  return (
    <div className="print-area space-y-5" data-testid="price-summary">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm" style={{ color: "var(--brand)" }}>
            {p.job_name}
          </p>
          <h2 className="text-xl font-semibold">Job Price Summary</h2>
          {p.job_address && (
            <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
              {p.job_address}
            </p>
          )}
        </div>
        <div className="no-print flex items-center gap-2">
          <Badge tone={openBook ? "brand" : "neutral"}>{openBook ? "Open book" : "Fixed price"}</Badge>
          <PrintButton />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-5">
          <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
            Original price
          </p>
          <p className="tnum text-2xl font-semibold" data-testid="original-price">
            {money(p.original_price, 2)}
          </p>
          <div className="mt-3 space-y-1.5 text-sm">
            <Line label="Approved change orders" value={money(p.approved_change_orders, 2)} />
            <Line label="Selections" value={money(p.selections_total, 2)} />
            {Number(p.pending_change_orders) !== 0 && (
              <Line label="Change orders awaiting approval" value={money(p.pending_change_orders, 2)} muted />
            )}
            <div className="pt-1.5" style={{ borderTop: "1px solid var(--border)" }}>
              <Line label={openBook ? "Contract price (cost + markup)" : "Contract price"} value={<strong data-testid="contract-price">{money(p.contract_price, 2)}</strong>} />
            </div>
          </div>
        </section>

        <section className="card p-5">
          <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
            Remaining to pay
          </p>
          <p className="tnum text-2xl font-semibold" data-testid="remaining">
            {money(p.remaining_to_pay, 2)}
          </p>
          <div
            className="mt-3 h-3 overflow-hidden rounded-full"
            style={{ background: "repeating-linear-gradient(45deg, var(--brand-soft), var(--brand-soft) 6px, transparent 6px, transparent 12px)" }}
            aria-label={`${paidPct}% paid`}
          >
            <div className="h-full" style={{ width: `${paidPct}%`, background: "var(--brand)" }} />
          </div>
          <div className="mt-3 text-sm">
            <Line label="Payments received" value={money(p.payments_received, 2)} />
          </div>
        </section>
      </div>

      {openBook && (
        <Card title="Open book (cost plus)">
          <div className="grid gap-3 text-sm sm:grid-cols-2" data-testid="open-book">
            <div className="space-y-1.5">
              <Line label="Actual cost to date" value={money(p.open_book.actual_cost, 2)} />
              <Line
                label={`${p.open_book.markup_mode === "margin" ? "Margin" : "Markup"} ${Number(p.open_book.markup_pct)}%`}
                value={money(p.open_book.actual_markup, 2)}
              />
              <Line label="Price to date" value={<strong>{money(p.open_book.actual_price, 2)}</strong>} />
            </div>
            <div className="space-y-1.5">
              <Line label="Projected cost (budget)" value={money(p.open_book.projected_cost, 2)} />
              <Line label="Projected price" value={money(p.open_book.projected_price, 2)} />
            </div>
          </div>
        </Card>
      )}

      {nothing ? (
        <EmptyState title="No data yet" hint="There are no payments, change orders, or selections yet for this job." />
      ) : (
        <>
          {p.change_orders.length > 0 && (
            <Card title="Change orders" padded={false}>
              <DataTable
                columns={[
                  { key: "n", label: "#" },
                  { key: "t", label: "Title" },
                  { key: "s", label: "Status" },
                  { key: "d", label: "Approved" },
                  { key: "a", label: "Amount", align: "right" },
                ]}
              >
                {p.change_orders.map((c) => (
                  <tr key={c.id}>
                    <td>{c.number}</td>
                    <td>{c.title}</td>
                    <td>{titleCase(c.status)}</td>
                    <td>{day(c.date)}</td>
                    <td className="num">{money(c.amount, 2)}</td>
                  </tr>
                ))}
              </DataTable>
            </Card>
          )}
          {p.selections.length > 0 && (
            <Card title="Selections" padded={false}>
              <DataTable columns={[{ key: "t", label: "Selection" }, { key: "d", label: "Selected" }, { key: "a", label: "Price", align: "right" }]}>
                {p.selections.map((s) => (
                  <tr key={s.id}>
                    <td>{s.title}</td>
                    <td>{day(s.date)}</td>
                    <td className="num">{money(s.amount, 2)}</td>
                  </tr>
                ))}
              </DataTable>
            </Card>
          )}
          {p.payments.length > 0 && (
            <Card title="Payments received" padded={false}>
              <DataTable
                columns={[
                  { key: "d", label: "Date" },
                  { key: "i", label: "Invoice" },
                  { key: "m", label: "Method" },
                  { key: "a", label: "Amount", align: "right" },
                ]}
              >
                {p.payments.map((x) => (
                  <tr key={x.id}>
                    <td>{day(x.date)}</td>
                    <td>{x.invoice_number}</td>
                    <td>{x.method ? titleCase(x.method) : "—"}</td>
                    <td className="num">{money(x.amount, 2)}</td>
                  </tr>
                ))}
              </DataTable>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function Line({ label, value, muted }: { label: string; value: React.ReactNode; muted?: boolean }) {
  return (
    <div className="flex items-baseline gap-2" style={muted ? { color: "var(--fg-muted)" } : undefined}>
      <span>{label}</span>
      <span className="flex-1 border-b border-dotted" style={{ borderColor: "var(--border)" }} />
      <span className="tnum">{value}</span>
    </div>
  );
}
