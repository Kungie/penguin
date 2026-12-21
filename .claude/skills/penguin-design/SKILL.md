---
name: penguin-design
description: Use when building, changing or reviewing anything a Penguin user sees - terminal UI, commands, lists, prompts, messages, desktop screens, brand pages, screenshots, icons or interface text. Holds the Arch design language that every feature must follow.
---

# Arch design language

1. Read `docs/design/ARCH.md` in full. It is the single source; do not work from memory.
2. Look at `brand/01-arch/screens/` for the part you are about to touch.
3. Build with the existing parts: composer, status row, list, question, message, tool call. In the terminal they are in `src/ui/`; tones come from `src/ui/theme.ts`, never as literals elsewhere.
4. If no part fits, add it to `ARCH.md` section 7 first, in one paragraph, and then build it.
5. Take a real screenshot of the result, put it next to the reference, and go through the checklist in section 9.

Never take styles from `brand/02` to `05`, `prototypes/` or `DESIGN_LANGUAGE.md`.
