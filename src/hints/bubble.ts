import { HINT_BUBBLE_PAD, HINT_SPEAK_W, PAGE_H, PAGE_W, type Box } from "../types";

/** Pratbubblans ruta runt tipsets text: marginal runt om och plats för högtalarknappen till höger. */
export function bubbleBox(box: Box): Box {
  const x = Math.max(0, box.x - HINT_BUBBLE_PAD);
  const y = Math.max(0, box.y - HINT_BUBBLE_PAD);
  return {
    x,
    y,
    w: Math.min(PAGE_W - x, box.w + HINT_BUBBLE_PAD * 2 + HINT_SPEAK_W),
    h: Math.min(PAGE_H - y, box.h + HINT_BUBBLE_PAD * 2),
  };
}

/** Storleken som placeringen ska reservera för en text av storleken w×h. */
export function bubbleSize(w: number, h: number): { w: number; h: number } {
  return { w: w + HINT_BUBBLE_PAD * 2 + HINT_SPEAK_W, h: h + HINT_BUBBLE_PAD * 2 };
}

/** Mitten av högtalarknappen, i sidkoordinater: övre högra hörnet inuti bubblan. */
export function speakButtonCenter(box: Box): { x: number; y: number } {
  const b = bubbleBox(box);
  return { x: b.x + b.w - HINT_SPEAK_W / 2, y: b.y + HINT_SPEAK_W / 2 };
}

/** Svansen från bubblan mot målet. */
export function bubbleTail(target: Box, bubble: Box): string {
  const targetX = target.x + target.w / 2;
  const targetY = target.y + target.h / 2;
  const centerX = bubble.x + bubble.w / 2;
  const centerY = bubble.y + bubble.h / 2;
  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
  if (Math.abs(targetX - centerX) > Math.abs(targetY - centerY)) {
    const left = targetX < centerX;
    const x = left ? bubble.x : bubble.x + bubble.w;
    const y = clamp(targetY, bubble.y + 12, bubble.y + bubble.h - 12);
    const tip = left ? x - 12 : x + 12;
    return `M${x} ${y - 8} L${tip} ${y} L${x} ${y + 8} Z`;
  }
  const top = targetY < centerY;
  const y = top ? bubble.y : bubble.y + bubble.h;
  const x = clamp(targetX, bubble.x + 12, bubble.x + bubble.w - 12);
  const tip = top ? y - 12 : y + 12;
  return `M${x - 8} ${y} L${x} ${tip} L${x + 8} ${y} Z`;
}
