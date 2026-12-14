"use client";

/**
 * <RecordComments entityType="purchase_order" entityId={id} jobId={po.job_id} />  — MSG-01
 *
 * Threaded comments on any record: reply, @mention internal users (they are notified),
 * edit / delete your own. Rolled up in Comments › Conversations. `entityType` is the
 * attachment-registry name ("lead", "change_order", "purchase_order", "todo", "job"…).
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/feedback";
import { ErrorNote, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { RecordComment } from "@/types/pkg/pkg_platform";

const MENTION = /@\[([^\]]+)\]\(([0-9a-fA-F-]{36})\)/g;
const EXTERNAL = new Set(["trade", "homeowner", "architect"]);

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function initials(name: string): string {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

/** Body with @[Name](id) tokens shown as highlighted @Name. */
export function MentionText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(MENTION)) {
    if (m.index! > last) parts.push(text.slice(last, m.index));
    parts.push(
      <span key={m.index} className="rounded px-1 font-medium" style={{ background: "var(--brand-soft)", color: "var(--brand-fg)" }}>
        @{m[1]}
      </span>,
    );
    last = m.index! + m[0].length;
  }
  parts.push(text.slice(last));
  return <p className="mt-0.5 text-sm whitespace-pre-wrap break-words">{parts}</p>;
}

type Person = { id: string; full_name: string };

