// Compare two PNG screenshots and count only changes that cover an area.
// Text drawing differs by single pixels from one browser session to the next; real changes
// (moved text, new colors, shifted blocks) make dense groups of changed pixels.
const { PNG } = require('pngjs');

const COLOR_TOLERANCE = 48; // max channel difference (0-255) that still counts as "same"
const WINDOW = 2; // neighbourhood radius: a 5 x 5 square
const MIN_IN_WINDOW = 7; // changed pixels in the square (incl. the centre) to count the centre as a real change

// Returns { changed, raw, areas, sizeA, sizeB, diffPng }. areas: vertical ranges (y0..y1) with real changes. diffPng: faded "after" image, real changes red, noise yellow.
function compareImages(bufA, bufB, { makeDiff = true } = {}) {
  const A = PNG.sync.read(bufA);
  const B = PNG.sync.read(bufB);
  const w = Math.max(A.width, B.width);
  const h = Math.max(A.height, B.height);
  const out = makeDiff ? new PNG({ width: w, height: h }) : null;
  const rows = 2 * WINDOW + 1;
  const diffRing = new Uint8Array(rows * w); // per-pixel "differs" for the last 5 rows
  const sumRing = new Uint8Array(rows * w); // horizontal 5-pixel sums for the last 5 rows
  let changed = 0;
  let raw = 0;
  const areas = []; // vertical ranges of real changes: { y0, y1, n }

  const differs = (x, y) => {
    if (x >= A.width || y >= A.height || x >= B.width || y >= B.height) return 1;
    const i = (y * A.width + x) * 4;
    const j = (y * B.width + x) * 4;
    return Math.abs(A.data[i] - B.data[j]) > COLOR_TOLERANCE
      || Math.abs(A.data[i + 1] - B.data[j + 1]) > COLOR_TOLERANCE
      || Math.abs(A.data[i + 2] - B.data[j + 2]) > COLOR_TOLERANCE ? 1 : 0;
  };

  const finishRow = (cy) => {
    const r = cy % rows;
    const before = changed;
    for (let x = 0; x < w; x++) {
      const d = diffRing[r * w + x];
      let sum = 0;
      if (d) {
        for (let k = Math.max(0, cy - WINDOW); k <= Math.min(h - 1, cy + WINDOW); k++) sum += sumRing[(k % rows) * w + x];
        raw++;
        if (sum >= MIN_IN_WINDOW) changed++;
      }
      if (out) {
        const o = (cy * w + x) * 4;
        if (d) {
          const real = sum >= MIN_IN_WINDOW;
          out.data[o] = 255; out.data[o + 1] = real ? 0 : 200; out.data[o + 2] = 0; out.data[o + 3] = 255;
        } else {
          const src = cy < B.height && x < B.width ? B : A;
          const s = (cy * src.width + x) * 4;
          const grey = 0.3 * src.data[s] + 0.59 * src.data[s + 1] + 0.11 * src.data[s + 2];
          const v = Math.round(255 - (255 - grey) * 0.15); // faded, like Playwright's diff
          out.data[o] = v; out.data[o + 1] = v; out.data[o + 2] = v; out.data[o + 3] = 255;
        }
      }
    }
    if (changed > before) {
      const last = areas[areas.length - 1];
      if (last && cy - last.y1 <= 20) { last.y1 = cy; last.n += changed - before; } else areas.push({ y0: cy, y1: cy, n: changed - before });
    }
  };

  for (let y = 0; y < h; y++) {
    const r = y % rows;
    for (let x = 0; x < w; x++) diffRing[r * w + x] = differs(x, y);
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = Math.max(0, x - WINDOW); k <= Math.min(w - 1, x + WINDOW); k++) s += diffRing[r * w + k];
      sumRing[r * w + x] = s;
    }
    if (y >= WINDOW) finishRow(y - WINDOW);
  }
  for (let cy = Math.max(0, h - WINDOW); cy < h; cy++) finishRow(cy);

  return {
    changed,
    raw,
    areas,
    sizeA: `${A.width}x${A.height}`,
    sizeB: `${B.width}x${B.height}`,
    diffPng: out && raw ? PNG.sync.write(out) : null,
  };
}

module.exports = { compareImages };
