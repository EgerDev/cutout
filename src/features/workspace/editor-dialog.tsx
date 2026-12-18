import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
export function EditorDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  actions,
  wide = false,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
  /** Buttons beside Close in the head, such as a Guide. */
  readonly actions?: ReactNode;
  /** The tool-panel layout (Brush, Choose subject): tools on the left, canvas on the right. */
  readonly wide?: boolean;
}) {
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="shortcut-backdrop" />
        <Dialog.Content
          className={`shortcut-dialog editor-dialog${wide ? " brush-dialog" : ""}`}
          onEscapeKeyDown={(e) => e.stopPropagation()}
          onOpenAutoFocus={() => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            if (opener.current?.isConnected) {
              event.preventDefault();
              opener.current.focus();
            }
          }}
        >
          <div className="editor-head flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Dialog.Title className="dialog-title">{title}</Dialog.Title>
              <Dialog.Description className="editor-description dialog-description">
                {description}
              </Dialog.Description>
            </div>
            <div className="editor-head-actions">
              {actions}
              <Dialog.Close asChild>
                <Button
                  size="icon"
                  className="editor-close"
                  aria-label={`Close ${title.toLowerCase()}`}
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </Dialog.Close>
            </div>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
