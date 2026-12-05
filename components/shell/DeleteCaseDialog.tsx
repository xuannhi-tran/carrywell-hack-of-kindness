"use client";

import { Dialog as DialogPrimitive } from "radix-ui";

const KEEP =
  "The hospital's audit log still keeps a minimal record: the question with patient details removed, which protocol version and page were cited, and when.";

/** Confirm deleting one case, or every case (`title` omitted). Radix traps focus; Esc cancels. */
export function DeleteCaseDialog({
  open,
  title,
  onCancel,
  onConfirm,
  busy,
}: {
  open: boolean;
  title?: string;
  onCancel: () => void;
  onConfirm: () => void;
  busy?: boolean;
}) {
  const all = title === undefined;
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[rgba(18,52,59,0.45)]" />
        <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-[460px] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-dialog bg-bg-surface p-6 text-text shadow-dialog">
          <DialogPrimitive.Title className="text-[1.25rem] font-bold">
            {all ? "Delete all cases?" : "Delete this case?"}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="text-text-secondary">
            {all
              ? "Every case will be removed from your history. This can't be undone."
              : `"${title}" will be removed from your history. This can't be undone.`}
          </DialogPrimitive.Description>
          <div className="rounded-md border border-border bg-bg-subtle px-3 py-2.5 text-[0.875rem] text-text-secondary">{KEEP}</div>
          <div className="mt-1 flex flex-wrap justify-end gap-2.5">
            <DialogPrimitive.Close asChild>
              <button type="button" className="min-h-11 rounded-md border-[1.5px] border-border-strong bg-bg-surface px-4 font-bold text-text">
                Cancel
              </button>
            </DialogPrimitive.Close>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className="min-h-11 rounded-md bg-danger px-4 font-bold text-white disabled:opacity-60"
            >
              {all ? "Delete all cases" : "Delete case"}
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
