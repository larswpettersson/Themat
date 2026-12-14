// Hjälpfunktioner för inklistrade uppgiftsbilder.

/** Läs en fil/blob som data-URL. */
export function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Kunde inte läsa bilden."));
    img.src = src;
  });
}

export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Beskär och skalar ned till högst `maxEdge` px på längsta sidan och sparar som JPEG.
 * Det räcker gott för att Claude ska kunna läsa texten och håller nere lagring och kostnad.
 */
export async function cropAndCompress(
  src: string,
  crop: Crop | null,
  maxEdge = 1500,
): Promise<{ src: string; w: number; h: number }> {
  const img = await loadImage(src);
  const c = crop ?? { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  const k = Math.min(1, maxEdge / Math.max(c.w, c.h));
  const w = Math.max(1, Math.round(c.w * k));
  const h = Math.max(1, Math.round(c.h * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // genomskinliga skärmklipp får vit bakgrund
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, w, h);
  return { src: canvas.toDataURL("image/jpeg", 0.85), w, h };
}

/** Plocka ut första bilden ur ett inklistrings- eller släpp-event. */
export function imageFromDataTransfer(dt: DataTransfer | null): File | null {
  if (!dt) return null;
  for (const item of Array.from(dt.items)) {
    if (item.kind === "file" && item.type.startsWith("image/")) return item.getAsFile();
  }
  for (const file of Array.from(dt.files)) {
    if (file.type.startsWith("image/")) return file;
  }
  return null;
}
