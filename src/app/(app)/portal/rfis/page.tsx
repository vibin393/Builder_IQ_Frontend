"use client";

/**
 * Trade portal → RFIs (POR-05 / MSG-04): questions the builder assigned to you. Read the
 * question and its attachments, reply (the ball goes back to the builder), and attach
 * markups or photos.
 */

import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, EmptyState, ErrorNote, Field, Loading, PageHeader, day } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { portalFiles } from "@/lib/pkg/pkg_files";
import type { PortalRFI } from "@/types/pkg/pkg_files";

function statusTone(r: PortalRFI) {
  if (r.status === "closed") return "neutral" as const;
  if (r.status === "answered") return "ok" as const;
  if (r.is_overdue) return "danger" as const;
  return r.awaiting_me ? ("warn" as const) : ("brand" as const);
}

function Detail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const toast = useToast();
  const [nonce, setNonce] = useState(0);
  const rfi = useAsync(() => portalFiles.rfi(id), [id, nonce]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);

  async function reply(e: FormEvent) {
    e.preventDefault();
    const body = text.current?.value.trim() ?? "";
    if (!body) {
      setError("Write a response first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await portalFiles.respond(id, body);
      if (text.current) text.current.value = "";
      toast.success("Response sent", "The builder has been notified.");
      setNonce((n) => n + 1);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send");
    } finally {
      setBusy(false);
    }
  }

  async function attach(files: File[]) {
    if (!files.length) return;
    try {
      await portalFiles.attachToRfi(id, files);
      toast.success(`${files.length} file${files.length === 1 ? "" : "s"} attached`);
      setNonce((n) => n + 1);
    } catch (err) {
      toast.error("Upload failed", err instanceof Error ? err.message : undefined);
    }
  }

  if (rfi.loading && !rfi.data) return <Loading label="Loading RFI" />;
  if (rfi.error || !rfi.data) return <ErrorNote message={rfi.error ?? "Not found"} />;
  const r = rfi.data;
  const closed = r.status === "closed" || r.status === "void";
  return (
    <div className="card p-4" aria-label={`RFI ${r.rfi_number}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">
          {r.rfi_number} · {r.subject}
        </h2>
        <Badge tone={statusTone(r)}>{r.awaiting_me ? "Awaiting your response" : r.status}</Badge>
      </div>
      <p className="mt-1 text-xs" style={{ color: "var(--fg-subtle)" }}>
        {r.job_label}
        {r.due_on ? ` · Due ${day(r.due_on)}` : ""}
        {r.location ? ` · ${r.location}` : ""}
        {r.spec_reference ? ` · Ref ${r.spec_reference}` : ""}
      </p>
      <p className="mt-3 whitespace-pre-wrap text-sm">{r.question}</p>
      {r.answer && (
        <div className="mt-3 rounded-lg p-3 text-sm" style={{ background: "var(--brand-soft)" }}>
          <p className="text-xs font-semibold uppercase tracking-wide">Official answer</p>
          <p className="mt-1 whitespace-pre-wrap">{r.answer}</p>
        </div>
      )}

      <h3 className="mt-5 text-sm font-semibold">Attachments ({r.files.length})</h3>
      <ul className="mt-1 grid gap-1">
        {r.files.map((f) => (
          <li key={f.id}>
            <button className="text-sm hover:underline" style={{ color: "var(--brand)" }} onClick={() => void portalFiles.open("trade", f.id)}>
              {f.name}
            </button>
            <span className="ml-2 text-xs" style={{ color: "var(--fg-subtle)" }}>
              {day(f.created_at)}
              {f.mine ? " · yours" : ""}
            </span>
          </li>
        ))}
      </ul>
      {!closed && (
        <>
          <Button size="sm" variant="ghost" icon="upload" onClick={() => input.current?.click()}>
            Attach files
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            className="hidden"
            aria-label="Attach files to this RFI"
            onChange={(e) => {
              const l = Array.from(e.target.files ?? []);
              e.target.value = "";
              void attach(l);
            }}
          />
        </>
      )}

      <h3 className="mt-5 text-sm font-semibold">Conversation</h3>
      {r.messages.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>
          No responses yet.
        </p>
      ) : (
        <ul className="mt-1 grid gap-2">
          {r.messages.map((m) => (
            <li key={m.id} className="rounded-lg p-3 text-sm" style={{ border: "1px solid var(--border)", background: m.mine ? "var(--surface-2)" : undefined }}>
              <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                {m.mine ? "You" : m.author_name ?? m.court} · {new Date(m.created_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                {m.is_official ? " · Official answer" : ""}
              </p>
              <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
            </li>
          ))}
        </ul>
      )}
      {!closed && (
        <form onSubmit={reply} className="mt-4 grid gap-2">
          <Field label="Your response">
            <textarea ref={text} className="input" rows={4} maxLength={4000} placeholder="Answer the question, or ask for clarification…" />
          </Field>
          {error && <ErrorNote message={error} />}
          <div>
            <Button type="submit" variant="primary" disabled={busy}>
              Send response
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function PortalRfisPage() {
  const [nonce, setNonce] = useState(0);
  const list = useAsync(() => portalFiles.rfis(), [nonce]);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("rfi");
    if (id) setOpenId(id);
  }, []);

  const rows = list.data ?? [];
  return (
    <>
      <PageHeader title="RFIs" subtitle="Requests for information your builder needs you to answer." />
      {list.error && <ErrorNote message={list.error} />}
      {list.loading && !list.data ? (
        <Loading label="Loading RFIs" />
      ) : rows.length === 0 ? (
        <EmptyState title="No RFIs for you" hint="When your builder sends you a question, it appears here." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <ul className="grid content-start gap-2" aria-label="RFI list">
            {rows.map((r) => (
              <li key={r.id}>
                <button
                  className="card w-full p-3 text-left"
                  style={{ outline: openId === r.id ? "2px solid var(--brand)" : undefined }}
                  onClick={() => setOpenId(r.id)}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{r.rfi_number}</span>
                    <Badge tone={statusTone(r)}>{r.awaiting_me ? "Awaiting you" : r.status}</Badge>
                  </div>
                  <p className="mt-1 truncate text-sm">{r.subject}</p>
                  <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {r.job_label}
                    {r.due_on ? ` · Due ${day(r.due_on)}` : ""}
                  </p>
                </button>
              </li>
            ))}
          </ul>
          <div>
            {openId ? (
              <Detail id={openId} onChanged={() => setNonce((n) => n + 1)} />
            ) : (
              <EmptyState title="Choose an RFI" hint="Select an RFI to read it and respond." />
            )}
          </div>
        </div>
      )}
    </>
  );
}
