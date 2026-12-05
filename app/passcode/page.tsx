"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

export default function PasscodePage() {
  const router = useRouter();
  const inputId = useId();
  const errorId = useId();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/passcode", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      if (res.ok) {
        router.replace("/");
        return;
      }
      if (res.status === 401) {
        setError("That passcode isn't right.");
      } else if (res.status === 429) {
        const body = (await res.json().catch(() => ({}))) as { retry_after_s?: number };
        setError(`Too many tries. Try again in ${body.retry_after_s ?? 60} seconds.`);
      } else {
        setError("Something went wrong. Try again.");
      }
    } catch {
      setError("Couldn't reach Carrywell. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-bg-app p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-xl border border-border bg-bg-surface p-6 shadow-paper"
        noValidate
      >
        <h1 className="text-[1.375rem] font-bold leading-tight text-text">Carrywell</h1>
        <p className="mt-1 text-[0.9375rem] text-text-secondary">Enter the demo passcode to continue.</p>
        <label htmlFor={inputId} className="mt-5 block text-[0.9375rem] font-bold text-text">
          Passcode
        </label>
        <input
          id={inputId}
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="mt-1.5 h-11 w-full rounded-md border border-border-strong bg-bg-surface px-3 text-[0.9375rem] text-text"
        />
        {error && (
          <p id={errorId} role="alert" className="mt-2 text-[0.8125rem] text-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || passcode.length === 0}
          className="mt-5 h-11 w-full rounded-md bg-brand text-[0.9375rem] font-bold text-on-brand disabled:opacity-60"
        >
          Continue
        </button>
      </form>
    </main>
  );
}
