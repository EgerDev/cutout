import { chromium, webkit } from "playwright";
import { createRequire } from "node:module";

const { version: playwrightVersion } = createRequire(import.meta.url)("playwright/package.json");
const reported = new Set();

async function launchChromium(launch, options) {
  let channel =
    options.channel ?? (process.env.CUTOUT_PINNED_BROWSER === "1" ? undefined : "chrome");
  let launched;
  try {
    launched = await launch({ headless: true, ...options, channel });
  } catch (error) {
    if (
      options.channel ||
      channel !== "chrome" ||
      !String(error?.message).includes("distribution 'chrome' is not found")
    )
      throw error;
    channel = undefined;
    launched = await launch({ headless: true, ...options });
  }
  const browser = typeof launched.browser === "function" ? launched.browser() : launched;
  const binary =
    options.executablePath ??
    channel ??
    (options.headless === false ? "chromium" : "chromium-headless-shell");
  const identity = `${binary} ${browser.version()} via Playwright ${playwrightVersion}`;
  if (!reported.has(identity)) {
    reported.add(identity);
    console.log(`Browser: ${identity}`);
  }
  return launched;
}

/**
 * Makes every context and page this browser creates bypass the page's Content Security
 * Policy by default. Playwright polls waitForFunction by evaluating strings, which an
 * enforced script-src without 'unsafe-eval' may forbid. Suites testing the production
 * policy opt out with launchChrome({ bypassCSP: false }).
 */
export function bypassCsp(browser) {
  const newContext = browser.newContext.bind(browser);
  const newPage = browser.newPage.bind(browser);
  browser.newContext = (options = {}) => newContext({ bypassCSP: true, ...options });
  browser.newPage = (options = {}) => newPage({ bypassCSP: true, ...options });
  return browser;
}

// On Linux Playwright uses WebKitGTK with a display and WPE in headless mode.
const gtk = process.platform === "linux" && process.env.CUTOUT_WEBKIT_GTK === "1";
export function launchWebKit() {
  return webkit.launch({ headless: !gtk });
}

/** A closed Linux WPE target is a coverage omission. The strict gate rejects its skip.
 * Playwright 1.63 / Noble arm64 produced a WPE compositor SIGSEGV even with one Skia painter.
 * Keep explicit page crashes as failures and let healthy sibling browsers finish.
 */
export function webkitCrashed(error) {
  return (
    process.platform === "linux" &&
    !gtk &&
    error?.code !== "ERR_ASSERTION" &&
    /^(?:[\w.]+: )?Target page, context or browser has been closed(?:$|\n)/.test(error?.message)
  );
}

/** Record a lost leg without skipping the parent and its other browser assertions. */
export function skipClosedWebkitLeg(t, name, error) {
  if (name !== "WebKit" || !webkitCrashed(error)) throw error;
  return t.test(`${t.name} / WebKit`, { skip: "Linux WPE WebKit target closed" });
}

/** A WebKit test body (subtests included) that skips instead of failing on that crash. */
export function tolerateWebkitCrash(body) {
  return async (t) => {
    const subtest = t.test.bind(t);
    t.test = (name, ...args) =>
      subtest(
        name,
        ...args.map((arg) => (typeof arg === "function" ? tolerateWebkitCrash(arg) : arg)),
      );
    try {
      return await body(t);
    } catch (error) {
      if (!webkitCrashed(error)) throw error;
      t.skip("Linux WPE WebKit target closed");
    }
  };
}

/** node:test's test(), applying tolerateWebkitCrash() to the tests `isWebkit` names. */
export function tolerantTest(nodeTest, isWebkit) {
  return (name, ...args) =>
    nodeTest(
      name,
      ...args.map((arg) =>
        typeof arg === "function" && isWebkit(name) ? tolerateWebkitCrash(arg) : arg,
      ),
    );
}

/**
 * Local checks default to installed Chrome. CI uses its lockfile's Chromium.
 */
export async function launchChrome({ bypassCSP = true, ...options } = {}) {
  const browser = await launchChromium((settings) => chromium.launch(settings), options);
  return bypassCSP ? bypassCsp(browser) : browser;
}

/** Persistent/default context: CDP audit pages share its HTTP cache. */
export function launchChromeContext(profileDirectory, options = {}) {
  return launchChromium(
    (settings) => chromium.launchPersistentContext(profileDirectory, settings),
    options,
  );
}
