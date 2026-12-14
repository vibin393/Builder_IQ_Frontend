"use client";

/**
 * PLN-03 / MSG-04 building blocks for other record pages (PO, CO, bid package…):
 *
 *   <SpecLinks entityType="purchase_order" entityId={po.id} jobId={po.job_id} />
 *       "View Plans and Specs": the specs linked to the record, with a picker to link
 *       more (GET /specs?job_id=) and unlink.
 *   <CreateRfiButton sourceType="purchase_order" sourceId={po.id} vendorId={po.vendor_id} />
 *       "Create RFI" from a PO or bid package (POST /purchase-orders/{id}/rfis,
 *       /bid-packages/{id}/rfis). Change orders use the existing /change-orders/{id}/rfis.
 *   useRfiCounts("purchase_order", ids) → { [id]: count } for an "RFIs" list column.
 */

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { ErrorNote, Field, Modal } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { filesPkg } from "@/lib/pkg/pkg_files";
import type { RfiSourceType } from "@/types/pkg/pkg_files";

export function SpecLinks({
  entityType,
  entityId,
  jobId,
  readOnly = false,
}: {
  entityType: string;
  entityId: string;
  jobId?: string | null;
  readOnly?: boolean;
}) {
  const toast = useToast();
  const [n, setN] = useState(0);
  const links = useAsync(() => filesPkg.specLinks(entityType, entityId), [entityType, entityId, n]);
  const [picking, setPicking] = useState(false);
  const specs = useAsync(() => (picking ? filesPkg.specs(jobId) : Promise.resolve([])), [picking, jobId]);
  const [choice, setChoice] = useState("");

  const linked = new Set((links.data ?? []).map((l) => l.spec_id));
  async function add() {
    if (!choice) return;
    try {
      await filesPkg.addSpecLink(choice, entityType, entityId);
      toast.success("Spec linked");
      setChoice("");
      setPicking(false);
      setN((x) => x + 1);
    } catch (e) {
      toast.error("Could not link the spec", e instanceof Error ? e.message : undefined);
    }
  }
  async function remove(id: string) {
    try {
      await filesPkg.removeSpecLink(id);
      setN((x) => x + 1);
    } catch (e) {
      toast.error("Could not unlink", e instanceof Error ? e.message : undefined);
    }
  }

  return (
    <section data-testid={`spec-links-${entityType}`}>
      <div className="mb-2 flex items-center gap-2">
        <h3 className="text-sm font-semibold">
          Plans &amp; specs <span style={{ color: "var(--fg-subtle)" }}>({links.data?.length ?? 0})</span>
        </h3>
        <span className="flex-1" />
        <Link href={jobId ? `/drawings?job=${jobId}` : "/drawings"} className="text-xs hover:underline" style={{ color: "var(--brand)" }}>
          View plans and specs
        </Link>
        {!readOnly && (
          <Button size="sm" variant="ghost" onClick={() => setPicking((p) => !p)}>
            Link spec
          </Button>
        )}
      </div>
      {links.error && <ErrorNote message={links.error} />}
      {picking && (
        <div className="mb-2 flex flex-wrap gap-2">
          <select className="input" style={{ width: "auto", minWidth: "14rem" }} value={choice} onChange={(e) => setChoice(e.target.value)} aria-label="Choose a spec">
            <option value="">Choose a spec…</option>
            {(specs.data ?? [])
              .filter((s) => !linked.has(s.id))
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.section} · {s.title} (rev {s.revision}){s.group_name ? ` — ${s.group_name}` : ""}
                </option>
              ))}
          </select>
          <Button size="sm" variant="primary" disabled={!choice} onClick={() => void add()}>
            Link
          </Button>
        </div>
      )}
      <ul className="grid gap-1">
        {(links.data ?? []).map((l) => (
          <li key={l.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm" style={{ border: "1px solid var(--border)" }}>
            <span className="tnum font-medium">{l.section}</span>
            <span className="min-w-0 flex-1 truncate">{l.title}</span>
            <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
              rev {l.revision} · {l.status}
            </span>
            {!readOnly && (
              <button className="text-xs hover:underline" style={{ color: "var(--danger)" }} onClick={() => void remove(l.id)}>
                Unlink
              </button>
            )}
          </li>
        ))}
        {links.data && links.data.length === 0 && (
          <li className="text-sm" style={{ color: "var(--fg-subtle)" }}>
            No specs linked.
          </li>
        )}
      </ul>
    </section>
  );
}

export function CreateRfiButton({
  sourceType,
  sourceId,
  vendorId,
  jobId,
  label = "Create RFI",
  onCreated,
}: {
  sourceType: "purchase_order" | "bid_package";
  sourceId: string;
  vendorId?: string | null;
  jobId?: string | null;
  label?: string;
  onCreated?: (rfi: { id: string; rfi_number: string }) => void;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const r = await filesPkg.rfiFrom(sourceType, sourceId, {
        subject: String(f.get("subject") ?? "").trim(),
        question: String(f.get("question") ?? "").trim(),
        due_on: String(f.get("due_on") || "") || null,
        assigned_vendor_id: vendorId ?? null,
        job_id: jobId ?? null,
      });
      toast.success(`${r.rfi_number} raised`);
      setOpen(false);
      onCreated?.(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not raise the RFI");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Modal open={open} title={label} onClose={() => setOpen(false)}>
        <form onSubmit={submit} className="grid gap-3">
          <Field label="Subject">
            <input name="subject" className="input" required maxLength={300} autoFocus />
          </Field>
          <Field label="Question">
            <textarea name="question" className="input" rows={4} required maxLength={4000} />
          </Field>
          <Field label="Response due">
            <input name="due_on" type="date" className="input" />
          </Field>
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              Raise RFI
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** { recordId: rfiCount } for an "RFIs" column on a PO / CO / bid-package list. */
export function useRfiCounts(sourceType: RfiSourceType, ids: string[]): Record<string, number> {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    let alive = true;
    filesPkg
      .rfiCounts(sourceType, key.split(","))
      .then((c) => alive && setCounts(c))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [sourceType, key]);
  return counts;
}
