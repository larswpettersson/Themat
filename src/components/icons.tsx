import { Pen } from "lucide-react";
import type { ComponentType } from "react";

export type IconType = ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;

/** Streck i pennans tjocklek, i pennans färg. Visas på knappen och i menyn. */
export const SizeLine = ({ size, color }: { size: number; color: string }) => (
  <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
    <path d="M4 15 C8 6, 14 18, 18 8" fill="none" stroke={color} strokeWidth={size * 1.6} strokeLinecap="round" />
  </svg>
);

/** En penna som den ser ut i raden och snabbmenyn: ikon och ett streck i pennans färg och tjocklek. */
export const PenMark = ({ size, color }: { size: number; color: string }) => (
  <span className="pen-mark">
    <Pen size={16} strokeWidth={1.8} aria-hidden />
    <i style={{ background: color, height: Math.max(3, size * 1.6) }} />
  </span>
);