/** Textarea with an @-mention picker. Inserts `@[Name](id)` tokens. */
function MentionBox({
  value, onChange, people, placeholder, autoFocus, onSubmit, label,
}: {
  value: string; onChange: (v: string) => void; people: Person[]; placeholder: string;
  autoFocus?: boolean; onSubmit: () => void; label: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const matches = useMemo(
    () => (query === null ? [] : people.filter((p) => p.full_name.toLowerCase().includes(query.toLowerCase())).slice(0, 6)),
    [people, query],
  );

  function onInput(v: string) {
    onChange(v);
    const caret = ref.current?.selectionStart ?? v.length;
    const m = /(^|\s)@([\w .'-]{0,30})$/.exec(v.slice(0, caret));
    setQuery(m ? m[2] : null);
    setActive(0);
  }

  function pick(p: Person) {
    const el = ref.current;
    const caret = el?.selectionStart ?? value.length;
    const before = value.slice(0, caret).replace(/@([\w .'-]{0,30})$/, `@[${p.full_name}](${p.id}) `);
    const next = before + value.slice(caret);
    onChange(next);
    setQuery(null);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(before.length, before.length); });
  }

  return (
    <div className="relative">
      <textarea
        ref={ref}
        className="input"
        rows={2}
        aria-label={label}
        placeholder={placeholder}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onInput(e.target.value)}
        onKeyDown={(e) => {
          if (matches.length) {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % matches.length); return; }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + matches.length) % matches.length); return; }
            if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(matches[active]); return; }
            if (e.key === "Escape") { setQuery(null); return; }
          }
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onSubmit(); }
        }}
      />
      {matches.length > 0 && (
        <div role="listbox" aria-label="Mention someone" className="card absolute left-0 z-20 mt-1 w-64 p-1" style={{ boxShadow: "var(--shadow-lg)" }}>
          {matches.map((p, i) => (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={i === active}
              className="menu-item w-full text-left"
              style={i === active ? { background: "var(--brand-soft)" } : undefined}
              onMouseDown={(e) => { e.preventDefault(); pick(p); }}
            >
              {p.full_name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function RecordComments({
  entityType, entityId, jobId, title,
}: { entityType: string; entityId: string; jobId?: string | null; title?: string }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const me = useAsync(() => api.me(), []);
  const people = useAsync(
    () => api.listUsers(1, 200, { active: true }).then((p) => p.items.filter((u) => !EXTERNAL.has(u.role))),
    [],
  );
  const list = useAsync(() => (entityId ? platformApi.comments(entityType, entityId) : Promise.resolve([])), [entityType, entityId]);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { setReplyTo(null); setEditing(null); }, [entityId]);

  const byParent = useMemo(() => {
    const m = new Map<string | null, RecordComment[]>();
    for (const c of list.data ?? []) {
      const k = c.parent_id ?? null;
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    return m;
  }, [list.data]);

  const isAdmin = me.data?.role === "owner" || me.data?.role === "admin";

  async function post(body: string, parent: string | null) {
    if (!body.trim()) return;
    setBusy(true);
    try {
      await platformApi.addComment({ entity_type: entityType, entity_id: entityId, job_id: jobId ?? null, parent_id: parent, body: body.trim() });
      if (parent) { setReplyTo(null); setReplyText(""); } else setDraft("");
      list.reload();
    } catch (e) {
      toast.error("Could not post comment", e instanceof Error ? e.message : undefined);
    } finally { setBusy(false); }
  }

  async function saveEdit(id: string) {
    if (!editText.trim()) return;
    setBusy(true);
    try {
      await platformApi.editComment(id, editText.trim());
      setEditing(null);
      list.reload();
    } catch (e) {
      toast.error("Could not save", e instanceof Error ? e.message : undefined);
    } finally { setBusy(false); }
  }

  function remove(c: RecordComment) {
    confirm({
      title: "Delete this comment?",
      body: (byParent.get(c.id)?.length ? "Its replies will be deleted too. " : "") + "This cannot be undone.",
      confirmLabel: "Delete",
      tone: "danger",
      onConfirm: async () => {
        await platformApi.deleteComment(c.id);
        list.reload();
      },
    });
  }

  // A render function, not a nested component: a component defined inside this one
  // would remount on every keystroke and drop the reply box's focus.
  const renderThread = (c: RecordComment, depth: number): ReactNode => {
    const mine = me.data?.id === c.author_id;
    const kids = byParent.get(c.id) ?? [];
    return (
      <div key={c.id} className={depth ? "mt-3 border-l pl-3 sm:pl-4" : ""} style={depth ? { borderColor: "var(--border)" } : undefined}>
        <div className="flex gap-3" data-testid="comment">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold" style={{ background: "var(--brand-soft)", color: "var(--brand-fg)" }}>
            {initials(c.author_name)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm font-semibold">{c.author_name}</span>
              <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                {when(c.created_at)}{c.edited_at ? " · edited" : ""}
              </span>
            </div>
            {editing === c.id ? (
              <div className="mt-1">
                <MentionBox label="Edit comment" value={editText} onChange={setEditText} people={people.data ?? []} placeholder="" autoFocus onSubmit={() => saveEdit(c.id)} />
                <div className="mt-1 flex gap-2">
                  <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => saveEdit(c.id)}>Save</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                </div>
              </div>
            ) : (
              <MentionText text={c.body} />
            )}
            {editing !== c.id && (
              <div className="mt-1 flex gap-3 text-xs">
                <button style={{ color: "var(--brand)" }} onClick={() => { setReplyTo(c.id); setReplyText(""); }}>Reply</button>
                {mine && <button style={{ color: "var(--fg-subtle)" }} onClick={() => { setEditing(c.id); setEditText(c.body); }}>Edit</button>}
                {(mine || isAdmin) && <button style={{ color: "var(--fg-subtle)" }} onClick={() => remove(c)}>Delete</button>}
              </div>
            )}
            {replyTo === c.id && (
              <div className="mt-2">
                <MentionBox label="Write a reply" value={replyText} onChange={setReplyText} people={people.data ?? []} placeholder={`Reply to ${c.author_name}… (@ to mention)`} autoFocus onSubmit={() => post(replyText, c.id)} />
                <div className="mt-1 flex gap-2">
                  <button className="btn btn-primary btn-sm" disabled={busy || !replyText.trim()} onClick={() => post(replyText, c.id)}>Post reply</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setReplyTo(null)}>Cancel</button>
                </div>
              </div>
            )}
            {kids.map((k) => renderThread(k, depth + 1))}
          </div>
        </div>
      </div>
    );
  };

  const roots = byParent.get(null) ?? [];
  return (
    <section className="card" aria-label={title ?? "Comments"}>
      <div className="flex items-center justify-between gap-3 px-5 py-3.5" style={{ borderBottom: "1px solid var(--border)" }}>
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
          {title ?? "Comments"}{list.data?.length ? ` (${list.data.length})` : ""}
        </h2>
      </div>
      <div className="space-y-4 p-4 sm:p-5">
        {list.loading && !list.data ? <Loading variant="text" label="Loading comments" /> : list.error ? <ErrorNote message={list.error} /> : (
          <>
            {roots.length === 0 && <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No comments yet. Start the conversation — type @ to mention a teammate.</p>}
            {roots.map((c) => renderThread(c, 0))}
          </>
        )}
        <div className="pt-1">
          <MentionBox label="Add a comment" value={draft} onChange={setDraft} people={people.data ?? []} placeholder="Add a comment… (@ to mention, Ctrl+Enter to post)" onSubmit={() => post(draft, null)} />
          <div className="mt-2 flex justify-end">
            <button className="btn btn-primary btn-sm" disabled={busy || !draft.trim()} onClick={() => post(draft, null)}>Post comment</button>
          </div>
        </div>
      </div>
      {dialog}
    </section>
  );
}

export default RecordComments;
