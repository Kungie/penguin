// /compact: pi folds the old turns, Penguin keeps the summary as a note in the project.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { vault } from '../membrane/guard.ts';

export function notes(pi: ExtensionAPI) {
  pi.on('session_compact', (event, ctx) => {
    try {
      const root = join(ctx.cwd, '.penguin'), dir = join(root, 'rookery');
      mkdirSync(dir, { recursive: true });
      // Notes describe your work, so they stay out of git unless you decide otherwise.
      if (!existsSync(join(root, '.gitignore'))) writeFileSync(join(root, '.gitignore'), '*\n');
      const now = new Date(), stamp = now.toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '.');
      // Written with stand-ins: a note is a file that can be copied anywhere.
      writeFileSync(join(dir, `${stamp}.md`), `---\ndate: ${now.toISOString()}\ntags: [compact]\n---\n\n${vault.mask(event.compactionEntry.summary)}\n`, { mode: 0o600 });
    } catch (error) {
      if (ctx.hasUI) ctx.ui.notify(`The note was not saved: ${error instanceof Error ? error.message : error}`, 'warning');
    }
  });
}
