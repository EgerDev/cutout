// Both receipts contain random identifiers only. The saved flag was "1" in older builds.
export const SAVED_FLAG = "cutout.saved";
const DELETION_KEY = "cutout:workspace-deleted";
type Change = "deleted" | "replaced";
let generation = 0;
const listeners = new Set<(change: Change) => void>();
let watching = false;
let observedDeletion: string | null | undefined;
let observedSave: string | null | undefined;

export function sessionNonce() {
  return (
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
      n.toString(16).padStart(8, "0"),
    ).join("")
  );
}

function notify(change: Change) {
  ++generation;
  for (const listener of listeners) listener(change);
}

export function deletionFence() {
  return localStorage.getItem(DELETION_KEY);
}

function syncReceipts() {
  try {
    const deletion = deletionFence()?.split("|")[0] || null;
    const saved = localStorage.getItem(SAVED_FLAG);
    const deleted = observedDeletion !== undefined && deletion !== observedDeletion;
    const replaced = observedSave !== undefined && saved !== observedSave;
    observedDeletion = deletion;
    observedSave = saved;
    if (deleted || (replaced && !saved)) notify("deleted");
    else if (replaced) notify("replaced");
  } catch {
    /* Storage may be unavailable. */
  }
}

function watchOtherTabs() {
  if (watching || typeof window === "undefined" || typeof window.addEventListener !== "function")
    return;
  watching = true;
  window.addEventListener("pageshow", syncReceipts);
  window.addEventListener("focus", syncReceipts);
  window.addEventListener("storage", (event) => {
    if (event.key === DELETION_KEY || event.key === SAVED_FLAG || event.key === null)
      syncReceipts();
  });
}

export function localWorkspaceGeneration() {
  watchOtherTabs();
  syncReceipts();
  return generation;
}

export function onLocalWorkspaceChanged(listener: (change: Change) => void) {
  watchOtherTabs();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function localWorkspaceReplaced() {
  notify("replaced");
}

export function localWorkspaceSaved(id: string) {
  localStorage.setItem(SAVED_FLAG, id);
  observedSave = id;
}

export function fencePendingSaves() {
  const previous = deletionFence()?.split("|")[0] ?? "";
  // IndexedDB can service a queued upgrade before delivering deleteDatabase's success callback.
  localStorage.setItem(DELETION_KEY, previous + "|" + sessionNonce());
}

export function localWorkspaceDeleted() {
  try {
    const nonce = sessionNonce();
    localStorage.setItem(DELETION_KEY, nonce);
    localStorage.removeItem(SAVED_FLAG);
    observedDeletion = nonce;
    observedSave = null;
  } catch {
    /* Storage may be unavailable. */
  }
  notify("deleted");
}
