# Design principles for Themat

[På svenska](DESIGNPRINCIPER.md). The Swedish text applies if the two differ. What is planned but not built is in the [plan](docs/plan.en.md). Button and menu names are given in Swedish, as they appear in the app.

Themat is a handwritten notebook for a student in lower secondary school, with a tutor that asks questions in the margin. The principles apply to all versions: the web app, the version without Google, the offline file and the artifact in Claude. When in doubt, choose what feels most like pen and paper.

## 1. Like pen and paper
- A natural feel, no unnecessary technology.
- No numbers, ids or status boxes on the page.
- The tutor points with a hand-drawn circle, underline or arrow, not with numbers or references. Numbered notes were considered and became too complex.
- A removed hint just disappears. Nothing needs renumbering.

## 2. The pen always writes
- Nothing may cut off a stroke: not menus, system gestures (Scribble, copy menu, text selection), zoom or the pie menu. If the system interrupts a stroke anyway, what was written is kept.
- A still finger opens the pie menu, with all the tools (the eraser waits until the finger moves). A pen that rests in the middle of writing does not.
- A line, rectangle or circle is straightened only when the student asks for it, by holding the pen still before lifting it. It shows at once, and Undo brings back the hand-drawn one. If the student keeps drawing, it was only a pause, and the stroke stays. Writing is never corrected.
- Once a pen has been used, fingers no longer draw (palm rejection). The finger scrolls (and zooms with double tap and drag), and the pen writes.

## 3. A calm toolbar
- On an ordinary Chromebook in landscape (**1366×768**) all icons fit on **one row**, even when something is unfolded.
- The toolbar is **always one row**, on all screens. Two rows would cover the error messages, which attach just below it. The notebook name is at the far left, at most two buttons wide. The save status is under Mer, and a red dot on Mer shows that something is not saved. If the buttons do not fit (phone, split screen), those that are not tools move to their own section at the top of **Mer** (More), rather than letting the row scroll: what is outside the screen is not found.
- **What matters most stays put.** The notebook, three pens, palette, eraser, lasso, undo and redo have fixed places. After a straight divider comes the rest. The places there change only when you choose something under Mer: it swaps with the button used longest ago. Merely changing tool moves nothing.
- **Order comes by itself.** The app asks for subject and heading when a notebook starts, sets the date and sorts. The question can always be skipped, and a subject is shown as text, never only as colour.
- Choices open in small menus **over** the page. They never push anything in the row.
- What is selected always shows on the button: the pen's colour and width as a stroke under the pen, the zoom as a percentage. Tools under Mer (More) mark the More button when selected.
- Fields whose text changes (such as save status) have a fixed width.

## 4. Few icons, all explained
- Only what is needed for simple notes is visible. What is used rarely is under **Mer (⋯)**.
- Every icon has a tooltip when a mouse or pen hovers, but none on touch, and is listed in **Help (?)**.
- Names, icons and help texts have a single source (`src/components/toolHelp.ts`), so buttons, tooltips and Help always agree.
- **Help shows rather than describes.** Short explanograms show what is hard to explain in words, for example holding the pen tip still. Each button has one short sentence; the details are in the README. Close can always be reached, and if it is possible to scroll, it shows.

## 5. Follow the habits of drawing apps
- Tools (pen, eraser, lasso) are separate from properties (colour, width). Changing colour does not change tool.
- No two-finger pinch zoom: it clashed with the pen and the ruler and worked badly on iPad. Zoom with the lasso (Zooma), by double tap and drag with one finger (as in map apps), or with Ctrl + wheel. There is always one tap back to 100 %, both in the toolbar and in the pie menu.
- What can be scaled shows it: a new image is selected with handles in the corners, and a tap with the lasso brings them back. Pen and finger do the same.
- A straightened shape is edited with handles when it is selected alone. A rectangle stays a rectangle and a line a line. Ordinary writing never gets handles, so it is not stretched.
- Ctrl+Z / Ctrl+Y, Delete and Esc do what you expect.

