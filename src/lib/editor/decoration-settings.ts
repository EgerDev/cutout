export const watermarkPositions = [
  "top-left",
  "top-right",
  "centre",
  "bottom-left",
  "bottom-right",
] as const;
export type WatermarkPosition = (typeof watermarkPositions)[number];

export const decorationDefaults = {
  sticker: false,
  stickerWidth: 12,
  stickerPadding: 8,
  stickerColor: "#ffffff",
  watermarkPng: null as string | null,
  watermarkPosition: "bottom-right" as WatermarkPosition,
  watermarkSize: 18,
  watermarkInset: 4,
  watermarkOpacity: 85,
};

export type Decorations = Readonly<typeof decorationDefaults>;

export const logoPrefix = "data:image/png;base64,";
export const logoLimit = 400_000;

/** Only the bounded PNG canvas output is portable. Never hand a URL from a project to fetch. */
export function validLogo(value: string) {
  if (value.length > logoLimit || !value.startsWith(logoPrefix)) return false;
  const bytes = value.slice(logoPrefix.length);
  if (bytes.length < 60 || bytes.length % 4 !== 0 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(bytes))
    return false;
  try {
    const header = atob(bytes.slice(0, 32));
    if (!header.startsWith("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")) return false;
    const view = new DataView(Uint8Array.from(header, (ch) => ch.charCodeAt(0)).buffer);
    const w = view.getUint32(16),
      h = view.getUint32(20);
    return w > 0 && h > 0 && w <= 512 && h <= 512;
  } catch {
    return false;
  }
}

export const productMargins = {
  amazon: { label: "Amazon", percent: 5 },
  ebay: { label: "eBay", percent: 7 },
  etsy: { label: "Etsy", percent: 10 },
  product: { label: "Product", percent: 8 },
};

/** Cutout's suggested breathing room, not market compliance rules. */
export function productMargin(preset: string) {
  return Object.hasOwn(productMargins, preset)
    ? productMargins[preset as keyof typeof productMargins]
    : null;
}
