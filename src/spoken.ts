/*
 * Tecken och förkortningar som svenska ord, för uppläsning. En svensk röst kan
 * annars säga "equals" för = eller hoppa över ² och →. Texten på skärmen ändras
 * inte. Vid tvekan lämnas tecknet: en vanlig mening får aldrig förvanskas.
 * Ingen DOM här.
 */

const SUP: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "minus ", "⁺": "plus ", "ⁿ": "n", "ˣ": "x" };
const SUB = "₀₁₂₃₄₅₆₇₈₉";

/** Förkortningar. Punkten i dem avslutar inte en mening. */
const SHORT: [RegExp, string][] = [
  [/\bt\.\s?ex\./gi, "till exempel"],
  [/\bbl\.\s?a\./gi, "bland annat"],
  [/\bd\.\s?v\.\s?s\.|\bdvs\b\.?/gi, "det vill säga"],
  [/\bo\.\s?s\.\s?v\.|\bosv\b\.?/gi, "och så vidare"],
  [/\bm\.\s?m\./gi, "med mera"],
  [/\bs\.\s?k\./gi, "så kallad"],
  [/\bp\.\s?g\.\s?a\.|\bpga\b\.?/gi, "på grund av"],
  [/\bf\.\s?Kr\.?/gi, "före Kristus"],
  [/\be\.\s?Kr\.?/gi, "efter Kristus"],
  [/\bca\b\.?/g, "cirka"],
  [/\bresp\./gi, "respektive"],
];

const LENGTH: Record<string, string> = { km: "kilometer", hm: "hektometer", dm: "decimeter", cm: "centimeter", mm: "millimeter", m: "meter" };
const UNIT: Record<string, string> = {
  ...LENGTH,
  kg: "kilogram", hg: "hektogram", g: "gram", mg: "milligram",
  l: "liter", dl: "deciliter", cl: "centiliter", ml: "milliliter",
  s: "sekund", min: "minut", h: "timme", kWh: "kilowattimme", J: "joule", N: "newton", mol: "mol",
  kr: "krona", st: "styck",
};
const PLURAL: Record<string, string> = { s: "sekunder", min: "minuter", h: "timmar", kWh: "kilowattimmar", kr: "kronor" };
const PART: Record<string, string> = { "3": "tredjedel", "4": "fjärdedel", "5": "femtedel", "6": "sjättedel", "7": "sjundedel", "8": "åttondel", "9": "niondel", "10": "tiondel" };
const COUNT = ["", "en", "två", "tre", "fyra", "fem", "sex", "sju", "åtta", "nio"];
const VULGAR: Record<string, [number, string]> = {
  "½": [1, "2"], "⅓": [1, "3"], "⅔": [2, "3"], "¼": [1, "4"], "¾": [3, "4"], "⅕": [1, "5"], "⅖": [2, "5"], "⅗": [3, "5"], "⅘": [4, "5"],
  "⅙": [1, "6"], "⅚": [5, "6"], "⅐": [1, "7"], "⅛": [1, "8"], "⅜": [3, "8"], "⅝": [5, "8"], "⅞": [7, "8"], "⅑": [1, "9"], "⅒": [1, "10"],
};
const fraction = (n: number, d: string): string =>
  d === "2" ? (n === 1 ? "en halv" : `${COUNT[n]} halva`) : `${COUNT[n]} ${PART[d]}${n === 1 ? "" : "ar"}`;

