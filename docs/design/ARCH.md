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

Color answers one question at a glance: where does my data go, how full is it, what does it cost, how hard is it working. It is never used for buttons, headings, icons, backgrounds or decoration.

| Token | Value | Means |
|---|---|---|
| `cloud` | `#d18a2c` | Cloud: sent as written |
| `mask` | `#4a8fe0` | Mask: personal data stays here |
| `local` | `#2f9e78` | Local: stays on this machine |
| `violet` | `#a06be0` | plan mode, high effort |
| `rose` | `#e0607e` | almost full, limit reached, failed |

The first four, in this order, were checked for color blindness on `bg`. Charts use them in this order and never add a fifth.

- Context rings, from the core outward: rules `cloud`, notes `mask`, recent turns `local`, older turns `violet`, free space `line`.
- Effort: off and minimal `dim`, low `local`, medium `mask`, high `violet`, xhigh `cloud`, max is all of them moving (the aurora).
- Mode: ask `ink`, auto `cloud`, plan `violet`.
- Usage: each provider keeps one tone in every chart: Claude `cloud`, Gemini `mask`, ChatGPT `local`, anything else `violet`. This machine costs nothing and is not in the price chart.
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
| Code | Geist Mono Highlight, theme 6 (grey) |

In a terminal the user's own font is used. Never bold for decoration, no italics in the interface, no all caps, no letter-spaced labels.

Code greys: comment `#828282`, string `#989898`, number `#cacaca`, function `#e8e8e8`, keyword `#ffffff`, type `#b2b2b2`, operator `#858585`.

## 6. Logo

- The mark is `logo-*`, the wordmark is `wordmark-*` in `brand/01-arch/assets/`. Use the files, do not redraw.
- The dot on the i is the beak and is half as bright as the letters.
- One logo per screen. Large only when the screen is empty; it scrolls away with the conversation.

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

**List.** Commands, models, checkpoints, tasks and ledger entries are all the same list. It opens above the composer, two columns: name in `ink`, one short description in `dim`. The selected row gets `panel` across the full width. At most eight rows; more scroll.

**Question.** A permission prompt is a list too: one line that says what will happen, then the choices. The safe choice is always there.

**Message.** Yours sits on `panel`. The answer is plain text on `bg`. No avatars, names or timestamps.

**Tool call.** One line: tool in `ink`, target in `dim`. Output below it in `dim`. Diffs show removed lines in `dim` and added lines in `ink`, with `-` and `+`.

**Work in progress.** One quiet word in `dim`. No spinner art.

**Cockpit (desktop).** Three columns split by `line`. Left, 248 px: wordmark, new session, sessions by folder, and at the very bottom the profile with settings at its right. Middle: a top bar with the title, the step the agent is on and the time left; the conversation; the composer. Right, 340 px, can be closed: one utility at a time out of context, changes, browser, GitHub, notes, usage and people, chosen by a row of icons.

**Agents.** Eight penguin species in `src/app/web/species.js`: the arch of the logo in one tone, with the marking the species is known by. Always `currentColor`, never colored, 18 px or larger. An agent is shown by its icon and species name.

**Huddle (context).** Nested arches like the logo, the core in the middle: rules, notes, recent, older. The size of an arch is its share.

**Settings.** A page over the middle and right columns: sections on the left, rows on the right. A row is a name, one line of help in `dim`, and the control at the right edge. A switch is a 28 by 16 px square-cornered box with a square in it.

**Guide.** The first time a screen opens, it is dimmed and its parts are framed in `ink` one after another with one sentence each. `?` shows it again.

**Setup.** The first start only: name and penguin, a model, the privacy level, a folder. One question per page, on empty black, with the wordmark above it.

**Draft check.** While you type, the bar under the text names what the guard finds, with the square of the level: "email, IBAN stay here".

**Effects.** A 1 px line runs over the composer when the mode, the level or max effort changes. At max effort the border of the composer turns through all signals (the aurora). Max effort, auto and Cloud together let it snow. All of it can be switched off.

**Things a penguin hides.** Three, never explained in the interface: `noot noot` slides one over the composer, seven clicks on the wordmark hatch an egg, `/march` (or the old cheat code) sends all eight along the bottom of the window. They use the species drawings, last under ten seconds, block nothing and reach no model.

**Notice.** One line above the composer, gone after five seconds.

## 8. Words

- Say what it does: "Back to a checkpoint", not "Time travel".
- Three to five words per description. Sentence case, no full stop, no emoji, no exclamation marks.
- No taglines, tips, greetings or jokes in the interface. An empty screen stays empty.
- Never show made-up sessions, prompts or numbers, not in screenshots either.

## 9. Checklist for a new feature

1. Can it live in a part from section 7? Use that part. A new part needs a new entry here first.
2. Does it add a permanent element to the screen? Then something else has to go, or it becomes a command.
3. Only `bg`, `ink`, `dim`, `line`, `panel`, and signals only where section 3 allows them? Radius 0?
4. Can any word be removed?
5. Works with the keyboard alone, and at 80 columns or 390 px?
6. Compared next to `brand/01-arch/screens/`, does it look like the same product?
