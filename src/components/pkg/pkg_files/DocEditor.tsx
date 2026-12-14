"use client";

/**
 * "Create new doc" (FIL-05): a simple in-app document editor — a title and rich text
 * (bold, italic, underline, headings, lists, quote, link). Saved as a document in a
 * Documents folder or on a record's attachments. The server sanitises the HTML and
 * serves the doc as a printable, sandboxed page ("Open printable").
 *
 *   <DocEditor open target={{ job_id, folder_id }} onClose onSaved />                    new, in a folder
 *   <DocEditor open target={{ entity_type: "purchase_order", entity_id }} ... />          new, on a record
 *   <DocEditor open documentId="…" onClose onSaved />                                     edit an existing one
 */

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { ErrorNote, Field, Loading, Modal } from "@/components/ui";
import { filesPkg } from "@/lib/pkg/pkg_files";
import type { AuthoredDoc } from "@/types/pkg/pkg_files";

export interface DocTarget {
  job_id?: string | null;
  folder_id?: string | null;
  entity_type?: string;
  entity_id?: string;
}

/** True for a document written in BuilderIQ (not an uploaded file). */
export const isAuthoredDoc = (d: { storage_key?: string | null }) => (d.storage_key ?? "").startsWith("authored://");

const TOOLS: { cmd: string; arg?: string; label: string; title: string }[] = [
  { cmd: "bold", label: "B", title: "Bold" },
  { cmd: "italic", label: "I", title: "Italic" },
  { cmd: "underline", label: "U", title: "Underline" },
  { cmd: "formatBlock", arg: "H2", label: "H2", title: "Heading" },
  { cmd: "formatBlock", arg: "H3", label: "H3", title: "Sub-heading" },
  { cmd: "formatBlock", arg: "P", label: "¶", title: "Paragraph" },
  { cmd: "insertUnorderedList", label: "• List", title: "Bulleted list" },
  { cmd: "insertOrderedList", label: "1. List", title: "Numbered list" },
  { cmd: "formatBlock", arg: "BLOCKQUOTE", label: "❝", title: "Quote" },
];

export function DocEditor({
  open,
  target,
  documentId,
  onClose,
  onSaved,
}: {
  open: boolean;
  target?: DocTarget;
  documentId?: string | null;
  onClose: () => void;
  onSaved?: (doc: AuthoredDoc) => void;
}) {
  const toast = useToast();
  const editor = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState("");
  const [loaded, setLoaded] = useState<AuthoredDoc | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setBusy(false);
    if (!documentId) {
      setLoaded(null);
      setTitle("");
      requestAnimationFrame(() => {
        if (editor.current) editor.current.innerHTML = "<p></p>";
      });
      return;
    }
    let alive = true;
    setLoading(true);
    filesPkg
      .getDoc(documentId)
      .then((d) => {
        if (!alive) return;
        setLoaded(d);
        setTitle(d.title);
        requestAnimationFrame(() => {
          // Server-sanitised HTML (allow-listed tags only).
          if (editor.current) editor.current.innerHTML = d.html || "<p></p>";
        });
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Could not load the document"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [open, documentId]);

  const exec = (cmd: string, arg?: string) => {
    editor.current?.focus();
    document.execCommand(cmd, false, arg);
  };

  const addLink = () => {
    const url = window.prompt("Link address (https://…)");
    if (url && /^(https?:|mailto:)/i.test(url.trim())) exec("createLink", url.trim());
  };

  async function save(openAfter: boolean) {
    const html = editor.current?.innerHTML ?? "";
    if (!title.trim()) {
      setError("Give the document a title.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const doc = documentId
        ? await filesPkg.updateDoc(documentId, { title: title.trim(), html })
        : await filesPkg.createDoc({ title: title.trim(), html, ...(target ?? {}) });
      toast.success(documentId ? "Document saved" : "Document created", doc.title);
      onSaved?.(doc);
      if (openAfter) await filesPkg.openDoc(doc.document_id);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={documentId ? "Edit document" : "Create new doc"} onClose={onClose}>
      {loading ? (
        <Loading label="Loading document" />
      ) : (
        <div className="grid gap-3">
          <Field label="Title">
            <input
              className="input"
              value={title}
              maxLength={300}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Scope of work — framing"
              autoFocus
            />
          </Field>
          <div>
            <div role="toolbar" aria-label="Formatting" className="mb-1 flex flex-wrap gap-1">
              {TOOLS.map((t) => (
                <button
                  key={t.title}
                  type="button"
                  className="rounded-md px-2 py-1 text-xs font-semibold"
                  style={{ border: "1px solid var(--border)", background: "var(--surface-2)" }}
                  title={t.title}
                  aria-label={t.title}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => exec(t.cmd, t.arg)}
                >
                  {t.label}
                </button>
              ))}
              <button
                type="button"
                className="rounded-md px-2 py-1 text-xs font-semibold"
                style={{ border: "1px solid var(--border)", background: "var(--surface-2)" }}
                aria-label="Link"
                onMouseDown={(e) => e.preventDefault()}
                onClick={addLink}
              >
                Link
              </button>
            </div>
            <div
              ref={editor}
              role="textbox"
              aria-multiline="true"
              aria-label="Document body"
              contentEditable
              suppressContentEditableWarning
              className="doc-editor prose-sm max-w-none rounded-lg p-3 text-sm"
              style={{
                minHeight: 260,
                maxHeight: "50vh",
                overflowY: "auto",
                border: "1px solid var(--border)",
                background: "var(--surface)",
                lineHeight: 1.55,
              }}
            />
          </div>
          {loaded && (
            <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
              Last saved {new Date(loaded.updated_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
            </p>
          )}
          {error && <ErrorNote message={error} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => void save(true)}>
              Save &amp; open printable
            </Button>
            <Button type="button" variant="primary" disabled={busy} onClick={() => void save(false)}>
              {documentId ? "Save" : "Create doc"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default DocEditor;
