# Themat as a Claude artifact

[På svenska](README.md). The Swedish text applies if the two differ.

The same app as the web version, but running inside Claude (claude.ai or the Claude app
on iPad/phone). The code in `../src` is reused; `vite.config.ts` swaps the
modules that differ:

| The web app | The artifact | File |
|---|---|---|
| Claude API with own key | Claude on the adult tutor's own account (`sample`, age 18), no key | `src/client.ts` |
| IndexedDB, folders, Save as file, Google sign-in | **Only Google Drive**, via the adult tutor's Drive connector in Claude (`mcp`). Each notebook is a file `<name>.themat.json`; the list in the app is those files | `src/kv.ts`, `src/drive.ts` |
| `confirm()` / `prompt()` | Own dialogs on the page | `src/platform.ts` |
| Folder sync, the save dialog, open file, print, camera, rotate | Do not exist | `src/folder.ts` |

## Build and publish

```bash
npm run build:artefakt      # → claude-artefact/dist
npm run dev:artefakt        # locally at http://localhost:5198 (without Claude: nothing is saved, no tutor)
```

The contents of `dist/` are published as an artifact with all files (index.html and
assets/). The artifact declares:

```json
{ "sample": { "images": true }, "tts": {}, "dictation": {}, "speech": {},
  "mcp": { "servers": [{ "server": "Google Drive",
    "tools": ["search_files", "list_recent_files", "read_file_content", "create_file", "download_file_content", "trash_file"] }] } }
```

## Google Drive is the only storage

Add Google Drive under Settings → Connectors on claude.ai. The first
time Themat uses Drive, Claude asks for permission.

- The notebook is saved automatically (at most every third second) by overwriting
  the file. "Sparat i Drive" (saved) / "Sparar…" (saving) / "Inte sparat" (not saved) shows in the toolbar.
- Delete puts the file in Drive's trash, where it stays for 30 days.
- Folder: notebooks are saved in the folder "Themat" under My Drive, created when needed. Notebooks located elsewhere still show and move in the next time they are saved.
- Older versions: the connector cannot rewrite a file's content, so each save creates a new file and puts the previous one in the trash (30 days). The app saves when things have been still for 8 s, at the latest after 45 s and at once when the app is hidden.
- A notebook over ~900 kB (many large images) can only be saved if the connector
  accepts files as attachments; otherwise an error is shown.

The connector's exact arguments are read from the connector when it is used. If something does not
work: ⚙ → **Visa Drive-kopplingens verktyg** (show the Drive connector's tools) shows what the connector
accepts. Send that text so the app can be adapted.

The tutor's model is controlled by the setting: Snabb (fast) uses the fastest
model, Mellan (medium) the standard model and Noggrann (thorough) the most powerful. Questions
count against the adult tutor's Claude usage.

## Tests

`e2e/artefakt.spec.ts` runs the app with a pretend `window.claude` (`npm run test:e2e`
runs both the web app and the artifact).