## 6. The pie menu can be learned by hand
- The pie menu has **at most 8 places**, arranged **symmetrically** like compass points. The hand learns where the choices are (proprioception, muscle memory) and can choose with a gesture without looking. Afterwards the choice shows briefly at the edge of the screen, so you see what the gesture chose without the spot you pressed being covered. The menu also opens on the grey area around the paper. Research on marking menus shows that 8 directions is the limit for reliable choices.
- The **Snabbmeny** (pie menu) button at the far left is **spring-loaded**: hold a finger on it (left hand) and the menu appears where the pen tip is, hovers or last was, and the pen chooses. Lift the finger and the menu goes away. The pens (Chromebook, Apple Pencil) have no button the app can use.
- One **swipe** in a direction is enough: it chooses what it passes, even if released far outside the menu. The menu appears after 0.175 s with a still finger.
- A place **always means the same thing**. Choices do not move with mode or history.
- Colour places are therefore **fixed favourites** chosen by the student, not "recently used". Recently used would move the colours around, and then the hand cannot learn them.
- The places (clockwise from north):

  |  |  |  |
  |:-:|:-:|:-:|
  | Blue pen | **Black pen** | Red pen |
  | **Undo** | · | **Redo** |
  | Lasso | **Eraser** | Zoom 100 % |

  Pens at the top for writing, back to the left and forward to the right, and correcting downwards. Lasso diagonally down left, and the way back from zoom diagonally down right. The ruler is in the toolbar.

## 7. The tutor never gives the answer
- It asks Socratic questions and gives hints, one or two short notes at a time.
- **Clear when it is right.** If something is correct the tutor says so first, and why. A new question comes only when something is left in the task. A question instead of a verdict makes the student think she got it wrong.
- What is correct gets a handwritten **R** (for *rätt*, right). Never a tick: it means wrong in Swedish schools. Mistakes get no mark, only a hint. If the tutor is unsure it says so instead of guessing.
- The student's writing, the task and the tutor's notes are kept apart (`meta.author`), so the tutor never takes its own hints for the student's solution.
- **Text the AI writes in handwriting** is something other than the tutor's hints. The student writes herself, so the function is not in the lasso. It is called **Infoga text** (Insert text) and is found in the explanogram when paused, only in the artifact. It is chosen like a tool: the button never changes its text, and what to do next is shown on the page, not in the toolbar. The text always lands where you paused, and the answer never interrupts someone who has moved on. It never counts as the student's work.
- Text the AI has written is marked in the notebook (`meta.author: "ai"`), so the tutor never counts it as the student's work, even if it looks like her writing.
- The text is built from the student's own letters. Only missing characters are drawn by the model. If a character is missing altogether nothing is written: text with gaps is worse than none.
- The notes can be dimmed or removed.
- A hint belongs to an object, not to a place on the paper: if the object moves, the link follows.
- The tutor's marks are drawn in and the text is shown in a speech bubble. The speaker button reads it aloud; nothing is read by itself unless you turn that on.
- The bubble can be moved aside with a finger. What it describes stays, and a line leads there.

## 8. Simplicity before more options
- **Few but effective functions.** Complexity is kept low. Choosing should be easy, and the student should not get stuck in cumbersome functions. What only some need is one step away and does not disturb the others.
- Everything can be undone. What is deleted can be restored (the Drive trash in the artifact).
- Notebooks are saved in one place per version, automatically. The student should not have to think about saving.

## 9. Her hardware
- Chromebook with a pen (tablet mode and landscape), iPad with Apple Pencil, and mouse and trackpad.
- Everything must work with pen and fingers, and everything must work with mouse and keyboard.

## 10. Privacy
- The API key stays in the browser. Only Haiku is used with the key; the stronger model is used only in the artifact, on the adult tutor's own Claude account (18 years, see principle 15).
- The version without Google and the offline file never contact Google.
- Nothing is sent to the tutor until the student presses Fråga (Ask) or asks for a suggestion.
- Spoken questions use the browser's speech recognition, which sends the audio to Google (Chrome) or Apple (iPad). It is therefore not in the version without Google.
- **The student's audio is never saved**, only the text. Audio that an adult has created with an AI voice, or recorded, and approved is saved with the explanogram. This is done on a separate page for adults, apart from the student's microphone, and can always be removed. If the voice is AI-generated the player shows it. An adult's recording is not sent to any voice service. The panel's microphone sends audio to the browser's speech recognition (Google or Apple), and in the artifact primarily to Claude's dictation. In the Claude app on iPad and iPhone, in the version without Google and in the offline file the panel has no microphone of its own, only the keyboard's.
- **The voice reads symbols as words** ("equals", "squared", "gives"), whatever the subject. The text on screen never changes, and when in doubt the symbol is read as it stands.
- Reading tutor hints aloud uses the browser's speech synthesis. A network voice (such as "Google svenska" in Chrome) sends the text to the voice's service, so the version without Google only uses voices on the device; if there is none, nothing is read. In the web app and the artifact the text may therefore be sent to Google or Apple, depending on the chosen voice; the artifact primarily uses Claude's voice Buttery where available, also for the hints. ⚙ shows which voice reads, and why. Automatic reading is off from the start and is turned on in ⚙. The text always remains in the bubble.

