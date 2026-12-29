import { unionBox } from "./geometry";
import { clampHint } from "./hints/bubble";
import { mapShape } from "./shapes";
import { PAGE_H, PAGE_W, type Area, type Box, type El } from "./types";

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
 * rutan stannar på sidan. En ruta som redan låg utanför kanten flyttas in.
 */
export function resizeBox(orig: Box, corner: Corner, dx: number, dy: number): Box {
  const [ax, ay] = cornerOf(orig, opposite[corner]);
  const [cx, cy] = cornerOf(orig, corner);
  const vx = cx - ax;
  const vy = cy - ay;
  // Fingrets läge projicerat på diagonalen, så att alla riktningar känns naturliga.
  const wanted = ((vx + dx) * vx + (vy + dy) * vy) / (vx * vx + vy * vy);
  const room = Math.min((vx > 0 ? PAGE_W - ax : ax) / orig.w, (vy > 0 ? PAGE_H - ay : ay) / orig.h);
  const min = Math.min(1, MIN / Math.min(orig.w, orig.h));
  // Ligger rutan redan utanför är platsen mindre än rutan: behåll då storleken och flytta in den.
  const max = Math.min(Math.max(room, 1), PAGE_W / orig.w, PAGE_H / orig.h);
  const k = Math.min(Math.max(wanted, min), max);
  const w = orig.w * k;
  const h = orig.h * k;
  const inside = (at: number, size: number, page: number) => Math.max(0, Math.min(at, page - size));
  return { x: inside(vx > 0 ? ax : ax - w, w, PAGE_W), y: inside(vy > 0 ? ay : ay - h, h, PAGE_H), w, h };
}

/** Rutan som handtagen sitter på: bilderna och skriften, inte tipsen (deras text skalas inte). */
export function scalableBox(els: El[]): Box | null {
  const boxes = els.flatMap((e) => (e.type === "hint" ? [] : [e.type === "stroke" ? e.bbox : e.box]));
  return boxes.length ? boxes.reduce(unionBox) : null;
}

/** Flytta och skala ett element så som rutan from blev to. Skriften behåller sin plats på bilden. */
export function scaleEl(e: El, from: Box, to: Box): El {
  const k = to.w / from.w;
  const X = (x: number) => to.x + (x - from.x) * k;
  const Y = (y: number) => to.y + (y - from.y) * k;
  const box = (b: Box): Box => ({ x: X(b.x), y: Y(b.y), w: b.w * k, h: b.h * k });
  if (e.type === "stroke")
    return {
      ...e,
      points: e.points.map(([x, y, p]) => [X(x), Y(y), p]),
      size: e.size * k,
      bbox: box(e.bbox),
      ...(e.shape ? { shape: mapShape(e.shape, X(0), Y(0), k) } : {}),
    };
  if (e.type === "image") return { ...e, box: box(e.box) };
  return { ...e, box: clampHint(e.box, X(e.box.x), Y(e.box.y)) };
}

export const scaleArea = (a: Area, from: Box, to: Box): Area =>
  a.map(([x, y]) => [to.x + ((x - from.x) * to.w) / from.w, to.y + ((y - from.y) * to.h) / from.h]);
