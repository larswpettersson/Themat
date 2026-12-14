import { getStroke } from "perfect-freehand";
import type { Pt } from "./types";

/** Gör om konturpunkter från perfect-freehand till en SVG-sökväg. */
function outlineToPath(outline: number[][]): string {
  if (outline.length < 2) return "";
  const f = (n: number) => n.toFixed(2);
  let d = `M${f(outline[0][0])} ${f(outline[0][1])} Q`;
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[(i + 1) % outline.length];
    d += `${f(x0)} ${f(y0)} ${f((x0 + x1) / 2)} ${f((y0 + y1) / 2)} `;
  }
  return `${d}Z`;
}

/** SVG-sökväg (fylld kontur) för ett penndrag, med tryckkänslig bredd. */
export function strokePath(points: Pt[], size: number, pressure: boolean, complete = true): string {
  return outlineToPath(
    getStroke(points, {
      size,
      thinning: 0.55,
      smoothing: 0.5,
      streamline: 0.45,
      simulatePressure: !pressure,
      last: complete,
    }),
  );
}
