import { isLoose } from "../hints/link";
import { markupPath } from "../hints/markup";
import { strokePath } from "../ink";
import {
  GRID,
  GRID_COLOR,
  GRID_WIDTH,
  HEADER_COLOR,
  HEADER_FONT,
  HEADER_Y,
  HINT_COLOR,
  HINT_FONT,
  HINT_LINE_HEIGHT,
  PAGE_H,
  LASSO_COLOR,
  PAGE_W,
  type Area,
  type Page,
} from "../types";
import { MAX_EDGE, resizedSize } from "./imageSize";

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
  opts: {
    w: number;
    h: number;
    scale: number;
    grid: boolean;
    /** Raden överst. Bara i dokumentet, aldrig i bilden till handledaren. */
    header?: string;
    areas?: Area[];
    /** Övre vänstra hörnet (sidkoordinater) för ett utsnitt. */
    offset?: { x: number; y: number };
  },
): Promise<HTMLCanvasElement> {
  const { w, h, scale } = opts;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.scale(scale, scale);
  if (opts.offset) ctx.translate(-opts.offset.x, -opts.offset.y);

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

  if (opts.header) {
    ctx.fillStyle = HEADER_COLOR;
    ctx.font = HEADER_FONT;
    ctx.fillText(opts.header, GRID, HEADER_Y);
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
      const d = isLoose(el, page.elements) ? null : markupPath(el.markup, el.box, el.target, el.id, el.markSide);
      if (d) ctx.stroke(new Path2D(d));
      ctx.font = HINT_FONT;
      ctx.textBaseline = "alphabetic";
      el.lines.forEach((line, i) => ctx.fillText(line, el.box.x, el.box.y + (i + 1) * HINT_LINE_HEIGHT - 6));
      ctx.globalAlpha = 1;
    }
  }
  for (const area of opts.areas ?? []) {
    if (area.length < 3) continue;
    ctx.strokeStyle = LASSO_COLOR;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    area.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
  }
  return canvas;
}

export interface SnapImage {
  base64: string;
  media: "image/jpeg";
  w: number;
  h: number;
}

export interface Snapshot {
  /** Bilden som koordinaterna gäller: hela sidan, eller utsnittet runt lasson. */
  main: SnapImage;
  /** Liten bild av hela sidan, bara vid lasso (för sammanhanget). */
  overview?: SnapImage;
  /** Bildpixlar per sidpixel i main. */
  scale: number;
  /** Var main börjar på sidan (0,0 för hela sidan). */
  offset: { x: number; y: number };
}

/** Bild till Claude: vit bakgrund utan rutnät (bäst kontrast för handstilen). */
const PAGE_TOKENS = 3000;
/** Lasso-utsnittet ritas skarpt men får inte bli större än så här. */
const CROP_TOKENS = 1800;
const CROP_MAX_SCALE = 3;
const OVERVIEW_TOKENS = 700;
const CROP_PAD = 30;

function toJpeg(canvas: HTMLCanvasElement): SnapImage {
  const url = canvas.toDataURL("image/jpeg", 0.9);
  return { base64: url.slice(url.indexOf(",") + 1), media: "image/jpeg", w: canvas.width, h: canvas.height };
}

async function render(page: Page, w: number, h: number, scale: number, areas?: Area[], offset?: { x: number; y: number }) {
  return toJpeg(await renderPageCanvas(page, { w, h, scale, grid: false, areas, offset }));
}

/** Sidan utan annan skrift och utan tips. Uppgiftsbilder är kvar, de kan ligga under det markerade. */
export function onlyStrokes(page: Page, ids: string[]): Page {
  const keep = new Set(ids);
  return { ...page, elements: page.elements.filter((e) => e.type === "image" || keep.has(e.id)) };
}

/**
 * Hela sidan: en bild i en storlek som API:et inte skalar om, så att
 * koordinaterna stämmer. Med lasso: ett skarpt utsnitt runt det inringade
 * (koordinaterna gäller det) plus en liten översikt av hela sidan.
 * En lasso ritas som en streckad orange linje.
 */
export async function snapshot(
  page: Page,
  areas?: Area[],
  /** Högsta antal bildtokens. Artefakten använder mindre bilder (Claude-appen skalar ner till ~1,2 MP). */
  budget: { page: number; crop: number } = { page: PAGE_TOKENS, crop: CROP_TOKENS },
  /** Bara de här dragen ritas i utsnittet, så att raderna runt om inte tas för det markerade. */
  only?: string[],
): Promise<Snapshot> {
  if (!areas?.length) {
    const [w, h] = resizedSize(PAGE_W * 4, PAGE_H * 4, MAX_EDGE, budget.page);
    return { main: await render(page, w, h, w / PAGE_W), scale: w / PAGE_W, offset: { x: 0, y: 0 } };
  }
  const all = areas.flat();
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const x0 = Math.max(0, Math.min(...xs) - CROP_PAD);
  const y0 = Math.max(0, Math.min(...ys) - CROP_PAD);
  const x1 = Math.min(PAGE_W, Math.max(...xs) + CROP_PAD);
  const y1 = Math.min(PAGE_H, Math.max(...ys) + CROP_PAD);
  const cw = Math.max(1, x1 - x0);
  const ch = Math.max(1, y1 - y0);
  const [w, h] = resizedSize(Math.round(cw * CROP_MAX_SCALE), Math.round(ch * CROP_MAX_SCALE), MAX_EDGE, budget.crop);
  const scale = w / cw;
  const offset = { x: x0, y: y0 };
  const [ow, oh] = resizedSize(PAGE_W, PAGE_H, MAX_EDGE, OVERVIEW_TOKENS);
  const [main, overview] = await Promise.all([
    render(only ? onlyStrokes(page, only) : page, w, h, scale, areas, offset),
    render(page, ow, oh, ow / PAGE_W, areas),
  ]);
  return { main, overview, scale, offset };
}
