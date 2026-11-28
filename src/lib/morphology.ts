/**
 * Binary dilation with a square window, in time linear in the pixel count
 * whatever the radius: per-row and per-column prefix sums. Used to find the
 * band of pixels next to a mask (a cleared field, a flood) without scanning a
 * window per pixel.
 */
export function dilateSquare(mark: Uint8Array, width: number, height: number, radius: number) {
  const rows = new Uint8Array(width * height);
  const prefix = new Uint32Array(Math.max(width, height) + 1);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) prefix[x + 1] = prefix[x]! + mark[row + x]!;
    for (let x = 0; x < width; x += 1) {
      const from = Math.max(0, x - radius);
      const to = Math.min(width, x + radius + 1);
      if (prefix[to]! > prefix[from]!) rows[row + x] = 1;
    }
  }
  const out = new Uint8Array(width * height);
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) prefix[y + 1] = prefix[y]! + rows[y * width + x]!;
    for (let y = 0; y < height; y += 1) {
      const from = Math.max(0, y - radius);
      const to = Math.min(height, y + radius + 1);
      if (prefix[to]! > prefix[from]!) out[y * width + x] = 1;
    }
  }
  return out;
}

/**
 * Greyscale dilation (`grow`) or erosion with a square window: each pixel becomes the largest
 * or smallest value within `radius`, along rows and then columns. A wide window slides a
 * monotonic queue, so its cost does not grow with the radius (scanning it took 520 ms for a
 * 10 px choke of a 12 MP export); up to five taps, the plain scan is the faster one.
 */
export function slideExtreme(
  src: Uint8Array,
  width: number,
  height: number,
  radius: number,
  grow: boolean,
) {
  const rows = new Uint8Array(src.length);
  const out = new Uint8Array(src.length);
  // Shrinking is growing on inverted bytes, so one comparison serves both.
  const flip = grow ? 0 : 255;
  const longest = Math.max(width, height);
  const at = new Int32Array(longest);
  const held = new Uint8Array(longest);
  const line = (
    from: Uint8Array,
    to: Uint8Array,
    start: number,
    stride: number,
    length: number,
    read: number,
    write: number,
  ) => {
    if (radius <= 2) {
      for (let i = 0; i < length; i += 1) {
        const first = i - radius < 0 ? 0 : i - radius;
        const last = i + radius >= length ? length - 1 : i + radius;
        let best = 0;
        for (let n = first; n <= last; n += 1) {
          const value = from[start + n * stride]! ^ read;
          if (value > best) best = value;
        }
        to[start + i * stride] = best ^ write;
      }
      return;
    }
    // `held` keeps the values still able to be a window's largest, in decreasing order.
    let head = 0,
      tail = 0;
    for (let i = 0; i < length + radius; i += 1) {
      if (i < length) {
        const value = from[start + i * stride]! ^ read;
        while (tail > head && held[tail - 1]! <= value) tail -= 1;
        at[tail] = i;
        held[tail++] = value;
      }
      const centre = i - radius;
      if (centre < 0) continue;
      if (at[head]! < centre - radius) head += 1;
      to[start + centre * stride] = held[head]! ^ write;
    }
  };
  for (let y = 0; y < height; y += 1) line(src, rows, y * width, 1, width, flip, 0);
  for (let x = 0; x < width; x += 1) line(rows, out, x, width, height, 0, flip);
  return out;
}
