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

/** Var svansen sitter på bubblans kant och vart dess spets pekar. */
function tailAt(target: Box, bubble: Box) {
  const targetX = target.x + target.w / 2;
  const targetY = target.y + target.h / 2;
  const centerX = bubble.x + bubble.w / 2;
  const centerY = bubble.y + bubble.h / 2;
  if (Math.abs(targetX - centerX) > Math.abs(targetY - centerY)) {
    const left = targetX < centerX;
    const x = left ? bubble.x : bubble.x + bubble.w;
    const y = clamp(targetY, bubble.y + 12, bubble.y + bubble.h - 12);
    return { x, y, tipX: left ? x - 12 : x + 12, tipY: y, side: true };
  }
  const top = targetY < centerY;
  const y = top ? bubble.y : bubble.y + bubble.h;
  const x = clamp(targetX, bubble.x + 12, bubble.x + bubble.w - 12);
  return { x, y, tipX: x, tipY: top ? y - 12 : y + 12, side: false };
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Svansen från bubblan mot målet. */
export function bubbleTail(target: Box, bubble: Box): string {
  const t = tailAt(target, bubble);
  return t.side
    ? `M${t.x} ${t.y - 8} L${t.tipX} ${t.tipY} L${t.x} ${t.y + 8} Z`
    : `M${t.x - 8} ${t.y} L${t.tipX} ${t.tipY} L${t.x + 8} ${t.y} Z`;
}

/** Linjen från svansens spets till närmaste punkt på det som bubblan beskriver. null när de möts. */
export function leaderLine(target: Box, bubble: Box): string | null {
  const t = tailAt(target, bubble);
  const x = clamp(t.tipX, target.x, target.x + target.w);
  const y = clamp(t.tipY, target.y, target.y + target.h);
  return Math.hypot(x - t.tipX, y - t.tipY) < 4 ? null : `M${t.tipX} ${t.tipY} L${x} ${y}`;
}

/** Textens läge när bubblan flyttas, så att hela bubblan stannar på sidan. */
export function clampHint(box: Box, x: number, y: number): Box {
  const size = bubbleSize(box.w, box.h);
  return {
    ...box,
    x: clamp(x, HINT_BUBBLE_PAD, Math.max(HINT_BUBBLE_PAD, PAGE_W - size.w + HINT_BUBBLE_PAD)),
    y: clamp(y, HINT_BUBBLE_PAD, Math.max(HINT_BUBBLE_PAD, PAGE_H - size.h + HINT_BUBBLE_PAD)),
  };
}