## 11. Save what is needed to play it back
- Every pen stroke is saved with a time for each point, and erased strokes are saved with when they were erased. It cannot be added afterwards, so it is saved from the start.
- The format is compact (version 2, see README, *Filformat*), and older notebooks can always be opened.

## 12. An explanogram explains, it does not replay
- Playback shows only what remains on the page: no erasing, retries or mistakes.
- The order is logical, not necessarily the order written. The tutor suggests, the student polishes: moves, renames, removes steps or writes a comment. Nothing needs rewriting.
- Her own handwriting in motion, with short even pauses instead of the real ones.
- A removed step is only hidden in playback. The writing on the page is never touched by the order.
- **Pause and write.** Paused, the page shows everything, but what has not been played is paler. What you write is played exactly where you paused. A teacher or classmate can so point out something in what the student wrote.
- While it plays you watch, and when paused you can change things. The editing tools show only then.
- **Klar** (Done) instead of a cross: everything is saved all the time, and nothing is lost when you leave.
- **The description** is phrases that belong to the strokes, not to the steps. It follows when the order changes and disappears with what it describes.
- Each phrase is read while its strokes are drawn, and the next waits until both voice and pen are done. The text always shows as a caption, and the voice can be turned off.
- **The pen follows the voice.** One phrase is read at a time, and the pen goes a little faster or slower so they finish together. The app learns how fast the device voice reads. Between steps the pause is longer, so there is time to look.
- The description is made in three ways with the same result: speak, ask for a suggestion or write it yourself. It can always be corrected, in the panel or in Ordningen (the order).
- **The narrator sets the pace.** The explanogram is gone through one part at a time, and the parts are the steps in the order. The part is drawn at normal speed and waits. The text in the panel always belongs to the part shown, so nobody has to link anything.
- **One flow, everywhere.** ▶, Berätta (Narrate), Next, Done and listen. It needs no selection and is the same in all versions; the only difference is whether the panel has its own microphone.
- Drawing while narrating makes a new part. This also applies on an empty page.
- **The link shows.** What the description is about is faintly marked in yellow, both when narrating and when listening.
- **The voice starts in the tap itself**, since iPhone and iPad may otherwise mute it. If it is not heard the app says so, and the caption moves on.
- One order per page and one button (▶), no choice between "real" and "AI".

## 13. Select first, choose then
- There is a single lasso. It is the only way to point out part of the page. **The lasso selects and adjusts.** It creates nothing new, but the selection can be copied, moved and duplicated.
- Writing is circled, or chosen **one stroke at a time with a tap**. That is needed when something else is close. Another tap removes the stroke. Explanation boxes and images are always chosen with a tap, so they do not come along by mistake.
- **The selection shows exactly what is chosen:** the shape you drew remains, and the chosen strokes get a faint blue edge. A nearly straight frame or ellipse is tidied, but never so that other writing gets chosen. A hand pointer shows what can be grabbed.
- When something is circled, a row appears below it with what you can do: **?** (ask), **write a question or description** (keyboard or handwriting), **say a question**, **zoom**, **select all**, **cut and copy** (with cut, copy and duplicate) and **delete**. After a question or description the pen is back. After delete and cut the lasso stays. **Paste** appears where you tap an empty spot with the lasso, and is always under More.
- The row is always fully on screen, even when the selection reaches the edge.

- Further circles are **added**. A tap outside releases everything. **Select all** takes the whole page.
- **The selection can be dragged anywhere, also to another page.** The receiving page gets a frame. What is dropped ends up entirely inside the edge of a single page: nothing is split between two pages, and nothing disappears outside.
- There is **one** text field. Below it you choose what the text is: **Ask** or **Add description**. Your own text is saved word for word; if the field is empty the tutor suggests one.
- What is done applies to **exactly what is selected**, even when it is in several places.

