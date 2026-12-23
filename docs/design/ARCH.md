# Arch: Waddle's design language

This is the only design language of Waddle. It covers the brand, the terminal, the desktop client and everything added later. If a feature does not fit it, change the feature.

Reference: `brand/01-arch/` (page, assets, screens). Terminal tokens in code: `src/ui/theme.ts`.

## 1. Idea

A penguin from the front: one arch for the back, a smaller one for the belly, a beak. Two tones, one shape, a lot of empty space. The screen is mostly black. What is on it is there because someone coding needs it now.

## 2. Tones

Black, white and grey carry everything. State is shown by brightness. Hue is a signal with a short list of meanings, see section 3.

| Token | Dark (default) | Light | Use |
|---|---|---|---|
| `bg` | `#0c0c0c` | `#f5f5f5` | background |
| `ink` | `#f1f1f1` | `#171717` | text, active state, cursor, send button |
| `dim` | `#838383` | `#666666` | everything secondary |
| `line` | `#313131` | `#d1d1d1` | 1 px borders |
| `panel` | `#1a1a1a` | `#e8e8e8` | selected row, your own message |
| `lift` | `#242424` | `#e0e0e0` | the list above the composer and the note about a new version |
| `soft` | `#b4b4b4` | `#474747` | secondary text on `lift` |
| `shade` | 28 % ink | 20 % ink | second tone of the logo only |

Active = `ink`. Inactive = `dim`. Selected row = `panel` behind it, text in `ink`. Primary button = `ink` fill with `bg` text. Errors are `ink` and say what happened; there is no red.

`dim` is the weakest tone allowed for text: 5:1 on `bg` in both modes. Dark is the default. Light turns the same tokens around and nothing else; a tone is never written as a literal outside the token list, so a screen needs no second drawing.

## 3. Signals

Color answers one question at a glance: where does my data go, how full is it, what does it cost, how hard is it working, which agent speaks. Code has it too. It is never used for buttons, headings, icons, backgrounds or decoration, with one exception: the sign of a pull request.

| Token | Dark | Light | Means |
|---|---|---|---|
| `cloud` | `#d18a2c` | `#95590a` | Cloud: sent as written |
| `mask` | `#4a8fe0` | `#2266b8` | Mask: personal data stays here |
| `local` | `#2f9e78` | `#1a7355` | Local: stays on this machine |
| `violet` | `#a06be0` | `#7a48bd` | plan mode, high effort |
| `rose` | `#e0607e` | `#bd3a5b` | almost full, limit reached, failed, bypass mode |

The first four, in this order, were checked for color blindness on `bg`. Charts use them in this order and never add a fifth.

- Context rings, from the core outward: rules `cloud`, notes `mask`, recent turns `local`, older turns `violet`, free space `line`.
- Effort: off and minimal `dim`, low `local`, medium `mask`, high `violet`, xhigh `cloud`, max `rose`, agentic is all of them moving (the aurora).
- Mode, in this order everywhere: plan `violet`, ask `ink`, auto `cloud`, bypass `rose`. In the composer the word Bypass is `rose` too, also in the terminal, because it has to be seen without looking for it.
- Usage: each provider keeps one tone in every chart: Claude `cloud`, Gemini `mask`, ChatGPT `local`, anything else `violet`. This machine costs nothing and is not in the price chart.
- Pull requests: open `local`, merged `violet`, closed `rose`, draft `dim`. Added lines `local`, removed ones `rose`.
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
- The wordmark is one color. The two d stand side by side, like birds in a row.
- One logo per screen. In the app it is the wordmark, 16 px high, in the first row of the left side. In the terminal the wordmark stands on the empty screen and scrolls away with the conversation.

## 7. Parts

**Composer.** The one framed object on the screen. Square corners. Text on top; below it a bar with the model and mode on the left, and `Cloud  Mask  Local` and a filled square send button on the right. The active privacy level is `ink`, the others `dim`.

