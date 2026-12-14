"use client";

/**
 * #71 BTService Setup: configurable warranty categories (seeded from the old fixed list, which
 * old requests keep using), warranty packages (category -> months of cover, e.g. 1-yr
 * workmanship, 2-yr systems, 10-yr structural), package per community, and the coverage
 * panel shown on a warranty request.
 */

import { useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { Badge, Card, DataTable, ErrorNote, Field, Loading, Modal, day, titleCase } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { setupApi } from "@/lib/pkg/pkg_setupplus";
import type { RequestCoverage, WCategory, WPackage, WPackageItem } from "@/types/pkg/pkg_setupplus";

const err = (e: unknown) => (e instanceof Error ? e.message : undefined);
const LEGACY = ["structural", "roofing", "plumbing", "electrical", "heating", "exterior", "interior", "joinery",
  "appliance", "damp", "drainage", "landscaping", "other"];

function months(n: number) {
  return n % 12 === 0 ? `${n / 12} yr` : `${n} mo`;
}

export function WarrantySetup() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const cats = useAsync(() => setupApi.wCategories(), []);
  const pkgs = useAsync(() => setupApi.wPackages(), []);
  const comms = useAsync(() => setupApi.communityPackages(), []);
  const [newCat, setNewCat] = useState({ name: "", legacy_category: "other" });
  const [editingPkg, setEditingPkg] = useState<WPackage | "new" | null>(null);
  const reloadAll = () => { cats.reload(); pkgs.reload(); comms.reload(); };
  async function run(p: Promise<unknown>, ok: string) {
    try {
      await p;
      toast.success(ok);
      reloadAll();
    } catch (e) {
      toast.error("Not saved", err(e));
    }
  }

  return (
    <div className="space-y-6" data-testid="warranty-setup">
      <Card title="Warranty categories" padded={false} action={
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newCat.name.trim()) void run(setupApi.addWCategory(newCat).then(() => setNewCat({ name: "", legacy_category: "other" })), "Category added"); }}>
          <input className="input" style={{ maxWidth: 180 }} name="new_category" placeholder="New category" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} />
          <select className="input" style={{ maxWidth: 150 }} value={newCat.legacy_category} onChange={(e) => setNewCat({ ...newCat, legacy_category: e.target.value })} title="Base category for old reports">
            {LEGACY.map((l) => <option key={l} value={l}>{titleCase(l)}</option>)}
          </select>
          <button className="btn btn-primary btn-sm" type="submit">Add</button>
        </form>
      }>
        {cats.loading ? <Loading /> : cats.error ? <div className="p-4"><ErrorNote message={cats.error} /></div> : (
          <div className="overflow-x-auto">
            <DataTable columns={[{ key: "n", label: "Category" }, { key: "b", label: "Base (old list)" }, { key: "u", label: "Requests", align: "right" },
              { key: "s", label: "Status" }, { key: "a", label: "", align: "right" }]}>
              {(cats.data ?? []).map((c: WCategory) => (
                <tr key={c.id} data-testid="wcat-row" style={c.is_active ? undefined : { opacity: 0.6 }}>
                  <td className="font-medium">{c.name}{c.key === c.legacy_category && <span className="ml-1"><Badge tone="neutral">built-in</Badge></span>}</td>
                  <td>{titleCase(c.legacy_category ?? "other")}</td>
                  <td className="num">{c.used + (c.legacy_requests ?? 0)}</td>
                  <td>{c.is_active ? <Badge tone="ok">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}</td>
                  <td className="num whitespace-nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => {
                      const name = window.prompt("Rename category", c.name);
                      if (name && name.trim() && name !== c.name) void run(setupApi.patchWCategory(c.id, { name: name.trim() }), "Renamed");
                    }}>Rename</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => run(setupApi.patchWCategory(c.id, { is_active: !c.is_active }), "Saved")}>
                      {c.is_active ? "Deactivate" : "Activate"}
                    </button>
                    {c.key !== c.legacy_category && (
                      <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => confirm({
                        title: `Delete ${c.name}?`, tone: "danger", confirmLabel: "Delete", body: "Only an unused category can be deleted.",
                        onConfirm: () => run(setupApi.deleteWCategory(c.id), "Deleted"),
                      })}>Delete</button>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>

      <Card title="Warranty packages" action={<Button size="sm" variant="primary" onClick={() => setEditingPkg("new")}>Add package</Button>}>
        {pkgs.loading ? <Loading /> : (
          <div className="fill-last grid gap-4 md:grid-cols-2" data-testid="wpackages">
            {(pkgs.data ?? []).map((p) => {
              const tiers = new Map<string, number>();
              for (const it of p.items) tiers.set(`${it.coverage_label ?? "Cover"} · ${months(it.coverage_months)}`, (tiers.get(`${it.coverage_label ?? "Cover"} · ${months(it.coverage_months)}`) ?? 0) + 1);
              return (
                <div key={p.id} className="card p-4" data-testid="wpackage">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold">{p.name} {p.is_default && <Badge tone="brand">Default</Badge>} {!p.is_active && <Badge tone="neutral">Inactive</Badge>}</div>
                      {p.description && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{p.description}</div>}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditingPkg(p)}>Edit</button>
                      <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => confirm({
                        title: `Delete ${p.name}?`, tone: "danger", confirmLabel: "Delete", body: "Communities using it must be moved to another package first.",
                        onConfirm: () => run(setupApi.deleteWPackage(p.id), "Deleted"),
                      })}>Delete</button>
                    </div>
                  </div>
                  <ul className="mt-2 text-sm">
                    {[...tiers.entries()].map(([k, n]) => <li key={k}>{k} <span style={{ color: "var(--fg-subtle)" }}>({n} categor{n === 1 ? "y" : "ies"})</span></li>)}
                  </ul>
                  <div className="mt-2 text-xs" style={{ color: "var(--fg-subtle)" }}>Communities: {p.communities.join(", ") || "none"}</div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card title="Package per community" padded={false}>
        {comms.loading ? <Loading /> : (
          <div className="overflow-x-auto">
            <DataTable columns={[{ key: "c", label: "Community" }, { key: "p", label: "Warranty package" }, { key: "e", label: "In effect" }]}>
              {(comms.data ?? []).map((c) => (
                <tr key={c.community_id} data-testid="community-package-row">
                  <td className="font-medium">{c.community_name}</td>
                  <td>
                    <select className="input" style={{ maxWidth: 260 }} aria-label={`Package for ${c.community_name}`} value={c.package_id ?? ""}
                      onChange={(e) => run(setupApi.setCommunityPackage(c.community_id, e.target.value || null), "Package assigned")}>
                      <option value="">Company default</option>
                      {(pkgs.data ?? []).filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </td>
                  <td className="text-sm">{c.effective_package ?? "Built-in 2 / 10 year rules"}{c.uses_default ? " (default)" : ""}</td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>
      {editingPkg && cats.data && (
        <PackageDialog pkg={editingPkg === "new" ? null : editingPkg} cats={cats.data} onClose={() => setEditingPkg(null)}
          onDone={() => { setEditingPkg(null); reloadAll(); }} />
      )}
      {dialog}
    </div>
  );
}

function PackageDialog({ pkg, cats, onClose, onDone }: { pkg: WPackage | null; cats: WCategory[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const init = new Map((pkg?.items ?? []).map((i) => [i.category_id, i]));
  const [name, setName] = useState(pkg?.name ?? "");
  const [description, setDescription] = useState(pkg?.description ?? "");
  const [isDefault, setIsDefault] = useState(pkg?.is_default ?? false);
  const [rows, setRows] = useState(cats.filter((c) => c.is_active || init.has(c.id)).map((c) => ({
    category_id: c.id, name: c.name, on: init.has(c.id),
    coverage_months: String(init.get(c.id)?.coverage_months ?? 12), coverage_label: init.get(c.id)?.coverage_label ?? "Workmanship",
  })));
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setError(null);
    const items: WPackageItem[] = rows.filter((r) => r.on).map((r) => ({ category_id: r.category_id, coverage_months: Number(r.coverage_months), coverage_label: r.coverage_label || null }));
    try {
      if (pkg) await setupApi.patchWPackage(pkg.id, { name, description: description || null, is_default: isDefault, items });
      else await setupApi.addWPackage({ name, description: description || null, is_default: isDefault, items });
      toast.success("Package saved");
      onDone();
    } catch (e) {
      setError(err(e) ?? "Could not save");
      throw e;
    }
  }
  return (
    <Modal open title={pkg ? `Edit ${pkg.name}` : "Add a warranty package"} onClose={onClose}>
      <div className="space-y-3" data-testid="package-dialog">
        <Field label="Package name"><input className="input" name="package_name" value={name} onChange={(e) => setName(e.target.value)} maxLength={160} /></Field>
        <Field label="Description"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} /> Company default (communities without a package)</label>
        <div className="overflow-x-auto" style={{ maxHeight: 340 }}>
          <table className="data">
            <thead><tr><th>Covered</th><th>Category</th><th>Tier</th><th className="num">Months</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.category_id}>
                  <td><input type="checkbox" aria-label={`Cover ${r.name}`} checked={r.on} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, on: e.target.checked } : x))} /></td>
                  <td className="text-sm">{r.name}</td>
                  <td><input className="input" style={{ maxWidth: 130 }} value={r.coverage_label} disabled={!r.on} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, coverage_label: e.target.value } : x))} /></td>
                  <td className="num"><input className="input" style={{ maxWidth: 80 }} type="number" min={0} max={600} aria-label={`Months for ${r.name}`} value={r.coverage_months} disabled={!r.on}
                    onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, coverage_months: e.target.value } : x))} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button variant="primary" onClick={save} loadingText="Saving…">Save package</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Warranty request: configured category (picker) + the cover it gets from the community's package. */
