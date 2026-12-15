import { Lasso } from "lucide-react";
import type { ComponentType } from "react";

export type IconType = ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;

/** Lasso med ett frågetecken i öglan: "ring in och fråga". */
export function LassoAsk({ size = 20, strokeWidth = 1.8 }: { size?: number; strokeWidth?: number }) {
  return (
    <span className="icon-stack" style={{ width: size, height: size }} aria-hidden>
      <Lasso size={size} strokeWidth={strokeWidth} />
      <span className="icon-q" style={{ fontSize: size * 0.5 }}>
        ?
      </span>
    </span>
  );
}
