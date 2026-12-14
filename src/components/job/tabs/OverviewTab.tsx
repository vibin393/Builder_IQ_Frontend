"use client";

import { useEffect, useState } from "react";

import { useUser } from "@/components/AppShell";
import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, EmptyState, ErrorNote, Field, Loading, Modal, StatusBadge, day, money } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { jobsPkgApi, openJobTab } from "@/lib/pkg/pkg_jobs";
import { canSeeFinancials } from "@/lib/roles";
import type { Job } from "@/types/api";

import type { JobTabProps } from "./types";

export default function OverviewTab({ job, reload }: JobTabProps) {
  const jobId = job.id;
  const contract = useAsync(() => api.getContract(jobId).catch(() => null), [jobId]);
  // JOB-02: fixed price vs open book (cost plus), from the job's details.
  const details = useAsync(() => jobsPkgApi.details(jobId).catch(() => null), [jobId]);
  const openBook = details.data?.contract_type === "open_book";
  const fin = canSeeFinancials(useUser()?.role);
  const [sellOpen, setSellOpen] = useState(false);
  const toast = useToast();

  async function sign() {
    await toast.promise(api.signContract(jobId), {
      success: "Contract signed",
      error: "Could not sign the contract",
    });
    contract.reload();
    reload();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {details.data && (
        <div className="lg:col-span-2">
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] px-4 py-3 text-sm"
            style={{ background: openBook ? "var(--brand-soft)" : "var(--neutral-soft)" }}
            data-testid="contract-type"
          >
            <span>
              <strong>{openBook ? "Open book" : "Fixed price"}</strong>
              <span style={{ color: "var(--fg-muted)" }}>
                {openBook
                  ? ` — price = costs + ${details.data.markup_mode === "margin" ? "margin" : "markup"}${
                      details.data.markup_pct !== null ? ` ${Number(details.data.markup_pct)}%` : ""
                    }. The contract price follows actual cost.`
                  : " — you set the contract price for the client."}
              </span>
            </span>
            <span className="flex gap-2">
              {fin && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => openJobTab("price-summary")}>
                  Price summary
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => openJobTab("details")}>
                Change
              </button>
            </span>
          </div>
        </div>
      )}
      <Card title="Contract">
        {contract.loading ? (
          <Loading />
        ) : !contract.data ? (
          <EmptyState
            title={job.is_custom ? "This job has no contract yet" : "This home has not been sold"}
            hint="Create the contract to attach a buyer and lock the price."
            action={
              <Button variant="primary" icon="homes" onClick={() => setSellOpen(true)}>
                {job.is_custom ? "Create the contract" : "Sell this home"}
              </Button>
            }
          />
        ) : (
          <div className="space-y-3 text-sm">
            <Row label="Status" value={<StatusBadge status={contract.data.status} />} />
            <Row label="Base price" value={money(contract.data.base_price)} />
            {(!job.is_custom || Number(contract.data.lot_premium) !== 0) && (
              <Row label="Lot premium" value={money(contract.data.lot_premium)} />
            )}
            <Row label="Options" value={money(contract.data.options_total)} />
            <Row label="Incentives" value={`− ${money(contract.data.incentives)}`} />
            <div style={{ borderTop: "1px solid var(--border)" }} className="pt-3">
              <Row
                label="Total"
                value={<strong className="text-base">{money(contract.data.total_price)}</strong>}
              />
            </div>
            <Row label="Signed" value={day(contract.data.signed_date)} />
            {contract.data.status !== "signed" && (
              <Button variant="primary" block className="mt-2" loadingText="Signing…" onClick={sign}>
                Mark signed
              </Button>
            )}
          </div>
        )}
      </Card>

      <Card title="Build">
        <div className="space-y-3 text-sm">
          <Row label="Status" value={<StatusBadge status={job.status} />} />
          {job.is_custom && <Row label="Job type" value={job.job_type_name ?? "—"} />}
          {job.is_custom && <Row label="Address" value={job.display_address ?? "—"} />}
          <Row label="Start" value={day(job.start_date)} />
          <Row label="Projected completion" value={day(job.projected_completion)} />
          <Row label="Closing" value={day(job.closing_date)} />
        </div>
      </Card>

      <SellModal
        home={job}
        open={sellOpen}
        onClose={() => setSellOpen(false)}
        onDone={() => {
          setSellOpen(false);
          contract.reload();
          reload();
        }}
      />
    </div>
  );
}

export function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span style={{ color: "var(--fg-muted)" }}>{label}</span>
      <span className="tnum text-right">{value}</span>
    </div>
  );
}

function SellModal({
  home,
  open,
  onClose,
  onDone,
}: {
  /** The home being sold: its plan, development, plot and elevation price it. A custom
   *  job has none of those, so its price is entered by hand. */
  home: Job;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const jobId = home.id;
  const custom = !home.plan_id;
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    base_price: "",
    lot_premium: "0",
    incentives: "0",
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  // The price list, built up: this development's price for the plan (or the plan's
  // own), the elevation, and the plot premium. Prefilled, never forced - a sale can
  // still be agreed at a different figure. A custom job has no plan: manual price.
  const pricing = useAsync(
    () =>
      open && home.plan_id
        ? api.planPricing(home.plan_id, {
            community_id: home.community_id ?? undefined,
            lot_id: home.lot_id ?? undefined,
            elevation: home.elevation ?? undefined,
          })
        : Promise.resolve(null),
    [open, home.plan_id, home.community_id, home.lot_id, home.elevation],
  );
  const guide = pricing.data;
  useEffect(() => {
    if (!guide) return;
    setForm((f) => ({
      ...f,
      base_price: f.base_price || String(Number(guide.base_price)),
      lot_premium: f.lot_premium && f.lot_premium !== "0" ? f.lot_premium : String(Number(guide.plot_premium)),
    }));
  }, [guide]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.createContract(jobId, {
        buyer: {
          first_name: form.first_name,
          last_name: form.last_name,
          email: form.email || undefined,
        },
        base_price: form.base_price,
        lot_premium: form.lot_premium || "0",
        incentives: form.incentives || "0",
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the contract");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={custom ? "Create the contract" : "Sell this home"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={custom ? "Client first name" : "Buyer first name"}>
            <input className="input" value={form.first_name} onChange={set("first_name")} required />
          </Field>
          <Field label={custom ? "Client last name" : "Buyer last name"}>
            <input className="input" value={form.last_name} onChange={set("last_name")} required />
          </Field>
        </div>
        <Field label={custom ? "Client email" : "Buyer email"}>
          <input type="email" className="input" value={form.email} onChange={set("email")} />
        </Field>
        <div className={`grid gap-4 ${custom ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
          <Field
            label={custom ? "Contract price" : "Base price"}
            hint={
              custom
                ? "A custom job has no plan price list - enter the agreed price."
                : guide
                  ? `${guide.community_price ? "Development" : "Plan"} price ${money(guide.house_price)}${
                      Number(guide.elevation_adjustment)
                        ? ` ${Number(guide.elevation_adjustment) > 0 ? "+" : ""}${money(guide.elevation_adjustment)} elevation ${guide.elevation_code}`
                        : ""
                    }`
                  : undefined
            }
          >
            <input className="input" value={form.base_price} onChange={set("base_price")} required placeholder="420000.00" />
          </Field>
          {!custom && (
            <Field label="Lot premium">
              <input className="input" value={form.lot_premium} onChange={set("lot_premium")} />
            </Field>
          )}
          <Field label="Incentives">
            <input className="input" value={form.incentives} onChange={set("incentives")} />
          </Field>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Creating…" : "Create contract"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
