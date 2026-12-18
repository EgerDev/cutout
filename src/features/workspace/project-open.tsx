import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { runtime } from "@/lib/workspace-runtime";
import { resumeWorkspace, useWorkspace } from "@/lib/workspace-store";
import { markSaved } from "./use-unsaved-guard";

type Props = {
  disabled: boolean;
  onBusy?: (busy: boolean) => void;
  onOpened?: () => void;
  onMessage?: (message: string) => void;
};

export function ProjectOpen({ disabled, onBusy, onOpened, onMessage }: Props) {
  const [opening, setOpening] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  function choose() {
    const { job, drop } = runtime;
    const current = () =>
      alive.current &&
      runtime.job === job &&
      runtime.drop === drop &&
      useWorkspace.getState().phase === "idle" &&
      !useWorkspace.getState().items.length;
    if (!current()) return;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".cutout";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file || !current()) return;
      setOpening(true);
      onBusy?.(true);
      onMessage?.("");
      try {
        const { readProject } = await import("@/lib/editor/project");
        const snapshot = await readProject(file);
        if (!current()) return;
        await resumeWorkspace(snapshot);
        const state = useWorkspace.getState();
        for (const item of state.items) {
          if (item.resultBlob && snapshot.items.some((saved) => saved.result === item.resultBlob))
            markSaved(item.resultBlob, state.settings[item.id]);
        }
        onOpened?.();
      } catch (error) {
        if (!current()) return;
        const message =
          error instanceof Error && error.name === "ProjectError"
            ? error.message
            : "Couldn’t open this project. Choose a valid .cutout file.";
        if (onMessage) onMessage(message);
        else useWorkspace.getState().reportError(message);
      } finally {
        onBusy?.(false);
        setOpening(false);
      }
    };
    input.click();
  }
  const label = opening ? "Checking project…" : "Open project";
  return onOpened ? (
    <Button variant="secondary" disabled={disabled || opening} onClick={choose}>
      {label}
    </Button>
  ) : (
    <button className="idle-link" type="button" disabled={disabled || opening} onClick={choose}>
      {label}
    </button>
  );
}
