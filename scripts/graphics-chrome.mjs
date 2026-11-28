// The software adapter is opt-in at both the CI job and the graphics test.
import assert from "node:assert/strict";
import { launchChrome } from "./chrome.mjs";
import { swiftShaderArgs } from "./setup-linux-browser.mjs";

const swiftShader =
  process.platform === "linux" && process.env.CUTOUT_GRAPHICS_BACKEND === "swiftshader";

export function launchGraphicsChrome() {
  return swiftShader
    ? launchChrome({ channel: "chromium", args: swiftShaderArgs })
    : launchChrome();
}

export async function hasGraphicsAdapter(page, t) {
  const info = await page.evaluate(async () => {
    const adapter = await navigator.gpu?.requestAdapter();
    return (
      adapter && {
        architecture: adapter.info?.architecture,
        fallback: adapter.info?.isFallbackAdapter,
      }
    );
  });
  if (info && swiftShader) {
    assert.deepEqual(info, { architecture: "swiftshader", fallback: true });
    t.diagnostic("WebGPU adapter: SwiftShader (software)");
  }
  return Boolean(info);
}
