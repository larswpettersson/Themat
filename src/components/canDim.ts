import { hasAi } from "../settings";
import { useStore } from "../store";

/** Dämpa tips behövs när AI är på, och annars bara i ett block som redan har tips. */
export const canDim = (s: ReturnType<typeof useStore.getState>): boolean =>
  hasAi(s.settings) || !!s.notebook?.pages.some((p) => p.elements.some((e) => e.type === "hint"));
