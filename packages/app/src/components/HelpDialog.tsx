import { useEffect } from "react";
import { X } from "./icons.tsx";

interface Props {
  open: boolean;
  onOpenChange(open: boolean): void;
}

const SHORTCUTS = [
  { keys: ["j", "↓"], desc: "Next article" },
  { keys: ["k", "↑"], desc: "Previous article" },
  { keys: ["v"], desc: "Open original page" },
  { keys: ["r"], desc: "Refresh feeds" },
];

const TIPS = [
  "Drag a feed onto a folder to organize it. Drag it to Feeds to un-file it.",
  "Right-click a feed or folder (long-press on touch) for more options.",
  "Open any article to mark it read automatically.",
];

export function HelpDialog({ open, onOpenChange }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 px-4 pt-[12vh]">
      <div className="absolute inset-0" onClick={() => onOpenChange(false)} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts and tips"
        className="relative max-h-[76vh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-canvas p-6 shadow-xl"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold tracking-tight">Shortcuts & tips</h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="rounded-lg p-1.5 text-ink-3 hover:bg-card hover:text-ink"
          >
            <X width={15} height={15} />
          </button>
        </div>

        <section>
          <h3 className="text-[11px] font-medium tracking-widest text-ink-3 uppercase">Keyboard</h3>
          <dl className="mt-3 flex flex-col gap-2">
            {SHORTCUTS.map((s) => (
              <div key={s.desc} className="flex items-center justify-between">
                <dt className="flex gap-1.5">
                  {s.keys.map((k) => (
                    <kbd
                      key={k}
                      className="min-w-7 rounded-md border border-line bg-panel px-2 py-0.5 text-center font-mono text-[12px] text-ink"
                    >
                      {k}
                    </kbd>
                  ))}
                </dt>
                <dd className="text-[13px] text-ink-2">{s.desc}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[12px] leading-relaxed text-ink-3">
            Shortcuts pause while you're typing or a dialog is open.
          </p>
        </section>

        <section className="mt-6">
          <h3 className="text-[11px] font-medium tracking-widest text-ink-3 uppercase">Tips</h3>
          <ul className="mt-3 flex flex-col gap-2.5">
            {TIPS.map((tip) => (
              <li key={tip} className="flex gap-2.5 text-[13px] leading-relaxed text-ink-2">
                <span className="mt-2 size-1 shrink-0 rounded-full bg-accent" aria-hidden />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
