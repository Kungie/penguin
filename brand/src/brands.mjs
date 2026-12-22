import { MARKS } from './marks.mjs';
const G = (q) => `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?${q}&display=swap" rel="stylesheet">`;
const look = {
  '01-arch': { inkL: '#171717', inkD: '#f1f1f1', bg: '#0c0c0c', white: '#f5f5f5', shL: .2, shD: .28, rad: 0, head: "'Outfit'",
    text: "'Outfit', sans-serif", mono: "'Reddit Mono', ui-monospace, monospace", fonts: G('family=Outfit:wght@300;400;500;600&family=Reddit+Mono:wght@300;400;500'),
    logoNote: 'A penguin from the front: one arch for the back, a smaller one for the belly, a beak.', wordNote: 'Round, even letters. The dot on the i is the beak.',
    // The direction that was chosen. It shows the real product, and has the parts that only a product needs.
    // file, name, and 'wide' or the part to show: [left, top] from 0 to 1, and how much larger. The file is always the whole screen.
    shots: [['session', 'Example session, at work', 'wide'], ['answer', 'Example session, done', 'wide'], ['beside', 'Two side by side', 'wide'], ['branch', 'A session on its own branch', 'wide'], ['context', 'A filled context', 'wide'], ['files', 'Context, the files behind it', 'wide'], ['search', 'Search in past sessions', 'wide'], ['devices', 'Devices', 'wide'], ['app', 'New session', 'wide'], ['ask', 'A question before a change', [.42, 1]], ['overview', 'Overview, yours to arrange', [1, 0]], ['schedule', 'Scheduled tasks', [.4, 0]], ['accounts', 'Accounts and limits', [.585, 0, 1.42]], ['usage', 'Usage', [1, .3]], ['mask', 'Mask', [.42, 1]], ['models', 'Models', [.42, 1]], ['agents', 'Agents', [1, .3]], ['commands', 'Commands', [.42, 1]], ['attach', 'Attach', [.42, 1]], ['permissions', 'Permissions', [.585, 0, 1.42]], ['profile', 'Profile', [.585, 0, 1.42]], ['max', 'Agentic, auto and cloud', 'wide'], ['agentic', 'Agentic effort', [.42, 1]], ['terminal', 'Terminal', 'wide'], ['terminal-commands', 'Terminal, commands', 'wide']],
    signals: [['#d18a2c', 'Cloud', 'Sent as written. Also Claude.'], ['#4a8fe0', 'Mask', 'Personal data stays here. Also Gemini.'], ['#2f9e78', 'Local', 'Stays on this machine. Also ChatGPT.'], ['#a06be0', 'Violet', 'Plan mode and high effort.'], ['#e0607e', 'Rose', 'Almost full, or failed.']] },
  '02-beak': { inkL: '#101010', inkD: '#fafafa', bg: '#090909', white: '#ffffff', shL: .22, shD: .3, rad: 6, head: "'Red Hat Display'",
    text: "'Red Hat Text', sans-serif", mono: "'Red Hat Mono', ui-monospace, monospace", fonts: G('family=Red+Hat+Display:wght@500;700&family=Red+Hat+Mono:wght@400;500&family=Red+Hat+Text:wght@400;500'),
    logoNote: 'The letter P, in profile. The bowl is the head, the counter is the eye, the shoulder is the beak.', wordNote: 'Drawn from the same circle as the head. The dot on the i is the eye.' },
  '03-emperor': { inkL: '#1b1b1b', inkD: '#ebebeb', bg: '#0e0e0e', white: '#ebebeb', shL: .2, shD: .3, rad: 0, head: "'Questrial'",
    text: "'Questrial', sans-serif", mono: "'Sometype Mono', ui-monospace, monospace", fonts: G('family=Questrial&family=Sometype+Mono:wght@400;500'),
    logoNote: 'An emperor penguin, standing. Two shapes: the back in ink, the belly in shade.', wordNote: 'One light, upright line, as calm as the bird.' },
  '04-huddle': { inkL: '#202020', inkD: '#f4f4f4', bg: '#101010', white: '#f7f7f7', shL: .24, shD: .28, rad: 14, head: "'Geist Mono'",
    text: "'Geist', sans-serif", mono: "'Geist Mono', ui-monospace, monospace", fonts: G('family=Geist:wght@300;400;500&family=Geist+Mono:wght@300;400;500;600'),
    logoNote: 'Three penguins standing close. The nearest one is the brightest.', wordNote: 'Seven letters, seven equal places, like a line of code.' },
  '05-brood': { inkL: '#000000', inkD: '#ffffff', bg: '#000000', white: '#ffffff', shL: .16, shD: .3, rad: 0, head: "'Unbounded'",
    text: "'Onest', sans-serif", mono: "'Martian Mono', ui-monospace, monospace", fonts: G('family=Martian+Mono:wght@300;400&family=Onest:wght@400;500&family=Unbounded:wght@400;500'),
    logoNote: 'A penguin curled over its egg.', wordNote: 'Wide and steady. The dot on the i is the egg.' },
};
export const BRANDS = MARKS.map((m) => ({ ...m, ...look[m.id] }));
