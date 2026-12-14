"use client";

/**
 * Saved list views (GLB-05) — per user, per list.
 *
 *   const views = useSavedViews("change-orders");
 *   <SavedViewsMenu
 *     listKey="change-orders"                        // unique per list screen
 *     current={{ filters: { status, jobId }, sort }}  // what the list shows right now (JSON)
 *     onApply={(cfg) => { setStatus(cfg.filters?.status ?? ""); ... }}
 *     applyDefault                                   // optional (default true): apply the
 *   />                                               //   user's default view once on mount
 *
 * `current` / the applied config are plain JSON: `{ filters?, sort?, columns?, ... }` —
 * the list decides what it stores. Views are private to the signed-in user.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { useToast } from "@/components/Toast";
import { Field, Modal, Popover } from "@/components/ui";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { SavedView } from "@/types/pkg/pkg_platform";

export type ViewConfig = SavedView["config"];

export function useSavedViews(listKey: string) {
  const [views, setViews] = useState<SavedView[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    try {
      setViews(await platformApi.views(listKey));
    } catch {
      setViews([]);
    } finally {
      setLoading(false);
    }
  }, [listKey]);
  useEffect(() => { void reload(); }, [reload]);
  return {
    views,
    loading,
    reload,
    defaultView: views.find((v) => v.is_default) ?? null,
    save: async (name: string, config: ViewConfig, isDefault = false) => {
      const v = await platformApi.createView({ list_key: listKey, name, config, is_default: isDefault });
      await reload();
      return v;
    },
    update: async (id: string, body: { name?: string; config?: ViewConfig; is_default?: boolean }) => {
      await platformApi.updateView(id, body);
      await reload();
    },
    remove: async (id: string) => {
      await platformApi.deleteView(id);
      await reload();
    },
  };
}

export function SavedViewsMenu({
  listKey, current, onApply, applyDefault = true,
}: { listKey: string; current: ViewConfig; onApply: (config: ViewConfig) => void; applyDefault?: boolean }) {
  const toast = useToast();
  const sv = useSavedViews(listKey);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState("");
  const [asDefault, setAsDefault] = useState(false);
  const applied = useRef(false);

  useEffect(() => {
    if (applied.current || !applyDefault || sv.loading) return;
    applied.current = true;
    if (sv.defaultView) {
      setActiveId(sv.defaultView.id);
      onApply(sv.defaultView.config);
    }
  }, [sv.loading, sv.defaultView, applyDefault, onApply]);

  async function save() {
    if (!name.trim()) return;
    try {
      const v = await sv.save(name.trim(), current, asDefault);
      setActiveId(v.id);
      setSaveOpen(false);
      setName("");
      setAsDefault(false);
      toast.success("View saved");
    } catch (e) {
      toast.error("Could not save view", e instanceof Error ? e.message : undefined);
    }
  }

  const active = sv.views.find((v) => v.id === activeId);
  return (
    <>
      <Popover label={active ? `View: ${active.name}` : "Saved views"} width={300}>
        {(close) => (
          <div className="space-y-1">
            {sv.views.length === 0 && <p className="px-1 py-2 text-sm" style={{ color: "var(--fg-subtle)" }}>No saved views yet.</p>}
            {sv.views.map((v) => (
              <div key={v.id} className="flex items-center gap-1">
                <button className="menu-item flex-1 text-left" onClick={() => { setActiveId(v.id); onApply(v.config); close(); }}>
                  {v.name}{v.is_default ? " (default)" : ""}
                </button>
                {!v.is_default && (
                  <button className="btn btn-ghost btn-sm" title="Make default" aria-label={`Make ${v.name} the default`} onClick={() => sv.update(v.id, { is_default: true })}>★</button>
                )}
                <button className="btn btn-ghost btn-sm" title="Update with current filters" aria-label={`Update ${v.name}`} onClick={async () => { await sv.update(v.id, { config: current }); toast.success("View updated"); }}>↻</button>
                <button className="btn btn-ghost btn-sm" title="Delete view" aria-label={`Delete ${v.name}`} style={{ color: "var(--danger)" }} onClick={() => { void sv.remove(v.id); if (activeId === v.id) setActiveId(null); }}>✕</button>
              </div>
            ))}
            <div className="border-t pt-2" style={{ borderColor: "var(--border)" }}>
              <button className="btn btn-ghost btn-sm w-full" onClick={() => { close(); setSaveOpen(true); }}>Save current view…</button>
            </div>
          </div>
        )}
      </Popover>
      <Modal open={saveOpen} title="Save view" onClose={() => setSaveOpen(false)}>
        <div className="space-y-3">
          <Field label="Name"><input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={asDefault} onChange={(e) => setAsDefault(e.target.checked)} /> Open this list with this view</label>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setSaveOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={!name.trim()} onClick={save}>Save view</button>
        </div>
      </Modal>
    </>
  );
}

export default SavedViewsMenu;
