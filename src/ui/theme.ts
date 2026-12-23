// The five tones of docs/design/ARCH.md. Nothing else in Waddle names a color.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const TONE = { bg: '#0c0c0c', ink: '#f1f1f1', dim: '#838383', line: '#313131', panel: '#1a1a1a' } as const;
const CODE = { comment: '#828282', string: '#989898', number: '#cacaca', fn: '#e8e8e8', keyword: '#ffffff', type: '#b2b2b2', operator: '#858585' };

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(';');
const fg = (hex: string) => (text: string) => `\x1b[38;2;${rgb(hex)}m${text}\x1b[39m`;

export const ink = fg(TONE.ink), dim = fg(TONE.dim), line = fg(TONE.line);
/** The signal of bypass mode: nothing is asked. */
export const rose = fg('#e0607e');
export const onPanel = (text: string) => `\x1b[48;2;${rgb(TONE.panel)}m${text}\x1b[49m`;
export const solid = (text: string) => `\x1b[48;2;${rgb(TONE.ink)}m\x1b[38;2;${rgb(TONE.bg)}m${text}\x1b[39m\x1b[49m`;

/** The same tones in the form pi wants, for everything pi draws itself. */
export function writeTheme(agentDir: string) {
  const { ink, dim, line, panel } = TONE;
  const all = (keys: string, value: string) => Object.fromEntries(keys.split(' ').map((k) => [k, value]));
  const colors = {
    ...all('text accent success error warning borderAccent toolTitle userMessageText customMessageText customMessageLabel mdHeading mdCode mdLink toolDiffAdded bashMode searchMatchText', ink),
    ...all('muted dim thinkingText toolOutput mdLinkUrl mdCodeBlockBorder mdQuote mdQuoteBorder mdListBullet toolDiffRemoved toolDiffContext scrollbarThumb', dim),
    ...all('border borderMuted mdHr scrollbarTrack thinkingOff thinkingMinimal thinkingLow thinkingMedium thinkingHigh thinkingXhigh thinkingMax', line),
    ...all('selectedBg userMessageBg searchMatchBg', panel),
    ...all('customMessageBg toolPendingBg toolSuccessBg toolErrorBg', TONE.bg),
    mdCodeBlock: CODE.number, syntaxComment: CODE.comment, syntaxKeyword: CODE.keyword, syntaxFunction: CODE.fn, syntaxVariable: ink, syntaxString: CODE.string,
    syntaxNumber: CODE.number, syntaxType: CODE.type, syntaxOperator: CODE.operator, syntaxPunctuation: CODE.operator,
  };
  const dir = join(agentDir, 'themes');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'waddle.json'), JSON.stringify({ name: 'waddle', appearance: 'dark', colors, export: { pageBg: TONE.bg, cardBg: panel, infoBg: panel } }));
}

/** Sets the terminal's own background, text and cursor to ours, and back. */
export const enterScreen = `\x1b]11;${TONE.bg}\x07\x1b]10;${TONE.ink}\x07\x1b]12;${TONE.ink}\x07`;
export const leaveScreen = '\x1b]111\x07\x1b]110\x07\x1b]112\x07';
