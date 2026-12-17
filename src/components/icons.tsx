import type { ComponentType } from "react";

export type IconType = ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;

/**
 * Lasso med ett frågetecken i öglan: "ring in och fråga". Ritad i lucides stil
 * (24×24, runda linjeändar) så att frågetecknet syns lika tydligt som öglan.
 */
export function LassoAsk({ size = 20, strokeWidth = 1.8 }: { size?: number; strokeWidth?: number }) {
  // Frågetecknet är lucides CircleHelp-glyf, förminskad och flyttad in i öglan.
  const k = 0.62;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="lasso-ask"
    >
      <path d="M3.3 14A6.8 6.8 0 0 1 2 10c0-4.4 4.5-8 10-8s10 3.6 10 8-4.5 8-10 8a12 12 0 0 1-5-1" />
      <path d="M7 22a5 5 0 0 1-2-4" />
      <circle cx="5" cy="16" r="2" />
      <g transform={`translate(12.4 9.6) scale(${k}) translate(-12 -11.5)`} strokeWidth={(strokeWidth * 1.15) / k}>
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
        <path d="M12 17h.01" />
      </g>
    </svg>
  );
}
