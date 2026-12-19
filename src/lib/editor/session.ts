// zod/mini: the same validators as classic zod at a fraction of its bundle cost. This
// module loads with the resume control on every first visit.
import * as z from "zod/mini";
import {
  decorationDefaults as decor,
  validLogo,
  watermarkPositions,
} from "./decoration-settings.ts";
import { REMOVAL_FAILURE_KEY, clearRemovalFailureRecords } from "../removal-provider.ts";
import type { WorkspaceState } from "../workspace-store.ts";
import type { QueueItem } from "../workspace-types.ts";
import {
  deletionFence,
  fencePendingSaves,
  localWorkspaceDeleted,
  localWorkspaceGeneration,
  localWorkspaceSaved,
  localWorkspaceReplaced,
  onLocalWorkspaceChanged,
  SAVED_FLAG,
  sessionNonce,
} from "./session-events.ts";

const num = (min: number, max: number) => z.number().check(z.gte(min), z.lte(max));
const int = (min: number, max: number) => z.int().check(z.gte(min), z.lte(max));
const pct = num(0, 100),
  dimension = z.nullable(int(1, 4096));
const blob = z.instanceof(Blob);
const hex = z.string().check(z.regex(/^#[0-9a-f]{6}$/i));
const points = z
  .array(z.object({ x: num(0, 1), y: num(0, 1) }))
  .check(z.minLength(1), z.maxLength(4096));
const settingsSchema = z.object({
  exportFormat: z.enum(["png", "webp", "avif", "heic", "jpeg", "bmp"]),
  exportWidth: dimension,
  exportHeight: dimension,
  background: z.discriminatedUnion("type", [
    z.object({ type: z.literal("transparent") }),
    z.object({ type: z.literal("blur") }),
    z.object({
      type: z.literal("gradient"),
      from: hex,
      to: hex,
      angle: num(0, 360),
    }),
    z.object({ type: z.literal("color"), color: hex }),
    z.object({ type: z.literal("image"), url: z.string() }),
  ]),
  customColor: hex,
  backgroundImageUrl: z.nullable(z.string()),
  backgroundBlob: z.nullable(blob),
  backgroundZoom: z._default(num(100, 300), 100),
  backgroundX: z._default(pct, 50),
  backgroundY: z._default(pct, 50),
  backgroundMirror: z._default(z.boolean(), false),
  toneEnabled: z._default(z.boolean(), true),
  exposure: z._default(num(-2, 2), 0),
  contrast: z._default(num(-100, 100), 0),
  saturation: z._default(num(-100, 100), 0),
  warmth: z._default(num(-100, 100), 0),
  blurAmount: z._default(num(2, 80), 28),
  blurDepth: z._default(z.boolean(), false),
  trimPadding: z._default(num(0, 400), 24),
  stripMetadata: z.boolean(),
  feather: num(0, 16),
  choke: num(-10, 10),
  strokes: z
    .array(
      z.object({
        mode: z.enum(["erase", "restore"]),
        size: num(0.002, 0.3),
        points,
        hardness: z.optional(num(0, 100)),
        flow: z.optional(num(1, 100)),
        preserveDetails: z.optional(z.boolean()),
      }),
    )
    .check(z.maxLength(500)),
  hints: z._default(
    z
      .array(
        z.object({
          kind: z.enum(["keep", "remove"]),
          // Clicked pieces use a pixel-sized disc (PICK_SIZE).
          size: num(0.001, 0.3),
          points,
          areas: z.optional(z.array(num(0, 1)).check(z.maxLength(4096))),
        }),
      )
      .check(z.maxLength(80)),
    [],
  ),
  recolors: z._default(
    z
      .array(
        z.object({
          from: hex,
          to: z.nullable(hex),
        }),
      )
      .check(z.maxLength(24)),
    [],
  ),
  recolorTolerance: z._default(num(1, 120), 24),
  preset: z.enum([
    "original",
    "trim",
    "square",
    "portrait",
    "landscape",
    "story",
    "passport",
    "product",
    "profile",
    "asset",
    "amazon",
    "etsy",
    "ebay",
  ]),
  padding: num(0, 40),
  positionX: pct,
  positionY: pct,
  scale: z._default(num(25, 300), 100),
  rotate: z._default(num(-180, 180), 0),
  flipX: z._default(z.boolean(), false),
  sticker: z._default(z.boolean(), decor.sticker),
  stickerWidth: z._default(int(1, 80), decor.stickerWidth),
  stickerPadding: z._default(int(0, 160), decor.stickerPadding),
  stickerColor: z._default(hex, decor.stickerColor),
  watermarkPng: z._default(z.nullable(z.string().check(z.refine(validLogo))), null),
  watermarkSize: z._default(int(5, 50), decor.watermarkSize),
  watermarkInset: z._default(int(0, 25), decor.watermarkInset),
  watermarkPosition: z._default(z.enum(watermarkPositions), decor.watermarkPosition),
  watermarkOpacity: z._default(int(5, 100), decor.watermarkOpacity),
  shadow: z.boolean(),
  shadowKind: z._default(z.enum(["contact", "cast", "drop"]), "contact"),
  shadowOpacity: num(0, 80),
  shadowSoftness: num(1, 30),
  shadowDistance: num(-5, 10),
  shadowAngle: z._default(num(0, 360), 90),
  shadowSpread: z._default(num(0, 40), 8),
  shadowColor: z._default(hex, "#000000"),
  shadowPerspective: z._default(num(0, 80), 35),
  shadowSilhouette: z._default(z.boolean(), true),
  decontaminate: z._default(z.enum(["off", "auto", "manual"]), "off"),
  decontaminateAmount: z._default(num(0, 100), 50),
  decontaminateWidth: z._default(num(1, 24), 4),
  decontaminateColor: z._default(z.nullable(hex), null),
  matchBackground: z._default(z.boolean(), false),
  matchStrength: z._default(num(0, 100), 50),
  quality: num(15, 100),
  targetKB: z.nullable(num(10, 20000)),
});
const sessionHeader = {
  version: z.union([z.literal(1), z.literal(2)]),
  savedAt: z.number(),
  activeIndex: int(0, 14),
  removalMode: z.optional(z.enum(["auto", "quick", "maximum"])),
};
const itemHeader = {
  name: z.string().check(z.maxLength(1024)),
  width: int(0, 0xffff_ffff),
  height: int(0, 0xffff_ffff),
  disposition: z.optional(z.enum(["pending", "ready", "stopped", "failed"])),
  error: z.optional(z.string()),
  retryable: z.optional(z.boolean()),
};
export const sessionSchema = z.object({
  ...sessionHeader,
  items: z
    .array(
      z.object({ ...itemHeader, source: blob, result: z.nullable(blob), settings: settingsSchema }),
    )
    .check(z.minLength(1), z.maxLength(15)),
});
export type SavedSession = z.infer<typeof sessionSchema>;
type SessionInputs = Pick<WorkspaceState, "items" | "settings" | "activeId" | "removalMode">;

function disposition(item: QueueItem) {
  if (item.cancelled) return "stopped";
  if (item.status === "error" || item.error) return "failed";
  if (item.status === "queued" || item.status === "working") return "pending";
  return item.resultBlob ? "ready" : "pending";
}
let updatingReferences = false;

/** Byte-exact backing changes are not edits and must not schedule another autosave. */
export function updateSessionReferences(update: () => void) {
  updatingReferences = true;
  try {
    update();
  } finally {
    updatingReferences = false;
  }
}

let preserveOpenSession = async (snapshot: SavedSession | null) => snapshot;
let preserving: Promise<unknown> = Promise.resolve();
export function setSessionPreserver(preserve: typeof preserveOpenSession) {
  preserveOpenSession = preserve;
}

/** Serialized with other detachments; a failed read must leave the stored copy intact. */
export function prepareSessionMutation(snapshot: SavedSession | null = null) {
  const operation = preserving.catch(() => undefined).then(() => preserveOpenSession(snapshot));
  preserving = operation;
  return operation;
}

/** Whether anything snapshotSession writes differs. Queue progress and previews
 * replace `items` constantly; each of those used to rewrite every Blob to IndexedDB. */
export function sessionInputsChanged(next: SessionInputs, old: SessionInputs) {
  if (updatingReferences) return false;
  if (
    next.activeId !== old.activeId ||
    next.items.length !== old.items.length ||
    next.removalMode !== old.removalMode
  )
    return true;
  if (next.items === old.items && next.settings === old.settings) return false;
  return next.items.some((item, index) => {
    const before = old.items[index];
    return (
      !before ||
      item.id !== before.id ||
      item.name !== before.name ||
      item.source !== before.source ||
      item.resultBlob !== before.resultBlob ||
      item.width !== before.width ||
      item.height !== before.height ||
      disposition(item) !== disposition(before) ||
      item.error !== before.error ||
      item.retryable !== before.retryable ||
      next.settings[item.id] !== old.settings[item.id]
    );
  });
}

// The editor replaces stroke and hint arrays on edit. A slider change reuses their validated copies.
function cachedArray<T>(schema: z.ZodMiniType<T>) {
  const cache = new WeakMap<object, T>();
  return (value: object) => {
    let parsed = cache.get(value);
    if (parsed === undefined) {
      parsed = schema.parse(value);
      cache.set(value, parsed);
    }
    return parsed;
  };
}
const savedStrokes = cachedArray(settingsSchema.shape.strokes);
const savedHints = cachedArray(settingsSchema.shape.hints);
const scalarSettings = z.omit(settingsSchema, { strokes: true, hints: true });
export function snapshotSession(state: WorkspaceState): SavedSession {
  const blobs = new Set<Blob>();
  if (state.items.some((item) => !state.settings[item.id]))
    throw new Error("Image settings are not ready.");
  let snapshot: SavedSession;
  try {
    if (state.items.length < 1 || state.items.length > 15) throw new Error();
    const items = state.items.map((item) => {
      const s = state.settings[item.id];
      const settings = scalarSettings.parse({
        ...s,
        backgroundImageUrl: null,
        background: s.background.type === "image" ? { type: "image", url: "" } : s.background,
      });
      const source = blob.parse(item.source);
      const result = z.nullable(blob).parse(item.resultBlob);
      blobs.add(source);
      if (result) blobs.add(result);
      if (settings.backgroundBlob) blobs.add(settings.backgroundBlob);
      return {
        ...savedItemHeader.parse({ ...item, disposition: disposition(item) }),
        source,
        result,
        settings: { ...settings, strokes: savedStrokes(s.strokes), hints: savedHints(s.hints) },
      };
    });
    snapshot = {
      version: 2,
      savedAt: Date.now(),
      removalMode: state.removalMode,
      activeIndex: Math.max(
        0,
        state.items.findIndex((i) => i.id === state.activeId),
      ),
      items,
    };
  } catch {
    throw new Error(
      "This workspace has adjustments that cannot be saved. Your open images and edits are still available.",
    );
  }
  const logos = snapshot.items.reduce((sum, i) => sum + (i.settings.watermarkPng?.length ?? 0), 0);
  if ([...blobs].reduce((bytes, blob) => bytes + blob.size, logos) > 250_000_000)
    throw new Error("This workspace exceeds 250 MB. Remove some images before saving.");
  return snapshot;
}
const savedItemHeader = z.object(itemHeader);
const DATABASE = "cutout-workspace";
/** Set once a save succeeds, so a visit that never saved does not create the database. */
export { SAVED_FLAG };
const RECEIPT_PROBE = "cutout.saved-check";

export function shouldOpenStore({
  hasSaveFlag,
  autosave,
}: {
  hasSaveFlag: boolean;
  autosave: boolean;
}) {
  return hasSaveFlag || autosave;
}

/** Whether this browser holds a saved workspace worth opening. Saves from builds before the
 *  flag existed are found through indexedDB.databases(), which does not create anything. */
export async function hasSavedWorkspace(): Promise<boolean> {
  try {
    if (localStorage.getItem(SAVED_FLAG)) return true;
  } catch {
    /* The database can still be readable when local storage is blocked. */
  }
  try {
    const list = await indexedDB.databases?.();
    return Boolean(list?.some((db) => db.name === DATABASE));
  } catch {
    return false;
  }
}

type KeyStorage = Pick<Storage, "length" | "key" | "removeItem">;

/** Workspace settings: the save flag, enhance timings (enhance.ts) and the
 *  owned WebGPU failure record, plus the legacy `bg0:webgpu-failure:` notes that an earlier
 *  engine wrote (their value is the user agent). The anonymous deletion receipt survives
 *  so a delayed save in another tab cannot recreate the deleted workspace. */
export function forgetLocalData(storage: KeyStorage) {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (
      key === SAVED_FLAG ||
      key === RECEIPT_PROBE ||
      key === "cutout.enhance.tileMs" ||
      key === "cutout.styles.v1" ||
      key === REMOVAL_FAILURE_KEY ||
      key?.startsWith("bg0:webgpu-failure:")
    )
      keys.push(key);
  }
  for (const key of keys) storage.removeItem(key);
}

export const SESSION_BLOCKED = "Close other Cutout tabs and try again.";
const blockedOpens = new Set<IDBOpenDBRequest>();

/** "Delete saved workspace": the whole database, not just its record, and the local keys. */
export async function deleteSavedWorkspace(): Promise<void> {
  await pending.catch(() => undefined);
  if (deleting?.blocked) throw new Error(SESSION_BLOCKED);
  await prepareSessionMutation();
  const current = (deleting ??= beginDelete());
  await new Promise<void>((resolve, reject) => {
    void current.done.then(resolve, reject);
    if (current.blocked) reject(new Error(SESSION_BLOCKED));
    else current.onBlocked.push(() => reject(new Error(SESSION_BLOCKED)));
  });
}

let opening = Promise.resolve();
function database(assertCurrent = () => {}, create = true): Promise<IDBDatabase> {
  // Only the front native request receives "blocked". Let later callers observe its outcome.
  const connection = opening.then(() => openDatabase(assertCurrent, create));
  opening = connection.then(
    () => undefined,
    () => undefined,
  );
  return connection;
}

async function openDatabase(assertCurrent: () => void, create: boolean): Promise<IDBDatabase> {
  if (deleting?.blocked || blockedOpens.size) throw new Error(SESSION_BLOCKED);
  assertCurrent();
  return new Promise((resolve, reject) => {
    // v1 clients write the whole "current" record without checking its revision.
    const request = indexedDB.open(DATABASE, 2);
    request.onupgradeneeded = (event) => {
      try {
        assertCurrent();
        if (blockedOpens.has(request)) throw new Error(SESSION_BLOCKED);
        if (event.oldVersion === 0) {
          if (!create) throw new Error("The saved workspace is no longer available.");
          request.result.createObjectStore("sessions");
        }
      } catch (error) {
        request.transaction?.abort();
        reject(error);
      }
    };
    request.onerror = () => {
      blockedOpens.delete(request);
      reject(request.error ?? new Error("Local storage is unavailable."));
    };
    request.onblocked = () => {
      blockedOpens.add(request);
      if (deleting) notifyBlocked(deleting);
      reject(new Error(SESSION_BLOCKED));
    };
    request.onsuccess = () => {
      const db = request.result;
      // IndexedDB cannot cancel an open request after onblocked rejected our caller.
      if (blockedOpens.delete(request)) {
        db.close();
        return;
      }
      try {
        assertCurrent();
      } catch (error) {
        db.close();
        reject(error);
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}
let pending: Promise<unknown> = Promise.resolve();
// IndexedDB cannot cancel deleteDatabase; a second native delete queues indefinitely behind a blocked one.
type PendingDelete = {
  blocked: boolean;
  done: Promise<void>;
  onBlocked: Array<() => void>;
};
let deleting: PendingDelete | null = null;

function notifyBlocked(state: PendingDelete) {
  state.blocked = true;
  for (const notify of state.onBlocked.splice(0)) notify();
}

function beginDelete(): PendingDelete {
  const state: PendingDelete = {
    // A delete queued behind a blocked native upgrade gets no blocked event of its own.
    blocked: blockedOpens.size > 0,
    onBlocked: [],
    done: new Promise<void>((resolve, reject) => {
      fencePendingSaves();
      const request = indexedDB.deleteDatabase(DATABASE);
      request.onblocked = () => notifyBlocked(state);
      request.onsuccess = () => {
        localWorkspaceDeleted();
        try {
          forgetLocalData(localStorage);
          clearRemovalFailureRecords(localStorage);
          resolve();
        } catch {
          reject(new Error("Workspace deleted. Browser settings could not be cleared."));
        }
      };
      request.onerror = () => reject(request.error ?? new Error("Local storage is unavailable."));
    }),
  };
  const settled = () => {
    if (deleting === state) deleting = null;
  };
  void state.done.then(settled, settled);
  return state;
}
// Per-object keys let settings-only edits reuse immutable blobs and brush data without reading them.
const partKeys = new WeakMap<object, string>();
const partRef = z.string().check(z.regex(/^part:[0-9a-f-]{32,36}$/));
const storedManifest = z.object({
  format: z.literal(3),
  revision: z.string(),
  ...sessionHeader,
  items: z
    .array(
      z.object({
        ...itemHeader,
        source: partRef,
        result: z.nullable(partRef),
        settings: z.extend(scalarSettings, {
          backgroundBlob: z.nullable(partRef),
          strokes: partRef,
          hints: partRef,
        }),
      }),
    )
    .check(z.minLength(1), z.maxLength(15)),
});

function storageParts(snapshot: SavedSession, revision: string) {
  const parts = new Map<string, object>();
  const ref = (value: object) => {
    let key = partKeys.get(value);
    if (!key) partKeys.set(value, (key = "part:" + sessionNonce()));
    parts.set(key, value);
    return key;
  };
  const items = snapshot.items.map(({ source, result, settings, ...item }) => ({
    ...item,
    source: ref(source),
    result: result && ref(result),
    settings: {
      ...settings,
      backgroundBlob: settings.backgroundBlob && ref(settings.backgroundBlob),
      strokes: ref(settings.strokes),
      hints: ref(settings.hints),
    },
  }));
  return { parts, manifest: { ...snapshot, items, format: 3, revision } };
}

let knownRevision: string | null = null;
onLocalWorkspaceChanged((change) => {
  if (change === "deleted") knownRevision = null;
});

export async function saveSession(
  snapshot: SavedSession | null,
  generation = localWorkspaceGeneration(),
  fence = deletionFence(),
): Promise<number> {
  const assertCurrent = () => {
    if (generation !== localWorkspaceGeneration() || fence !== deletionFence())
      throw new Error(
        "The saved workspace was deleted or replaced. Enable autosave again to save it.",
      );
  };
  const operation = pending
    .catch(() => undefined)
    .then(async () => {
      assertCurrent();
      snapshot = await prepareSessionMutation(snapshot);
      const version = sessionNonce();
      const data = snapshot && storageParts(snapshot, version);
      if (data) {
        // Refuse a denied receipt before replacing the last recoverable IndexedDB snapshot.
        localStorage.setItem(RECEIPT_PROBE, version);
        localStorage.removeItem(RECEIPT_PROBE);
      }
      const db = await database(assertCurrent);
      const write = async () => {
        assertCurrent();
        await new Promise<void>((resolve, reject) => {
          const transaction = db.transaction("sessions", "readwrite");
          const store = transaction.objectStore("sessions");
          const keys = store.getAllKeys();
          keys.onsuccess = () => {
            try {
              assertCurrent();
              // IndexedDB serializes these transactions across tabs, including simultaneous first saves.
              const previous = keys.result.find(
                (key) => typeof key === "string" && key.startsWith("revision:"),
              );
              const storedRevision =
                previous ?? (keys.result.includes("current") ? "legacy" : null);
              if (storedRevision !== knownRevision) {
                localWorkspaceReplaced();
                throw new Error("This workspace was saved by another tab.");
              }
              if (!data) {
                store.clear();
                return;
              }
              const existing = new Set(keys.result);
              for (const key of existing)
                if (key !== "current" && !data.parts.has(String(key))) store.delete(key);
              for (const [key, part] of data.parts) if (!existing.has(key)) store.put(part, key);
              store.put(true, "revision:" + version);
              store.put(data.manifest, "current");
            } catch (error) {
              transaction.abort();
              reject(error);
            }
          };
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () =>
            reject(transaction.error ?? new Error("Saving was interrupted."));
        });
        assertCurrent();
        knownRevision = data ? "revision:" + version : null;
        if (data) {
          localWorkspaceSaved(version);
          return generation;
        }
        localWorkspaceDeleted();
        return localWorkspaceGeneration();
      };
      try {
        // Keep the cross-tab receipt in commit order. In an insecure LAN context IDB still checks the revision.
        return await (navigator.locks ? navigator.locks.request(DATABASE, write) : write());
      } finally {
        db.close();
      }
    });
  pending = operation;
  return operation;
}

function readRecord(store: IDBObjectStore, key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function unpackSession(store: IDBObjectStore, value: unknown) {
  if (value && typeof value === "object" && "format" in value) {
    const manifest = storedManifest.safeParse(value);
    if (!manifest.success) throw new Error(restoreError);
    const records = new Map<string, Promise<unknown>>();
    const part = (key: string) => {
      let read = records.get(key);
      if (!read)
        records.set(
          key,
          (read = readRecord(store, key).then((part) => {
            if (part === undefined) throw new Error(restoreError);
            return part;
          })),
        );
      return read;
    };
    const items = await Promise.all(
      manifest.data.items.map(async (item) => {
        const s = item.settings;
        const [source, result, backgroundBlob, strokes, hints] = await Promise.all([
          part(item.source),
          item.result && part(item.result),
          s.backgroundBlob && part(s.backgroundBlob),
          part(s.strokes),
          part(s.hints),
        ]);
        return { ...item, source, result, settings: { ...s, backgroundBlob, strokes, hints } };
      }),
    );
    return { raw: { ...manifest.data, items }, revision: "revision:" + manifest.data.revision };
  }
  return { raw: value, revision: value === undefined ? null : "legacy" };
}

export async function loadSession(): Promise<SavedSession | null> {
  await pending.catch(() => undefined);
  const generation = localWorkspaceGeneration();
  const assertCurrent = () => {
    if (generation !== localWorkspaceGeneration())
      throw new Error("The saved workspace changed while opening it.");
  };
  const db = await database(assertCurrent, false);
  try {
    const store = db.transaction("sessions").objectStore("sessions");
    // Issue all dependent reads from the native success callback while this transaction is active.
    const { raw, revision } = await new Promise<Awaited<ReturnType<typeof unpackSession>>>(
      (resolve, reject) => {
        const request = store.get("current");
        request.onsuccess = () => resolve(unpackSession(store, request.result));
        request.onerror = () => reject(request.error);
      },
    );
    assertCurrent();
    knownRevision = revision;
    if (raw === undefined) return null;
    const parsed = sessionSchema.safeParse(raw);
    if (!parsed.success) throw new Error(restoreError);
    return parsed.data;
  } finally {
    db.close();
  }
}
const restoreError = "This saved workspace cannot be restored. Delete it and save a new workspace.";
