/** Sex färdiga färger. Alla har minst 5,0:1 mot vitt. De tre första är pennornas förval. */
export const PEN_COLORS = [
  { color: "#1f2937", label: "Svart" },
  { color: "#1d4ed8", label: "Blå" },
  { color: "#b91c1c", label: "Röd" },
  { color: "#15803d", label: "Grön" },
  { color: "#c2410c", label: "Orange" },
  { color: "#6d28d9", label: "Lila" },
];

/** Tre tjocklekar: en under, en lika med och en över den gamla standarden (2). */
export const PEN_SIZES = [
  { size: 1.25, label: "Tunn" },
  { size: 2, label: "Mellan" },
  { size: 3.5, label: "Tjock" },
];

export type PenSetup = { color: string; size: number };
export type Pens = { pens: PenSetup[]; custom: (string | null)[] };

export const defaultPens = (): Pens => ({
  pens: PEN_COLORS.slice(0, 3).map((p) => ({ color: p.color, size: 2 })),
  custom: [null, null, null, null],
});

export const colorLabel = (c: string): string => PEN_COLORS.find((p) => p.color === c)?.label ?? "Egen färg";
export const sizeLabel = (n: number): string => PEN_SIZES.find((p) => p.size === n)?.label ?? "Egen";

export type Rgb = [number, number, number];
export const isHex = (c: unknown): c is string => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
export const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
export const toHex = (rgb: Rgb): string =>
  "#" + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v || 0))).toString(16).padStart(2, "0")).join("");

/** Nyans 0–360, mättnad och ljushet 0–100. */
export function toHsv(hex: string): Rgb {
  const [r, g, b] = toRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(h * 60), Math.round(max ? (d / max) * 100 : 0), Math.round(max * 100)];
}

export function fromHsv([h, s, v]: Rgb): string {
  const sat = Math.min(100, Math.max(0, s || 0)) / 100;
  const val = Math.min(100, Math.max(0, v || 0)) / 100;
  const f = (n: number) => {
    const k = (n + ((((h || 0) % 360) + 360) % 360) / 60) % 6;
    return 255 * (val - val * sat * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return toHex([f(5), f(3), f(1)]);
}

/** Kontrasten mot vitt papper (WCAG). */
export function contrast(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

export const tooLight = (hex: string): boolean => contrast(hex) < 4.5;

/** Samma nyans, mörkare tills den syns bra på papperet. */
export function darken(hex: string): string {
  const [h, s, v] = toHsv(hex);
  for (let next = v; next > 0; next--) {
    const c = fromHsv([h, s, next]);
    if (!tooLight(c)) return c;
  }
  return "#000000";
}

/** Turkos är handledarens färg och går inte att välja, inte heller en färg nära den. */
export function isTeal(hex: string): boolean {
  const [h, s, v] = toHsv(hex);
  return h >= 160 && h <= 185 && s >= 35 && v >= 20;
}
