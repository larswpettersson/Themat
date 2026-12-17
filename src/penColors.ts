export const PEN_COLORS = [
  { color: "#1f2937", label: "Svart" },
  { color: "#1d4ed8", label: "Blå" },
  { color: "#b91c1c", label: "Röd" },
];

/** Tre tjocklekar: en under, en lika med och en över den gamla standarden (2). */
export const PEN_SIZES = [
  { size: 1.25, label: "Tunn" },
  { size: 2, label: "Mellan" },
  { size: 3.5, label: "Tjock" },
];

export const colorLabel = (c: string): string => PEN_COLORS.find((p) => p.color === c)?.label ?? "Egen";
export const sizeLabel = (n: number): string => PEN_SIZES.find((p) => p.size === n)?.label ?? "Egen";
