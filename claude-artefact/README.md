# Themat som Claude-artefakt

[In English](README.en.md).

Samma app som webbversionen, men körs inuti Claude (claude.ai eller Claude-appen
på iPad/telefon). Koden i `../src` återanvänds; `vite.config.ts` byter ut de
moduler som skiljer:

| Webbappen | Artefakten | Fil |
|---|---|---|
| Claude API med egen nyckel | Claude på den vuxna handledarens eget konto (`sample`, 18 år), ingen nyckel | `src/client.ts` |
| IndexedDB, mappar, Spara som fil, Google-inloggning | **Bara Google Drive**, via den vuxna handledarens Drive-koppling i Claude (`mcp`). Varje block är en fil `<namn>.themat.json`; listan i appen är de filerna | `src/kv.ts`, `src/drive.ts` |
| `confirm()` / `prompt()` | Egna rutor på sidan | `src/platform.ts` |
| Mappsynk, Spara-dialogen, Öppna fil, utskrift, kamera, rotera | Finns inte | `src/folder.ts` |

## Bygga och publicera

```bash
npm run build:artefakt      # → claude-artefact/dist
npm run dev:artefakt        # lokalt på http://localhost:5198 (utan Claude: inget sparas, ingen handledare)
```

Innehållet i `dist/` publiceras som artefakt med alla filer (index.html och
assets/). Artefakten deklarerar:

```json
{ "sample": { "images": true }, "tts": {}, "dictation": {}, "speech": {},
  "mcp": { "servers": [{ "server": "Google Drive",
    "tools": ["search_files", "list_recent_files", "read_file_content", "create_file", "download_file_content", "trash_file"] }] } }
```

## Google Drive är den enda lagringen

Lägg till Google Drive under Inställningar → Kopplingar på claude.ai. Första
gången Themat använder Drive frågar Claude om lov.

- Blocket sparas automatiskt (högst var tredje sekund) genom att filen skrivs
  över. "Sparat i Drive" / "Sparar…" / "Inte sparat" syns i verktygsraden.
- Radera lägger filen i Drives papperskorg, där den finns i 30 dagar.
- Mapp: blocken sparas i mappen "Themat" under Min enhet, som skapas vid behov. Block som ligger någon annanstans syns ändå och flyttar in nästa gång de sparas.
- Äldre versioner: kopplingen kan inte skriva om en fils innehåll, så varje sparning skapar en ny fil och lägger den förra i papperskorgen (30 dagar). Appen sparar när det varit stilla 8 s, senast efter 45 s och direkt när appen göms.
- Ett block över ~900 kB (många stora bilder) kan bara sparas om kopplingen
  tar emot filer som bilaga; annars visas ett fel.

Kopplingens exakta argument läses från kopplingen när den används. Om något
inte fungerar: ⚙ → **Visa Drive-kopplingens verktyg** visar vad kopplingen
tar emot. Skicka den texten så kan appen anpassas.

Handledarens modell styrs av inställningen: Snabb använder den snabbaste
modellen, Mellan standardmodellen och Noggrann den kraftfullaste. Frågorna
räknas mot den vuxna handledarens Claude-användning.

## Tester

`e2e/artefakt.spec.ts` kör appen med en låtsad `window.claude` (`npm run test:e2e`
kör både webbappen och artefakten).