/** Tecken som alltid betyder samma sak. */
const ALWAYS: [RegExp, string][] = [
  [/<(?:-|=)+>|[↔⇔]/g, "går åt båda håll till"],
  [/⇌/g, "står i jämvikt med"],
  [/(?<=(?<!\p{L})\p{L}\s*)→(?=\s*[-−]?[\d∞])/gu, "går mot"],
  [/⇒/g, "medför"],
  [/-+>|=+>|→/g, "ger"],
  [/←/g, "kommer från"],
  [/↑/g, "upp"],
  [/↓/g, "ned"],
  [/≠/g, "är inte lika med"],
  [/≈/g, "är ungefär lika med"],
  [/≤|<=/g, "är mindre än eller lika med"],
  [/≥|>=/g, "är större än eller lika med"],
  [/±/g, "plus minus"],
  [/×/g, "gånger"],
  [/÷/g, "delat med"],
  [/∞/g, "oändligheten"],
  [/°\s?C\b/g, "grader Celsius"],
  [/°\s?F\b/g, "grader Fahrenheit"],
  [/°/g, "grader"],
  [/%/g, "procent"],
  [/‰/g, "promille"],
  [/&/g, "och"],
  [/§§?/g, "paragraf"],
  [/€/g, "euro"],
  [/£/g, "pund"],
  [/\$/g, "dollar"],
  [/∠/g, "vinkeln"],
  [/⊥/g, "är vinkelrät mot"],
  [/∥/g, "är parallell med"],
  [/△/g, "triangeln"],
  [/∈/g, "tillhör"],
  [/∴/g, "alltså"],
  [/[∑Σ]/g, "summan av"],
  [/∫/g, "integralen av"],
  [/[ΔΔ]/g, "delta"],
  [/π/g, "pi"],
  [/α/g, "alfa"],
  [/β/g, "beta"],
  [/γ/g, "gamma"],
  [/δ/g, "delta"],
  [/ε/g, "epsilon"],
  [/θ/g, "teta"],
  [/λ/g, "lambda"],
  [/[μµ]/g, "my"],
  [/ρ/g, "rå"],
  [/σ/g, "sigma"],
  [/[φϕ]/g, "fi"],
  [/ω/g, "omega"],
  [/[ΩΩ]/g, "ohm"],
  [/♂/g, "hane"],
  [/♀/g, "hona"],
  [/♯/g, "korsförtecken"],
  [/♭/g, "b-förtecken"],
  [/[✓✔]/g, "rätt"],
  [/[✗✘]/g, "fel"],
  [/[•▪●]/g, ""],
];

/** Finns det ett tecken som visar att det är en uträkning? Då läses även - / * och bokstäver som matematik. */
const MATH = /[=·×÷√∛≤≥≠≈²³^½±−]|\d\s*\+|\+\s*\d|(?<=[\d\s])[<>](?=[\s\d])/;
const LETTER = String.raw`(?<![\p{L}])\p{L}(?![\p{L}])`;
const re = (s: string) => new RegExp(s, "gu");

