"use client";

import { useState } from "react";

import { Card, Loading } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { lotplus } from "@/lib/pkg/pkg_lotplus";

import { LotDetailDrawer } from "./LotDetailDrawer";

/** Lot mix page: a strip of lots; click one to open its Buildtopia-style lot view (screen 15). */
export function LotDetailsPicker({ communityId }: { communityId: string }) {
  const lots = useAsync(() => lotplus.lots(communityId), [communityId]);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card title="Lot details (block, codes, takedown, allowed plans, lot options)">
      {!lots.data ? <Loading variant="text" /> : (
        <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(6.5rem, 1fr))" }} data-testid="lm-lot-picker">
          {lots.data.map((l) => (
            <button key={l.id} onClick={() => setOpen(l.id)} data-testid={`lm-lot-${l.lot_number}`}
              className="min-w-0 rounded-lg p-2 text-left text-sm transition hover:opacity-80" style={{ border: "1px solid var(--border)" }}>
              <div className="truncate font-semibold tnum">Lot {l.lot_number}</div>
              <div className="truncate text-xs" style={{ color: "var(--fg-subtle)" }}>
                {[l.block && `Blk ${l.block}`, l.allowed_plans.length ? `${l.allowed_plans.length} plans` : null, l.options.length ? `${l.options.length} opts` : null].filter(Boolean).join(" · ") || l.status.replace("_", " ")}
              </div>
            </button>
          ))}
        </div>
      )}
      <LotDetailDrawer lotId={open} onClose={() => setOpen(null)} onSaved={() => lots.reload()} />
    </Card>
  );
}
