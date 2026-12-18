import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/lib/workspace-store";
import { activeSettings } from "@/lib/editor/state";
import { defaults, type EditSettings } from "@/lib/editor/model";
import type { ExportFormat } from "@/lib/formats";
import { zipSettings, type ZipSize } from "@/lib/editor/zip-plan";
import type { QualityResult } from "./batch-view";

type OutputCheck = { outcome: QualityResult; clipped: boolean };

export function outputKey(id: string, size: ZipSize | null) {
  return `${size}:${id}`;
}

export function outputSizes(sizes: readonly ZipSize[]): readonly (ZipSize | null)[] {
  return sizes.length ? sizes : [null];
}

type QualityInput = {
  size: ZipSize | null;
  result: Blob;
  source: File;
  settings: EditSettings;
  format: ExportFormat;
  width: number;
  height: number;
};
type QualityEntry = {
  input: QualityInput;
  status: "pending" | "checking" | "done";
  outcome?: QualityResult;
  clipped?: boolean;
};

function sameQualityInput(a: QualityInput, b: QualityInput) {
  return (
    a.result === b.result &&
    a.source === b.source &&
    a.settings === b.settings &&
    a.format === b.format &&
    a.width === b.width &&
    a.height === b.height
  );
}

export function useBatchQuality(open: boolean, sizes: readonly ZipSize[]) {
  const [quality, setQuality] = useState<ReadonlyMap<string, OutputCheck>>(new Map());
  const [qualityRetry, setQualityRetry] = useState(0);
  const qualityWork = useRef({
    entries: new Map<string, QualityEntry>(),
    running: false,
    retry: 0,
    wake: null as (() => void) | null,
  });
  useEffect(() => {
    const work = qualityWork.current;
    return () => {
      work.entries.clear();
      work.wake = null;
    };
  }, []);
  useEffect(() => {
    const work = qualityWork.current;
    if (!open) {
      work.entries.clear();
      setQuality(new Map());
      return;
    }
    let live = true;
    let checking: AbortController | undefined;
    let retryErrors = work.retry !== qualityRetry;
    work.retry = qualityRetry;
    const publish = () => {
      if (!live) return;
      const results = new Map<string, OutputCheck>();
      for (const [id, entry] of work.entries) {
        if (entry.status === "done" && entry.outcome !== undefined)
          results.set(id, { outcome: entry.outcome, clipped: Boolean(entry.clipped) });
      }
      setQuality(results);
    };
    const pump = () => {
      if (!live || work.running) return;
      const entry = [...work.entries.values()].find((entry) => entry.status === "pending");
      if (!entry) return;
      work.running = true;
      entry.status = "checking";
      const { result, source, format, width, height, size } = entry.input;
      const settings = zipSettings(entry.input.settings, entry.input, size);
      const controller = new AbortController();
      checking = controller;
      void import("@/lib/editor/quality-live")
        .then(({ inspectEditedQuality }) =>
          inspectEditedQuality(
            result,
            source,
            settings.exportFormat === format ? settings : { ...settings, exportFormat: format },
            width,
            height,
            controller.signal,
          ),
        )
        .then((issues) => {
          entry.outcome = issues.length;
          entry.clipped = issues.some(({ id }) => id === "edge" || id === "clip" || id === "empty");
        })
        .catch(() => {
          if (!controller.signal.aborted) entry.outcome = "unavailable";
        })
        .finally(() => {
          entry.status = controller.signal.aborted ? "pending" : "done";
          work.running = false;
          // Closing/reopening or retrying joins the one in-flight inspection. An
          // obsolete entry may finish, but only the current map can publish it.
          work.wake?.();
        });
    };
    const sync = () => {
      const state = useWorkspace.getState();
      const next = new Map<string, QualityEntry>();
      const format = activeSettings(state).exportFormat;
      for (const item of state.items) {
        if (!item.resultBlob || item.status !== "done") continue;
        for (const size of outputSizes(sizes)) {
          const key = outputKey(item.id, size);
          const input = {
            size,
            result: item.resultBlob,
            source: item.source,
            settings: state.settings[item.id] ?? defaults,
            format,
            width: item.width,
            height: item.height,
          };
          const previous = work.entries.get(key);
          next.set(
            key,
            previous &&
              sameQualityInput(previous.input, input) &&
              !(retryErrors && previous.outcome === "unavailable")
              ? previous
              : { input, status: "pending" },
          );
        }
      }
      for (const [id, entry] of work.entries) {
        if (entry.status === "checking" && next.get(id) !== entry) checking?.abort();
      }
      retryErrors = false;
      work.entries = next;
      publish();
      pump();
    };
    work.wake = () => {
      publish();
      pump();
    };
    const unsubscribe = useWorkspace.subscribe((state, previous) => {
      if (
        state.items !== previous.items ||
        state.settings !== previous.settings ||
        activeSettings(state).exportFormat !== activeSettings(previous).exportFormat
      )
        sync();
    });
    sync();
    return () => {
      live = false;
      checking?.abort();
      work.wake = null;
      unsubscribe();
    };
  }, [open, qualityRetry, sizes]);
  return { checks: quality, retry: () => setQualityRetry((value) => value + 1) };
}
