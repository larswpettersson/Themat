# Plan for further work

[På svenska](plan.md)

**This is a plan.** Only what is marked *Done* has been built. Lasting decisions are in the [design principles](../DESIGN-PRINCIPLES.md). Status as of 30 December 2026. The app's button names are given in Swedish.

| Part | Done when | Status |
|---|---|---|
| 1. The same voice everywhere | An explanogram sounds the same in the Claude app on iPad, in the artifact on a computer and in the web app | Built (PR 16 and 18), not tried with a real Google key |
| 2. Architecture description | `docs/arkitektur.md` describes all five versions and the web service | Not started |
| 3. Dragging between pages | Handwriting and images can be dragged to another page | Done (PR 21) |
| 4. Cut, copy, paste | Works with and without a keyboard, with no extra icons | Not built |
| 5. Colour theme and semantic colours | Colours are variables, and a test checks contrast | Not built |
| 6. Your own pen colours | The student chooses three pens and is warned about colours that are too light | Chosen, not built |
| 7. Entirely without AI | Nobody without AI meets buttons that only give an error | The basics work, the AI buttons still show |
| 8. Tutoring at a distance | Two people can talk over the same notebook, and it becomes an explanogram | Being explored, nothing decided |

## 1. The same voice everywhere

The audio is created once, reviewed by an adult and saved with the explanogram. Every environment plays the same file. Claude's voice exists on computers but not in the Claude app on iPad, and cannot be saved as a file.

- MP3, mono. An AI voice has 32 kbit/s, 245 kB per minute. Your own recording has 56 kbit/s, about 0.4 MB per minute.
- One audio file per explanogram, next to the notebook. Audio longer than about 2.7 minutes (1.5 minutes for your own recording) is split into several files, because of the limit of the Drive connector.
- The audio is fetched on Play and stored on the device where possible.
- If a phrase changes, only that phrase's audio is redone. Until then the device voice reads the whole explanogram.
- The phrases are saved as text in the explanogram, so the audio can be redone with another voice.

**Not decided:** which voice (Google Kore, Google WaveNet, Azure or a recorded one). The proposal is to stay with Kore. Google needs to answer whether pre-made audio may be played to students under 18.

**Hints from the tutor** (the speech bubbles after *Fråga*, "Ask") are created on the spot and have no pre-made audio. Proposal: the device voice reads them everywhere, also on computers, and Claude's voice can be chosen in Settings.

## 2. Architecture description

