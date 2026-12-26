import { PAGE_H, PAGE_W, type Box } from "./types";

export type Corner = "nw" | "ne" | "sw" | "se";
export const CORNERS: Corner[] = ["nw", "ne", "sw", "se"];
/** Kortaste sidan får inte bli mindre än så här, i sidpixlar. */
const MIN = 30;

/** Rutans hörn, i sidkoordinater. */
export const cornerOf = (b: Box, c: Corner): [number, number] => [
  c === "nw" || c === "sw" ? b.x : b.x + b.w,
  c === "nw" || c === "ne" ? b.y : b.y + b.h,
];

const opposite: Record<Corner, Corner> = { nw: "se", ne: "sw", sw: "ne", se: "nw" };

/**
 * Dra ett hörn (dx, dy): motsatta hörnet står still, proportionerna behålls och
 * rutan stannar på sidan.
 */
export function resizeBox(orig: Box, corner: Corner, dx: number, dy: number): Box {
  const [ax, ay] = cornerOf(orig, opposite[corner]);
  const [cx, cy] = cornerOf(orig, corner);
  const vx = cx - ax;
  const vy = cy - ay;
  // Fingrets läge projicerat på diagonalen, så att alla riktningar känns naturliga.
  const wanted = ((vx + dx) * vx + (vy + dy) * vy) / (vx * vx + vy * vy);
  const max = Math.min((vx > 0 ? PAGE_W - ax : ax) / orig.w, (vy > 0 ? PAGE_H - ay : ay) / orig.h);
  const min = Math.min(1, MIN / Math.min(orig.w, orig.h));
  const k = Math.min(Math.max(wanted, min), Math.max(max, min));
  const w = orig.w * k;
  const h = orig.h * k;
  return { x: vx > 0 ? ax : ax - w, y: vy > 0 ? ay : ay - h, w, h };
}
