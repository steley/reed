import { Undo, X } from "./icons.tsx";

export interface ToastData {
  message: string;
  tone?: "info" | "error" | "success";
  undo?: () => void;
}

interface Props {
  toast: ToastData | null;
  onDismiss(): void;
}

/**
 * Single transient toast at the bottom-center. `tone` maps to status colors;
 * when `undo` is present an Undo action button is shown. App owns the timer.
 */
export function Toast({ toast, onDismiss }: Props) {
  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border px-3.5 py-2 shadow-lg ${
          toast.tone === "error"
            ? "border-danger/40 bg-canvas"
            : toast.tone === "success"
              ? "border-success/40 bg-canvas"
              : "border-line bg-canvas"
        }`}
      >
        <span
          className={`size-1.5 shrink-0 rounded-full ${
            toast.tone === "error"
              ? "bg-danger"
              : toast.tone === "success"
                ? "bg-success"
                : "bg-accent"
          }`}
          aria-hidden
        />
        <span className="text-[13px] text-ink">{toast.message}</span>
        {toast.undo && (
          <button
            type="button"
            onClick={() => {
              // The undo handler owns replacing this toast (e.g. "Deletion undone").
              toast.undo?.();
            }}
            className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[13px] font-medium text-accent transition-colors hover:bg-accent/10"
          >
            <Undo width={13} height={13} />
            Undo
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="shrink-0 rounded p-1 text-ink-3 transition-colors hover:text-ink"
        >
          <X width={13} height={13} />
        </button>
      </div>
    </div>
  );
}