```
┌──────────────────────────────────────────────────────────┐
│ █                                                        │
│                                                          │
│ Claude   ask                      Cloud  Mask  Local  ↑  │
└──────────────────────────────────────────────────────────┘
  ~/waddle                                              0%
```

**Status row.** Under the composer, `dim`: folder on the left, context used on the right. Nothing else.

**List.** Commands, models, checkpoints, tasks and ledger entries are all the same list. It opens above the composer, two columns: name in `ink`, one short description in `dim`. It lies on `lift`, without a frame, so that it never reads as part of the conversation behind it; there the description is `soft`. The selected row gets a lighter tone across the full width. The names share one column, as wide as the longest and at most half of the list, so a long name never pushes away what stands next to it. At most eight rows; more scroll. A hit from an old conversation is the title and a short piece of it, the words you typed in `ink`; it opens at that message.

**Question.** A permission prompt is a list too, with a 2 px `cloud` line at its left, because it waits for you: one line that says what will happen, then the choices. The safe choice is always there. When the agent needs you to choose, it asks in the same place: one question at a time with up to four answers and room for your own words, `1 of 3` at the right and Back when there are more. Where several may be picked, a small square box stands in front of each. What you answered stays in the conversation as question and answer.

**Message.** Yours sits on `panel` at the right edge, at most 620 px wide. The answer is plain text on `bg`, at the left. An agent answers at the left too, under its drawing and name. No timestamps. On hover, copy and reply stand under it in `dim`. A reply puts the first lines, as they read and without Markdown, into the composer with a 1 px `line` at their left, and it stands the same way on your message. What you write while an agent works waits at the end of the conversation as one row, with Send now and a cross. Text comes in from its start to its end: each new word fades in within 260 ms, at the speed the model writes.

**Greeting.** An empty session has one question above the composer, "What are we building", with your name, and under it the folder, the branch and what changed, in `dim`; without a folder that line is left out. Above it a penguin made of characters turns slowly in `dim`, drawn from its shape on every frame, never a video. It stands still with "Reduce motion" and rests while the window is hidden. All of it goes with the first message.

**Answer.** Markdown, set like a page: headings one step larger at most, 0.6 lines between points, the marker of a list in `dim` and hanging, a tick box as a small square, a table with 1 px lines between its rows only. Code stands on `panel` with its language in `dim` at the top right, which becomes Copy on hover; a shell block also has Run in terminal. Output that is no code stays in one tone.

**Grey hint.** The empty composer holds one grey line: what you will probably write next, if something points to it (changes, failed tests, a question), or else `/ for commands, @ for files`. Tab takes a guess. Rules on this machine decide it, no model is asked.

**Tool call.** One line in `dim`: a square, the tool, its target, and at the right what came of it (`+3 −1`, `+3 −1  2 errors`, `12 lines`, `failed`). While it runs it is `ink` and breathes. When it is done the row stays `dim` and only its square tells how it went: `local` as expected, `cloud` when something is missing or was cut short, `rose` failed. Output opens below it. Diffs are in the code font: added lines with a 2 px `local` line and `+`, removed ones at half strength with `rose` and `-`. They stay folded; a click opens them. What the check of the code found after an edit stands under its diff as plain output.

**Picture and paper.** What the agent looked at or made, a screenshot, a picture, a PDF, stands in the conversation as a square-cornered picture at most 320 px wide, or as one row with its name. A click opens it at the right.

**Command box.** A command the agent cannot run itself: one line why, the command as a code block, Run in terminal and Skip. It runs in the terminal at the right, where you can answer it, and the agent reads what came out after the guard.

**Key place.** A piece of code the model shows because it matters: one line that says what was decided, one or two sentences on why, then the file with its line and at most 24 lines of code. A 1 px `line` on the left holds it together. At most a few in one answer, never styling or boilerplate.