`docs/arkitektur.md` is written in Swedish and English, laid out like the [HFA-DS architecture](https://github.com/larswpettersson/hfa-ds/blob/main/docs/arkitektur.md): requirements first, then the choices, with component and sequence diagrams. Sections: basic idea, the versions, components, flows, data model, web service, running in Kubernetes, security and decision log.

Four questions need a decision before the web service is built further:

- **Sign-in.** Everyone is the same test user today. The service must not be exposed until this is solved.
- **Concurrent changes.** With two tabs, the last save wins.
- **Images.** They are stored in the notebook. Moving them to S3 is prepared but not built.
- **Database changes.** There are no real migrations.

## 3. Dragging between pages

Done. The behaviour is described in [principle 13](../DESIGN-PRINCIPLES.md).

## 4. Cut, copy and paste

No new icons in the toolbar. **Duplicera** (Duplicate) becomes a menu with Cut, Copy and Duplicate. **Paste** appears where you tapped, when there is something to paste.

![The menu, the Paste button and a calculation being dragged to the next page](bilder/klipp-ut-och-klistra-in.png)

- Paste is also always under More (⋯), greyed out when nothing is copied.
- Ctrl+X, Ctrl+C and Ctrl+V work with a keyboard.
- What you paste is selected straight away.
- The clipboard survives switching notebooks, but not reloading the page.
- The tutor's hints are not copied.
- The pie menu does not change. All eight places are taken.

## 5. Colour theme and semantic colours

Themat gets the brand profile in [HFA-DS design principles, section 3.4](https://github.com/larswpettersson/hfa-ds/blob/main/docs/designprinciper.md), with values from [brand-tokens.json](https://github.com/larswpettersson/larswpettersson.se/blob/main/brand-tokens.json). The profile only styles surfaces and buttons ([principle 16](../DESIGN-PRINCIPLES.md)).

| Used for | Today | Profile colour |
|---|---|---|
| Background around the paper | `#E7E5E4` | `#F4F3FA` |
| Toolbar, menus and dialogs | `#FAFAF9`, `#FFFFFF` | `#FDFDFF` |
| Primary buttons and selected tool | `#0F766E` | `#5958A8` (Iris) |
| Links and focus | several blues | `#4F4E8E` |
| Interface text | `#1F2937` | `#1B1A33` |
| Interface lines | `#D6D3D1` | `#8987AE` |

- The paper, the grid and the pens do not change.
- The tutor stays turquoise and gets its own variable, separate from the button colour, which has the same value today.
- No dark theme.

### How the app guides towards semantic colours

Decided: no meaning is shown for each colour, and choosing a colour makes no AI calls. The student always chooses. The proposal is that the app guides through the ready colours and the warning for colours that are too light.

## 6. Your own pen colours

Three pens in the toolbar, and the same pens in the same places in the pie menu. The student chooses colour and width for each. Black, blue and red are the defaults.

### How to change

1. Tap the pen you want to change.
2. Tap the **colour palette**, right after the pens.
3. Choose colour and width. The pen and its place in the pie menu change at once.

With the eraser or lasso selected, the palette opens for the last used pen. The panel has six ready colours, four places for your own and **Återställ** (Reset). The choice is saved on the device, and what is already written keeps its colour.

Your own colour is chosen completely freely in a colour picker. **RGB** and **HSV** values are behind **Values**, so they do not disturb someone who only wants to change colour. The app never changes the colour by itself: if it is light a warning is shown, and the student chooses.

![Three pens and a palette button in the toolbar, and the panel the palette opens](bilder/fargpalett.png)

### Colours and contrast

![Six ready colours with contrast against white, and the warning for a colour that is too light](bilder/pennfarger.png)

- The ready colours are black, blue, red, green, orange and purple. All have at least 5.0:1 against white. Colin Ware puts red, green, yellow, blue, black and white first for colour coding ([Information Visualization, chapter 4](https://courses.grainger.illinois.edu/cs519/fa2017/InfoVisPerceptionForDesign-Chapter4.pdf)). White does not show on paper and yellow is too light.
- Your own colour below 4.5:1 gives a warning with **Use anyway** and **Make darker**.
- Turquoise cannot be chosen, nor a colour close to it.
- Each colour has a name for screen readers and the pie menu's receipt.

### A thought: highlighter

Not decided, and perhaps more than is needed. If built, it becomes a tool of its own later. With an **alpha value** (transparency) a colour can become a highlighter.

- It needs a very wide tip, about as tall as a line of text.
- It should lie under the writing, so that black stays black.
- Contrast is judged between the writing and the blended colour under it, not between the highlight and the paper. On yellow at 40 %, black has 11:1, blue 5.2:1 and red 5.0:1, but green only 3.9:1.
- File format, eraser, lasso, playback and printing need trying with transparent strokes.

### Room in the toolbar

The three pens, eraser, lasso, undo and redo must always be in the toolbar. The proposal is that the palette belongs to the fixed group, right after the pens. Otherwise the order should be as stable as possible.

The toolbar gets one more button. It fits on one row on an iPad down to a width of 768 points. At 744 points, 4 points are missing. Buttons that do not fit now move to a section at the top of More, with undo and redo last (PR 23). On a narrow phone they must also be allowed to move, or the toolbar has to make room in another way.

**Proposal:** the notebook name in the toolbar shows at most eight letters and an ellipsis. The list that opens shows the heading and the date, grouped by subject (PR 25).

### The code

The colours are in `src/penColors.ts`. The pie menu finds pens by name today and should use their place instead. A test computes the contrast. The artifact needs trying, since the choice there may only last until the page is reloaded.

## 7. Entirely without AI

[Principle 18](../DESIGN-PRINCIPLES.md). Tried on `main` on 30 December 2026 in the web app without an API key and with everything outside the app blocked: writing, opening playback, narrating in your own text and listening work. Your own voice is recorded on the page `rost.html` (not part of that test).

Left to solve:

- **The AI buttons still show:** Ask the tutor, ? by the lasso, Suggest order, Suggestion and New suggestion. Without a key they ask for one. Proposal: a setting **Use AI** that hides them.
- **Sharing an explanogram** works by saving the notebook as a file and opening it. Easier sharing is not built.
- **Dictation** uses the browser's speech recognition (Google or Apple). Typing always works.

## 8. Tutoring at a distance

**Being explored. Nothing is decided or built.** Mainly concerns the web service.

### The idea

1. Two people talk and see the same notebook. Both can point and draw.
2. What is said becomes text, with who said it and when.
3. The text is paired with what was drawn at the same time. The strokes already have times.
4. The app suggests steps, and the two polish the explanogram.

### Requirements to start from

- No video, no camera and no screen sharing.
- It must work in a school where Google Meet and similar services are blocked.
- The student's audio is never saved ([principle 10](../DESIGN-PRINCIPLES.md)). Both know when the conversation becomes text and have said yes.
- Only a named adult who has been approved may see the notebook. Never an open link. It shows who can see it, and sharing can be ended at any time.
- The adult's writing is marked and never counts as the student's. The student's writing is not changed.
- It can be used without AI ([principle 18](../DESIGN-PRINCIPLES.md)): the steps can be made from time and pauses.
- One button, **Dela** (Share), rather than several choices ([principle 8](../DESIGN-PRINCIPLES.md)).

### Ways to explore

| Way | For | Against |
|---|---|---|
| Shared notebook, the voice alongside (telephone or same room) | Least sensitive, and needs no meeting service | No automatic text. The steps are written or narrated afterwards |
| Shared notebook and voice call in Themat, on our own server | No audio to Google, and it is known who is speaking. Ready parts exist, for example [LiveKit](https://docs.livekit.io/) for calls and [KB-Whisper](https://huggingface.co/KBLab/kb-whisper-large) for Swedish text | Most to build and run. The school's network may block this too |
| Google Meet with transcription | Ready-made. [Swedish is available](https://support.google.com/meet/answer/12849897?hl=en), with [speaker and times for each utterance](https://developers.google.com/workspace/meet/api/reference/rest/v2/conferenceRecords.transcripts.entries?hl=en) | Often blocked in schools. Google processes the voices. Needs a paid account, and transcription cannot be used on iPhone or iPad |
| Afterwards: the student shares, the adult answers with an explanogram | Simplest, and no call is needed | No dialogue |

Today you can already save a notebook as a file and send it.

### Leaning towards, but not decided

- A **shared notebook** is better than screen sharing: both can draw, and the strokes keep time and person.
- The notebook and the call are kept apart, so that the call service can be replaced.
- The app reads a text with times and speakers, wherever it comes from.

### To find out

- What the school allows: which addresses, the microphone in the browser and voice calls.
- Whether Swedish text is good enough on our own server, with a student's voice and maths words, and what it costs.
- The services' terms for students under 18, and what applies under the GDPR. Not checked yet.
- How "that one" becomes understandable. The app probably needs to remember where someone pointed.
- How a long conversation becomes a short explanogram.
- Who approves the adult: a guardian, the school or the student.

A shared notebook also needs sign-in and rules for concurrent changes (part 2).

**A possible first trial, without building anything:** two adults try Meet with the camera off and transcription on. It shows whether text with times is enough to make steps. The trial is for learning, not a choice of Meet.

## Not decided

- The app's name. Themat is used for now.
- Which voice reads the explanograms.
- Whether the device voice should read hints on computers too.
