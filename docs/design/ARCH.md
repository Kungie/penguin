# Arch: Penguin's design language

This is the only design language of Penguin. It covers the brand, the terminal, the desktop client and everything added later. If a feature does not fit it, change the feature.

Reference: `brand/01-arch/` (page, assets, screens). Terminal tokens in code: `src/ui/theme.ts`.

## 1. Idea

A penguin from the front: one arch for the back, a smaller one for the belly, a beak. Two tones, one shape, a lot of empty space. The screen is mostly black. What is on it is there because someone coding needs it now.

## 2. Tones

Black, white and grey carry everything. State is shown by brightness. Hue is a signal with a short list of meanings, see section 3.

| Token | Dark (default) | Light | Use |
|---|---|---|---|
| `bg` | `#0c0c0c` | `#f5f5f5` | background |
| `ink` | `#f1f1f1` | `#171717` | text, active state, cursor, send button |
| `dim` | `#838383` | `#7c7c7c` | everything secondary |
| `line` | `#313131` | `#d1d1d1` | 1 px borders |
| `panel` | `#1a1a1a` | `#e8e8e8` | selected row, your own message |
| `shade` | 28 % ink | 20 % ink | second tone of the logo only |

Active = `ink`. Inactive = `dim`. Selected row = `panel` behind it, text in `ink`. Primary button = `ink` fill with `bg` text. Errors are `ink` and say what happened; there is no red.

`dim` is the darkest tone allowed for text: 5:1 on `bg`. In light mode use it only at 18 px or larger, or use `ink`.

## 3. Signals

Color answers one question at a glance: where does my data go, how full is it, what does it cost, how hard is it working, which agent speaks. Code has it too. It is never used for buttons, headings, icons, backgrounds or decoration.

| Token | Value | Means |
|---|---|---|
| `cloud` | `#d18a2c` | Cloud: sent as written |
| `mask` | `#4a8fe0` | Mask: personal data stays here |
| `local` | `#2f9e78` | Local: stays on this machine |
| `violet` | `#a06be0` | plan mode, high effort |
| `rose` | `#e0607e` | almost full, limit reached, failed |

The first four, in this order, were checked for color blindness on `bg`. Charts use them in this order and never add a fifth.

- Context rings, from the core outward: rules `cloud`, notes `mask`, recent turns `local`, older turns `violet`, free space `line`.
- Effort: off and minimal `dim`, low `local`, medium `mask`, high `violet`, xhigh `cloud`, max `rose`, agentic is all of them moving (the aurora).
- Mode: ask `ink`, auto `cloud`, plan `violet`.
- Usage: each provider keeps one tone in every chart: Claude `cloud`, Gemini `mask`, ChatGPT `local`, anything else `violet`. This machine costs nothing and is not in the price chart.
- Agents: Emperor `cloud`, Little `mask`, Gentoo `local`, Macaroni `violet`, Rockhopper `rose`. Only the drawing and the name take the tone, what the agent says stays `ink`. A person's penguin is white until they choose one of the five.
- A signal is a word, a 2 px line, a 6 px square or a bar. Text in a list keeps `ink` or `dim` with a colored square next to it. The word is always there too, so nothing depends on seeing color.

**Motion.** 140 ms for things you touch, 260 ms for things that open, `cubic-bezier(.2,.8,.2,1)`. Things move from where they come from and by no more than 8 px. Numbers and bars glide. With "Reduce motion" everything is instant. Effects (aurora, snow) belong to the most extreme settings only.

## 4. Shape

- Radius 0. Everywhere: composer, buttons, menus, images, windows' inner parts.
- Borders are 1 px in `line`. No shadows, no gradients, no blur, no glow.
- A border is for something you type into or decide on. Lists, messages and headers have none.
- Everything is left aligned. Free space goes to the top right, not evenly around things.

## 5. Type

| Role | Font |
|---|---|
| Text, headings, wordmark | Outfit 400 / 500 |
| Interface in monospace | Reddit Mono 400 |
| Code | Geist Mono Highlight, theme 1 in our signals |

In a terminal the user's own font is used. Never bold for decoration, no italics in the interface, no all caps, no letter-spaced labels.

Code: comment `dim`, string `local`, number `cloud`, keyword `violet`, type `rose`, function `mask`, the rest `#d4d4d4`. The font finds these by itself; the palette is `--arch` in `app.css`. Where a terminal cannot do that, code stays grey.

## 6. Logo

- The mark is `logo-*`, the wordmark is `wordmark-*` in `brand/01-arch/assets/`. Use the files, do not redraw.
- The dot on the i is the beak and is half as bright as the letters.
- One logo per screen. In the app it is the wordmark, 20 px high, in the first row of the left side. In the terminal the wordmark stands on the empty screen and scrolls away with the conversation. One exception: the faint arch above the greeting, 1 px lines in `line`, no fill, gone with the first message.

## 7. Parts

