"use client";

/**
 * Accept a portal invite (SET-05): public page reached from the invite email. The
 * invitee sets their password (company policy applies); the link is single-use and
 * expires. On success they are signed straight in and sent to their portal.
 */

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Logo } from "@/components/Logo";
import { ErrorNote, Field } from "@/components/ui";
import { api, tokenStore } from "@/lib/api";
import { platformApi } from "@/lib/pkg/pkg_platform";
import { landingPathFor } from "@/lib/roles";
import type { InviteInfo } from "@/types/pkg/pkg_platform";

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "";
  const router = useRouter();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    platformApi.inviteInfo(token)
      .then((i) => { setInfo(i); setName(i.full_name ?? ""); })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "This invitation link is not valid."));
  }, [token]);

  const rules: string[] = [];
  if (info) {
    rules.push(`At least ${info.password_min_length} characters`);
    if (info.password_rules.upper) rules.push("upper- and lower-case letters");
    if (info.password_rules.number) rules.push("a number");
    if (info.password_rules.symbol) rules.push("a symbol");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (pw !== pw2) { setError("The passwords do not match."); return; }
    setBusy(true);
    try {
      const tokens = await platformApi.acceptInvite(token, pw, name.trim() || undefined);
      tokenStore.set(tokens);
      const me = await api.me();
      router.replace(landingPathFor(me.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept the invitation.");
    } finally { setBusy(false); }
  }

  return (
    <main className="grid min-h-screen place-items-center px-4 py-10" style={{ background: "var(--bg)" }}>
      <div className="card w-full max-w-md p-6 sm:p-8">
        <div className="mb-6"><Logo size={52} subtitle="Builder platform" /></div>
        {loadError ? (
          <>
            <h1 className="text-xl font-semibold">Invitation not found</h1>
            <div className="mt-4"><ErrorNote message={loadError} /></div>
            <a className="btn btn-ghost mt-4" href="/login">Go to sign in</a>
          </>
        ) : !info ? (
          <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>Checking your invitation…</p>
        ) : info.state !== "pending" ? (
          <>
            <h1 className="text-xl font-semibold">
              {info.state === "accepted" ? "Invitation already used" : info.state === "expired" ? "Invitation expired" : "Invitation withdrawn"}
            </h1>
            <p className="mt-2 text-sm" style={{ color: "var(--fg-muted)" }}>
              {info.state === "accepted" ? "You have already set your password — sign in instead." : `Ask ${info.company ?? "your builder"} to send you a new invitation.`}
            </p>
            <a className="btn btn-primary mt-4" href="/login">Go to sign in</a>
          </>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <h1 className="text-xl font-semibold">Join {info.company ?? "your builder"}</h1>
              <p className="mt-1 text-sm" style={{ color: "var(--fg-muted)" }}>
                Set a password for <strong>{info.email}</strong> to open your {info.kind === "client" ? "client portal" : info.kind === "sub" ? "sub/vendor portal" : "account"}.
              </p>
            </div>
            <Field label="Your name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
            <Field label="New password" hint={rules.join(", ")}>
              <input className="input" type="password" required minLength={info.password_min_length} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            </Field>
            <Field label="Confirm password">
              <input className="input" type="password" required autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </Field>
            {error && <ErrorNote message={error} />}
            <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? "Setting up…" : "Set password and continue"}</button>
            <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>This link works once and expires {new Date(info.expires_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}.</p>
          </form>
        )}
      </div>
    </main>
  );
}
