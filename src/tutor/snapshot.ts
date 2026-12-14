import { markupPath } from "../hints/markup";
import { strokePath } from "../ink";
import { HINT_COLOR, HINT_FONT, HINT_LINE_HEIGHT, PAGE_H, PAGE_W, type Page } from "../types";
import { snapshotSize } from "./imageSize";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Ritar en A4-sida till PNG i den största upplösning som Claude tar emot utan
 * att skala om. Vit bakgrund och samma rendering som på skärmen, så att Claude
 * ser exakt det eleven ser.
 */
export async function renderPagePng(page: Page): Promise<{ base64: string; w: number; h: number; scale: number }> {
  const { w, h, scale } = snapshotSize(PAGE_W, PAGE_H);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.scale(scale, scale);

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

  const dataUrl = canvas.toDataURL("image/png");
  return { base64: dataUrl.slice(dataUrl.indexOf(",") + 1), w, h, scale };
}
