/**
 * Test-only helpers for the withdrawn Swin2SR enhance models (src/lib/model-notices.ts).
 *
 * `openEnhanceGate` serves the dev server's model-notices.ts with Enhance's gate open, so a
 * suite can still exercise the dormant Enhance UI and store contract. It routes one dev
 * module in one browser page or context; the app and its production build are unchanged.
 * A suite that opens the gate must hold or refuse every Swin2SR request itself
 * (`refuseSwin2sr`, or a route that never answers), so no withdrawn weights are fetched.
 */

/** Routes src/lib/model-notices.ts on `target` (a Page or BrowserContext) with the gate open. */
export async function openEnhanceGate(target) {
  await target.route("**/src/lib/model-notices.ts*", (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has("actual")) return route.fallback();
    url.searchParams.set("actual", "1");
    return route.fulfill({
      contentType: "application/javascript",
      body: [
        `export * from ${JSON.stringify(url.href)};`,
        "export const ENHANCE_OFFERED = true;",
        "export const offersModel = () => true;",
        "export const offersGroup = () => true;",
      ].join("\n"),
    });
  });
}

/** Refuses every Swin2SR request on `target` and returns the list of URLs that were asked for. */
export async function refuseSwin2sr(target) {
  const requested = [];
  await target.route(/swin2sr/i, (route) => {
    requested.push(route.request().url());
    return route.abort();
  });
  return requested;
}