**Composer.** The one framed object on the screen. Square corners. Text on top; below it a bar with the model and mode on the left, and `Cloud  Mask  Local` and a filled square send button on the right. The active privacy level is `ink`, the others `dim`.

```
┌──────────────────────────────────────────────────────────┐
│ █                                                        │
│                                                          │
│ Claude   ask                      Cloud  Mask  Local  ↑  │
└──────────────────────────────────────────────────────────┘
  ~/penguin                                              0%
```

**Status row.** Under the composer, `dim`: folder on the left, context used on the right. Nothing else.

**List.** Commands, models, checkpoints, tasks and ledger entries are all the same list. It opens above the composer, two columns: name in `ink`, one short description in `dim`. The selected row gets `panel` across the full width. At most eight rows; more scroll. A hit from an old conversation is the title and a short piece of it, the words you typed in `ink`; it opens at that message.

**Question.** A permission prompt is a list too: one line that says what will happen, then the choices. The safe choice is always there.

**Message.** Yours sits on `panel` at the right edge, at most 620 px wide. The answer is plain text on `bg`, at the left. An agent answers at the left too, under its drawing and name. No timestamps. Text comes in from its start to its end: each new word fades in within 260 ms, at the speed the model writes.

**Greeting.** An empty session has one question above the composer, "What are we building", with your name, and under it the folder, the branch and what changed, in `dim`. Above it stands the arch of the logo as a large, faint line drawing. All of it goes with the first message.

**Grey hint.** The empty composer holds one grey line: what you will probably write next, if something points to it (changes, failed tests, a question), or else `/ for commands, @ for files`. Tab takes a guess. Rules on this machine decide it, no model is asked.

**Tool call.** One line in `dim`: a square, the tool, its target, and at the right what came of it (`+3 −1`, `12 lines`, `failed`). While it runs it is `ink` and breathes. Output opens below it. Diffs are in the code font: added lines with a 2 px `local` line and `+`, removed ones at half strength with `rose` and `-`. They stay folded; a click opens them.

**Key place.** A piece of code the model shows because it matters: one line that says what was decided, one or two sentences on why, then the file with its line and at most 24 lines of code. A 1 px `line` on the left holds it together. At most a few in one answer, never styling or boilerplate.

**Comment on a line.** In Changes, a click on a line (or arrows and Enter) opens a field with a 1 px `line` border right under it. Enter keeps the comment, which then sits on `panel` like everything you say. A click changes it, a cross on hover takes it away. While there are comments, one filled button takes the place of the others at the bottom and sends all of them as one message.

**Work in progress.** The last line of the conversation: a breathing square, what happens now and for how long. It turns `cloud` when Penguin waits for you. No spinner art.

**Cockpit (desktop).** Three columns split by `line`. Left, 248 px, 200 to 420 by dragging its edge, folds away with `⌘B`: one row with the window's buttons, the wordmark and the fold icon; right under it search on `panel`, new session, scheduled tasks, context, devices, projects, and at the very bottom the profile with settings at its right. Middle: a top bar with the title, the step the agent is on and the time left; the conversation; the composer. Right, 340 px, 300 to 560 by dragging its edge, can be closed: one utility at a time out of overview, context, changes, files, terminal, browser, phone, GitHub, notes, usage, people and plugins, chosen by a row of icons. Under 640 px the left side folds by itself.

**Projects.** A folder is a project and holds its sessions. The heading has a plus for another folder. A project row is a small arrow, the name of the folder and, on hover, a plus for a new session there; a click folds it. Under it a 1 px `line` runs down from the arrow with a short branch to each session, so what belongs together is seen without reading. A folded project keeps the sign of its most urgent session at the right. Pinned sessions stand above the projects under their own heading. A session on its own branch stays under its project, with the branch in `dim`.

**Session row.** The mark of the provider in its tone, the title, and at the right what it is doing: three small squares taking turns while it works, a breathing `cloud` square when it waits for you, a still `local` one when it finished and you have not looked, a `rose` one when it failed. Nothing when there is nothing to say. The provider marks are the providers' real logos as one flat shape in their tone, 14 px, stored in `src/app/web/logos.js`; never redraw them and never fetch them while the app runs. On hover three dots open the list above the composer: rename, pin, move, fork, own branch, trash. A new name is typed in the row itself. The trash asks once.

**Overview.** The first utility at the right: small versions of the others, split by `line`. You choose which and in what order. A name opens the whole one.

**Order.** A list you arrange: grip, name, a note, arrows on hover, a switch. For the overview and for the accounts.

**Limits.** One bar per limit of an account, in the provider's tone, `rose` from 80 %. Name at the left, percent and when it starts again at the right.

**Scheduled.** A page over the middle and right columns, without sections: one row per task with when, where, the last run and a switch.

**Agents.** Five penguin species in `src/app/web/species.js`: the arch of the logo with the marking the species is known by, in the species' signal tone, 18 px or larger. Emperor leads and reviews, Macaroni builds, Rockhopper tests, Gentoo finds, Little does small jobs. An agent is shown by its icon and species name; in the overview the name stands under the icon.

