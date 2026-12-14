import { HINT_FONT } from "./types";

let ctx: CanvasRenderingContext2D | null = null;

/** Mät bredden på text i handledarens handstil (Caveat). */
export function measureHintText(s: string): number {
  if (!ctx) {
    ctx = document.createElement("canvas").getContext("2d");
  }
  if (!ctx) return s.length * 10;
  ctx.font = HINT_FONT;
  return ctx.measureText(s).width;
}
