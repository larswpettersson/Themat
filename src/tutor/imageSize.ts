// Storleken Claude skalar om en bild till. Vi ritar ögonblicksbilden i exakt den
// storleken, så att koordinaterna Claude svarar med gäller bilden vi skickade
// och inget tyst omskalningssteg flyttar markeringarna.
//
// Gränser för Claude 4.7 och senare (högupplöst nivå).
export const MAX_EDGE = 2576;
export const MAX_TOKENS = 4784;

/** Pythons round(): exakta halvor avrundas till jämnt tal, som API:et gör. */
function roundHalfEven(n: number): number {
  const r = Math.round(n);
  return Math.abs(n % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

export function imageTokens(w: number, h: number): number {
  return Math.ceil(w / 28) * Math.ceil(h / 28);
}

function fits(w: number, h: number, maxEdge: number, maxTokens: number): boolean {
  return (
    Math.ceil(w / 28) * 28 <= maxEdge &&
    Math.ceil(h / 28) * 28 <= maxEdge &&
    imageTokens(w, h) <= maxTokens
  );
}

export function resizedSize(
  width: number,
  height: number,
  maxEdge = MAX_EDGE,
  maxTokens = MAX_TOKENS,
): [number, number] {
  if (fits(width, height, maxEdge, maxTokens)) return [width, height];
  if (height > width) {
    const [h, w] = resizedSize(height, width, maxEdge, maxTokens);
    return [w, h];
  }
  const aspect = width / height;
  let lo = 1;
  let hi = width;
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid, Math.max(roundHalfEven(mid / aspect), 1), maxEdge, maxTokens)) lo = mid;
    else hi = mid;
  }
  return [lo, Math.max(roundHalfEven(lo / aspect), 1)];
}

/** Största upplösning för en sida som fortfarande inte skalas om av API:et. */
export function snapshotSize(pageW: number, pageH: number): { w: number; h: number; scale: number } {
  const [w, h] = resizedSize(pageW * 4, pageH * 4);
  return { w, h, scale: w / pageW };
}
