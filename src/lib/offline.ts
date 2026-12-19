const script = "/cutout-sw.js";
export type OfflineState = "unsupported" | "off" | "ready" | "waiting" | "incomplete";

async function registration() {
  const current = await navigator.serviceWorker.getRegistration("/");
  for (const worker of [current?.installing, current?.waiting, current?.active]) {
    if (worker && worker.scriptURL !== new URL(script, location.origin).href)
      throw new Error("Another application controls this address.");
  }
  return current;
}

function installed(worker: ServiceWorker) {
  return new Promise<void>((resolve, reject) => {
    const changed = () => {
      if (worker.state === "installing") return;
      worker.removeEventListener("statechange", changed);
      if (worker.state === "redundant") reject(new Error("Offline installation failed."));
      else resolve();
    };
    worker.addEventListener("statechange", changed);
    changed();
  });
}

async function check(worker: ServiceWorker, repair: boolean) {
  const channel = new MessageChannel();
  let timer: number | undefined;
  try {
    return await new Promise<boolean>((resolve) => {
      timer = window.setTimeout(() => resolve(false), repair ? 120_000 : 30_000);
      channel.port1.onmessage = ({ data }) => resolve(data === true);
      worker.postMessage(repair ? "repair" : "check", [channel.port2]);
    });
  } finally {
    clearTimeout(timer);
    channel.port1.close();
  }
}

/** Registration itself is opt-in. A registered worker alone does not prove its cache survived. */
export async function offlineState(save = false): Promise<OfflineState> {
  if (!navigator.serviceWorker || !globalThis.caches || !crypto.subtle) return "unsupported";
  let current = await registration();
  if (save) {
    current = current
      ? await current.update()
      : await navigator.serviceWorker.register(script, { updateViaCache: "none" });
  }
  if (!current) return "off";
  if (current.installing) await installed(current.installing);
  const worker = current.waiting ?? current.active;
  if (!worker || !(await check(worker, save))) return "incomplete";
  return current.waiting && current.active ? "waiting" : "ready";
}

/** Independent of saved images, settings and the shared transformers-cache. */
export async function removeOfflineApp() {
  if (navigator.serviceWorker) await (await registration())?.unregister();
  if (!globalThis.caches) return;
  for (const key of await caches.keys())
    if (/^cutout-app-[a-f0-9]{64}$/.test(key)) await caches.delete(key);
}
