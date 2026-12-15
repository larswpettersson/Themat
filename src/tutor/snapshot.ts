import { markupPath } from "../hints/markup";
import { strokePath } from "../ink";
import {
  GRID,
  GRID_COLOR,
  GRID_WIDTH,
  HINT_COLOR,
  HINT_FONT,
  HINT_LINE_HEIGHT,
  PAGE_H,
  LASSO_COLOR,
  PAGE_W,
  type Page,
} from "../types";
import { snapshotSize } from "./imageSize";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Ritar en A4-sida på en canvas med samma rendering som på skärmen. */
export async function renderPageCanvas(
  page: Page,
  opts: { w: number; h: number; scale: number; grid: boolean; lasso?: [number, number][] },
): Promise<HTMLCanvasElement> {
  const { w, h, scale } = opts;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.scale(scale, scale);

  if (opts.grid) {
    ctx.strokeStyle = GRID_COLOR;
    ctx.lineWidth = GRID_WIDTH;
    ctx.beginPath();
    for (let x = 0; x <= PAGE_W; x += GRID) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, PAGE_H);
    }
    for (let y = 0; y <= PAGE_H; y += GRID) {
      ctx.moveTo(0, y);
      ctx.lineTo(PAGE_W, y);
    }
    ctx.stroke();
  }

  await document.fonts.load(HINT_FONT);

  for (const el of page.elements) {
    if (el.type === "image") {
      const img = await loadImage(el.src);
      ctx.drawImage(img, el.box.x, el.box.y, el.box.w, el.box.h);
    } else if (el.type === "stroke") {
      ctx.fillStyle = el.color;
      ctx.fill(new Path2D(strokePath(el.points, el.size, el.pressure)));
    } else if (el.type === "hint") {
      ctx.globalAlpha = el.dimmed ? 0.45 : 1;
      ctx.fillStyle = HINT_COLOR;
      ctx.strokeStyle = HINT_COLOR;
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const d = markupPath(el.markup, el.box, el.target, el.id);
      if (d) ctx.stroke(new Path2D(d));
      ctx.font = HINT_FONT;
      ctx.textBaseline = "alphabetic";
      el.lines.forEach((line, i) => ctx.fillText(line, el.box.x, el.box.y + (i + 1) * HINT_LINE_HEIGHT - 6));
      ctx.globalAlpha = 1;
    }
  }
  if (opts.lasso && opts.lasso.length > 2) {
    ctx.strokeStyle = LASSO_COLOR;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    opts.lasso.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
  }
  return canvas;
}

/**
 * PNG till Claude: största upplösning som tas emot utan omskalning, vit
 * bakgrund utan rutnät (högsta kontrast för handstilen). En lasso ritas som
 * en streckad orange linje så att Claude ser vad eleven ringat in.
 */
export async function renderPagePng(
  page: Page,
  lasso?: [number, number][],
): Promise<{ base64: string; w: number; h: number; scale: number }> {
  const { w, h, scale } = snapshotSize(PAGE_W, PAGE_H);
  const canvas = await renderPageCanvas(page, { w, h, scale, grid: false, lasso });
  const dataUrl = canvas.toDataURL("image/png");
  return { base64: dataUrl.slice(dataUrl.indexOf(",") + 1), w, h, scale };
}
