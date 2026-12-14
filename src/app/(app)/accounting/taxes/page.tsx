"use client";

/**
 * Taxes & payments settings (INV-04, EXT-01): company tax rates, tax groups (state +
 * county + city) picked per invoice, each job's default tax rate, variance codes for
 * variance POs, and the online-payments status.
 */

import { useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { errMsg, jobLabel, NumInput, useFinOptions } from "@/components/pkg/pkg_finance/common";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorNote, Field, Loading, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";

export default function TaxesSettingsPage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const rates = useAsync(() => fin.taxRates(), []);
  const groups = useAsync(() => fin.taxGroups(), []);
  const pay = useAsync(() => fin.paymentsConfig(), []);
  const vcodes = useAsync(() => fin.varianceCodes(), []);
  const { jobs } = useFinOptions();
  const [rate, setRate] = useState({ name: "", pct: null as number | null });
  const [group, setGroup] = useState({ name: "", rate_ids: [] as string[], is_default: false });
  const [jobId, setJobId] = useState("");
  const js = useAsync(() => (jobId ? fin.jobFinanceSettings(jobId) : Promise.resolve(null)), [jobId]);
  const [vc, setVc] = useState({ code: "", name: "" });

  async function act(fn: () => Promise<unknown>, ok: string, after: () => void) {
    try { await fn(); toast.success(ok); after(); return true; } catch (e) { toast.error("That did not go through", errMsg(e)); return false; }
  }
  const reloadTax = () => { rates.reload(); groups.reload(); };

  return (
    <div>
      <PageHeader title="Taxes & payments" subtitle="Sales tax rates and groups for client invoices, each job's default tax rate, variance codes, and online payments." />
      {/* Two independent column stacks so each card keeps its natural height (no stretched, half-empty cards). */}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="grid min-w-0 gap-5">
          <Card title="Tax rates">
            {rates.error && <ErrorNote message={rates.error} />}
            {rates.loading ? <Loading variant="text" /> : (
              <table className="data" aria-label="Tax rates">
                <tbody>
                  {(rates.data ?? []).length === 0 && <tr><td className="py-4 text-sm" style={{ color: "var(--fg-subtle)" }}>No tax rates yet.</td></tr>}
                  {(rates.data ?? []).map((r) => (
                    <tr key={r.id}>
                      <td>{r.name} {!r.is_active && <Badge>inactive</Badge>}</td><td className="num tnum">{r.rate_percent}%</td>
                      <td className="num"><Button size="sm" onClick={() => confirm({ title: `Delete ${r.name}?`, body: "It is removed from every tax group.", confirmLabel: "Delete", tone: "danger", onConfirm: () => act(() => fin.deleteTaxRate(r.id), "Deleted", reloadTax) })}>Delete</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="mt-3 grid grid-cols-[1fr_110px_auto] gap-2">
              <input className="input" placeholder="e.g. Texas state" aria-label="Tax rate name" value={rate.name} onChange={(e) => setRate({ ...rate, name: e.target.value })} />
              <NumInput label="Rate percent" placeholder="%" value={rate.pct} onChange={(v) => setRate({ ...rate, pct: v })} />
              <Button onClick={() => { if (!rate.name.trim() || rate.pct === null) { toast.error("Name and rate are required."); return; } act(() => fin.createTaxRate(rate.name.trim(), rate.pct!), "Tax rate added", () => { setRate({ name: "", pct: null }); reloadTax(); }); }}>Add rate</Button>
            </div>
          </Card>

          <Card title="Tax groups">
            {groups.loading ? <Loading variant="text" /> : (
              <table className="data" aria-label="Tax groups">
                <tbody>
                  {(groups.data ?? []).length === 0 && <tr><td className="py-4 text-sm" style={{ color: "var(--fg-subtle)" }}>No tax groups yet. A group combines rates and is what you pick on an invoice.</td></tr>}
                  {(groups.data ?? []).map((g) => (
                    <tr key={g.id}>
                      <td>{g.name} {g.is_default && <Badge tone="brand">default</Badge>}<div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{g.rate_ids.map((id) => rates.data?.find((r) => r.id === id)?.name).filter(Boolean).join(" + ")}</div></td>
                      <td className="num tnum">{g.rate_percent}%</td>
                      <td className="num whitespace-nowrap">
                        {!g.is_default && <Button size="sm" onClick={() => act(() => fin.updateTaxGroup(g.id, { is_default: true }), "Default set", reloadTax)}>Make default</Button>}
                        <Button size="sm" onClick={() => act(() => fin.deleteTaxGroup(g.id), "Deleted", reloadTax)}>Delete</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="mt-3 space-y-2">
              <input className="input" placeholder="Group name, e.g. Austin, TX" aria-label="Tax group name" value={group.name} onChange={(e) => setGroup({ ...group, name: e.target.value })} />
              <div className="flex flex-wrap gap-3">
                {(rates.data ?? []).map((r) => (
                  <label key={r.id} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={group.rate_ids.includes(r.id)}
                    onChange={() => setGroup({ ...group, rate_ids: group.rate_ids.includes(r.id) ? group.rate_ids.filter((x) => x !== r.id) : [...group.rate_ids, r.id] })} /> {r.name}</label>
                ))}
              </div>
              <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={group.is_default} onChange={(e) => setGroup({ ...group, is_default: e.target.checked })} /> Company default</label>
              <Button onClick={() => { if (!group.name.trim()) { toast.error("A name is required."); return; } act(() => fin.createTaxGroup({ name: group.name.trim(), rate_ids: group.rate_ids, is_default: group.is_default }), "Tax group added", () => { setGroup({ name: "", rate_ids: [], is_default: false }); reloadTax(); }); }}>Add group</Button>
            </div>
          </Card>
        </div>
        <div className="grid min-w-0 gap-5">
          <Card title="Job default tax rate">
            <Field label="Job"><select className="input" value={jobId} onChange={(e) => setJobId(e.target.value)}><option value="">Choose a job…</option>{jobs.map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}</select></Field>
            {jobId && js.data && (
              <div className="mt-3">
                <Field label="Default tax group" hint={js.data.explicit ? undefined : "Using the company default"}>
                  <select className="input" value={js.data.default_tax_group_id ?? ""} onChange={(e) => act(() => fin.setJobFinanceSettings(jobId, e.target.value || null), "Job default saved", js.reload)}>
                    <option value="">No tax</option>{(groups.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.name} ({g.rate_percent}%)</option>)}
                  </select>
                </Field>
              </div>
            )}
          </Card>

          <Card title="Variance codes">
            <table className="data" aria-label="Variance codes">
              <tbody>
                {(vcodes.data ?? []).length === 0 && <tr><td className="py-4 text-sm" style={{ color: "var(--fg-subtle)" }}>No variance codes yet.</td></tr>}
                {(vcodes.data ?? []).map((v) => (
                  <tr key={v.id}><td className="font-medium">{v.code}</td><td>{v.name}</td>
                    <td className="num"><Button size="sm" onClick={() => act(() => fin.deleteVarianceCode(v.id), "Deleted", vcodes.reload)}>Delete</Button></td></tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 grid grid-cols-[110px_1fr_auto] gap-2">
              <input className="input" placeholder="Code" aria-label="Variance code" value={vc.code} onChange={(e) => setVc({ ...vc, code: e.target.value })} />
              <input className="input" placeholder="e.g. Missed in estimate" aria-label="Variance code name" value={vc.name} onChange={(e) => setVc({ ...vc, name: e.target.value })} />
              <Button onClick={() => act(() => fin.createVarianceCode(vc.code.trim(), vc.name.trim()), "Variance code added", () => { setVc({ code: "", name: "" }); vcodes.reload(); })}>Add</Button>
            </div>
          </Card>

          <Card title="Online payments">
            {pay.loading ? <Loading variant="text" /> : pay.data?.enabled ? (
              <div className="space-y-2 text-sm">
                <Badge tone="ok">Connected — {pay.data.provider}</Badge>
                <p>Homeowners see <strong>Pay online</strong> on open invoices in their portal. Card and bank details are entered on the provider&apos;s hosted page; BuilderIQ never stores them.</p>
                {!pay.data.webhook_configured && <p style={{ color: "var(--warn)" }}>Set STRIPE_WEBHOOK_SECRET so paid invoices are marked paid automatically.</p>}
              </div>
            ) : (
              <div className="space-y-2 text-sm">
                <Badge tone="warn">Online payments not set up</Badge>
                <p className="break-words">To let clients pay invoices by card or ACH, an administrator sets <code>STRIPE_SECRET_KEY</code> and <code>STRIPE_WEBHOOK_SECRET</code> on the server and points the Stripe webhook at <code className="break-all">/api/v1/finance/payments/stripe/webhook</code>. Until then, record payments manually.</p>
              </div>
            )}
          </Card>
        </div>
      </div>
      {dialog}
    </div>
  );
}