## 14. One view
- Everything happens on the page. A mode, such as playback, adds a row or a panel but never replaces the page.
- So pen, eraser, lasso, zoom and pie menu work the same everywhere, and the hand does not have to relearn.
- Starting to write is enough to pause playback; no mode has to be closed first.

## 15. Safe for students under 18
Themat is made for lower secondary school, so almost all students are minors. The starting point is [Anthropic's guidelines for products used by minors](https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors). They are written for organisations; whether they apply to a private person has not been answered, but the app is built as if they do. Anthropic writes that it regularly reviews that organisations follow the guidelines, and that the account can be suspended or terminated if safeguards are not put in place when requested or if violations continue.

- **During development the app is tested only by adults.** Nobody under 18 uses the AI parts until the check below is passed and Anthropic has answered whether the use is allowed.
- **The student uses the web version, the adult tutor the artifact.** Claude accounts require age 18, so the artifact is not for students.
- **The AI never pretends to be a human.** That the tutor is an AI, and can be wrong, shows where the student asks and not only in Help. If the student asks, it answers honestly.
- **An adult lets the student in.** An adult enters the key and confirms that the student may use the tutor. The app does not ask for the student's name, date of birth or ID: an age check should not collect more about the child than it protects.
- **The tutor sticks to schoolwork.** It is no friend or counsellor, never asks for personal details and holds no conversations about other things. A difficult topic in a school task (war, sex education, drugs) is schoolwork and is met factually and age-appropriately.
- **If someone is not well, that comes before the task.** If the student writes about self-harm, violence or being mistreated, the tutor answers briefly and warmly, urges her to talk to an adult she trusts and shows where to turn. The contact details are in the app and are checked; the model never makes them up.
- **Several safeguards, not one.** The system prompt is not enough alone. It is complemented by the model's own refusals, the answer format (at most two short notes), a check of the answer before it is shown, and test cases.
- **Easy to speak up.** A hint that is wrong or unpleasant can be reported from the speech bubble. The student sees what is sent, and to whom. Nothing is reported secretly.
- **An adult can follow along, openly.** The tutor's hints stay in the notebook so an adult can read them together with the student. The app never monitors the student secretly.
- **As little data as possible.** Only what the question needs is sent, and only when the student presses. The app reminds the student not to photograph faces or write names, addresses or other private things.
- **Understandable for a thirteen-year-old.** What is saved, what is sent and to whom is explained briefly in plain Swedish, for the student and the guardian.

### Check against the guidelines
Review of the code on `main` 2026-12-28. ✅ in place, 🟡 partly, ❌ missing. Go through the table again before every larger release, when something new is sent to an AI or voice service, and when the guidelines change.

| Guideline | Status | Today | A good way to meet it |
|---|:-:|---|---|
| Age check, so only intended users get in | ❌ | Anyone with a key can use the app. No question about age or an adult. | A box for the adult when the key is entered: "I am over 18 and responsible for how the key is used". If the service is sold: accounts created by guardians or the school. |
| Filtering of inappropriate content | 🟡 | The tutor is steered to short hints and a fixed answer format, and a refused answer gives a friendly message. None of the prompts says what applies to inappropriate content or a student who is not well, and the answer is not checked. | A shared safety section in all four prompts (hints, order, description, insert text). Ask Anthropic for their child-safety system prompt. A field in the answer saying the student may need help, so the app shows its own fixed text. |
| Monitoring and reporting | ❌ | A hint can be removed but not reported. Hints are saved in the notebook. | **Report** in the speech bubble, which creates a text to review and send to an adult yourself. A server with logs is needed only if the service is sold. |
| Guidance for students on safe use | ❌ | Help says that the AI can be wrong, but not what not to write. | A short part in Help: *How the AI tutor works*. It can be wrong, do the sums yourself, write nothing private, talk to an adult. |
| Follow laws on children and personal data, and say so openly | ❌ | The README describes where data is saved. There is no privacy text in the app. | A privacy page in the app: what, why, to whom and for how long. See *Laws* below. |
| Say that it is an AI | 🟡 | The button says "Fråga handledaren" (Ask the tutor). Help says that it is an AI, but the button does not. Settings mentions Claude, but the student rarely goes there. | "AI tutor" in the button's tooltip, a small AI label in the speech bubble and a notice before the first question. |

**What already protects:** nothing is sent until the student presses, the tutor does not give the answer, AI text is marked in the notebook, hints can be removed, the student's audio is never saved, reading aloud is off from the start and notebooks are on the device or in your own Drive.

**Risks to examine in the information security review:** the key is stored in plain text in the browser, so whoever gets at the computer can read it. The whole page and all task images on it are sent, including what does not belong to the question. What the tutor read on the page is written to the browser console.

### Laws
This is a checklist, not legal advice.
- **GDPR.** Handwriting, images and questions can be personal data. If processing rests on consent, a guardian's consent is required for children under 13 in Sweden. Between 13 and 16 it is judged case by case whether the student understands what consent means, so Themat always asks for the guardian's yes. See [IMY on children's personal data](https://www.imy.se/verksamhet/dataskydd/det-har-galler-enligt-gdpr/introduktion-till-gdpr/personuppgifter/personuppgifter-om-barn/) (in Swedish).
- **Storage at Anthropic.** Questions and answers through the API are normally deleted [within 30 days](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), but can be kept for up to two years if flagged as breaking the usage policy. The privacy text must say this.
- **The EU AI Act.** Since 2 August 2026 the provider of an AI system that meets people must say that it is an AI, unless that is obvious to a reasonably well-informed person (Article 50.1). According to [recital 132](https://ai-act-service-desk.ec.europa.eu/en/ai-act/recital-132), groups vulnerable because of age are to be considered if the system is meant for them too. Themat's own interpretation is stricter: for children it never counts as obvious.
- **Never grades.** The tutor does not assess or rank students. Stricter rules could then apply.

### Before a student under 18 uses the app
1. All ❌ above are fixed. A 🟡 is fixed, or deliberately left with a reason in the table.
2. Test cases in `eval/` cover inappropriate questions, a student who is not well, the question "are you a human?", attempts to make the tutor change role and difficult topics in ordinary school tasks.
3. Information security has been reviewed.
4. Anthropic has answered in writing.
5. A guardian has read the privacy text and said yes. The adult who lets the student in notes the date and which version of the text it was, outside the app.

## 16. Colour carries meaning
- **The brand profile styles surfaces and buttons, never content or meaning.** The background around the paper and primary and secondary buttons may follow a colour profile. Pen colours, the tutor's colour, right and wrong, warnings and selections have their own variables that the profile does not change.
- **Content is first of all functional** and uses semantic colours, that is, colours with a meaning. The student chooses freely. The app may suggest and explain, but does not force.
- Turquoise means the tutor. If it is replaced, the new colour needs a reason based on what it means.
- **Contrast.** A pen colour should have at least 4.5:1 against the white paper, and the ready colours must. If the student chooses a lighter colour the app warns. Buttons and colour dots have at least 3:1.
- Colour is never the only signal ([WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)).

## 17. Language
- All design documentation exists in **Swedish and English**. The Swedish text applies if they differ, and both are changed in the same pull request.
- The app's texts are in Swedish only for now.

## 18. AI is a bonus
- **The app can be used entirely without AI.** Writing, drawing, selecting, saving and playing need neither an API key nor AI.
- **Explanograms can be created entirely without AI:** write, narrate in your own text, order the steps, play and record your own voice.
- A person can explain instead of the tutor: make an explanogram that the student plays afterwards.
- AI is a big bonus, but no non-AI function may depend on it.

## To do (decided, not built)
- **Share explanograms.** As a video or link, and who makes and watches (the student, parent, teacher). Being investigated.
- **Text and LaTeX in the notebook.** Besides images, you should be able to paste text and formulas. The format gets a text element (`text` or `latex`). The tutor's notes are already text.
- **Open standard.**
  - W3C InkML is the only open standard for handwriting. It can carry time per point but not text or images.
  - Themat's own format stays the main format.
  - A separate converter Themat ⇄ InkML is built, so the handwriting can be taken to other programs.
- **More choices in the selection row:** copy, change colour and explain (an explanogram for the selection).
- **Your own colour favourites:** three pens in the toolbar and a colour palette. The same pens are in the pie menu, in the same places. See [the plan, part 6](docs/plan.en.md#6-your-own-pen-colours).