**Comment on a line.** In Changes, a click on a line (or arrows and Enter) opens a field with a 1 px `line` border right under it. Enter keeps the comment, which then sits on `panel` like everything you say. A click changes it, a cross on hover takes it away. While there are comments, one filled button takes the place of the others at the bottom and sends all of them as one message.

**Work in progress.** The last line of the conversation: a breathing square, what happens now and for how long. It turns `cloud` when Waddle waits for you. No spinner art.

**Cockpit (desktop).** Three columns split by `line`. Left, 248 px, 200 to 420 by dragging its edge, folds away with `⌘B`: one row with the window's buttons, the wordmark and the fold icon; right under it search on `panel`, new session, context, extensions, scheduled tasks, projects, and at the very bottom the profile with inbox and settings at its right. Middle: a top bar with the title, the step the agent is on and the time left; the conversation; the composer. Right, 340 px, as wide as you drag it, can be closed: one utility at a time out of overview, context, changes, files, terminal, browser, phone, GitHub, usage, people, this machine and plugins, chosen by a row of icons. Under 640 px the left side folds by itself, and opening the right side folds the left one when the conversation would keep less than 420 px.

**Projects.** A folder you added is a project and holds its sessions. A new session never adds one by itself. Sessions without a folder stand under Sessions, those from folders that are no project under Other folders. The heading has a plus for another folder. A project row is a small arrow, the name of the folder and, on hover, a plus for a new session there; a click folds it. Under it a 1 px `line` runs down from the arrow with a short branch to each session, so what belongs together is seen without reading; it ends at the last one. A folded project keeps the sign of its most urgent session at the right. Pinned sessions stand above the projects under their own heading. A session on its own branch stays under its project, with the branch in `dim`. Drag a project by its row to change the order, and its sessions go along; Up and Down in its menu do the same. You can give a project one of the five signal tones from its menu, a row of small squares: it colors the arrow, the line to the sessions and a square before the name, and nothing else. It is a mark of yours and has no meaning.

**Another machine.** A machine you reach over SSH has a heading of its own under your projects: an icon of two stacked boxes, its name, and on hover a plus for a project there. Its projects follow as any others do. Nothing more while it is connected; three small squares while it connects, a `cloud` square when it does not answer, a `rose` one when it did not take your key, each with one `dim` line under the name. A session there has the same icon and name in the bar after its title and in the status row, always, so that you see where a command will run; a pinned one has the icon at its end. The card that adds one says what will be put there before you do, and a folder there is chosen in a card of the same kind: a path to type in and the folders below it.

**A context each.** When a friend writes in a context of their own, a grey line says so where it starts. What the others did since then is one grey line above the answer ("Ada changed src/limit.js"). In People their row gets "Their session", a plain word that opens it.

**Skills of a project.** The first time, a question lists them by name and one line each. On Extensions, Added, one switch is for the whole project and the skills follow as rows without a control.

**Typed answers in the terminal.** When a list needs words (a name, a folder, a number), they are typed into the composer itself, with the question as its grey text. No second frame.

**Session row.** The mark of the provider in its tone, the title, and at the right what it is doing: three small squares taking turns while it works, a breathing `cloud` square when it waits for you, a still `local` one when it finished and you have not looked, a `rose` one when it failed. Nothing when there is nothing to say. The provider marks are the providers' real logos as one flat shape in their tone, 14 px, stored in `src/app/web/logos.js`; never redraw them and never fetch them while the app runs. On hover three dots, or a right click, open the list right under the row, not above the composer: rename, pin, move, fork, own branch, delete. A new name is typed in the row itself. Delete asks once and moves the session to the Trash.

