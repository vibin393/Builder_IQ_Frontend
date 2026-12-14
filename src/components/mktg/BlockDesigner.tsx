"use client";
// Simple block email designer: heading / text / image / button / divider / spacer.
// The HTML is produced server-side (one implementation, used for preview and send).

import type { Block, BlockType } from "@/types/pkg/pkg_mktg";

const ADD: { type: BlockType; label: string; init: Block }[] = [
  { type: "heading", label: "Heading", init: { type: "heading", text: "Heading", level: 1, align: "left" } },
  { type: "text", label: "Text", init: { type: "text", text: "Write something… use **bold** and merge tags like {{lead_first_name}}." } },
  { type: "image", label: "Image", init: { type: "image", src: "", alt: "", width: 552, align: "center" } },
  { type: "button", label: "Button", init: { type: "button", text: "Book a tour", href: "https://", align: "center" } },
  { type: "divider", label: "Divider", init: { type: "divider" } },
  { type: "spacer", label: "Spacer", init: { type: "spacer", height: 16 } },
];

export type FocusRef = { index: number; field: "text" | "href" | "src" } | null;

export function BlockDesigner({ blocks, onChange, onFocus }: {
  blocks: Block[]; onChange: (b: Block[]) => void; onFocus: (f: FocusRef) => void;
}) {
  const set = (i: number, patch: Partial<Block>) => onChange(blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const align = (i: number, b: Block) => (
    <select className="input" style={{ maxWidth: 110 }} value={b.align ?? "left"} onChange={(e) => set(i, { align: e.target.value as Block["align"] })}>
      <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
    </select>
  );
  return (
    <div data-testid="block-designer">
      <div className="mb-3 flex flex-wrap gap-1.5">
        {ADD.map((a) => (
          <button key={a.type} type="button" className="btn btn-ghost btn-sm" data-testid={`add-${a.type}`}
            onClick={() => onChange([...blocks, { ...a.init }])}>+ {a.label}</button>
        ))}
      </div>
      {blocks.length === 0 && <div className="card p-4 text-sm" style={{ color: "var(--fg-subtle)" }}>Add blocks to build the email.</div>}
      <div className="space-y-2">
        {blocks.map((b, i) => (
          <div key={i} className="card p-3 text-sm" data-testid={`block-${i}`}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase" style={{ color: "var(--fg-muted)" }}>{b.type}</span>
              <span className="flex gap-1">
                <button type="button" className="btn btn-ghost btn-sm" aria-label="Move up" onClick={() => move(i, -1)}>↑</button>
                <button type="button" className="btn btn-ghost btn-sm" aria-label="Move down" onClick={() => move(i, 1)}>↓</button>
                <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove block" onClick={() => onChange(blocks.filter((_x, j) => j !== i))}>✕</button>
              </span>
            </div>
            {b.type === "heading" && (
              <div className="flex gap-2">
                <select className="input" style={{ maxWidth: 80 }} value={b.level ?? 1} onChange={(e) => set(i, { level: Number(e.target.value) })}>
                  <option value={1}>H1</option><option value={2}>H2</option><option value={3}>H3</option>
                </select>
                <input className="input" value={b.text ?? ""} data-testid={`block-${i}-text`} onFocus={() => onFocus({ index: i, field: "text" })}
                  onChange={(e) => set(i, { text: e.target.value })} />
                {align(i, b)}
              </div>
            )}
            {b.type === "text" && (
              <textarea className="input" rows={4} value={b.text ?? ""} data-testid={`block-${i}-text`} onFocus={() => onFocus({ index: i, field: "text" })}
                onChange={(e) => set(i, { text: e.target.value })} />
            )}
            {b.type === "image" && (
              <div className="grid gap-2" style={{ gridTemplateColumns: "2fr 1fr" }}>
                <input className="input" placeholder="Image URL (https://…)" value={b.src ?? ""} data-testid={`block-${i}-src`}
                  onFocus={() => onFocus({ index: i, field: "src" })} onChange={(e) => set(i, { src: e.target.value })} />
                <input className="input" placeholder="Alt text" value={b.alt ?? ""} onChange={(e) => set(i, { alt: e.target.value })} />
                <input className="input" placeholder="Link (optional)" value={b.href ?? ""} onFocus={() => onFocus({ index: i, field: "href" })}
                  onChange={(e) => set(i, { href: e.target.value })} />
                <div className="flex gap-2">
                  <input className="input" type="number" min={40} max={552} value={b.width ?? 552} onChange={(e) => set(i, { width: Number(e.target.value) })} />
                  {align(i, b)}
                </div>
              </div>
            )}
            {b.type === "button" && (
              <div className="grid gap-2" style={{ gridTemplateColumns: "1fr 2fr auto auto" }}>
                <input className="input" placeholder="Label" value={b.text ?? ""} onFocus={() => onFocus({ index: i, field: "text" })}
                  onChange={(e) => set(i, { text: e.target.value })} data-testid={`block-${i}-text`} />
                <input className="input" placeholder="https://…" value={b.href ?? ""} onFocus={() => onFocus({ index: i, field: "href" })}
                  onChange={(e) => set(i, { href: e.target.value })} data-testid={`block-${i}-href`} />
                <input type="color" aria-label="Button colour" value={b.color ?? "#1f4e79"} onChange={(e) => set(i, { color: e.target.value })} />
                {align(i, b)}
              </div>
            )}
            {b.type === "spacer" && (
              <input className="input" type="number" min={4} max={120} value={b.height ?? 16} onChange={(e) => set(i, { height: Number(e.target.value) })} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Insert a token into the focused block field (append if nothing is focused). */
export function insertToken(blocks: Block[], focus: FocusRef, token: string): Block[] {
  if (!blocks.length) return [{ type: "text", text: token }];
  const idx = focus?.index ?? blocks.findIndex((b) => b.type === "text" || b.type === "heading");
  const i = idx >= 0 ? idx : blocks.length - 1;
  const field = focus?.field ?? "text";
  return blocks.map((b, j) => (j === i ? { ...b, [field]: `${(b[field] as string | null | undefined) ?? ""}${token}` } : b));
}
