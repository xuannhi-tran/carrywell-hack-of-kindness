"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { CaseSummary } from "@/lib/cases/repo";
import { OPTIMISTIC_CASE_EVENT, type OptimisticCase, type OptimisticCaseAction } from "@/lib/cases/optimistic";
import { CasesMenu, type CaseRow } from "./CasesMenu";
import { CasesRail } from "./CasesRail";
import { DeleteCaseDialog } from "./DeleteCaseDialog";

export const CASES_CHANGED_EVENT = "cw:cases-changed";
const STORAGE_KEY = "cw.casesMenu";

type Mode = "empty" | "case";
type Remembered = Partial<Record<Mode, boolean>>;

function readRemembered(): Remembered {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Remembered;
  } catch {
    return {};
  }
}

function remember(mode: Mode, open: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readRemembered(), [mode]: open }));
  } catch {
    // storage unavailable: the default applies next time
  }
}

/** "Your cases": open on an empty workspace, folded to a rail during a case; each choice remembered. */
export function CasesNav() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const activeId = pathname.startsWith("/cases/") ? pathname.split("/")[2] : params.get("case");
  const mode: Mode = activeId ? "case" : "empty";

  const [cases, setCases] = useState<CaseSummary[] | null>(null);
  const [override, setOverride] = useState<Remembered>({});
  const [pending, setPending] = useState<CaseSummary | "all" | null>(null);
  const [busy, setBusy] = useState(false);
  // Questions sent but not yet in the server list, and follow-ups in cases already listed.
  const [optimistic, setOptimistic] = useState<OptimisticCase[]>([]);
  const [touched, setTouched] = useState<Record<string, { at: string; asking: boolean }>>({});

  useEffect(() => {
    const onAction = (e: Event) => {
      const a = (e as CustomEvent<OptimisticCaseAction>).detail;
      if (a.kind === "add") setOptimistic((o) => [{ tempId: a.tempId, title: a.title, at: a.at, asking: true }, ...o]);
      else if (a.kind === "resolve") setOptimistic((o) => o.map((x) => (x.tempId === a.tempId ? { ...x, sessionId: a.sessionId } : x)));
      else if (a.kind === "remove") setOptimistic((o) => o.filter((x) => x.tempId !== a.tempId));
      else setTouched((t) => ({ ...t, [a.sessionId]: { at: a.at, asking: true } }));
    };
    window.addEventListener(OPTIMISTIC_CASE_EVENT, onAction);
    return () => window.removeEventListener(OPTIMISTIC_CASE_EVENT, onAction);
  }, []);

  useEffect(() => {
    setOverride(readRemembered()); // eslint-disable-line react-hooks/set-state-in-effect -- browser-only storage
  }, []);
  const open = override[mode] ?? mode === "empty";

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/cases", { cache: "no-store" });
      if (res.ok) setCases(((await res.json()) as { cases: CaseSummary[] }).cases);
    } catch {
      // keep the last list
    }
  }, []);

  useEffect(() => {
    void load(); // eslint-disable-line react-hooks/set-state-in-effect -- fetch on mount
    const onChange = () => {
      // An answer finished: nothing is "asking" any more; the refreshed list takes over.
      setOptimistic((o) => o.map((x) => ({ ...x, asking: false })));
      setTouched((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { ...v, asking: false }])));
      void load();
    };
    window.addEventListener(CASES_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(CASES_CHANGED_EVENT, onChange);
  }, [load]);

  const rows = useMemo<CaseRow[] | null>(() => {
    if (cases === null && optimistic.length === 0) return null;
    const server = cases ?? [];
    const listed = new Set(server.map((c) => c.id));
    const extra: CaseRow[] = optimistic
      .filter((o) => !(o.sessionId && listed.has(o.sessionId)))
      .map((o) => ({ id: o.sessionId ?? o.tempId, title: o.title, lastActiveAt: o.at, questionCount: 1, asking: o.asking }));
    const fromServer: CaseRow[] = server.map((c) => {
      const t = touched[c.id];
      return t && t.at > c.lastActiveAt ? { ...c, lastActiveAt: t.at, asking: t.asking } : c;
    });
    return [...extra, ...fromServer].sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
  }, [cases, optimistic, touched]);

  const toggle = (next: boolean) => {
    setOverride((o) => ({ ...o, [mode]: next }));
    remember(mode, next);
  };

  async function confirmDelete() {
    if (!pending) return;
    setBusy(true);
    const all = pending === "all";
    const res = await fetch(all ? "/api/cases" : `/api/cases/${pending.id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      toast.error("The case couldn't be deleted. Try again.");
      return;
    }
    const deletedActive = all || pending.id === activeId;
    setCases((cs) => (all ? [] : (cs ?? []).filter((c) => c.id !== pending.id)));
    setOptimistic((o) => (all ? [] : o.filter((x) => x.sessionId !== pending.id)));
    setPending(null);
    toast.success(all ? "All cases deleted" : "Case deleted");
    if (deletedActive && activeId) router.push("/");
  }

  return (
    <>
      {open ? (
        <CasesMenu
          cases={rows}
          activeId={activeId}
          onCollapse={() => toggle(false)}
          onOpen={(id) => router.push(`/cases/${id}`)}
          onDelete={(c) => setPending(c)}
          onClearAll={() => setPending("all")}
        />
      ) : (
        <CasesRail count={rows?.length ?? 0} onExpand={() => toggle(true)} />
      )}
      <DeleteCaseDialog
        open={pending !== null}
        title={pending && pending !== "all" ? pending.title : undefined}
        busy={busy}
        onCancel={() => setPending(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
