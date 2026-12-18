import assert from "node:assert/strict";

export async function waitForCutout(page, name, previousId = null, timeout = 180_000) {
  const result = await page.waitForFunction(
    ({ name, previousId }) => {
      const state = window.__cutoutTest?.useWorkspace.getState();
      if (state?.errorMessage) throw new Error(state.errorMessage);
      const item = state?.items.find((entry) => entry.id === state.activeId);
      if (item?.status === "error") throw new Error(item.error);
      return (
        item?.name === name &&
        item.id !== previousId &&
        item.status === "done" && {
          id: item.id,
          width: item.width,
          height: item.height,
          bytes: item.resultBlob?.size,
          count: state.items.length,
          method: item.method,
          model: item.model,
          provider: item.provider,
        }
      );
    },
    { name, previousId },
    { timeout, polling: 250 },
  );
  try {
    const info = await result.jsonValue();
    assert.ok(info.width > 0 && info.height > 0 && info.bytes > 0, `${name} has a cutout`);
    return info;
  } finally {
    await result.dispose();
  }
}

export function expectConfirm(page, message) {
  return page.waitForEvent("dialog", { timeout: 15_000 }).then(async (dialog) => {
    const { type, text } = { type: dialog.type(), text: dialog.message() };
    if (type === "confirm" && message.test(text)) await dialog.accept();
    else await dialog.dismiss();
    assert.equal(type, "confirm");
    assert.match(text, message);
  });
}
