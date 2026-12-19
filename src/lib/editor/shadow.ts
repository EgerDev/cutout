import type { EditSettings, Rect } from "./model.ts";

function rotatedSize(dest: Rect, rotate: number) {
  if (!rotate) return { width: dest.width, height: dest.height };
  const rad = (rotate * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  return {
    width: dest.width * absCos + dest.height * absSin,
    height: dest.width * absSin + dest.height * absCos,
  };
}

export function paintShadow(
  ctx: CanvasRenderingContext2D,
  dest: Rect,
  canvasHeight: number,
  settings: EditSettings,
  silhouette: CanvasImageSource | null,
  silhouetteBounds?: Rect,
) {
  if (!settings.shadow || dest.width <= 0 || dest.height <= 0) return;
  ctx.save();
  try {
    ctx.globalAlpha = settings.shadowOpacity / 100;
    const kind = settings.shadowKind;
    const visual = rotatedSize(dest, settings.rotate);
    const spread = kind !== "contact" ? (settings.shadowSpread / 100) * visual.width * 0.1 : 0;
    const radius = Math.max(0.5, (settings.shadowSoftness / 100) * visual.width + spread);
    if (Reflect.has(ctx, "filter")) ctx.filter = `blur(${radius}px)`;
    else {
      // Draw the shape off the plate; only its native canvas shadow lands on it.
      const offset = Math.ceil(
        ctx.canvas.width + Math.abs(dest.x) + visual.width * 3 + visual.height * 2,
      );
      ctx.translate(-offset, 0);
      ctx.shadowOffsetX = offset;
      ctx.shadowColor = settings.shadowColor;
      ctx.shadowBlur = radius * 2;
    }
    if (kind === "cast")
      paintCast(ctx, dest, visual, canvasHeight, settings, silhouette, silhouetteBounds);
    else if (kind === "drop") paintDrop(ctx, dest, settings, silhouette, silhouetteBounds);
    else paintContact(ctx, dest, visual, canvasHeight, settings);
  } finally {
    ctx.restore();
  }
}

function paintContact(
  ctx: CanvasRenderingContext2D,
  dest: Rect,
  visual: Readonly<{ width: number; height: number }>,
  canvasHeight: number,
  settings: EditSettings,
) {
  const sw = visual.width;
  ctx.fillStyle = settings.shadowColor;
  ctx.beginPath();
  ctx.ellipse(
    dest.x + dest.width / 2,
    dest.y + dest.height / 2 + visual.height / 2 + (settings.shadowDistance / 100) * canvasHeight,
    sw * 0.43,
    Math.max(1, sw * 0.035),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
}

/**
 * Renders the subject silhouette into an isolated canvas, respecting rotation and
 * horizontal flip so shadows match the transformed subject without clipping.
 */
function buildSilhouetteMask(
  silhouette: CanvasImageSource,
  silhouetteBounds: Rect | undefined,
  dest: Rect,
  settings: EditSettings,
) {
  const rad = (settings.rotate * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const width = Math.max(1, Math.ceil(dest.width * absCos + dest.height * absSin));
  const height = Math.max(1, Math.ceil(dest.width * absSin + dest.height * absCos));
  const mask = document.createElement("canvas");
  mask.width = width;
  mask.height = height;
  const maskContext = mask.getContext("2d");
  if (!maskContext) {
    mask.width = mask.height = 0;
    throw new Error("Canvas is unavailable. Try another browser.");
  }
  maskContext.save();
  maskContext.translate(width / 2, height / 2);
  if (settings.rotate) maskContext.rotate(rad);
  if (settings.flipX) maskContext.scale(-1, 1);
  if (silhouetteBounds) {
    maskContext.drawImage(
      silhouette,
      silhouetteBounds.x,
      silhouetteBounds.y,
      silhouetteBounds.width,
      silhouetteBounds.height,
      -dest.width / 2,
      -dest.height / 2,
      dest.width,
      dest.height,
    );
  } else {
    maskContext.drawImage(silhouette, -dest.width / 2, -dest.height / 2, dest.width, dest.height);
  }
  maskContext.restore();
  maskContext.globalCompositeOperation = "source-in";
  maskContext.fillStyle = settings.shadowColor;
  maskContext.fillRect(0, 0, width, height);
  return { mask, width, height };
}

function paintDrop(
  ctx: CanvasRenderingContext2D,
  dest: Rect,
  settings: EditSettings,
  silhouette: CanvasImageSource | null,
  silhouetteBounds?: Rect,
) {
  const angle = ((settings.shadowAngle - 90) * Math.PI) / 180;
  const distance = (settings.shadowDistance / 100) * Math.max(dest.width, dest.height) * 1.4;
  const dx = Math.sin(angle) * distance;
  const dy = Math.cos(angle) * distance;
  const spreadScale = 1 + (settings.shadowSpread / 100) * 0.25;
  ctx.translate(dest.x + dest.width / 2 + dx, dest.y + dest.height / 2 + dy);
  if (silhouette) {
    const { mask, width, height } = buildSilhouetteMask(silhouette, silhouetteBounds, dest, settings);
    try {
      const drawW = width * spreadScale;
      const drawH = height * spreadScale;
      ctx.drawImage(mask, -drawW / 2, -drawH / 2, drawW, drawH);
    } finally {
      mask.width = 0;
      mask.height = 0;
    }
    return;
  }
  ctx.fillStyle = settings.shadowColor;
  if (settings.rotate) ctx.rotate((settings.rotate * Math.PI) / 180);
  ctx.fillRect(
    (-dest.width * spreadScale) / 2,
    (-dest.height * spreadScale) / 2,
    dest.width * spreadScale,
    dest.height * spreadScale,
  );
}

function paintCast(
  ctx: CanvasRenderingContext2D,
  dest: Rect,
  visual: Readonly<{ width: number; height: number }>,
  canvasHeight: number,
  settings: EditSettings,
  silhouette: CanvasImageSource | null,
  silhouetteBounds?: Rect,
) {
  const angle = ((settings.shadowAngle - 90) * Math.PI) / 180;
  const distance = (settings.shadowDistance / 100) * visual.width + visual.height * 0.02;
  const dx = Math.sin(angle) * distance;
  const dy =
    Math.abs(Math.cos(angle)) * distance * 0.35 +
    (settings.shadowDistance / 100) * canvasHeight * 0.15;
  const skew = (settings.shadowPerspective / 100) * 0.9;
  ctx.translate(dest.x + dest.width / 2 + dx, dest.y + dest.height / 2 + visual.height / 2 + dy);
  ctx.transform(
    1,
    0,
    skew * (dx >= 0 ? 1 : -1),
    0.28 + (1 - settings.shadowPerspective / 100) * 0.22,
    0,
    0,
  );
  ctx.fillStyle = settings.shadowColor;
  if (silhouette && settings.shadowSilhouette) {
    // Tint on an isolated surface: source-in on the output erases its plate,
    // and applying opacity to both the mask and tint squares the chosen amount.
    const { mask, width, height } = buildSilhouetteMask(silhouette, silhouetteBounds, dest, settings);
    try {
      ctx.drawImage(mask, -width / 2, -height, width, height);
    } finally {
      mask.width = 0;
      mask.height = 0;
    }
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 0, visual.width * 0.48, Math.max(2, visual.width * 0.08), 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
