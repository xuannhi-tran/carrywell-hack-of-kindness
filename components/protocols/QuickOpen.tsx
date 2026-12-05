"use client";

import { Command } from "cmdk";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useState } from "react";
import type { SourceRef } from "./types";

interface Hit {
  versionId: string;
  title: string;
  version: string;
  docNumber: string;
}

const DEBOUNCE_MS = 150;

/** Ctrl+K: open any current protocol by title, without touching the thread. */
export function QuickOpen({ onOpen }: { onOpen: (s: SourceRef) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setHits([]); // eslint-disable-line react-hooks/set-state-in-effect -- cleared query
      return;
    }
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/protocols/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal });
        if (res.ok) setHits(((await res.json()) as { results: Hit[] }).results);
      } catch {
        // typing again retries
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  const pick = (h: Hit) => {
    setOpen(false);
    setQ("");
    onOpen({ versionId: h.versionId, title: h.title, version: h.version, page: 1 });
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[rgba(18,52,59,0.45)]" />
        <DialogPrimitive.Content className="fixed top-[15%] left-1/2 z-50 w-[calc(100%-2rem)] max-w-[560px] -translate-x-1/2 overflow-hidden rounded-dialog bg-bg-surface text-text shadow-dialog">
          <DialogPrimitive.Title className="sr-only">Open a protocol</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Type part of a protocol title, then press Enter.</DialogPrimitive.Description>
          <Command shouldFilter={false} label="Open a protocol">
            <Command.Input
              value={q}
              onValueChange={setQ}
              placeholder="Type a protocol title…"
              className="min-h-12 w-full border-b border-border bg-transparent px-4 text-[0.9375rem] outline-none"
            />
            <Command.List className="max-h-80 overflow-auto p-1.5">
              {q.trim() && <Command.Empty className="px-3 py-2.5 text-[0.875rem] text-text-muted">No protocol title matches.</Command.Empty>}
              {hits.map((h) => (
                <Command.Item
                  key={h.versionId}
                  value={h.versionId}
                  onSelect={() => pick(h)}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 data-[selected=true]:bg-question"
                >
                  <span className="flex-1">{h.title}</span>
                  <span className="text-[0.8125rem] text-text-muted">{`v${h.version} · ${h.docNumber}`}</span>
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