**Huddle (context).** Nested arches like the logo, the core in the middle: rules, notes, recent, older. The size of an arch is its share. Or one bar from left to right with the same four parts, if you prefer; the switch stands above it.

**Files (context).** A page over the middle and right columns: what goes with every request, in three groups, You, System prompt and Project. The files on the left, the text of the chosen one on the right, with Save and Delete. Delete asks once and moves the file to the Trash.

**Devices.** A page like Scheduled: this Mac, then one row per paired Mac with whether it is there now, and its sessions under it. Adding one shows a code, once. An opened session stands in the left column under “On” and the name of that Mac.

**Settings.** A page over the middle and right columns: sections on the left, rows on the right. A row is a name, one line of help in `dim`, and the control at the right edge. A switch is a 28 by 16 px square-cornered box with a square in it.

**Guide.** The first time a screen opens, it is dimmed and its parts are framed in `ink` one after another with one sentence each. `?` shows it again.

**Setup.** The first start only: name and penguin, a model, the privacy level, a folder. One question per page, on empty black, with the wordmark above it.

**Draft check.** While you type, the bar under the text names what the guard finds, with the square of the level: "email, IBAN stay here".

**Effects.** A 1 px line runs over the composer when the mode, the level or agentic effort changes. At agentic the border of the composer turns through all signals (the aurora). Agentic, auto and Cloud together let it snow. All of it can be switched off.

**Things a penguin hides.** Three, never explained in the interface: `noot noot` slides one over the composer, seven clicks on the wordmark hatch an egg, `/march` (or the old cheat code) sends all five along the bottom of the window. They use the species drawings, last under ten seconds, block nothing and reach no model.

**Attachment.** What goes with your message stands inside the composer, above the text, one after the other: a small square picture, or the name of a file or folder on `panel`. A cross on hover takes it away. Dropping something anywhere on the window adds it here. In the conversation the same row sits on your message.

**Files.** The folder as a tree in the right side: an arrow and a name. A file opens in place, as a path you can walk back. Pictures, pages, Markdown and tables are shown as what they are, the rest as code.

**Terminal.** Text on `bg` with no frame. A program's colors become ours: red `rose`, green `local`, yellow `cloud`, blue and cyan `mask`, magenta `violet`, the rest grey. Nothing from it reaches a model until you choose To the prompt, and then it passes the guard.

**Two side by side.** `⌘D` puts a second session or one utility to the right of the conversation, split by one `line` you can drag. The cross in its bar closes it. There are never three.

**Aim.** In the browser, a click on a part of the page picks it: a 1 px `ink` frame follows the pointer, and the part goes to the prompt as an attachment.

**Phone.** A list of simulators and phones, then the screen itself without a drawn device around it. A click is a tap. Under it one field to type and two buttons.

**Dictation.** A microphone in the bar of the composer. While it listens it breathes in `cloud`, because it waits for you, and the words appear in the field. Speech is turned into text on the Mac.

**Commit.** Under the changed files one field for the message, then the buttons. An empty message leaves the words to the agent. When a key is found in the changes, nothing is committed and it is asked once.

**Plugins.** A page in Settings: name, one line, what it brings and runs, a switch. A new one is off. Its panel fills the right side under a path you can walk back, in a box without network or access to the window.

**Notice.** One line above the composer, gone after five seconds.

**Disk image.** The window that opens after the download, 680 by 400, black to the edges (`#000`, not `bg`). “Drag Penguin to Applications” and one `dim` note at the top left. Below, on one level, Penguin at the left and the Applications folder inside the arch of the logo, drawn as in the greeting; a 1 px line with the beak as its tip leads from one to the other. The names under the icons are part of the picture, in `ink`: Finder can only write them in black, and on `#000` its own are not seen. `mac/disk.mjs` holds the places, `brand/src/disk.mjs` draws the picture.

**Footer (site).** One row of links, and under it the wordmark across the full width of the text, the last thing on the page.

## 8. Words

- Say what it does: "Back to a checkpoint", not "Time travel".
- Three to five words per description. Sentence case, no full stop, no emoji, no exclamation marks.
- No taglines, tips or jokes in the interface, and one greeting: the one in section 7.
- Never show made-up numbers. Screenshots come from the real app at work on a sample project, with a stand-in model and fake data, and are named "Example session".
- Sound: two noots when it is done, one when it waits for you. Nothing else makes a sound.

## 9. Checklist for a new feature

1. Can it live in a part from section 7? Use that part. A new part needs a new entry here first.
2. Does it add a permanent element to the screen? Then something else has to go, or it becomes a command.
3. Only `bg`, `ink`, `dim`, `line`, `panel`, and signals only where section 3 allows them? Radius 0?
4. Can any word be removed?
5. Works with the keyboard alone, and at 80 columns or 390 px?
6. Compared next to `brand/01-arch/screens/`, does it look like the same product?
