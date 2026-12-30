import { Document, HeadingLevel, ImageRun, Packer, PageBreak, Paragraph, TextRun } from "docx";
import { headerOf } from "../subjects";
import { renderPageCanvas } from "../tutor/snapshot";
import { PAGE_H, PAGE_W, type HintEl, type Notebook } from "../types";

// Bygger ett Word-dokument med en bild per sida (handstil, rutnät och
// handledarens anteckningar) och därefter anteckningarna som sökbar text.
// Google Drive gör om det till ett Google-dokument vid uppladdningen.

const IMG_W = 690; // px vid 96 dpi, ryms på A4 med 1 cm marginal
const IMG_H = Math.round((IMG_W * PAGE_H) / PAGE_W);
const SCALE = 1.5; // skärpa i bilden

async function pagePng(nb: Notebook, i: number): Promise<Uint8Array> {
  const canvas = await renderPageCanvas(nb.pages[i], {
    w: Math.round(PAGE_W * SCALE),
    h: Math.round(PAGE_H * SCALE),
    scale: SCALE,
    grid: true,
    header: i === 0 ? headerOf(nb) : "",
  });
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function buildDocx(nb: Notebook, title: string): Promise<Blob> {
  const children: Paragraph[] = [];

  for (let i = 0; i < nb.pages.length; i++) {
    const data = await pagePng(nb, i);
    children.push(
      new Paragraph({
        children: [
          new ImageRun({
            type: "png",
            data,
            transformation: { width: IMG_W, height: IMG_H },
            altText: { name: `Sida ${i + 1}`, description: `Sida ${i + 1} av ${title}`, title: `Sida ${i + 1}` },
          }),
        ],
      }),
    );
  }

  const notes = nb.pages.flatMap((p, i) =>
    p.elements.filter((e): e is HintEl => e.type === "hint").map((h) => ({ page: i + 1, text: h.text })),
  );
  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(title)] }));
  if (notes.length) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun("Handledarens frågor")] }));
    for (const n of notes) {
      children.push(new Paragraph({ children: [new TextRun({ text: `Sida ${n.page}: `, bold: true }), new TextRun(n.text)] }));
    }
  } else {
    children.push(new Paragraph("Inga frågor från handledaren på de här sidorna."));
  }

  const cm = 567; // twips per cm
  const doc = new Document({
    title,
    creator: "Themat",
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4 i twips
            margin: { top: cm, bottom: cm, left: cm, right: cm },
          },
        },
        children,
      },
    ],
  });
  return Packer.toBlob(doc);
}
