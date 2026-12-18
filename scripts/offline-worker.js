/* global BUILD, CONFIG */
// This script is served only with its build's file hashes and security policies prepended.
const cacheName = "cutout-app-" + BUILD;
const paths = Object.keys(CONFIG.files);

async function verified(path, response) {
  if (response?.status !== 200 || response.redirected) return null;
  const [expected, type, policy] = CONFIG.files[path];
  const body = await response.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", body));
  if (Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") !== expected) return null;
  // Cache Storage headers are mutable too. Restore CSP (including per-page script hashes),
  // isolation and MIME types from the trusted build, with no cookies or transport headers.
  return new Response(body, {
    headers: {
      ...CONFIG.headers,
      "Content-Type": type,
      "Content-Security-Policy":
        policy ?? (path.startsWith("/assets/") ? CONFIG.assetPolicy : CONFIG.strictPolicy),
    },
  });
}

async function download(path) {
  const response = await fetch(path, {
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    mode: "same-origin",
    signal: AbortSignal.timeout(90_000),
  });
  const clean = await verified(path, response);
  if (!clean) throw new Error("Offline file failed verification");
  return clean;
}

async function read(path) {
  try {
    return await verified(path, await caches.match(path, { cacheName }));
  } catch {
    return null;
  }
}

// Bound parallel hashing, in particular when the WASM and decoder chunks arrive together.
async function check(repair) {
  const cache = repair ? await caches.open(cacheName) : null;
  for (let i = 0; i < paths.length; i += 4) {
    const valid = await Promise.all(
      paths.slice(i, i + 4).map(async (path) => {
        if (await read(path)) return true;
        if (!cache) return false;
        await cache.put(path, await download(path));
        return true;
      }),
    );
    if (valid.includes(false)) return false;
  }
  return true;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    check(true).catch(async (error) => {
      await caches.delete(cacheName);
      throw error;
    }),
  );
});

// Let the browser wait for all old clients to close before retiring their lazy chunks.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      for (const key of await caches.keys()) {
        if (key !== cacheName && /^cutout-app-[a-f0-9]{64}$/.test(key)) await caches.delete(key);
      }
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.origin !== self.location.origin) return;
  const port = event.ports[0];
  if (!port || !["check", "repair"].includes(event.data)) return;
  event.waitUntil(
    check(event.data === "repair").then(
      (ok) => port.postMessage(ok),
      () => port.postMessage(false),
    ),
  );
});

async function navigate(request, path) {
  try {
    // Online navigation always sees the server's current release or rollback.
    return await fetch(request);
  } catch {
    // Avoid stranding the user on a non-interactive page after partial eviction.
    if (await check(false)) {
      const page = await read(path);
      if (page) return page;
    }
    return new Response(
      "Cutout’s offline files are missing or damaged. Reconnect, reload and repair the offline app in Models.",
      {
        status: 503,
        headers: {
          ...CONFIG.headers,
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Security-Policy": CONFIG.strictPolicy,
        },
      },
    );
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("Range")) return;
  const { origin, pathname, search } = new URL(request.url);
  if (origin !== self.location.origin || search || !Object.hasOwn(CONFIG.files, pathname)) return;
  if (CONFIG.files[pathname][2]) {
    if (request.mode === "navigate") event.respondWith(navigate(request, pathname));
    return;
  }
  event.respondWith(read(pathname).then((hit) => hit ?? download(pathname)));
});
