import { describe, expect, it } from "vitest";
import { sentences } from "./explain/narration";
import { spokenText } from "./spoken";

describe("tecken läses som svenska ord (K-EXPL-11)", () => {
  it.each([
    // Matematik
    ["3x + 5 = 20", "3 x plus 5 är lika med 20"],
    ["7 − 2 = 5", "7 minus 2 är lika med 5"],
    ["5-3=2", "5 minus 3 är lika med 2"],
    ["x = -4", "x är lika med minus 4"],
    ["Svaret är −4.", "Svaret är minus 4."],
    ["3 · 4 = 12", "3 gånger 4 är lika med 12"],
    ["3*4 = 12", "3 gånger 4 är lika med 12"],
    ["12 ÷ 4", "12 delat med 4"],
    ["½ av 3/4", "en halv av tre fjärdedelar"],
    ["1½ timme", "1 och en halv timme"],
    ["7/12 = a/b", "7 delat med 12 är lika med a delat med b"],
    ["x² + y³", "x i kvadrat plus y upphöjt till 3"],
    ["2^5 och x^2", "2 upphöjt till 5 och x i kvadrat"],
    ["10⁻³", "10 upphöjt till minus 3"],
    ["√16 = 4", "roten ur 16 är lika med 4"],
    ["√(3 − x²)", "roten ur parentes 3 minus x i kvadrat slut parentes"],
    ["x < 5 och y ≥ 2", "x är mindre än 5 och y är större än eller lika med 2"],
    ["π ≈ 3,14", "pi är ungefär lika med 3,14"],
    ["x → ∞", "x går mot oändligheten"],
    // Fysik och kemi
    ["9,8 m/s²", "9,8 meter per sekund i kvadrat"],
    ["90 km/h", "90 kilometer i timmen"],
    ["2,7 g/cm³", "2,7 gram per kubikcentimeter"],
    ["5 cm² och 2 m³", "5 kvadratcentimeter och 2 kubikmeter"],
    ["20 °C", "20 grader Celsius"],
    ["2H₂ + O₂ → 2H₂O", "2H 2 plus O 2 ger 2H 2 O"],
    ["CO₂", "CO 2"],
    ["Ca²⁺ och Cl⁻", "Ca 2 plus och Cl minus"],
    // Historia, språk och annat
    ["1939–1945", "1939 till 1945"],
    ["år 44 f.Kr. dog Caesar", "år 44 före Kristus dog Caesar"],
    ["regn → översvämning", "regn ger översvämning"],
    ["Karl & Lisa", "Karl och Lisa"],
    ["45 % av 200 €", "45 procent av 200 euro"],
    ["∠A = 90°", "vinkeln A är lika med 90 grader"],
    ["djur, t.ex. hund", "djur, till exempel hund"],
    ["hund, katt osv. Sedan kom", "hund, katt och så vidare. Sedan kom"],
  ])("%s", (written, spoken) => expect(spokenText(written)).toBe(spoken));

  it.each([
    "Jag fick ett e-postmeddelande.",
    "Läs s. 12-14 till fredag.",
    "Katt och/eller hund.",
    "Provet är den 3/4 och julafton 24/12.",
    "Det kostar 3,5 kronor (eller 3.5).",
    "Han kom – till slut – hem.",
    "Klass 7-9 (och 6A) är med.",
    "Tre x plus fem är lika med tjugo.",
    "Programmet är skrivet i C++ nu.",
    "Klockan 12:30 börjar vi!",
  ])("vanlig text ändras inte: %s", (text) => expect(spokenText(text)).toBe(text));

  it("omskriven text ändras inte en gång till", () => {
    for (const t of ["3x + 5 = 20", "√(3 − x²)", "9,8 m/s²"]) expect(spokenText(spokenText(t))).toBe(spokenText(t));
  });

  it("meningar: decimaltal och förkortningar delar inte", () => {
    expect(sentences("Vi har 3.5 kg. Dela, t.ex. med två!\nKlart")).toEqual(["Vi har 3.5 kg.", "Dela, t.ex. med två!", "Klart"]);
    expect(sentences("  ")).toEqual([]);
  });
});
