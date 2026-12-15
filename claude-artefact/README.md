# Themat som Claude-artefakt

Samma app som webbversionen, men körs inuti Claude (claude.ai eller Claude-appen
på iPad/telefon). Koden i `../src` återanvänds; `vite.config.ts` byter ut de
moduler som skiljer:

| Webbappen | Artefakten | Fil |
|---|---|---|
| Claude API med egen nyckel | Claude på elevens eget konto (`sample`), ingen nyckel | `src/client.ts` |
| IndexedDB i webbläsaren | Privat lagring i Claude-kontot (`db` + `user`), samma block på alla enheter | `src/kv.ts` |
| Google Drive med eget klient-ID | Elevens Google Drive-koppling i Claude (`mcp`) | `src/drive.ts` |
| Spara som fil (filväljare) | Claudes nedladdningsruta (`downloads`) | `src/localFile.ts` |
| `confirm()` / `prompt()` | Egna rutor på sidan | `src/platform.ts` |
| Mappsynk, utskrift, kamera, rotera | Finns inte (fungerar inte i Claudes ram) | `src/folder.ts` |

## Bygga och publicera

```bash
npm run build:artefakt      # → claude-artefact/dist
npm run dev:artefakt        # lokalt på http://localhost:5198 (utan Claude: inget sparas, ingen handledare)
```

Innehållet i `dist/` publiceras som artefakt med alla filer (index.html och
assets/). Artefakten deklarerar:

```json
{ "sample": { "images": true }, "db": {}, "user": {}, "downloads": true,
  "mcp": { "servers": [{ "server": "Google Drive",
    "tools": ["create_file", "search_files", "list_recent_files", "read_file_content", "download_file_content"] }] } }
```

## Google Drive

Lägg till Google Drive under Inställningar → Kopplingar på claude.ai och logga
in med skolkontot. Första gången Themat använder Drive frågar Claude om lov.

Kopplingens exakta argument läses från kopplingen när den används. Om något
inte fungerar: ⚙ → **Visa Drive-kopplingens verktyg** visar vad kopplingen
tar emot. Skicka den texten så kan appen anpassas.

Handledarens modell styrs av inställningen: Snabb använder den snabbaste
modellen, Mellan standardmodellen och Noggrann den kraftfullaste. Frågorna
räknas mot elevens Claude-användning.

## Tester

`e2e/artefakt.spec.ts` kör appen med en låtsad `window.claude` (`npm run test:e2e`
kör både webbappen och artefakten).
