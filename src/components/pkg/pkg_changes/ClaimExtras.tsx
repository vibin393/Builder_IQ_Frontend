"use client";

/**
 * Warranty claim: BuilderTrend fields (WAR-02) — service coordinator, added cost,
 * show-to-client, follow-up date, original item / user — and photos/files on the
 * claim from staff and the homeowner (WAR-01) — those files now render in their own
 * Attachments card in the warranty page's main column (layout balance).
 */

import { useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, CheckboxField, ErrorNote, Field, Modal, day, money } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { warApi } from "@/lib/pkg/pkg_changes";
import type { ClaimDetails } from "@/types/pkg/pkg_changes";

import { errText } from "./common";

const STAFF = ["owner", "admin", "executive", "sales", "purchasing", "accounting", "superintendent", "warranty"];

export function ClaimExtras({ requestId }: { requestId: string; jobId?: string }) {
  const d = useAsync(() => warApi.details(requestId), [requestId]);
  const [edit, setEdit] = useState(false);
  return (
    <>
      <Card title="Service details" action={<button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(true)}>Edit</button>}>
        {d.error && <ErrorNote message={d.error} />}
        {d.data && (
          <div className="text-sm">
            <Row label="Service coordinator">{d.data.service_coordinator_name ?? "—"}</Row>
            <Row label="Added cost">{d.data.added_cost ? money(d.data.added_cost, 2) : "—"}</Row>
            <Row label="Show client?">{d.data.show_to_client ? <Badge tone="ok">Yes</Badge> : <Badge tone="neutral">Hidden from client</Badge>}</Row>
            <Row label="Follow-up">
              {d.data.follow_up_date ? (
                <span style={{ color: d.data.follow_up_due ? "var(--danger)" : undefined }}>{day(d.data.follow_up_date)}{d.data.follow_up_due ? " (due)" : ""}</span>
              ) : "—"}
            </Row>
            <Row label="Original item">{d.data.original_item ?? "—"}</Row>
            <Row label="Original user">{d.data.created_by_name ?? "Homeowner (portal)"}</Row>
          </div>
        )}
      </Card>
      {edit && d.data && <EditDetails d={d.data} onClose={() => setEdit(false)} onDone={() => { setEdit(false); d.reload(); }} />}
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1">
      <span style={{ color: "var(--fg-subtle)" }}>{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

function EditDetails({ d, onClose, onDone }: { d: ClaimDetails; onClose: () => void; onDone: () => void }) {
  const users = useAsync(() => api.listUsers(1, 100).then((p) => p.items.filter((u) => STAFF.includes(u.role) && u.is_active !== false)), []);
  const [f, setF] = useState({
    service_coordinator_id: d.service_coordinator_id ?? "",
    added_cost: d.added_cost ? String(Number(d.added_cost)) : "",
    show_to_client: d.show_to_client,
    follow_up_date: d.follow_up_date ?? "",
    original_item: d.original_item ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await warApi.saveDetails(d.request_id, {
        service_coordinator_id: f.service_coordinator_id || null,
        added_cost: f.added_cost === "" ? null : f.added_cost,
        show_to_client: f.show_to_client,
        follow_up_date: f.follow_up_date || null,
        original_item: f.original_item.trim() || null,
      });
      toast.success("Service details saved");
      onDone();
    } catch (err) {
      setError(errText(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open title="Service details" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Service coordinator">
          <select className="input" value={f.service_coordinator_id} onChange={(e) => setF((x) => ({ ...x, service_coordinator_id: e.target.value }))}>
            <option value="">Unassigned</option>
            {(users.data ?? []).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Added cost ($)"><input className="input" type="number" min="0" step="0.01" value={f.added_cost} onChange={(e) => setF((x) => ({ ...x, added_cost: e.target.value }))} /></Field>
          <Field label="Follow-up date"><input className="input" type="date" value={f.follow_up_date} onChange={(e) => setF((x) => ({ ...x, follow_up_date: e.target.value }))} /></Field>
        </div>
        <Field label="Original item"><input className="input" value={f.original_item} onChange={(e) => setF((x) => ({ ...x, original_item: e.target.value }))} maxLength={300} /></Field>
        <CheckboxField label="Show this claim to the client in their portal" checked={f.show_to_client} onChange={(e) => setF((x) => ({ ...x, show_to_client: e.target.checked }))} />
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}
