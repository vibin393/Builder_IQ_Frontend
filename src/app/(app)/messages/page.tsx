"use client";

/**
 * Messages (MSG-02 / MSG-03 / MSG-07).
 *
 * Inbox, Drafts, Sent, Client & trade (portal conversations and inbound email), Trash
 * and your own folders. Threads can be filed into a folder or against a job, and carry
 * attachments. Clients and subs with a portal login can be messaged directly; their
 * replies arrive here.
 */

import { useCallback, useEffect, useMemo, useState } from "react";

import { Attachments } from "@/components/files/Attachments";
import { ExportButton } from "@/components/shared/ExportButton";
import { SavedViewsMenu } from "@/components/shared/SavedViewsMenu";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/feedback";
import { Badge, Card, EmptyState, ErrorNote, Field, Loading, Modal, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { platformApi } from "@/lib/pkg/pkg_platform";
import type { JobContact, MessageRow, ThreadRow } from "@/types/pkg/pkg_platform";

type Box = "inbox" | "drafts" | "sent" | "external" | "trash" | "folder";
const BOXES: { key: Box; label: string }[] = [
  { key: "inbox", label: "Inbox" },
  { key: "drafts", label: "Drafts" },
  { key: "sent", label: "Sent" },
  { key: "external", label: "Client & trade" },
  { key: "trash", label: "Trash" },
];
const CHANNEL: Record<string, { label: string; tone: "brand" | "warn" | "ok" | "neutral" }> = {
  client: { label: "Client", tone: "ok" },
  trade: { label: "Sub/vendor", tone: "warn" },
  email: { label: "Email", tone: "brand" },
};

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

type Compose = { draftId: string | null; subject: string; body: string; recipients: string[]; jobId: string };
const EMPTY: Compose = { draftId: null, subject: "", body: "", recipients: [], jobId: "" };

export default function MessagesPage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const users = useAsync(() => api.listUsers(1, 200, { active: true }), []);
  const jobs = useAsync(() => api.jobOptions(), []);
  const folders = useAsync(() => platformApi.folders(), []);
  const summary = useAsync(() => api.inboxSummary(), []);

  const [box, setBox] = useState<Box>("inbox");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [jobFilter, setJobFilter] = useState("");
  const [channel, setChannel] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(search), 300); return () => clearTimeout(t); }, [search]);

  const threads = useAsync(
    () => platformApi.box(box, { folder_id: box === "folder" ? folderId ?? undefined : undefined, job_id: jobFilter || undefined, channel: channel || undefined, search: q || undefined }),
    [box, folderId, jobFilter, channel, q],
  );

  const [openThread, setOpenThread] = useState<string | null>(null);
  const thread = useAsync(() => (openThread ? platformApi.thread(openThread) : Promise.resolve([] as MessageRow[])), [openThread]);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  const [composeOpen, setComposeOpen] = useState(false);
  const [compose, setCompose] = useState<Compose>(EMPTY);
  const [contacts, setContacts] = useState<JobContact[]>([]);
  const [peopleQ, setPeopleQ] = useState("");
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [newFolder, setNewFolder] = useState("");

  // Deep link: /messages?thread=<id> (from a notification).
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("thread");
    if (t) setOpenThread(t);
  }, []);

  useEffect(() => {
    if (!compose.jobId) { setContacts([]); return; }
    platformApi.jobContacts(compose.jobId).then(setContacts).catch(() => setContacts([]));
  }, [compose.jobId]);

  const jobName = useMemo(() => new Map((jobs.data ?? []).map((j) => [j.id, `${j.job_number}${j.name ? ` · ${j.name}` : ""}`])), [jobs.data]);
  const staff = (users.data?.items ?? []).filter((u) => !["trade", "homeowner"].includes(u.role));
  const externalUsers = (users.data?.items ?? []).filter((u) => ["trade", "homeowner"].includes(u.role));

  const reloadLists = useCallback(() => { threads.reload(); summary.reload(); folders.reload(); }, [threads, summary, folders]);

  function startCompose(prefill?: Partial<Compose>) {
    setCompose({ ...EMPTY, ...prefill });
    setPeopleQ("");
    setComposeOpen(true);
  }

  async function openDraft(row: ThreadRow) {
    if (!row.draft_id) return;
    try {
      const d = await platformApi.getDraft(row.draft_id);
      startCompose({ draftId: d.id, subject: d.subject, body: d.body, recipients: d.draft_recipient_ids, jobId: d.job_id ?? "" });
    } catch (e) { toast.error("Could not open draft", e instanceof Error ? e.message : undefined); }
  }

  async function saveDraft(silent = false): Promise<string | null> {
    const body = { subject: compose.subject, body: compose.body, recipient_ids: compose.recipients, job_id: compose.jobId || null };
    try {
      const d = compose.draftId ? await platformApi.updateDraft(compose.draftId, body) : await platformApi.createDraft(body);
      setCompose((c) => ({ ...c, draftId: d.id }));
      if (!silent) toast.success("Draft saved", "Find it under Drafts. You can attach files now.");
      reloadLists();
      return d.id;
    } catch (e) { toast.error("Could not save draft", e instanceof Error ? e.message : undefined); return null; }
  }

  async function send() {
    if (!compose.subject.trim() || !compose.body.trim() || compose.recipients.length === 0) {
      toast.error("Subject, message and at least one recipient are required.");
      return;
    }
    setBusy(true);
    try {
      if (compose.draftId) {
        await platformApi.updateDraft(compose.draftId, { subject: compose.subject.trim(), body: compose.body.trim(), recipient_ids: compose.recipients, job_id: compose.jobId || null });
        await platformApi.sendDraft(compose.draftId);
      } else {
        await platformApi.send({ subject: compose.subject.trim(), body: compose.body.trim(), recipient_ids: compose.recipients, job_id: compose.jobId || null });
      }
      toast.success("Message sent");
      setComposeOpen(false);
      setCompose(EMPTY);
      reloadLists();
    } catch (e) { toast.error("Could not send", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  function discardDraft() {
    if (!compose.draftId) { setComposeOpen(false); return; }
    confirm({
      title: "Discard this draft?", body: "The draft and its attachments are removed.", confirmLabel: "Discard", tone: "danger",
      onConfirm: async () => { await platformApi.deleteDraft(compose.draftId!); setComposeOpen(false); setCompose(EMPTY); reloadLists(); },
    });
  }

  async function sendReply() {
    if (!openThread || !reply.trim()) return;
    setBusy(true);
    try {
      await platformApi.reply(openThread, reply.trim());
      setReply("");
      thread.reload();
      reloadLists();
    } catch (e) { toast.error("Could not reply", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  async function move(folder: string | null, trash?: boolean) {
    if (!openThread) return;
    try {
      await platformApi.moveThread(openThread, folder, trash);
      toast.success(trash ? "Moved to Trash" : trash === false ? "Restored to Inbox" : folder ? "Filed" : "Moved to Inbox");
      if (trash) setOpenThread(null);
      reloadLists();
    } catch (e) { toast.error("Could not move", e instanceof Error ? e.message : undefined); }
  }

  async function fileJob(jobId: string) {
    if (!openThread) return;
    try {
      await platformApi.fileToJob(openThread, jobId || null);
      toast.success(jobId ? "Filed to job" : "Removed from job");
      thread.reload();
      reloadLists();
    } catch (e) { toast.error("Could not file", e instanceof Error ? e.message : undefined); }
  }

  async function addFolder() {
    if (!newFolder.trim()) return;
    try { await platformApi.createFolder(newFolder.trim()); setNewFolder(""); folders.reload(); }
    catch (e) { toast.error("Could not create folder", e instanceof Error ? e.message : undefined); }
  }

  const rows = threads.data ?? [];
  const msgs = thread.data ?? [];
  const current = rows.find((r) => r.thread_id === openThread);
  const inTrash = box === "trash";
  const toggleRecipient = (id: string) =>
    setCompose((c) => ({ ...c, recipients: c.recipients.includes(id) ? c.recipients.filter((x) => x !== id) : [...c.recipients, id] }));
  const pq = peopleQ.toLowerCase();

  return (
    <div>
      <PageHeader
        title="Messages"
        subtitle="Talk with your team, clients and subs — filed by job, with folders, drafts and attachments."
        action={<>
          <ExportButton filename={`messages-${box}`} rows={rows} columns={[
            { key: "subject", label: "Subject" }, { key: "participants", label: "Participants" },
            { key: "job_id", label: "Job", value: (r: ThreadRow) => (r.job_id ? jobName.get(r.job_id) ?? "" : "") },
            { key: "channel", label: "With" }, { key: "message_count", label: "Messages" }, { key: "last_at", label: "Last message" },
          ]} />
          <button className="btn btn-primary" onClick={() => startCompose()}>New message</button>
        </>}
      />

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Message folders" className="card h-fit p-2">
          <div className="flex gap-1 overflow-x-auto lg:flex-col">
            {BOXES.map((b) => (
              <button key={b.key} className="menu-item flex shrink-0 items-center justify-between gap-2"
                style={box === b.key ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : undefined}
                aria-current={box === b.key ? "page" : undefined}
                onClick={() => { setBox(b.key); setFolderId(null); }}>
                {b.label}
                {b.key === "inbox" && summary.data?.unread ? <Badge tone="danger">{summary.data.unread}</Badge> : null}
              </button>
            ))}
            {(folders.data ?? []).map((f) => (
              <button key={f.id} className="menu-item flex shrink-0 items-center justify-between gap-2"
                style={box === "folder" && folderId === f.id ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : undefined}
                onClick={() => { setBox("folder"); setFolderId(f.id); }}>
                <span className="truncate">📁 {f.name}</span>
                {f.threads ? <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{f.threads}</span> : null}
              </button>
            ))}
            <button className="menu-item shrink-0 text-xs" style={{ color: "var(--fg-subtle)" }} onClick={() => setFoldersOpen(true)}>Manage folders</button>
          </div>
        </nav>

        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <select className="input w-full sm:w-60" aria-label="Filter by job" value={jobFilter} onChange={(e) => setJobFilter(e.target.value)}>
              <option value="">All jobs</option>
              {(jobs.data ?? []).map((j) => <option key={j.id} value={j.id}>{jobName.get(j.id)}</option>)}
            </select>
            <select className="input w-auto" aria-label="Who with" value={channel} onChange={(e) => setChannel(e.target.value)}>
              <option value="">Anyone</option>
              <option value="internal">Team</option>
              <option value="client">Clients</option>
              <option value="trade">Subs/vendors</option>
              <option value="email">Inbound email</option>
            </select>
            <input className="input w-full sm:w-56" placeholder="Search subject or text" aria-label="Search messages" value={search} onChange={(e) => setSearch(e.target.value)} />
            <SavedViewsMenu listKey="messages" current={{ filters: { box, folderId, jobFilter, channel, search } }}
              onApply={(cfg) => { const f = (cfg.filters ?? {}) as Record<string, string | null>; setBox((f.box as Box) || "inbox"); setFolderId(f.folderId ?? null); setJobFilter(f.jobFilter ?? ""); setChannel(f.channel ?? ""); setSearch(f.search ?? ""); }} />
          </div>
          <Card padded={false}>
            {threads.loading && !threads.data ? <Loading /> : threads.error ? <div className="p-5"><ErrorNote message={threads.error} /></div> : rows.length === 0 ? (
              <EmptyState title={box === "inbox" ? "Your inbox is empty" : box === "drafts" ? "No drafts" : box === "trash" ? "Trash is empty" : "Nothing here"} hint={box === "external" ? "Messages from clients and subs in their portals, and email forwarded to your inbox address, appear here." : undefined} />
            ) : (
              <ul>
                {rows.map((t) => (
                  <li key={t.draft_id ?? t.thread_id} style={{ borderBottom: "1px solid var(--border)" }}>
                    <button className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--neutral-soft)] sm:px-5"
                      onClick={() => (t.draft_id ? openDraft(t) : setOpenThread(t.thread_id))} data-testid="thread-row">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`truncate text-sm ${t.unread ? "font-semibold" : "font-medium"}`}>{t.subject}</span>
                          {t.unread > 0 && <Badge tone="danger">{t.unread}</Badge>}
                          {t.draft_id && <Badge tone="warn">Draft</Badge>}
                          {CHANNEL[t.channel] && <Badge tone={CHANNEL[t.channel].tone}>{CHANNEL[t.channel].label}</Badge>}
                          {t.job_id && <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{jobName.get(t.job_id) ?? "Job"}</span>}
                        </div>
                        <p className="mt-0.5 truncate text-xs" style={{ color: "var(--fg-muted)" }}>
                          {t.participants.length ? `${t.participants.join(", ")} — ` : ""}{t.snippet}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs" style={{ color: "var(--fg-subtle)" }}>{when(t.last_at)}{t.message_count > 1 ? ` · ${t.message_count}` : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {/* thread */}
      <Modal open={openThread !== null} title={msgs[0]?.subject ?? "Conversation"} onClose={() => { setOpenThread(null); setReply(""); reloadLists(); }}>
        {thread.loading && !thread.data?.length ? <Loading variant="text" /> : thread.error ? <ErrorNote message={thread.error} /> : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <select className="input w-auto text-sm" aria-label="Move to folder" value={current?.folder_id ?? ""} onChange={(e) => move(e.target.value || null)}>
                <option value="">Inbox (no folder)</option>
                {(folders.data ?? []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <select className="input w-auto max-w-[14rem] text-sm" aria-label="File to job" value={msgs[0]?.job_id ?? ""} onChange={(e) => fileJob(e.target.value)}>
                <option value="">Not filed to a job</option>
                {(jobs.data ?? []).map((j) => <option key={j.id} value={j.id}>{jobName.get(j.id)}</option>)}
              </select>
              {inTrash
                ? <button className="btn btn-ghost btn-sm" onClick={() => move(null, false)}>Restore</button>
                : <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => move(null, true)}>Move to Trash</button>}
            </div>
            <div className="max-h-[45vh] space-y-4 overflow-auto">
              {msgs.map((m) => (
                <div key={m.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold">{m.sender_name}{m.external_from && m.sender_name !== m.external_from ? ` <${m.external_from}>` : ""}</span>
                    <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{when(m.created_at)}</span>
                  </div>
                  <p className="mt-1 text-sm whitespace-pre-wrap break-words">{m.body}</p>
                  {m.recipients.length > 0 && <p className="mt-1 text-xs" style={{ color: "var(--fg-subtle)" }}>To: {m.recipients.map((r) => r.user_name).join(", ")}</p>}
                </div>
              ))}
            </div>
            {msgs[0] && <Attachments entityType="message" entityId={msgs[0].id} jobId={msgs[0].job_id} title="Files on this conversation" />}
            <div className="border-t pt-3" style={{ borderColor: "var(--border)" }}>
              <textarea className="input" rows={2} aria-label="Reply" placeholder="Write a reply…" value={reply} onChange={(e) => setReply(e.target.value)} />
              <div className="mt-2 flex justify-end">
                <button className="btn btn-primary" disabled={busy || !reply.trim()} onClick={sendReply}>{busy ? "Sending…" : "Reply"}</button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* compose */}
      <Modal open={composeOpen} title={compose.draftId ? "Edit draft" : "New message"} onClose={() => setComposeOpen(false)}>
        <div className="space-y-3">
          <Field label="Job (optional)" hint="File the conversation against a job; its client and subs with portal access can then be added.">
            <select className="input" value={compose.jobId} onChange={(e) => setCompose({ ...compose, jobId: e.target.value })}>
              <option value="">No job</option>
              {(jobs.data ?? []).map((j) => <option key={j.id} value={j.id}>{jobName.get(j.id)}</option>)}
            </select>
          </Field>
          <div>
            <span className="mb-1.5 block text-sm font-medium">To</span>
            <input className="input mb-2" placeholder="Find people" aria-label="Find recipients" value={peopleQ} onChange={(e) => setPeopleQ(e.target.value)} />
            <div className="max-h-48 space-y-0.5 overflow-auto rounded-md border p-2" style={{ borderColor: "var(--border)" }} role="group" aria-label="Recipients">
              {contacts.length > 0 && <p className="px-1 text-xs font-semibold uppercase" style={{ color: "var(--fg-subtle)" }}>On this job</p>}
              {contacts.filter((c) => c.name.toLowerCase().includes(pq)).map((c) => (
                <label key={`c-${c.user_id}`} className="flex items-center gap-2 px-1 py-0.5 text-sm">
                  <input type="checkbox" checked={compose.recipients.includes(c.user_id)} onChange={() => toggleRecipient(c.user_id)} />
                  {c.name} <Badge tone={c.kind === "client" ? "ok" : "warn"}>{c.kind === "client" ? "Client" : c.company ?? "Sub"}</Badge>
                </label>
              ))}
              <p className="px-1 pt-1 text-xs font-semibold uppercase" style={{ color: "var(--fg-subtle)" }}>Team</p>
              {staff.filter((u) => u.full_name.toLowerCase().includes(pq)).map((u) => (
                <label key={u.id} className="flex items-center gap-2 px-1 py-0.5 text-sm">
                  <input type="checkbox" checked={compose.recipients.includes(u.id)} onChange={() => toggleRecipient(u.id)} />
                  {u.full_name}{u.job_title ? <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{u.job_title}</span> : null}
                </label>
              ))}
              {externalUsers.filter((u) => !contacts.some((c) => c.user_id === u.id) && u.full_name.toLowerCase().includes(pq)).length > 0 && (
                <p className="px-1 pt-1 text-xs font-semibold uppercase" style={{ color: "var(--fg-subtle)" }}>Clients & subs (portal)</p>
              )}
              {externalUsers.filter((u) => !contacts.some((c) => c.user_id === u.id) && u.full_name.toLowerCase().includes(pq)).map((u) => (
                <label key={u.id} className="flex items-center gap-2 px-1 py-0.5 text-sm">
                  <input type="checkbox" checked={compose.recipients.includes(u.id)} onChange={() => toggleRecipient(u.id)} />
                  {u.full_name} <Badge tone={u.role === "homeowner" ? "ok" : "warn"}>{u.role === "homeowner" ? "Client" : "Sub"}</Badge>
                </label>
              ))}
            </div>
          </div>
          <Field label="Subject"><input className="input" value={compose.subject} onChange={(e) => setCompose({ ...compose, subject: e.target.value })} /></Field>
          <Field label="Message"><textarea className="input" rows={4} value={compose.body} onChange={(e) => setCompose({ ...compose, body: e.target.value })} /></Field>
          {compose.draftId ? (
            <Attachments entityType="message" entityId={compose.draftId} jobId={compose.jobId || null} title="Attachments" />
          ) : (
            <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>To attach files, save as a draft first.</p>
          )}
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          {compose.draftId && <button className="btn btn-ghost" style={{ color: "var(--danger)" }} onClick={discardDraft}>Discard</button>}
          <button className="btn btn-ghost" onClick={() => saveDraft()}>Save draft</button>
          <button className="btn btn-primary" disabled={busy} onClick={send}>{busy ? "Sending…" : "Send"}</button>
        </div>
      </Modal>

      {/* folders */}
      <Modal open={foldersOpen} title="Manage folders" onClose={() => setFoldersOpen(false)}>
        <div className="space-y-3">
          <div className="flex gap-2">
            <input className="input" placeholder="New folder name" aria-label="New folder name" value={newFolder} onChange={(e) => setNewFolder(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addFolder()} />
            <button className="btn btn-primary" onClick={addFolder} disabled={!newFolder.trim()}>Add</button>
          </div>
          {(folders.data ?? []).length === 0 && <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No folders yet.</p>}
          {(folders.data ?? []).map((f) => (
            <div key={f.id} className="flex items-center gap-2">
              <input className="input" aria-label={`Rename ${f.name}`} defaultValue={f.name}
                onBlur={async (e) => { if (e.target.value.trim() && e.target.value.trim() !== f.name) { try { await platformApi.renameFolder(f.id, e.target.value.trim()); folders.reload(); } catch (err) { toast.error("Could not rename", err instanceof Error ? err.message : undefined); } } }} />
              <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} onClick={() => confirm({
                title: `Delete folder "${f.name}"?`, body: "Conversations in it go back to the Inbox.", confirmLabel: "Delete", tone: "danger",
                onConfirm: async () => { await platformApi.deleteFolder(f.id); if (folderId === f.id) { setBox("inbox"); setFolderId(null); } reloadLists(); },
              })}>Delete</button>
            </div>
          ))}
        </div>
      </Modal>
      {dialog}
    </div>
  );
}