**Pull request.** A sign of two lines and circles, 16 px, whose shape says the same as its tone: an arrow for open, a dashed line for a draft, a joining line for merged, a cross for closed. In a list it stands before the title; under the title in `dim` the number, `+55 −21`, and at the right the checks with their square: `1/3`, or `checks failed`. The open ones come first. The overview shows five, the GitHub panel all. In the left side the sign and the number stand at the end of a project, for the branch the folder is on, and at the end of a session on its own branch. At Local nothing asks GitHub until you open the panel.

**Overview.** The first utility at the right: small versions of the others, split by `line`. You choose which and in what order. A name opens the whole one. Steps is the agent's own to-do list, and it stops when the agent is stopped. In the bar above them a short piece slides through the step at work; it keeps its place when the panel is drawn again.

**Order.** A list you arrange: grip, name, a note, arrows on hover, a switch. For the overview and for the accounts.

**Limits.** One bar per limit of an account, in the provider's tone, `rose` from 80 %. Name at the left, percent and when it starts again at the right.

**Scheduled.** A page over the middle and right columns, without sections: one row per task with when, where, the last run and a switch.

**Agents.** Five penguin species in `src/app/web/species.js`: the arch of the logo with the marking the species is known by, in the species' signal tone, 18 px or larger. Emperor leads and reviews, Macaroni builds, Rockhopper tests, Gentoo finds, Little does small jobs. Each works by a prompt of its own and with the rights of the session; it can only be switched on or off. An agent is shown by its icon and species name; in the overview the name stands under the icon. The arch has no line at its base.

**Level box.** Agents grow with the work they finish, up to level 50. The number stands in a small square box under the penguin, 10 px, tabular. Its frame changes every ten levels: a 1 px `line`; corners in the bird's tone; the whole line in it; two lines; a light that runs along them; at 50 all five tones. The names are Hatchling, Fledgling, Swimmer, Diver, Deep diver and Legend. It stands in the conversation, the overview, People and agents and Settings, with a 2 px line for the way to the next level. Friends in a shared session see it. A few squares fly off when a level is reached. Never around a profile, and off with one switch.

**Your level.** The average of your five agents, rounded down. The same box, in your own tone: under your penguin in the conversation, next to your name at the bottom left, and on your profile with the way to the next one. It has a switch of its own.

**Huddle (context).** Nested arches like the logo, the core in the middle: rules, notes, recent, older. The size of an arch is its share. Rules are the system prompt, the tools and your files. Under it stands the limit at which older turns are compacted, one of the steps or a percentage you type, and one button, Compact. Or one bar from left to right with the same four parts, if you prefer; the switch stands above it.

**Files (context).** A page over the middle and right columns: what goes with every request, in three groups, You, System prompt and Project. The files on the left, the text of the chosen one on the right, with Save and Delete. Delete asks once and moves the file to the Trash.

**Inbox.** A page behind the icon between the profile and settings, with a `cloud` square on it when something is new. Invitations first, each with Join and Decline, then the news of Waddle itself, title and date, one text open at a time.

**Invite code.** On the profile: your code with Copy and New code, a field for the code of a friend, and the friends you have. With a code a friend can call you into a session from People; the invitation waits in your inbox. Both have to be on one network. A message of a friend stands at the right like yours, with their penguin and name.

**Settings.** A page over the middle and right columns: sections on the left, rows on the right. A row is a name, one line of help in `dim`, and the control at the right edge. A switch is a 28 by 16 px square-cornered box with a square in it. App holds what belongs to the program and not to the work: appearance, language, updates, data. A button that removes data asks once more in its own place. Models lists the servers elsewhere as rows too: the name as you gave it, below it how many models it has or why it does not answer.

**Guide.** The first time a screen opens, it is dimmed and its parts are framed in `ink` one after another with one sentence each. `?` shows it again.

**Setup.** The first start only: name and penguin, a model, the privacy level, a folder. One question per page, on empty black, with the wordmark above it.

**Draft check.** While you type, the bar under the text names what the guard finds, with the square of the level: "email, IBAN stay here".

