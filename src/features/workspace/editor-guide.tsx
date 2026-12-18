import { useLayoutEffect, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EditorGuide({
  title,
  items,
}: {
  readonly title: string;
  readonly items: readonly (readonly [string, ReactNode])[];
}) {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (!open) return;
    // The outer dialog can still own Radix's document listener on the guide's first frame.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [open]);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button>Guide</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="shortcut-backdrop editor-guide-backdrop" />
        <Dialog.Content className="editor-guide" aria-describedby={undefined}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button size="icon" aria-label="Close guide">
                <X className="size-4" />
              </Button>
            </Dialog.Close>
          </div>
          <dl>
            {items.map(([term, text]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
