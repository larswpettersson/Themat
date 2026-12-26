import { strokePath } from "../ink";
import { snapshot, type SnapImage } from "../tutor/snapshot";
import type { Lasso, Page, StrokeEl } from "../types";
import { glyphGroups, type DrawnGlyph, type GlyphGroup } from "./compose";
import { writeInstruction, type WriteReply } from "./prompt";

/** Det modellen svarade, med rutornas nummer översatta till elevens drag. */
export interface Handwriting {
  text: string;
  letters: { group: GlyphGroup; char: string }[];
  drawn: DrawnGlyph[];
}

const COLS = 12;
const CELL = 84;
const LABEL = 18;

/** Arket med elevens bokstavskandidater i numrerade rutor. */
function letterSheet(groups: GlyphGroup[]): SnapImage {
  const rows = Math.ceil(groups.length / COLS);
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(groups.length, COLS) * CELL;
  canvas.height = rows * (CELL + LABEL);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Samma skala för alla, så att stora och små bokstäver går att skilja åt.
  const biggest = Math.max(1, ...groups.map((g) => Math.max(g.box.w, g.box.h)));
  const k = Math.min(3, (CELL - 16) / biggest);
  groups.forEach((g, i) => {
    const x = (i % COLS) * CELL;
    const y = Math.floor(i / COLS) * (CELL + LABEL);
    ctx.strokeStyle = "#cbd5e1";
    ctx.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL + LABEL - 1);
    ctx.fillStyle = "#0f766e";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText(String(i + 1), x + 4, y + 14);
    ctx.save();
    ctx.translate(x + CELL / 2, y + LABEL + CELL / 2);
    ctx.scale(k, k);
    ctx.translate(-(g.box.x + g.box.w / 2), -(g.box.y + g.box.h / 2));
    ctx.fillStyle = "#111827";
    for (const s of g.strokes) ctx.fill(new Path2D(strokePath(s.points, s.size, s.pressure)));
    ctx.restore();
  });
  const url = canvas.toDataURL("image/jpeg", 0.9);
  return { base64: url.slice(url.indexOf(",") + 1), media: "image/jpeg", w: canvas.width, h: canvas.height };
}

/** Bilderna och texten som skickas. Samma för webbappen och artefakten. */
export async function writeRequest(
  page: Page,
  lasso: Lasso,
  instruction: string,
  budget?: { page: number; crop: number },
): Promise<{ images: { image: SnapImage; label: string }[]; text: string; groups: GlyphGroup[] }> {
  const { main, overview } = await snapshot(page, lasso.areas, budget);
  const strokes = page.elements.filter((e): e is StrokeEl => e.type === "stroke");
  const groups = glyphGroups(strokes, new Set(lasso.ids));
  const images = [{ image: main, label: lasso.point ? "Utsnitt runt platsen där texten ska stå." : "Utsnitt runt det eleven markerat." }];
  if (overview) images.unshift({ image: overview, label: "Hela sidan, liten, bara för sammanhanget." });
  if (groups.length) images.push({ image: letterSheet(groups), label: `Arket med elevens skrift, ruta 1–${groups.length}.` });
  const text =
    writeInstruction(instruction) +
    (lasso.point ? "\n\nEleven har inte markerat någon skrift, utan tryckt på platsen där texten ska stå. Den orange linjen visar bara området runt platsen." : "") +
    (groups.length ? "" : '\n\nDet finns ingen skrift att utgå från. Lämna "letters" tom och rita alla tecken i "drawn", i en enkel, prydlig handstil.');
  return { images, text, groups };
}

export function readReply(reply: WriteReply, groups: GlyphGroup[]): Handwriting {
  return {
    text: reply.text,
    drawn: reply.drawn,
    letters: reply.letters.flatMap(({ box, char }) => {
      const group = groups[box - 1];
      return group ? [{ group, char }] : [];
    }),
  };
}
