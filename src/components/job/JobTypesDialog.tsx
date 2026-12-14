"use client";

/**
 * Manage the job type list ("Kitchen", "Addition / ADU" ...): add, rename,
 * deactivate / reactivate. There is no delete - jobs already typed keep their type.
 */

import { useState } from "react";

import { useToast } from "@/components/Toast";
import { Badge, ErrorNote, Loading, Modal } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { jobTypesApi } from "@/lib/pkg/found_jobs";
import type { JobType } from "@/types/pkg/found_jobs";

export function JobTypesDialog({ onClose, onChanged }: { onClose: () => void; onChanged?: () => void }) {
  const types = useAsync(() => jobTypesApi.list(true), []);
  const toast = useToast();
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(done: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      toast.success(done);
      types.reload();
      onChanged?.();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (await run(`${name} added`, () => jobTypesApi.create(name))) setNewName("");
  }

  async function rename(t: JobType) {
    const name = editing?.name.trim() ?? "";
    if (!name || name === t.name) {
      setEditing(null);
      return;
    }
    if (await run(`Renamed to ${name}`, () => jobTypesApi.update(t.id, { name }))) setEditing(null);
  }

  return (
    <Modal open title="Job types" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
          What custom and remodel jobs are grouped by. Deactivating a type hides it from the
          picker; jobs that already use it keep it.
        </p>

        <form onSubmit={add} className="flex gap-2">
          <input
            className="input flex-1"
            aria-label="New job type"
            placeholder="New job type, e.g. Pool & Spa"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={120}
          />
          <button type="submit" className="btn btn-primary" disabled={busy || !newName.trim()}>
            Add
          </button>
        </form>

        {error && <ErrorNote message={error} />}

        {types.loading && !types.data ? (
          <Loading />
        ) : (
          <ul className="divide-y" style={{ borderColor: "var(--border)" }} data-testid="job-type-list">
            {(types.data ?? []).map((t) => (
              <li key={t.id} className="flex items-center gap-2 py-2" data-job-type={t.name}>
                {editing?.id === t.id ? (
                  <>
                    <input
                      className="input flex-1"
                      aria-label={`Rename ${t.name}`}
                      value={editing.name}
                      autoFocus
                      maxLength={120}
                      onChange={(e) => setEditing({ id: t.id, name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void rename(t);
                        }
                        if (e.key === "Escape") setEditing(null);
                      }}
                    />
                    <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void rename(t)}>
                      Save
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <span className="flex-1 text-sm" style={t.is_active ? {} : { color: "var(--fg-subtle)" }}>
                      {t.name}
                    </span>
                    {!t.is_active && <Badge tone="neutral">Inactive</Badge>}
                    <button
                      className="btn btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() => setEditing({ id: t.id, name: t.name })}
                    >
                      Rename
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          t.is_active ? `${t.name} deactivated` : `${t.name} reactivated`,
                          () => jobTypesApi.update(t.id, { is_active: !t.is_active }),
                        )
                      }
                    >
                      {t.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="flex justify-end pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}
