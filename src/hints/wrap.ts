/**
 * Radbryter text så att varje rad blir högst `maxW` bred enligt `measure`.
 * Respekterar radbrytningar som AI:n själv skrivit. Ett ord som är bredare än
 * maxW hamnar ensamt på sin rad i stället för att delas.
 */
export function wrapText(text: string, maxW: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let line = words[0];
    for (const word of words.slice(1)) {
      const candidate = `${line} ${word}`;
      if (measure(candidate) <= maxW) {
        line = candidate;
      } else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}