export function spokenText(input: string): string {
  let t = input.normalize("NFC");
  for (const [r, w] of SHORT) {
    const whole = t;
    t = t.replace(r, (m: string, ...rest: unknown[]) => {
      // Stod förkortningen sist i meningen behövs punkten.
      const at = rest.at(-2) as number;
      const next = whole.slice(at + m.length);
      return m.endsWith(".") && /^\s*$|^\s+\p{Lu}/u.test(next) && !/ex|resp|ca/i.test(m) ? `${w}.` : w;
    });
  }
  const math = MATH.test(t);

  // Enheter: 5 cm², 90 km/h, 9,8 m/s², 3 kr/kg, 5 µm.
  t = t.replace(/(?<=\d)\s*[µμ](m|g|l)(?!\p{L})/gu, (_, u: string) => ` mikro${UNIT[u]}`);
  const units = Object.keys(UNIT).sort((a, b) => b.length - a.length).join("|");
  t = t.replace(re(String.raw`(?<=\d)\s*(${units})\/(${units})([²³])?(?!\p{L})`), (_, a: string, b: string, p?: string) => {
    if (b === "h") return ` ${PLURAL[a] ?? UNIT[a]} i timmen`;
    const under = p && LENGTH[b] ? `${p === "²" ? "kvadrat" : "kubik"}${UNIT[b]}` : `${UNIT[b]}${p ? (p === "²" ? " i kvadrat" : " i kubik") : ""}`;
    return ` ${PLURAL[a] ?? UNIT[a]} per ${under}`;
  });
  t = t.replace(/(?<![\p{L}])(km|hm|dm|cm|mm|(?<=\d\s?)m)(?:([²³])|\^([23]))/gu, (_, u: string, p?: string, q?: string) => `${p === "²" || q === "2" ? " kvadrat" : " kubik"}${UNIT[u]}`);

  // Bråk. 24/12 och 3/4 efter "den" är datum.
  t = t.replace(/(\d)?\s?([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅐⅛⅜⅝⅞⅑⅒])/gu, (m, whole: string | undefined, v: string) => {
    const f = fraction(...VULGAR[v]);
    return whole ? `${whole} och ${f}` : `${m.startsWith(" ") ? " " : ""}${f}`;
  });
  t = t.replace(/(?<![\d/,.])(?<!\b(?:den|dag|till|från) )([1-9])\/(10|[2-9])(?![\d/]|[,.]\d)/giu, (_, n: string, d: string) => fraction(Number(n), d));

  // Laddningar (Ca²⁺), exponenter och index (H₂O).
  t = t.replace(/([⁰¹²³⁴-⁹]*)([⁺⁻])(?![⁰¹²³⁴-⁹ⁿˣ])/gu, (_, n: string, c: string) => ` ${[...n].map((x) => SUP[x]).join("")} ${c === "⁺" ? "plus" : "minus"} `);
  t = t.replace(/([\p{L}\d)])([⁰¹²³⁴-⁹⁻⁺ⁿˣ]+)/gu, (_, b: string, p: string) => (p === "²" ? `${b} i kvadrat ` : `${b} upphöjt till ${[...p].map((x) => SUP[x]).join("")} `));
  t = t.replace(/\^\(([^()]*)\)|\^([-−]?\d+|\p{L})/gu, (_, a?: string, b?: string) => (b === "2" ? " i kvadrat " : ` upphöjt till ${(a ?? b ?? "").replace(/^[-−]/, "minus ")} `));
  t = t.replace(re(`[${SUB}]+`), (m) => ` ${[...m].map((c) => SUB.indexOf(c)).join("")} `);

  // Rötter och parenteser i uträkningar.
  t = t.replace(/√\s*/g, " roten ur ").replace(/∛\s*/g, " kubikroten ur ");
  if (math) {
    // Bara parenteser runt ett uttryck, inte runt vanliga ord.
    let last;
    do {
      last = t;
      t = t.replace(/\(([^()]*)\)/gu, (m, inner: string) => {
        const words = inner.replace(/ i kvadrat| upphöjt till| roten ur| parentes| slut/g, "").match(/\p{L}{2,}/gu);
        return !words && /[\d\p{L}]\s*[-−–+·*×/÷=<>]\s*\S/u.test(inner) ? ` parentes ${inner} slut parentes ` : m;
      });
    } while (t !== last);
  }

  if (math) {
    const end = String.raw`(?<=[\d)²³]|${LETTER}|kvadrat|parentes|halv|del|delar)`;
    const start = String.raw`(?=\d|[(]|${LETTER}|roten|kubikroten|parentes|en |två |tre |fyra |fem )`;
    t = t.replace(re(String.raw`${end}\s*[-−–]\s*${start}`), " minus ");
    t = t.replace(re(String.raw`${end}\s*[·*]\s*${start}`), " gånger ");
    t = t.replace(re(String.raw`${end}\s*\/\s*${start}`), " delat med ");
    t = t.replace(/(?<=\d)(?=\p{L}(?!\p{L}))/gu, " "); // 3x
  }
  t = t.replace(/(?<=^|[\s(=])[-−–](?=\d)/gu, "minus ");
  t = t.replace(/(?<=\d)–(?=\d)/g, " till "); // 1939–1945
  for (const [r, w] of ALWAYS) t = t.replace(r, ` ${w} `);
  t = t.replace(/(?<!\+)\+(?!\+)(?=\s*[\d\p{L}(])/gu, " plus ");
  t = t.replace(/=+/g, " är lika med ");
  t = t.replace(/(?<=[\d\p{L})]\s*)<(?=\s*[\d\p{L}(])/gu, " är mindre än ").replace(/(?<=[\d\p{L})]\s*)>(?=\s*[\d\p{L}(])/gu, " är större än ");
  return t.replace(/\s+/g, " ").replace(/ ([.,;:!?)])/g, "$1").replace(/\( /g, "(").trim();
}

/** Sluter texten med en förkortning, så att punkten inte avslutar meningen? */
export const endsWithShort = (text: string): boolean =>
  /(?:^|\s|\()(?:t\.\s?ex|bl\.\s?a|d\.\s?v\.\s?s|s\.\s?k|p\.\s?g\.\s?a|ca|resp|s|nr|kap|f\.\s?Kr|e\.\s?Kr)\.$/i.test(text);
