// Filnamn för sparade block: ämne_ÅÅMMDD_namn, t.ex. matte_261214_uppgift.

export const SUBJECTS = ["matte", "fysik", "kemi", "biologi", "teknik", "svenska", "engelska", "moderna språk", "historia", "geografi", "samhällskunskap", "religion", "annat"];

/** ÅÅMMDD i lokal tid. */
export function yymmdd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getFullYear() % 100)}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

/** Gör en del av filnamnet säker: små bokstäver, åäö behålls, mellanslag blir bindestreck. */
export function slug(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\\/:*?"<>|_]+/g, " ")
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function fileName(subject: string, date: string, name: string): string {
  return [slug(subject) || "annat", date, slug(name) || "uppgift"].join("_");
}