export function WarrantyCoveragePanel({ requestId, canEdit = true, onChange }: { requestId: string; canEdit?: boolean; onChange?: () => void }) {
  const toast = useToast();
  const cov = useAsync(() => setupApi.requestCoverage(requestId), [requestId]);
  const cats = useAsync(() => setupApi.wCategories(true), []);
  const [data, setData] = useState<RequestCoverage | null>(null);
  const c = data ?? cov.data;
  async function pick(id: string) {
    try {
      setData(await setupApi.setRequestCategory(requestId, id));
      toast.success("Category changed");
      onChange?.();
    } catch (e) {
      toast.error("Not changed", err(e));
    }
  }
  return (
    <Card title="Warranty package cover">
      {cov.loading && !c ? <Loading /> : !c ? <ErrorNote message={cov.error ?? "Not available"} /> : (
        <div className="space-y-2 text-sm" data-testid="coverage-panel">
          <label className="block">
            <span className="mb-1 block text-xs" style={{ color: "var(--fg-subtle)" }}>Category</span>
            <select className="input" name="w_category" value={c.category_id ?? ""} disabled={!canEdit} onChange={(e) => pick(e.target.value)}>
              {!c.category_id && <option value="">—</option>}
              {(cats.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
          <div className="flex justify-between gap-3"><span style={{ color: "var(--fg-subtle)" }}>Package</span><span className="text-right font-medium">{c.package_name ?? "Built-in rules"}</span></div>
          <div className="flex justify-between gap-3"><span style={{ color: "var(--fg-subtle)" }}>Cover</span>
            <span className="text-right font-medium">{c.coverage_label ? `${c.coverage_label} · ` : ""}{months(c.coverage_months)}</span></div>
          {c.closing_date ? (<>
            <div className="flex justify-between gap-3"><span style={{ color: "var(--fg-subtle)" }}>Closed</span><span className="font-medium">{day(c.closing_date)}</span></div>
            <div className="flex justify-between gap-3"><span style={{ color: "var(--fg-subtle)" }}>Covered until</span>
              <span className="font-medium" data-testid="coverage-verdict" style={{ color: c.in_coverage ? "var(--ok)" : "var(--danger)" }}>
                {day(c.expires_on)} · {c.in_coverage ? "in coverage" : "expired"}
              </span></div>
          </>) : <p style={{ color: "var(--fg-subtle)" }}>No closing date on this home yet, so cover cannot be measured.</p>}
          {c.package_items.length > 0 && (
            <details className="pt-1">
              <summary className="cursor-pointer text-xs" style={{ color: "var(--brand)" }}>All cover in this package</summary>
              <ul className="mt-1 space-y-0.5 text-xs">
                {c.package_items.map((it) => (
                  <li key={it.category_id} className="flex justify-between gap-2">
                    <span>{it.category_name}</span>
                    <span style={{ color: it.in_coverage === false ? "var(--danger)" : undefined }}>{months(it.coverage_months)}{it.expires_on ? ` · ${day(it.expires_on)}` : ""}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </Card>
  );
}
