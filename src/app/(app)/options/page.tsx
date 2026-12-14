"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/Button";
import { AnimatedNumber } from "@/components/feedback";
import { OptionForm } from "@/components/OptionForm";
import { OptStatusBadge, OptionsSubnav, errMsg } from "@/components/optplus/common";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Loading, PageHeader, StatTile, money } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { optplus } from "@/lib/pkg/pkg_optplus";
import type { OptionStatus } from "@/types/pkg/pkg_optplus";

export default function OptionsPage() {
  const [categoryId, setCategoryId] = useState("");
  const [active, setActive] = useState<"true" | "false" | "">("true");
  const [search, setSearch] = useState("");
  const [planId, setPlanId] = useState("");
  const options = useAsync(
    () =>
      api.listOptions({
        active: active === "" ? undefined : active === "true",
        search: search.trim() || undefined,
        plan_id: planId || undefined,
      }),
    [active, search, planId],
  );
  const meta = useAsync(() => optplus.meta(), []);
  const cats = useAsync(() => optplus.categories(), []);
  const metaById = new Map((meta.data ?? []).map((m) => [m.option_id, m]));
  const shown = (options.data ?? []).filter((o) => !categoryId || metaById.get(o.id)?.category_id === categoryId);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<OptionStatus>("inactive");
  const allOn = shown.length > 0 && shown.every((o) => picked.has(o.id));
  async function applyBulk() {
    try {
      const r = await optplus.bulkStatus({ option_ids: [...picked], status: bulkStatus, scope: "company" });
      toast.success(`${r.updated} option${r.updated === 1 ? "" : "s"} set to ${bulkStatus}`);
      setPicked(new Set());
      options.reload();
      meta.reload();
      summary.reload();
    } catch (e) {
      toast.error("Status not changed", errMsg(e));
    }
  }
  const summary = useAsync(() => api.optionPortfolio(), []);
  const plans = useAsync(() => api.listPlans(true), []);
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const s = summary.data;
  const floor = Number(s?.margin_floor_pct ?? 20);

  return (
    <>
      <PageHeader
        title="Option catalog"
        subtitle="Each option is at once a price, a cost per cost code, a schedule effect and a structural rule. A selection snapshots all of them when it is made, so editing the catalog never rewrites a home already sold."
        action={
          <Button variant="primary" onClick={() => setOpen(true)}>
            New option
          </Button>
        }
      />
      <OptionsSubnav />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Options on offer"
          value={s?.active ?? "—"}
          hint={s ? `${Object.keys(s.by_category).length} categories · ${s.archived} archived` : undefined}
        />
        <StatTile
          label="Options revenue"
          value={<AnimatedNumber value={Number(s?.confirmed_revenue ?? 0)} format={(v) => money(v)} />}
          hint={s ? `Confirmed · ${s.pending_selections} awaiting confirmation` : undefined}
        />
        <StatTile
          label="Average margin"
          value={s?.avg_margin_pct ? `${s.avg_margin_pct}%` : "—"}
          tone={s?.low_margin ? "warn" : "ok"}
          hint={s ? `${s.low_margin} below ${floor}%` : undefined}
        />
        <StatTile
          label="Priced, no cost"
          value={s?.no_costs ?? "—"}
          tone={s?.no_costs ? "danger" : "ok"}
          hint="Selling one moves the contract, not the budget"
        />
      </div>

      {s && s.top.length > 0 && (
        <Card title="Most chosen">
          <div className="flex flex-wrap gap-3">
            {s.top.map((t, i) => (
              <Link
                key={t.option_id}
                href={`/options/${t.option_id}`}
                className="rounded-lg px-3 py-2 text-sm hover:opacity-80"
                style={{ background: "var(--brand-soft)", color: "var(--brand-fg)" }}
              >
                <span className="font-semibold">#{i + 1} {t.name}</span>
                <span className="ml-2 text-xs">
                  {t.confirmed}× · {money(t.revenue)}
                </span>
              </Link>
            ))}
          </div>
        </Card>
      )}

      <div className="my-4 flex flex-wrap items-center gap-2">
        <input
          className="input"
          style={{ width: "14rem" }}
          placeholder="Search code or name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="input" style={{ width: "auto" }} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {(cats.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.option_count ? ` (${c.option_count})` : ""}
            </option>
          ))}
        </select>
        <select className="input" style={{ width: "auto" }} value={planId} onChange={(e) => setPlanId(e.target.value)}>
          <option value="">Any house type</option>
          {(plans.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              Available on {p.code} {p.name}
            </option>
          ))}
        </select>
        <select className="input" style={{ width: "auto" }} value={active} onChange={(e) => setActive(e.target.value as "true" | "false" | "")}>
          <option value="true">On offer</option>
          <option value="false">Archived</option>
          <option value="">All</option>
        </select>
      </div>

      {picked.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg p-3" style={{ background: "var(--brand-soft)" }} data-testid="catalog-bulk-bar">
          <span className="text-sm font-medium">Update status of {picked.size} option{picked.size === 1 ? "" : "s"} (company-wide):</span>
          <select className="input" style={{ width: "auto" }} value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value as OptionStatus)} aria-label="Bulk status">
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </select>
          <Button variant="primary" size="sm" onClick={applyBulk}>Update status</Button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(new Set())}>Clear</button>
          <Link href="/options/plan-codes" className="text-sm underline">Per plan or community…</Link>
        </div>
      )}

      <Card padded={false}>
        {options.loading ? (
          <Loading />
        ) : options.error ? (
          <div className="p-4">
            <ErrorNote message={options.error} />
          </div>
        ) : (
          <DataTable
            columns={[
              {
                key: "sel",
                label: <input type="checkbox" aria-label="Select all options" checked={allOn} onChange={() => setPicked(allOn ? new Set() : new Set(shown.map((o) => o.id)))} />,
              },
              { key: "opt", label: "Option" },
              { key: "cat", label: "Category" },
              { key: "price", label: "Price", align: "right" },
              { key: "cost", label: "Cost", align: "right" },
              { key: "margin", label: "Margin", align: "right" },
              { key: "days", label: "Days", align: "right" },
              { key: "sold", label: "Chosen", align: "right" },
            ]}
            empty="No options match."
          >
            {shown.map((o) => {
              const st = o.stats;
              const m = metaById.get(o.id);
              const pct = st?.margin_pct ? Number(st.margin_pct) : null;
              return (
                <tr key={o.id} style={o.is_active ? undefined : { opacity: 0.6 }}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${o.code}`}
                      checked={picked.has(o.id)}
                      onChange={() => setPicked((x) => { const n = new Set(x); if (n.has(o.id)) n.delete(o.id); else n.add(o.id); return n; })}
                    />
                  </td>
                  <td>
                    <Link href={`/options/${o.id}`} className="font-medium hover:underline" style={{ color: "var(--brand)" }}>
                      {o.name}
                    </Link>
                    <div className="flex flex-wrap items-center gap-1 text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {o.code}
                      {o.is_structural && <Badge tone="warn">structural</Badge>}
                      {st?.plans ? <Badge tone="neutral">{st.plans} plan{st.plans === 1 ? "" : "s"}</Badge> : null}
                      {o.max_quantity > 1 && <Badge tone="neutral">up to {o.max_quantity}{o.unit ? ` ${o.unit}` : ""}</Badge>}
                      {m && m.status !== "active" ? <OptStatusBadge status={m.status} /> : !o.is_active && <Badge tone="neutral">archived</Badge>}
                      {m?.nso && <Badge tone="brand">from NSO #{m.nso.number}</Badge>}
                      {m && m.rooms.length > 0 && <Badge tone="neutral">{m.rooms.map((r) => r.name).join(", ")}</Badge>}
                      {m && (m.requires > 0 || m.excludes > 0) && <Badge tone="warn">{m.requires + m.excludes} rule{m.requires + m.excludes === 1 ? "" : "s"}</Badge>}
                    </div>
                  </td>
                  <td>
                    <Badge tone="neutral">{m?.category ?? o.category}</Badge>
                  </td>
                  <td className="num">{money(o.price)}</td>
                  <td className="num">{st?.cost_lines ? money(st.cost) : <Badge tone={Number(o.price) ? "danger" : "neutral"}>none</Badge>}</td>
                  <td className="num">
                    {st?.cost_lines && pct !== null ? (
                      <span style={{ color: pct < floor ? "var(--danger)" : "var(--ok)" }}>{pct.toFixed(1)}%</span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="num">{o.schedule_days ? `${o.schedule_days > 0 ? "+" : ""}${o.schedule_days}` : "—"}</td>
                  <td className="num">
                    {st?.confirmed ?? 0}
                    {st?.attach_rate_pct ? (
                      <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                        {st.attach_rate_pct}% of homes
                      </div>
                    ) : null}
                    {st?.pending ? (
                      <div className="text-xs" style={{ color: "var(--warn)" }}>
                        {st.pending} pending
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </Card>

      {open && (
        <OptionForm
          onClose={() => setOpen(false)}
          onSaved={(o) => {
            setOpen(false);
            toast.success(`${o.code} created`, "Add its cost lines so a sale moves the budget too.");
            options.reload();
            summary.reload();
            meta.reload();
          }}
        />
      )}
    </>
  );
}
