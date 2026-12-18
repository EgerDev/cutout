import { useSyncExternalStore } from "react";

/** The inline head script restores Paper before first paint. CSS defaults to Graphite. */
export type Theme = "graphite" | "paper";

export const THEME_KEY = "cutout:theme";
export const THEME_COLOR: Record<Theme, string> = { graphite: "#1f1e1c", paper: "#f3f1ec" };
const EVENT = "cutout:theme";

export function currentTheme(): Theme {
  return typeof document !== "undefined" && document.documentElement.dataset.theme === "paper"
    ? "paper"
    : "graphite";
}

/** The browser chrome colour follows the page, not the OS scheme. */
export function syncThemeColor(theme: Theme = currentTheme()) {
  if (typeof document === "undefined") return;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'))
    meta.content = THEME_COLOR[theme];
}

export const THEME_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(THEME_KEY)})==="paper")document.documentElement.dataset.theme="paper"}catch(e){}`;

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === "paper") root.dataset.theme = "paper";
  else delete root.dataset.theme;
  syncThemeColor(theme);
  window.dispatchEvent(new Event(EVENT));
}

export function restoreTheme() {
  let theme = currentTheme();
  try {
    theme = localStorage.getItem(THEME_KEY) === "paper" ? "paper" : "graphite";
  } catch {
    // Storage can be unavailable in private browsing.
  }
  if (theme !== currentTheme()) applyTheme(theme);
  else syncThemeColor(theme);
}

export function setTheme(theme: Theme) {
  try {
    if (theme === "paper") localStorage.setItem(THEME_KEY, theme);
    else localStorage.removeItem(THEME_KEY);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  applyTheme(theme);
}

export function subscribeTheme(listener: () => void) {
  // Another tab changed the theme: follow it.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== THEME_KEY && event.key !== null) return;
    restoreTheme();
  };
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The prerendered page is Graphite; the stored theme takes over after hydration. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribeTheme, currentTheme, () => "graphite");
}
