// The agent asks you: one to four questions, each with its choices. Your own words are always an answer too.
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { canAsk, choose, type Choice } from '../ask.ts';

const one = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
export function question(pi: ExtensionAPI) {
  pi.registerTool({
    name: 'question', label: 'question',
    description: 'Ask the user when a decision is theirs and changes what you do next. One to four questions, each with two to four choices; the user can always answer in their own words, so add no choice for that. For a yes or no, give one question with two choices that say what happens, such as "Delete them" and "Keep them".',
    promptSnippet: 'Ask the user to choose, or to approve something',
    promptGuidelines: ['When you need a decision, use question and do not end your turn with a list of options as text. Put what you recommend first. Do not ask what the code, the request or a sensible default already answers, and keep progress in steps, not in questions.'],
    parameters: { type: 'object', properties: { questions: { type: 'array', minItems: 1, maxItems: 4, items: { type: 'object', properties: { question: { type: 'string', description: 'A full question, in the language of the user' }, choices: { type: 'array', minItems: 2, maxItems: 4, items: { type: 'object', properties: { name: { type: 'string', description: 'One to five words' }, note: { type: 'string', description: 'What it means or leads to, in a few words' } }, required: ['name'] } }, many: { type: 'boolean', description: 'More than one choice can be right' } }, required: ['question', 'choices'] } } }, required: ['questions'] } as any,
    async execute(_id, p: any, _signal, _update, ctx) {
      if (!canAsk(ctx)) throw new Error('Nobody is here to answer. Decide yourself and say what you decided');
      const list = (Array.isArray(p.questions) ? p.questions : []).slice(0, 4).map((q: any) => ({ question: one(q?.question, 400), many: !!q?.many, rows: (Array.isArray(q?.choices) ? q.choices : []).slice(0, 6).map((c: any) => ({ name: one(c?.name ?? c, 80), note: one(c?.note, 160) || undefined })).filter((c: any) => c.name) }));
      if (!list.length || list.some((q: any) => !q.question || q.rows.length < 2)) throw new Error('Each question needs its words and at least two choices');
      const said: (Choice | undefined)[] = [];
      for (let n = 0; n < list.length;) {
        const q = list[n]!, a = await choose(ctx, q.rows, { title: q.question, many: q.many, words: true, ...(list.length > 1 && { step: [n + 1, list.length] as [number, number] }) });
        if (a?.back) { n = Math.max(0, n - 1); continue; }
        if (!a) break;
        said[n++] = a;
      }
      const answers = list.map((q: any, n: number) => ({ question: q.question, answer: said[n] && ([...said[n]!.at.map((i) => q.rows[i]?.name).filter(Boolean), said[n]!.text].filter(Boolean).join(', ') || 'None of these') }));
      const none = answers.every((a: any) => a.answer === undefined);
      return { content: [{ type: 'text', text: none ? 'The user closed the question without an answer. Do not ask it again: go on with what is safe, or stop and say what is open' : answers.map((a: any) => `${a.question}\n→ ${a.answer ?? '(no answer)'}`).join('\n\n') }], details: { answers } };
    },
  });
}
