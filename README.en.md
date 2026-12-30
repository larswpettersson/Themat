# Themat

[På svenska](README.md). The Swedish text applies if the two differ. Button and menu names are given in Swedish, as they appear in the app, with the English meaning in brackets.

A handwritten notebook where the AI asks questions in the margin instead of giving the answers.

The student writes by hand on squared A4 pages (7 mm, faint blue). When she presses **Fråga** (Ask, the raised hand), Claude looks at the page and draws a short hint or counter-question in turquoise handwriting in a speech bubble next to her working, sometimes with an animated ring or arrow. The speaker button in the bubble reads the hint aloud. The tutor never gives the answer.

## Getting started

```bash
npm install
npm run dev        # open http://localhost:5173
```

Open ⚙ **Inställningar** (Settings) and paste an API key from the [Anthropic Console](https://console.anthropic.com). Set a **monthly spending limit** there. The key is saved only in the browser and sent directly to Anthropic, so the app needs no server. This is reasonable for an app used only within the family, but do not publish it openly with the key entered.

### Publishing (GitHub Pages)

The app is published automatically at **https://larswpettersson.github.io/Themat/** on every push to `main` (see `.github/workflows/deploy.yml`). Pages has to be switched on in the repository once: **Settings → Pages → Source: GitHub Actions**.

There is no danger in the app being open. The key is not in the code but is entered under ⚙ on each computer and saved only there. Preferably use a separate key with a low monthly limit for a school Chromebook.

Things to check on a school Chromebook:
- The school's web filter may block `github.io` or `api.anthropic.com`.
- Notes are saved in the browser profile and disappear if the profile is cleared. Save notebooks with **Spara som fil** (Save as file, preferably in Google Drive) so they can be opened again.

## How it is used

The toolbar is one row (see [DESIGN-PRINCIPLES.md](DESIGN-PRINCIPLES.md)). First comes what never moves: the notebook, the three pens, the palette, eraser, lasso, undo and redo. After the divider comes the rest, as far as it fits. What does not fit is at the top of **Mer (⋯)** (More), and choosing something there makes it swap places with the button used longest ago. A mouse or pen resting over a button shows a tooltip, and **Hjälp (?)** (Help) shows short explanograms of how to do things (straight shapes, the lasso, the pie menu, zoom and explanograms) and explains all buttons.

| Tool | What it does |
|---|---|
| Snabbmeny (◎, pie menu) | Hold a finger on the button: the pie menu with 8 choices appears where the pen is or last was, until you let go. |
| Penna (three pens) | Writes with the pen's colour and width. A tap chooses the pen, another opens colour and width. Pressure sensitive with a pen. Once a pen has been used, fingers no longer draw, as protection against the palm. |
| Straight shapes | Draw a line, a box or a ring and **hold the pen still for half a second** before lifting. It becomes a straight line, rectangle (or square) or ellipse (or circle), and you see it before lifting. Nearly horizontal or vertical becomes exactly so. If you keep drawing instead of lifting, the stroke stays as you drew it. Shapes under a centimetre and things that do not look like a shape are never corrected. **Ångra** (Undo) brings back the hand-drawn one. **Change afterwards:** tap the shape with the lasso. A line has a handle at each end and snaps to horizontal, vertical and 45°. A rectangle is changed at the corners. A circle changes its radius at the corners, and if you drag a side it becomes an ellipse. The white handle rotates rectangles and ellipses. Only a single selected shape has handles, never ordinary writing. |
| Färg och tjocklek (colour and width, the palette) | Changes the chosen pen, or the last chosen one, without changing tool. Six ready colours, four places for your own (with RGB and HSV under **Värden**, Values), thin, medium and thick, and **Återställ** (Reset). A light colour of your own gives a warning. Turquoise is the tutor's and cannot be chosen. The choice is saved on the device. On the narrowest phones the button does not fit: tap the chosen pen. |
| Zoom (100 %) | Shows the zoom. Zoom with the lasso (Zooma → fit to the area, 150, 200 or 300 %), by double tap and drag with one finger (down to zoom in, up to zoom out), or Ctrl + wheel, up to 400 %. A finger then also scrolls sideways. Tap the percentage to go back to 100 %. There is no two-finger pinch zoom. |
| Sudd (eraser) | Removes whole pen strokes, and the tutor's notes when you erase over the text. Never affects tasks. Undo brings them back. |
| Markera (select, under Mer) | Move and resize task images. Tap a hint to dim it. |
| Lasso | Selects and adjusts what is on the page, creates nothing new. **Circle some writing**, or **tap a stroke, an explanation box or an image** with mouse, pen or finger. A tap on a stroke takes only that stroke, so the text next to it does not come along, and tapping close is enough. Tap a selected stroke to remove it from the selection. Circling takes only the writing, even if it lies on top of a box. The shape you drew stays (a nearly straight frame or ellipse is tidied), and the selected strokes get a faint blue edge. A row appears below: **?** (ask the tutor), **Skriv en fråga eller beskrivning** (write a question or description; then **Fråga**, Ask, or **Lägg till beskrivning**, Add description, which is read aloud in ▶), **Säg en fråga** (say a question, not in the version without Google), **Zooma** (zoom), **Välj alla** (select all, or Ctrl+A), **Klipp ut och kopiera** (cut and copy, with Cut, Copy and Duplicate) and **Radera** (delete, or Delete). Circle or tap more to add it; tap beside to release everything. Drag the selection to move it, also to another page: the receiving page gets a frame, it scrolls at the top and bottom edges of the screen, and below the last page a new one is created. What is dropped always ends up completely inside the edge of a page. Esc cancels the drag. After a question or description the pen is back, but after delete and cut the lasso stays. Esc leaves the lasso. |
| Berätta (narrate) | In the playback row. The explanogram is gone through **one part at a time**, the same parts as the steps in Ordningen (the order). The part is drawn, turns yellow and waits, and the text in the box belongs to it. Write, or dictate: in the web app and in browsers with the box's microphone, in the Claude app on iPad and iPhone with the **microphone on the keyboard**. **Förslag** (suggestion) lets the AI write a text that you can change. **Nästa** (next) and **Förra** (previous) change part, and **Klar och lyssna** (done and listen) saves and plays everything with voice and captions. If something is selected it applies only to those parts, and if a step is chosen in Ordningen you start there. If you draw meanwhile it becomes a new part; on an empty page you draw and narrate at the same time. Only the text is saved, never the sound. The speaker button turns the voice off. Maths signs and other symbols (=, ², √, →, °C, H₂O, etc.) are read as Swedish words; the text on the screen is not changed. |
| Cut, copy, paste | The **Klipp ut och kopiera** button at the lasso opens **Klipp ut** (cut, Ctrl+X), **Kopiera** (copy, Ctrl+C) and **Duplicera** (duplicate, Ctrl+D). Paste by tapping an empty spot with the lasso, on any page, and then **Klistra in**. It is also under **Mer (⋯)** and on Ctrl+V, and then it lands where the original was if that spot is visible, otherwise in the middle of what is visible. What you paste is selected straight away. The clipboard survives switching notebooks, but not reloading the page. The tutor's hints are not copied. Step descriptions in the explanogram do not follow (they do when you drag to another page). |
| Duplicera (duplicate) | Copies the selected writing and images. The copy lies next to it and is selected, so you can drag it where it should go. The tutor's hints are not copied. One press of Undo removes the whole copy. In ▶ it is played last, or where you paused. |
| Lägg till beskrivning (add description) | Under **Skriv en fråga eller beskrivning** in the row by the selection: your text is saved word for word and read aloud when the selection is drawn in ▶. If you leave the field empty the AI writes a suggestion (no solutions in the web app). If you write your own while the AI is thinking, yours applies. It can be changed in Ordningen. If the step has been removed from playback, the description is read when the step is shown again. |
| Ångra / Gör om (undo / redo) | Ctrl+Z and Ctrl+Shift+Z (or Ctrl+Y). |
| Linjal (ruler) | Puts out a ruler (cm and mm) that reaches the edges of the page. Move it with one finger, rotate with two (or with the dial / mouse wheel); it snaps at 0°, 45° and 90°. Start a stroke near the edge and it becomes straight along it. The strokes are ordinary strokes (Undo and the eraser work). |
| Pie menu | **Hold a finger on the Snabbmeny button** (after the divider or under Mer): the menu appears at once where the pen tip is, hovers or last was, and disappears when the finger lets go. Choose with the pen while the finger holds. A short tap (or mouse click) leaves the menu open. A long press with the pen (Chromebook), a finger held still (iPad) or a right click also opens a menu that stays. It is a circular menu with 8 fixed places like compass directions: the three pens with your colours (the first up, the third diagonally up right and the second diagonally up left), **Undo** to the left, **Redo** to the right, **Eraser** down, **Lasso** diagonally down left and **Zoom 100 %** diagonally down right. The pens choose the same pen as in the toolbar. Drag towards a choice and lift the pen, or tap the choice. It works just as well on the grey area around the paper. What you chose is shown briefly at the edge of the screen, so the place is free for the next swipe. |
| Bläddra (scroll, under Mer) | Scroll with the finger. Mouse wheel and trackpad always work. Once a pen (stylus) has been used, the finger scrolls in pen mode too, while the pen writes. |
| Infoga uppgift (insert task) / Ctrl+V / drag in | Inserts an image of the task. You crop it first. The new image is selected: drag the corners to resize, or choose the pen and write straight on it (then it is locked). Later: choose the lasso and tap the image, with pen or finger. If the writing on the image should be scaled with it, circle the writing first and then tap the image. |
| Infoga uppgift → Ta foto (take photo) | Opens the camera in the app. *Byt kamera* switches between front and back camera. Allow the camera in the browser the first time. |
| ✋ Fråga (ask) | Sends the most visible page (marked with a turquoise frame) to Claude. Every stroke has a timestamp, and what has been written since the last question is marked as new, so the tutor looks mainly there. The hint is drawn into a speech bubble. If it is correct the tutor says so first and puts an **R** next to it, as a teacher marking "right". The speaker button reads the hint aloud. Automatic reading aloud is switched on in ⚙ Settings. Drag the bubble with a finger (or with the mouse in Markera) to move it; a line then shows what it describes. If you move what it is about, the line follows. The cross in the corner removes the bubble. |
| ▶ Spela upp (play) | Plays the page as an explanogram: step by step, with your own handwriting in motion. Only what is still there is played; what was erased and the tutor's hints are not included. The first time, the order is the one you wrote in. **Föreslå ordning** (suggest order) lets the tutor arrange the steps logically (task, figure, working, answer) with short headings. The page plays where it is, with a row at the bottom: play/pause, timeline, voice, speed (1×, 1.25×, 1.5× and 0.75×) and **Klar** (done, or Esc). **Pause to add something:** what has not been played turns paler, and what you write is played exactly where you paused. The row shows where you are. Putting the pen on the page pauses at once. Berätta, Ordningen and Föreslå ordning are available when paused. **Redigera explanogram** (edit explanogram) in the Mer menu opens paused at the end, with the steps beside. **Ordningen** shows the steps beside the page: choose a step to move it (arrows, or drag the handle), change the heading or remove it. Tick several, or **Välj alla**. A removed step is only hidden in playback and can be shown again. There you can also write to the tutor how the order should change, or remove the whole suggestion. The order is saved with the page. |
| Infoga text (insert text) | Only in the artifact, when the explanogram is paused. A tool like the pen and the lasso: the button is marked while it is chosen, and a row over the page says *Tryck där texten ska stå* (tap where the text should go). Tap the place with pen, mouse or finger (with a mouse a dashed frame shows where the text will land), and describe what it should say (even a solution). The text is written in the page's handwriting and never counts as the student's work. It is played where you paused, even if you move on while the answer is delayed. If you stay, it is selected at once, so you can drag or delete it, and when the selection is released the tool you had is back. Cancel with ✕, Esc, the button again or another tool. |
| Dämpa tips (dim hints) | Shows all hints at 30 % opacity. Older hints are dimmed automatically when new ones arrive. |
| Nytt block (new notebook, under Mer) | Choose a subject, write a heading and press **Börja** (start). The subject you used last is already chosen. **Hoppa över** (skip) gives a notebook without a subject. If the subject is missing: choose *Eget ämne* (own subject). It gets its own button as long as some notebook uses it. |
| Ämne och rubrik (subject and heading, under Mer) | Changes the subject and heading of the open notebook, also on older notebooks. Subject, heading and the date the notebook was started are on a small line at the top of the first page, also in print and in the document. The line is not sent to the tutor, and the pen writes over it. **Välj block** (choose notebook) shows the notebooks by subject, newest first. |
| Spara (save, under Mer) | Choose subject and heading, if not already done. If it says *Inget ämne* (no subject) the notebook gets none. The file name becomes `subject_YYMMDD_heading`, for example `matte_261214_uppgift`. **Spara som fil** saves the notebook in the app's format (`.themat.json`); in the file dialog you can choose Google Drive. **Spara i Google Docs** puts a document in the *Themat* folder in Drive (shown when a Google client ID is entered). **Skriv ut / PDF** (print) opens the print dialog with the file name filled in, and there you can choose *Save to Google Drive* or *Save as PDF*. |
| Från Drive (from Drive, under Mer) | Opens a notebook saved in Google Drive. The button shows when a Google client ID is entered. |
| Öppna fil (open file, under Mer) | Opens a notebook saved with *Spara som fil*. You can also drag the file onto the page. |
| Helskärm (full screen, under Mer) | Full screen on/off. Needed in tablet mode, where the keyboard is off. With a keyboard: the key with a box with corners (above 5) or F11. |
| Rotera (rotate, under Mer) | Turns the screen if the device allows it, otherwise the shortcut **Ctrl + Shift + ⟳** (refresh key) is shown. |

Everything is saved automatically in the browser (IndexedDB). You can have several notebooks. *Radera block* (delete notebook) under Mer deletes the notebook, and × in the corner of a page deletes the page (it can be undone). Pen strokes are as thin as the tutor's text. The toolbar is always one row: if the buttons after the divider do not fit they move to their own section at the top of **Mer**. In the artifact the save status is shown under Mer, and a red dot on Mer means that something is not saved.

### A folder for the notebooks

Under ⚙ → *Välj mapp…* (choose folder) you choose a folder, for example in Google Drive through the Chromebook's Files. After that notebooks are saved there automatically:

```
Themat/
  matte_261214_ekvationer/
    block.json     title, batch and the list of pages
    sida-1.json    the page's strokes, task images and hints
    sida-2.json
    ljud-….json    the sound of an explanogram, if there is one
```

When the app starts, notebooks that are new or newer in the folder are loaded, for example from another computer. If you delete a notebook folder the notebook disappears from the app, and if you delete the notebook in the app the folder is removed. If you rename the notebook the folder is renamed. After a restart Chrome may need to ask for permission again, and then the button *Koppla mappen igen* (reconnect the folder) is shown.

## Saving to Google Docs: one-time setup

The app signs in to Google directly in the browser and asks only for the `drive.file` permission. So it sees only files it has created itself. For each notebook two files are saved in the folder **Themat**:

- `matte_261214_uppgift`: a Google document with one image per page and the tutor's questions as text.
- `matte_261214_uppgift.themat.json`: the notebook in the app's format, so it can be opened again with **Från Drive**.

This is how to create the client ID:

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and create a project, for example "Themat".
2. Go to **APIs & Services → Library** and switch on the **Google Drive API**.
3. Go to **APIs & Services → OAuth consent screen**. Choose user type **External** and fill in the app name and your email. Under **Test users**, add the account that will save. The status can stay at *Testing*.
4. Go to **APIs & Services → Credentials → Create credentials → OAuth client ID**. Choose the type **Web application** and add `https://larswpettersson.github.io` under *Authorized JavaScript origins*.
5. Copy the client ID (`…apps.googleusercontent.com`) and paste it under ⚙ in the app. It is not secret.

**School accounts:** On Google Workspace for Education the school may block apps that IT has not approved, especially for students under 18. Sign-in is then refused, and the app shows an error message about it. The solution is that IT approves the app, or that you use a private Google account. *Skriv ut / PDF → Save to Google Drive* however always works with the account signed in to Chrome.

## Voice for explanograms

The device's voice sounds different on different devices. An adult can therefore create finished sound with Google's voice **Kore**, and then the explanogram sounds the same everywhere, also in the Claude app on iPad. The adult can also read the text in their own voice, see below. This is done on a separate page: ⚙ → *Skapa röst* (create voice), or https://larswpettersson.github.io/Themat/rost.html.

1. Enter the key (see below) and choose a notebook, or open the notebook's file.
2. Press **Skapa ljud** (create sound), listen and redo phrases that sound wrong.
3. Press **Godkänn och spara** (approve and save). The notebook in the web app on the same device has the sound at once.
4. For another device: **Spara som fil**. For Themat in Claude, save the file in the *Themat* folder in Google Drive. Then delete the old notebook without sound.

Sound with Kore is MP3 at 32 kbit/s, about 0.25 MB per minute. The player shows that the voice is AI-generated. If the text is changed afterwards, the device's voice reads until the sound has been created again; only the changed phrases need to be redone.

**Own voice:** choose *Min egen röst* (my own voice) at the side in step 3. Press **Spela in** (record), read the sentence and press once more. Silence before and after is cut off. If it goes wrong, record the sentence again; if the recording is interrupted the old one remains. No key is needed. Record in a quiet room: the voice is saved as it sounds. If it is noisy you can tick **Dämpa bakgrundsljud** (reduce background noise), but then the voice sounds more like a phone call. The sound is converted to MP3 on the device (56 kbit/s, about 0.5 MB per minute) with [lamejs](https://github.com/shijinyu/lamejs) (LGPL-3.0, the licence comes with the build in `licenser/lamejs.txt`) and is not sent to any voice service, but it goes with the notebook when saved to Drive or as a file. Recording exists only on the web page: for Themat in Claude you move the file. The Claude app on iPad and iPhone does not give access to the microphone. A page has one voice at a time, so the new one replaces the old one when you approve. **Ta bort ljudet** (remove the sound) removes it, and the text remains.

**The key** (one-time setup, requires a billing account with Google):

1. Go to [console.cloud.google.com](https://console.cloud.google.com), choose or create a project and link a billing account under **Billing**. Preferably set a budget alert there.
2. Go to **APIs & Services → Library** and switch on the **Cloud Text-to-Speech API**.
3. Go to **APIs & Services → Credentials → Create credentials → API key**.
4. Restrict the key: under *API restrictions* only **Cloud Text-to-Speech API**, and under *Application restrictions* → *Websites* `https://larswpettersson.github.io/*`.
5. Paste the key on the page. It is saved only in the browser.

The first million characters per month are free, after that it costs 30 dollars per million ([prices](https://cloud.google.com/text-to-speech/pricing), December 2026). A 1.5-minute explanogram is about 1,500 characters.

**Under 18:** Google's [terms](https://cloud.google.com/terms/service-terms) do not allow generative AI in apps that are aimed at or likely to be used by children. That is why the sound is created by an adult on a separate page. Ask Google whether finished sound files may be played for children before a student under 18 uses them.

## How it works

```
Ask the tutor
  → the page is drawn to JPEG (~1290×1830, at most 3000 image tokens) at a size Claude does not rescale
  → with the lasso: a sharp crop around what was circled (at most 1800 tokens) and a small overview (at most 700)
  → Haiku thinks briefly (effort low) by default. Under ⚙ you can choose Snabb, Mellan or Noggrann (fast, medium, thorough: low/medium/high)
  → JSON with the student's writing (regions, "new" = written since the last question),
    task images and the AI's own earlier notes, kept apart via meta.author
  → each task image is also sent separately in full resolution
  → Claude Haiku 5.5 (fixed, the cheapest) answers with structured JSON: { seen, notes: [{ text, target, markup }] }
  → the app wraps the text, places it without covering anything and locks it to the page
```

Every element has `meta.author`: `"student"`, `"ai"` or `"task"`. The student's strokes can only be created via `addStroke`, which always sets `"student"`. AI elements are only created via `layoutNotes`, which always sets `"ai"` and a shared `hintGroupId`.

| File | Contents |
|---|---|
| `src/tutor/prompt.ts` | The system prompt (the teaching rules) and the answer format |
| `src/tutor/client.ts` | The images and text to Claude, and the answer back to the page |
| `src/tutor/askClaude.ts` | The call itself, the same in the browser and on the server |
| `src/lib/ports/`, `src/lib/adapters/` | Where notebooks are saved and who asks Claude: locally or on the server |
| `server/` | The server of the web service |
| `src/tutor/context.ts` | The JSON description of the page |
| `src/handwriting/` | Text in the page's handwriting: letter candidates and composition (`compose.ts`), prompt and answer format (`prompt.ts`), the images sent (`request.ts`) |
| `src/tutor/snapshot.ts` | Draws the page, or the lasso crop, to JPEG |
| `src/tutor/layout.ts`, `src/hints/*` | Line wrapping, placement and hand-drawn marks |
| `src/components/PageView.tsx` | The A4 page: pen, eraser, images, hints |
| `src/store.ts` | State, undo and saving |

The drawing surface is built with [perfect-freehand](https://github.com/steveruizok/perfect-freehand) and SVG instead of tldraw. It is lighter for Chromebooks, suits fixed A4 pages and needs no licence.

### File format

A notebook is saved as JSON (`.themat.json`), in the browser, in files, in the folder and in Google Drive. Since version 2 (`"formatVersion": 2`) pen strokes are compact:

- `pts`: the points. x and y in tenths of a px, and pressure 0–255 when the pen has real pressure. Each value is the difference from the previous point, written with 1–2 characters (zigzag in groups of 5 bits, see `src/inkCodec.ts`).
- `t0` and `tms`: when the stroke began (ms since 1970) and the time of each point. This makes it possible to later play how the solution grew (explanogram).
- `sounds`: the sounds of the explanograms, only in files. In the browser, in Drive and on the server they are kept separately (`src/explain/soundFile.ts`).
- `erased`: erased strokes remain per page with `erasedAt`. They are not shown and not sent to the tutor.

A notebook with 200 strokes becomes about 5 times smaller than before, even though the times are now included. Version 1 notebooks (points as decimal numbers) can still be opened and are saved again as version 2. Task images (JPEG) and the tutor's hints are saved as before.

## Requirements and tests

Test types: e2e = end-to-end, enhet = unit, artefakt = artifact, eval = evaluation against real Claude, moln = cloud, utan Google = without Google.

| ID | Requirement | Test |
|---|---|---|
| K-ATTR-01 | The student's strokes get `author: "student"` | e2e |
| K-ATTR-02 | The JSON to the AI keeps student writing, tasks and AI notes apart | enhet |
| K-AI-02 | The page image is never rescaled by the API, so the coordinates are correct | enhet |
| K-HINT-01 | Hints get `author: "ai"`, the same `hintGroupId` and at most two per answer | enhet, e2e |
| K-HINT-03 | Hints do not overlap the student's writing and stay within the page | enhet, e2e |
| K-HINT-04 | Older hints are dimmed when new ones arrive. The next question sees them as the AI's own. | e2e |
| K-HINT-05 | "Dämpa tips" gives 30 % opacity | e2e |
| K-HINT-06 | Tutor hints are drawn in, shown in a speech bubble (below the student's writing, with the speaker button inside) and read aloud with the button, or automatically if switched on; the bubble remains without speech synthesis | e2e |
| K-HINT-07 | A speech bubble is moved with a finger; the target stays and a line goes there; one Undo step | e2e |
| K-HINT-08 | The cross in the bubble's corner removes the hint in all tools; Undo brings it back | e2e |
| K-HINT-09 | The hint belongs to the strokes or image it describes: if the object is moved or scaled the link and mark follow, if the object is deleted the link disappears but the text remains. Older notebooks get the link the first time something is moved | enhet, e2e |
| U-UI-03 | Without Google, hints are read only with a voice that exists on the device | e2e |
| K-TASK-01 | A pasted image gets `author: "task"`, is locked and is not affected by the eraser | e2e |
| K-TASK-02 | The task is sent separately in full resolution and marked as a task | e2e |
| K-TASK-04 | An image is scaled with the corner handles (lasso or Markera): proportions are kept, the image stays on the page (an image dragged over the edge is moved in), one Undo step | enhet, e2e |
| K-TASK-05 | Handles show at once on a new image, and with the lasso after a tap with pen or finger (even when the pen has been used) on an image in a saved notebook. Circled writing is scaled with the image when both are selected; one Undo step | enhet, e2e |
| K-TASK-03 | The camera opens a camera view in the app (not a file picker) | e2e |
| K-PAGE-02 | The page has a faint blue grid of 7 mm that is not sent to Claude | e2e |
| K-SET-01 | The model is fixed to Claude Haiku 5.5 | e2e |
| K-AMNE-01, K-AMNE-02 | The top line, the date and the list by subject are correct, also for older notebooks and notebooks where only the file name is known | enhet |
| K-AMNE-03 | A new notebook asks for subject and heading. They are at the top of the first page, below the writing, and in the list after reload. Hoppa över and Avbryt (cancel) work | e2e |
| K-AMNE-04, A-AMNE-01 | Subject and heading can be changed and removed, with an own subject. The file name follows, also in Drive | e2e |
| K-AMNE-05 | The dialog fits on phone and iPad. Subject and heading are not sent to the tutor, but are in the document | e2e |
| K-AMNE-06 | Save and print choose no subject for the student, and an old own name can be removed | e2e |
| K-AMNE-07 | Subject and heading changed while the notebook is being saved to Drive apply | e2e |
| K-SAVE-01 | The file name is `subject_YYMMDD_heading` and safe for Drive | enhet |
| K-SAVE-02 | Spara i Google Docs creates a document and JSON in the Themat folder (Google mocked) | e2e |
| K-SAVE-03 | Från Drive opens a saved notebook (Google mocked) | e2e |
| K-SAVE-04 | Print with the file name as suggestion | e2e |
| K-PAGE-03 | A page can be deleted and brought back with Undo | e2e |
| K-SAVE-05 | Spara som fil and Öppna fil give back the notebook | e2e |
| K-FOLDER-01 | Folder sync: one folder per notebook, one file per page, renaming, notebooks from outside, deletion in both directions | e2e |
| K-SET-02 | The choice Snabb/Mellan/Noggrann is sent as effort | e2e |
| K-EDIT-02 | Redo brings back what was undone | e2e |
| K-PIE-01 | The pie menu opens with right click / long press, chooses with a gesture or a tap, Esc closes | e2e |
| K-PIE-04 | The pie menu has exactly 8 choices in fixed directions (design principle 6) | e2e |
| K-EDIT-03 | If the system interrupts a pen stroke (pointercancel), what was written is kept and the next stroke works at once | e2e |
| K-HINT-05 | Erasing over a hint removes it (Undo brings it back), a tap with the lasso + Radera removes hints | e2e |
| K-TOOLBAR-02 | On a narrow screen the Mer menu and the Färg och tjocklek panel are entirely on screen. On the phone Mer and Settings scroll when they do not fit | e2e |
| K-PIE-05 | A finger on the Snabbmeny button shows the menu where the pen last was; the pen chooses; letting go removes the menu; a short tap leaves it open | e2e |
| K-PIE-06 | A swipe that passes a choice and is released outside the menu chooses it; a tap outside closes | e2e |
| K-PIE-07 | A still finger opens the pie menu also with the eraser, without anything being erased | e2e |
| K-PIE-08 | What was chosen is shown briefly at the edge of the screen, not where you pressed: Undo can be swiped twice in a row in the same place | e2e |
| K-PIE-10 | Pressing near the edge of the screen moves the menu in: a small movement chooses nothing, but a swipe to a choice does | e2e |
| K-PIE-09 | The pie menu also opens on the grey area: right click, a still finger and a swipe in the same gesture. Scrolling, and a hand resting there while writing, do not open it | e2e |
| K-PIE-03 | On iPad a still finger opens the pie menu; a pen standing still in the middle of writing does not | e2e |
| K-TOUCH-01 | The page itself receives touch so that iOS gestures (Scribble, long press) do not lose quick strokes; buttons on the page and Bläddra work | e2e |
| K-TOOLBAR-03 | The toolbar is one row at all widths and does not cover error messages, everything fits on iPad, and on a narrow screen what does not fit is at the top of Mer (web app and artifact) | e2e |
| K-TOOLBAR-04 | The menu in the row at the lasso is on screen even at the very bottom | e2e |
| K-TOOLBAR-01 | The toolbar fits on one row at 1366×768, the same buttons show with all tools and nothing moves when a menu unfolds (all four versions) | e2e |
| K-PEN-01 | Three pens with their own colour and width; the palette does not change tool; the pie menu has the same pens; the choice survives a reload | e2e |
| K-PEN-02 | Ready colours have at least 5:1 against white; a light colour of your own gives a warning; turquoise cannot be chosen | unit, e2e |
| K-TOOLBAR-05 | What you choose under Mer swaps places with the button after the divider used longest ago; pens, eraser, lasso, undo and redo stay put | unit, e2e |
| K-ZOOM-02 | Double tap with a finger zooms smoothly to 200 % around the spot, which stays still under the finger | e2e |
| K-ZOOM-01 | Lasso → Zooma fits or gives the chosen percentage, Zoom 100 % in the pie menu, two fingers do not zoom, double tap and drag zooms (not with a pen), one finger scrolls sideways, Ctrl + wheel zooms | e2e + enhet |
| K-HELP-01 | Tooltips on hover with mouse and pen but not on touch; Help explains every button in the row and under Mer (all four versions) | e2e |
| K-HELP-02 | Help fits on iPad and phone: Close is always visible, and all content can be reached | e2e |
| K-HELP-04 | Focus follows when a film is opened and closed, Tab stays in the dialog, and the microphone is switched off when Help opens | e2e |
| K-HELP-03 | The explanograms in Help start with one tap, with voice and captions. They show what the app really does: the same interpretation of shapes as on the page | enhet, e2e |
| K-FORMAT-01 | The notebook is saved in the compact format (version 2) with time for every point, in the browser and in Drive; version 1 is still read | enhet, e2e |
| K-FORMAT-02 | Erased strokes remain in the file with a timestamp, and Undo brings them back | e2e |
| K-EXPL-01 | Playback shows only what is still there (not what was erased), in writing order | enhet, e2e |
| K-EXPL-02 | The tutor suggests a logical order; it can be changed with a comment or arrows and is saved with the page (web app and artifact) | e2e |
| K-EXPL-03 | Removed steps are only hidden in playback and can be shown again in their places; checkboxes and Välj alla mark the steps on the page | enhet, e2e |
| K-EXPL-04 | Paused, what has not been played is shown paler; what you write is inserted where you paused, even in the middle of a step, in the order written, and Undo leaves the place. Pen, eraser, lasso and pie menu work | enhet, e2e |
| K-EXPL-16 | Redigera explanogram opens paused at the end; a chosen step shows where you are | e2e |
| K-EXPL-17 | All buttons in the row fit on computer, iPad and phone | artefakt e2e |
| K-EXPL-05 | Berätta goes through the steps one at a time without anything needing to be selected: the part is drawn at normal speed, marked and waits. Text, Förra and Nästa belong to the part. Klar och lyssna plays everything with captions and waits for the voice; the voice can be turned off | enhet, e2e |
| K-EXPL-06 | What is drawn while narrating becomes a new part and its own step, also on an empty page. Phrases can be changed, relinked and removed, and follow when the order changes | enhet, e2e |
| K-EXPL-07 | Lägg till beskrivning with an empty box gives a suggested description of the selection; solutions only in the artifact. The AI sees the selection alone, does not repeat what has already been said about other parts, and Förslag gives a short text about only the part shown | e2e |
| K-EXPL-08 | With a microphone, what is said belongs to the part where the phrase started. Without one (without Google, offline, Claude app) the box refers to the keyboard's microphone | enhet, e2e |
| K-EXPL-09 | The voice starts in the tap itself. If it does not get going a message is shown, the captions continue and you can try again | e2e |
| K-EXPL-10 | Under Settings you can choose among the device's Swedish voices and listen to them | e2e |
| K-EXPL-11 | Maths, units, chemistry, years, arrows, abbreviations and other symbols are read as Swedish words; ordinary text and the text on the screen are not changed | enhet, e2e |
| K-EXPL-12 | One phrase is read at a time. The pen goes between 0.7 and 2 times as fast to finish at the same time as the voice, the pause is longer between steps than within a step, and the voice's tempo is learned and saved on the device | enhet, e2e |
| K-EXPL-13 | The speed switches 1, 1.25, 1.5 and 0.75 and applies to both pen and voice at once. The device voice rereads the phrase at the new speed | enhet, e2e |
| K-LJUD-01, A-LJUD-01, U-LJUD-01 | Sound saved in advance is played in the explanogram instead of the device's voice, at the chosen speed and after reload. If the text no longer matches the sound, the device voice reads everything. The sound is deleted with the notebook. In the artifact the sound is in its own file in Drive, which is not resent when the notebook changes | e2e |
| K-LJUD-02 | An adult creates the sound on a separate page (`rost.html`), listens, redoes phrases and approves. Nothing is saved before approval, and the key never goes into the file | e2e |
| K-LJUD-08 | An adult can read the explanogram in themselves on the same page, one sentence at a time, and redo a sentence or remove the sound. Nothing is sent away. An interrupted recording never replaces the old one, and a silent one is never saved. Own voice is not marked as AI | enhet, e2e |
| K-LJUD-09 | Own voice is saved without the device's noise reduction, echo cancellation and automatic volume, and high tones are kept. The checkbox Dämpa bakgrundsljud switches the processing on. If the microphone cannot manage the choices it is used anyway. A weak voice is cut out even in a noisy room, and noise alone is not saved | enhet, e2e |
| K-LJUD-03, K-LJUD-04 | The sound follows when the notebook is saved as a file, in Google Drive or in the folder, and two copies of a notebook never share a sound file | enhet, e2e |
| K-LJUD-05 | If a sound is approved while the notebook is open in another tab, both the sound and what is drawn there are kept, even after Undo | e2e |
| K-LJUD-06, K-LJUD-07 | A resting page fetches new sounds without reloading, so that what was just drawn is kept. If the folder cannot be reached, a deleted notebook still disappears from the app | e2e |
| A-VOICE-07 | Claude's voice changes speed in the middle of a phrase, between 0.7 and 1.5 | e2e |
| A-VOICE-06 | Claude's voice and the device voice are never heard at the same time, and the device voice starts directly in the tap | e2e |
| A-VOICE-08 | Claude's voice is used even when Claude's language list lacks Swedish or cannot be fetched | e2e |
| A-VOICE-09 | A temporary error applies only to that phrase. After two errors in a row Claude's voice rests for a minute. Settings shows which voice reads, and why. The text changes by itself when the rest is over | e2e |
| A-VOICE-10 | Where Claude owns the sound (the Claude app on iPad) Claude's sound button gets a place in the playback row. Until it is on, the device voice reads | e2e |
| A-VOICE-05 | If Claude's voice cannot read right now a message is shown, and you can try again | e2e |
| A-VOICE-04 | Where Claude's voice exists, the voice Buttery reads both explanograms and hints. If another voice has been chosen it is used | e2e |
| A-VOICE-01–03 | The artifact uses Claude's dictation and voice in Swedish where they exist, otherwise the browser's speech recognition (Safari), otherwise the text field | e2e |
| K-RULER-01/02 | The ruler locks strokes to the edge so they are straight, is moved, rotated with the dial and two fingers | e2e + enhet |
| K-LSEL-01 | The lasso moves strokes, Radera in the row removes them, Undo brings them back | e2e |
| K-LASSO-01 | Lasso → ? sends focus and which regions are circled, and the pen is chosen again | e2e + enhet |
| K-LASSO-02 | Lasso → Skriv en fråga sends the question along; the row is on screen even at the right edge; Säg en fråga is absent without Google | e2e + enhet |
| K-LASSO-03 | Several circlings are combined, Välj alla and Ctrl+A take everything on the page, a tap beside releases, and the question applies only to the selection | e2e + enhet |
| K-LASSO-04 | Circling selects only the writing. The drawn shape stays and comes along, selected strokes get a blue edge and only they are moved | e2e + enhet |
| K-LASSO-05 | A tap selects an explanation box or image (mouse, pen, finger), with a pointing hand; an empty spot creates nothing | e2e + enhet |
| K-LASSO-08 | An own description written while the tutor is thinking is not overwritten by the suggestion | e2e, enhet |
| K-LASSO-09 | If the description is removed while the tutor is thinking it does not say that it remains | e2e |
| K-LASSO-10 | A tap on a stroke selects only it (mouse, pen, finger, also zoomed), and another tap removes it. In the middle of a selected ring nothing happens, and the hand resting beside the pen selects nothing. Text that came along in a circling can be tapped away, and the question applies only to the rest | e2e + enhet |
| K-LASSO-11 | Duplicera makes a selected copy on the page. The original stays, and Undo removes the whole copy. The copy shows even when the selection fills the page, and ends up where you paused in the explanogram | e2e + enhet |
| K-LASSO-12 | The selection always ends up completely inside the edge of a single page when dropped | enhet, e2e |
| K-LASSO-13 | The selection can be dragged to another page with mouse, pen and finger. The receiving page gets a frame, near the edge of the screen it scrolls, and below the last page a new one is created. The move is one Undo step, Esc cancels, and the notebook is saved only when it has been dropped | e2e |
| K-LASSO-14 | Strokes that change page keep time and author and do not count as erased. Descriptions in the explanogram follow when all their strokes do, and hints when everything they are about does | enhet |
| K-LASSO-15 | The lasso stays after delete | e2e |
| K-CLIP-01 | Cut removes the selection, a lasso tap on an empty spot shows Paste, and it lands there, selected. Undo goes one step at a time | e2e |
| K-CLIP-02 | What was copied can be pasted on another page and in another notebook | e2e |
| K-CLIP-03 | Ctrl+X and Ctrl+V put it back in the same spot; the next Ctrl+V puts the copy next to it | e2e |
| K-CLIP-04 | Paste under Mer is greyed out until something is copied; the button at the tap goes away with Esc or another tool; coming from the pen, the pen is back when the selection is released | e2e |
| K-CLIP-05 | If you have scrolled away from the tapped spot, the paste lands on the page you see | e2e |
| K-CLIP-06 | A tap on an empty spot shows Paste even when the same tap brings the pen back | e2e |
| K-CLIP-07 | The device clipboard is marked even when the page may not write to it, and Ctrl+X, Ctrl+V and Delete touch nothing behind a dialog | e2e |
| K-HINT-10 | What the tutor says is correct gets a handwritten R next to it, in a place on the page without writing and task images, which the bubble does not cover | e2e + enhet |
| K-FIG-01 | If the pen is held still at the end, a line, rectangle or ellipse is straightened before lifting. A trembling or slowly drifting hand, and a slowly drawn stroke, do not prevent it. Undo brings back the hand-drawn one. Ordinary writing, small shapes and a stroke that is continued are not corrected | e2e + enhet |
| K-FIG-02 | A single selected shape has handles: the ends of a line, the corners of a rectangle, the corners and sides of an ellipse, and rotation. Writing has none. The change can be undone and remains after reload | e2e + enhet |
| K-FIG-03 | The hand may tremble when the pen is held still, even after a short stroke, and a ring may have a small gap. Playback shows only the time you drew | e2e + enhet |
| K-PALM-01 | A hand on the paper while the pen writes does not remove the stroke and does not open the pie menu | e2e |
| K-LASSO-06 | Lägg till beskrivning saves own text word for word without AI; an empty box gives a suggestion | e2e |
| K-LASSO-07 | A nearly rectangular or elliptical circling becomes a straight frame or even ellipse, but only if the same writing is selected | e2e + enhet |
| A-EXPL-02 | Föreslå ordning accepts small deviations in the answer, asks once more if it cannot be read and says why a wish cannot be met | artefakt e2e + enhet |
| K-HAND-01 | Text in the page's handwriting is built from the letters on the page and draws characters that are missing | enhet |
| A-HAND-03–07 | If the answer is delayed the text still ends up where you paused. If you have played on, written, closed or scrolled you are not interrupted | artefakt e2e, enhet |
| A-HAND-08, A-HAND-09 | The finger chooses the place and can scroll there. Berätta and Ordningen end the choosing | artefakt e2e |
| K-EXPL-18 | Steps removed from playback do not turn pale when paused | e2e |
| K-EXPL-19 | If the tab has been in the background, playback continues where it was, and no phrase is skipped | enhet |
| A-HAND-10 | Infoga text is chosen like a tool: the row does not change, a frame follows the mouse, and the tool you had comes back | artefakt e2e |
| A-HAND-11, A-HAND-12 | The message is not in the way of the page, the timeline cancels, and the tool comes back even when the player or notebook is changed | artefakt e2e |
| A-HAND-01, A-HAND-02 | Infoga text writes where you tap and is played where you paused, also on an empty page. The button exists only in the artifact | artefakt e2e, e2e, utan Google, offline |
| K-ROT-01 | Rotera turns the screen or shows the shortcut | e2e |
| K-FS-01 | The full screen button switches full screen on and off | e2e |
| K-EDIT-01 | Eraser and undo work | e2e |
| K-PERSIST-01 | The notebook remains after reload | e2e |
| K-ERR-01 | A wrong key gives an understandable error message | e2e |
| P-01 | The hint never reveals the answer | eval |
| P-02 | 1–2 notes, at most about 30 words, no LaTeX | eval |

```bash
npm test             # unit tests (Vitest)
npm run test:e2e     # end-to-end in Chromium (Playwright); Claude is mocked, no key needed
npm run eval         # teaching evaluation against real Claude, see below
```

GitHub runs lint, type check, unit tests, all builds and the end-to-end tests on every pull request (`.github/workflows/tester.yml`).

### Review with another LLM
The skill `granskningsprompt` (review prompt) puts together a finished prompt for reviewing a PR. You copy it to another LLM that is connected to the reviewer account on GitHub.

1. Open the repository in Claude Code and type `/granskningsprompt 5` for PR #5, or `/granskningsprompt` for all open PRs.
2. Copy the prompt from the box and paste it into a new conversation in the other LLM. If there are several prompts, run them in the order stated above.
3. The reviewer leaves the review on the PR, or answers in the chat if it cannot write on GitHub.

The prompt says what is unreviewed, what the change should do, what is most important to check, how the tests are run and what the answer should look like. The reviewer may not merge, push or change anything. The skill only reads from GitHub and never runs the prompt itself.

- [SKILL.md](.claude/skills/granskningsprompt/SKILL.md): how the information is fetched and which rules apply.
- [mall.md](.claude/skills/granskningsprompt/mall.md): the prompt's template. It can also be filled in by hand, without Claude Code.

### Teaching evaluation (`npm run eval`)

Photograph or print real working and put it in `eval/cases/`, one image and one JSON file per case:

```
eval/cases/cirkel.png
eval/cases/cirkel.json   { "forbidden": ["√3", "1,73"], "about": "x²+y²=3, ska inte avslöja största x" }
```

```bash
ANTHROPIC_API_KEY=sk-ant-... npm run eval
```

The script checks that nothing in `forbidden` appears in the hint and checks number and length. It also prints what Claude read on the page and what it answered, so you can judge the tone. Run it when you change the system prompt or the model. Each case costs a few öre.

## Ideas ahead

What is planned is in the [plan](docs/plan.en.md). The design principles are in [DESIGN-PRINCIPLES.md](DESIGN-PRINCIPLES.md).

See also *To do* in [DESIGN-PRINCIPLES.md](DESIGN-PRINCIPLES.md): compact file format with time for explanograms, text and LaTeX in the notebook, more choices at the selection and export to InkML.

- A second check of every hint ("does it reveal the answer?") before it is shown.
- Squared or lined paper as background.

## The version without Google

The same web app without any Google features: no *Spara i Google Docs*, no
*Från Drive* and no client ID. Notebooks are saved only in the browser on the computer
(*Spara som fil* and *Öppna fil* remain), in a separate database, so they do not mix
with the web app's notebooks. No code that reaches Google is in the build.

- Web address: https://larswpettersson.github.io/Themat/utan-google/
- Without internet: https://larswpettersson.github.io/Themat/utan-google/Themat.html
  (link under ⚙). A single html file with all code, styles and the font inside; download
  it and open it in the browser. Everything except the tutor works without internet.
  The file has its own notebooks, separate from the web page. Built with `vite.offline.config.ts`
  (vite-plugin-singlefile). The test `e2e-offline/` opens the file from disk with
  the network off.
- Build: `vite.utan-google.config.ts` swaps `src/platform.ts` for
  `src/utanGoogle/platform.ts` (`GOOGLE = false`), `src/google/drive.ts` for an empty
  replacement and the storage for `src/utanGoogle/kv.ts`.
- Development: `npm run dev:utan-google`. Tests: `e2e-utan-google/`.

## The web service (test draft)

The same app, but notebooks are saved in Postgres on a server, and the server asks Claude with its own key. The other versions work as before and have no server.

> **Without login it must not be open on the internet.** Everyone is the same test user (`test-user`): everyone sees the same notebooks, and everyone can use the key. Do not use any real students' notebooks, see principle 15 in [DESIGN-PRINCIPLES.md](DESIGN-PRINCIPLES.md).

**Try it on your own computer** (requires Docker):

```bash
cp .env.example .env      # enter ANTHROPIC_API_KEY. Without it everything except the tutor works
docker compose up --build # http://localhost:8080
```

| Environment variable | |
|---|---|
| `DATABASE_URL` | Required. The table is created by itself |
| `ANTHROPIC_API_KEY` | Only on the server. Belongs in a Secret, never in the code |
| `PORT` | 8080 if nothing is given |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Prepared but not built. Images are in the notebook |

| Call | |
|---|---|
| `GET /api/health` | 200 when the server is alive (liveness). With `?ready=1` the database is also checked (readiness) |
| `GET /api/notebooks` | The list of notebooks |
| `GET`, `PUT`, `DELETE /api/notebooks/:id` | One notebook, in the same format as the files. At most 40 MB |
| `POST /api/ask` | A question: kind (`tutor`, `order`, `description`), images, text and how long Claude thinks. The server decides the prompt and the model |

**OpenShift:** the container runs without root, with any user id in group 0, and writes nothing to disk. The tutor may need more than 30 seconds, so raise the route's timeout: `haproxy.router.openshift.io/timeout: 180s`.

**Not solved yet:** login, payment and images in S3. If you write in the same notebook in two tabs, the one saving last wins. If the tab is closed within half a second after a stroke, that stroke may be missing.

**Development:** `npm run build:cloud`, and then `DATABASE_URL=… npm run dev:server`. The tests against a real Postgres are not run on GitHub yet:

```bash
TEST_DATABASE_URL=postgres://… npm test
npm run build:cloud && npm run build:server && DATABASE_URL=postgres://… npm run test:e2e:cloud
```

| ID | Requirement | Test |
|---|---|---|
| C-MOLN-01 | Notebooks are saved on the server and exist in another browser. New notebook, switching and deletion work | e2e-cloud |
| C-MOLN-02 | The tutor is asked through the server. The key, the key field and folder sync are not in the browser | e2e-cloud, enhet |
| C-MOLN-03 | If the server does not answer the app tries again and says that the latest is not saved. No new notebook is created when the server is down at start | e2e-cloud, enhet |
| C-MOLN-04 | If a notebook cannot be read the next one is opened, or a new one. The broken one stays on the server, and the app says which it is | e2e-cloud, enhet |
| C-MOLN-05 | If the server refuses the notebook it is said, and the tab warns before closing | e2e-cloud |
| C-MOLN-06 | Saved sound is on the server, plays in another browser and is deleted with the notebook | e2e (moln) |
| C-MOLN-07 | What is drawn while a notebook with sound is being deleted does not create the notebook again | e2e (moln) |

## The artifact version (inside Claude)

The folder [`claude-artefact/`](claude-artefact/README.en.md) builds the same app as a
Claude artifact: the AI tutor runs on the Claude account of whoever uses the artifact (no API key),
and since the account requires age 18 it is intended for adult tutors, not for students,
notebooks are saved in the account and Google Drive is reached through Claude's Drive connector.
Works in the Claude app on for example an iPad.
