"use client";

/**
 * Portal messaging (MSG-02 / POR-04): a homeowner or a sub talking with the builder,
 * per job. Used by /my-home/messages (side="homeowner") and /portal/messages
 * (side="portal").
 */

import { useEffect, useState } from "react";

import { useToast } from "@/components/Toast";
import { Badge, Card, EmptyState, ErrorNote, Field, Loading, Modal, PageHeader } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { MessageRow } from "@/types/pkg/pkg_platform";

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function PortalMessages({ side }: { side: "homeowner" | "portal" }) {
  const toast = useToast();
  const threads = useAsync(() => platformApi.portalThreads(side), [side]);
  const jobs = useAsync(() => platformApi.portalJobs(side), [side]);
  const [open, setOpen] = useState<string | null>(null);
  const thread = useAsync(() => (open ? platformApi.portalThread(side, open) : Promise.resolve([] as MessageRow[])), [open]);
  const [reply, setReply] = useState("");
  const [composeOpen, setComposeOpen] = useState(false);
  const [form, setForm] = useState({ subject: "", body: "", job_id: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("thread");
    if (t) setOpen(t);
  }, []);
  useEffect(() => {
    if (!form.job_id && jobs.data?.length === 1) setForm((f) => ({ ...f, job_id: jobs.data![0].id }));
  }, [jobs.data, form.job_id]);

  async function send() {
    if (!form.subject.trim() || !form.body.trim()) { toast.error("Add a subject and a message."); return; }
    setBusy(true);
    try {
      await platformApi.portalSend(side, { subject: form.subject.trim(), body: form.body.trim(), job_id: form.job_id || null });
      toast.success("Message sent", "Your builder has been notified.");
      setComposeOpen(false);
      setForm({ subject: "", body: "", job_id: form.job_id });
      threads.reload();
    } catch (e) { toast.error("Could not send", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  async function sendReply() {
    if (!open || !reply.trim()) return;
    setBusy(true);
    try {
      await platformApi.portalReply(side, open, reply.trim());
      setReply("");
      thread.reload();
      threads.reload();
    } catch (e) { toast.error("Could not reply", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  const rows = threads.data ?? [];
  const msgs = thread.data ?? [];
  return (
    <div>
      <PageHeader
        title="Messages"
        subtitle={side === "homeowner" ? "Ask your builder a question or follow up on your home." : "Talk with the builder about your work on their jobs."}
        action={<button className="btn btn-primary" onClick={() => setComposeOpen(true)} disabled={!!threads.error}>New message</button>}
      />
      <Card padded={false}>
        {threads.loading && !threads.data ? <Loading /> : threads.error ? <div className="p-5"><ErrorNote message={threads.error} /></div> : rows.length === 0 ? (
          <EmptyState title="No messages yet" hint="Start a conversation with your builder — replies appear here." />
        ) : (
          <ul>
            {rows.map((t) => (
              <li key={t.thread_id} style={{ borderBottom: "1px solid var(--border)" }}>
                <button className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[var(--neutral-soft)] sm:px-5" onClick={() => setOpen(t.thread_id)} data-testid="portal-thread">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-sm ${t.unread ? "font-semibold" : "font-medium"}`}>{t.subject}</span>
                      {t.unread > 0 && <Badge tone="danger">{t.unread} new</Badge>}
                    </div>
                    <p className="mt-0.5 truncate text-xs" style={{ color: "var(--fg-muted)" }}>{t.last_sender}: {t.snippet}</p>
                    {t.job_name && <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>{t.job_name}</p>}
                  </div>
                  <span className="shrink-0 text-xs" style={{ color: "var(--fg-subtle)" }}>{when(t.last_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal open={open !== null} title={msgs[0]?.subject ?? "Conversation"} onClose={() => { setOpen(null); setReply(""); threads.reload(); }}>
        {thread.loading && !msgs.length ? <Loading variant="text" /> : thread.error ? <ErrorNote message={thread.error} /> : (
          <div className="space-y-4">
            <div className="max-h-[50vh] space-y-4 overflow-auto">
              {msgs.map((m) => (
                <div key={m.id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold">{m.sender_name}</span>
                    <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{when(m.created_at)}</span>
                  </div>
                  <p className="mt-1 text-sm whitespace-pre-wrap break-words">{m.body}</p>
                </div>
              ))}
            </div>
            <div className="border-t pt-3" style={{ borderColor: "var(--border)" }}>
              <textarea className="input" rows={2} aria-label="Reply" placeholder="Write a reply…" value={reply} onChange={(e) => setReply(e.target.value)} />
              <div className="mt-2 flex justify-end">
                <button className="btn btn-primary" disabled={busy || !reply.trim()} onClick={sendReply}>Reply</button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={composeOpen} title="New message" onClose={() => setComposeOpen(false)}>
        <div className="space-y-3">
          {(jobs.data ?? []).length > 1 && (
            <Field label="About">
              <select className="input" value={form.job_id} onChange={(e) => setForm({ ...form, job_id: e.target.value })}>
                <option value="">General</option>
                {(jobs.data ?? []).map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Subject"><input className="input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
          <Field label="Message"><textarea className="input" rows={5} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setComposeOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={busy} onClick={send}>{busy ? "Sending…" : "Send"}</button>
        </div>
      </Modal>
    </div>
  );
}

export default PortalMessages;