**Effects.** A 1 px line runs over the composer when the mode, the level or agentic effort changes. At agentic the border of the composer turns through all signals (the aurora). Agentic, Cloud and auto or bypass together let it snow. All of it can be switched off.

**Things a penguin hides.** Three, never explained in the interface: `noot noot` slides one over the composer, seven clicks on the wordmark hatch an egg, `/march` (or the old cheat code) sends all five along the bottom of the window. They use the species drawings, last under ten seconds, block nothing and reach no model.

**Attachment.** What goes with your message stands inside the composer, above the text, one after the other: a small square picture, or the name of a file or folder on `panel`. A cross on hover takes it away. Dropping something anywhere on the window adds it here. In the conversation the same row sits on your message.

**Files.** The folder as a tree in the right side: an arrow and a name. A file opens in place, as a path you can walk back. Pictures, pages, Markdown and tables are shown as what they are, the rest as code.

**Terminal.** Text on `bg` with no frame. A program's colors become ours: red `rose`, green `local`, yellow `cloud`, blue and cyan `mask`, magenta `violet`, the rest grey. Nothing from it reaches a model until you choose To the prompt, and then it passes the guard.

**Two side by side.** `⌘D` puts a second session or one utility to the right of the conversation, split by one `line` you can drag. The cross in its bar closes it. There are never three.

**Aim.** In the browser, a click on a part of the page picks it: a 1 px `ink` frame follows the pointer, and the part goes to the prompt as an attachment.

**Phone.** A list of simulators and phones, then the screen itself without a drawn device around it. A click is a tap. Under it one field to type and two buttons.

**Dictation.** A microphone in the bar of the composer. While it listens it breathes in `cloud`, because it waits for you, and the words appear in the field. Speech is turned into text on the Mac.

**Commit.** Under the changed files one field for the message, then the buttons. An empty message leaves the words to the agent. When a key is found in the changes, nothing is committed and it is asked once.

**Extensions.** A page like Scheduled with Discover, Added and Hooks. Discover is a catalogue in two columns: name, one line, Add. A click opens the row and says what it reaches or runs, which account it needs and where it comes from, before anything is added. Added shows servers and plugins with a switch, and for a server one line on how it stands: 12 tools, sign in, not reachable. A new one is off. The panel of a plugin fills the right side under a path you can walk back, in a box without network or access to the window.

**New version.** A note on `lift` at the bottom left, above the profile: which version is out, how much of it is loaded with a 2 px line, then Restart and Later. It is the only thing that comes up by itself, and Later closes it until the next start. While the left side is folded it stands above the composer, and only once there is something to choose.

**Notice.** One line above the composer, gone after five seconds. When there is something to do about it, Open stands at its end.

**Disk image.** The window that opens after the download, 680 by 400, black to the edges (`#000`, not `bg`). “Drag Waddle to Applications” and one `dim` note at the top left. Below, on one level, Waddle at the left and the Applications folder inside the arch of the logo, drawn as in the greeting; a 1 px line with the beak as its tip leads from one to the other. The names under the icons are part of the picture, in `ink`: Finder can only write them in black, and on `#000` its own are not seen. `mac/disk.mjs` holds the places, `brand/src/disk.mjs` draws the picture.

**Features (site).** Twelve equal boxes, three in a row, that share their 1 px lines. In each a small piece of the app in its own words and tones, 168 px high, then the name and one sentence. Under the pointer the box turns a little lighter and its piece moves once. Only here: the app has lists, not boxes.

**Footer (site).** A 1 px line, one sentence at the left and two short columns of links at the right. Under it the wordmark across the full width of the text, the last thing on the page, with the five agents standing on its letters, Little on the l. They land when you reach them.

## 8. Words

- Say what it does: "Back to a checkpoint", not "Time travel".
- The interface is written in English and shown in the language you choose. A text of the window is in `src/app/web/lang/` for each of them; names, code, paths and what people or agents wrote are never translated.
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
