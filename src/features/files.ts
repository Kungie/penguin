// The tools that change files write to the very place that was allowed. Between the question and the writing a command in the
// background could put a link there that leads out of the folder. So the file is opened first, and looked at before a letter is changed.
import { constants, lstatSync } from 'node:fs';
import { access, mkdir, open } from 'node:fs/promises';
import { createEditToolDefinition, createWriteToolDefinition, type ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { cleared, real } from './gate.ts';

const MOVED = 'This path leads somewhere else than when it was allowed. Look again, then try once more';

export async function writeAt(path: string, text: string, places: readonly string[]) {
  const at = real(path); if (!places.includes(at)) throw new Error(MOVED);
  const how = constants.O_WRONLY | (constants.O_NOFOLLOW ?? 0), file = await open(at, how).catch((e) => { if (e.code !== 'ENOENT') throw e; return open(at, how | constants.O_CREAT | constants.O_EXCL, 0o666); });
  try {
    const have = await file.stat({ bigint: true }), now = lstatSync(at, { bigint: true });
    if (real(path) !== at || have.ino !== now.ino || have.dev !== now.dev) throw new Error(MOVED);
    await file.truncate(0); await file.writeFile(text, 'utf8');
  } finally { await file.close(); }
}

export function files(pi: ExtensionAPI) {
  const cwd = process.cwd();
  const guarded = (make: (cwd: string, places: string[]) => any) => ({ ...make(cwd, []), async execute(id: string, params: any, signal: any, update: any, ctx: any) {
    const places = cleared.get(id) ?? []; cleared.delete(id); return make(ctx.cwd, places).execute(id, params, signal, update, ctx);
  } });
  pi.registerTool(guarded((at, places) => createWriteToolDefinition(at, { operations: { writeFile: (p, text) => writeAt(p, text, places), mkdir: async (d) => { await mkdir(d, { recursive: true }); } } })));
  pi.registerTool(guarded((at, places) => createEditToolDefinition(at, { operations: {
    writeFile: (p, text) => writeAt(p, text, places), access: (p) => access(p, constants.R_OK | constants.W_OK),
    readFile: async (p) => { if (!places.includes(real(p))) throw new Error(MOVED); const f = await open(real(p), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)); try { return await f.readFile(); } finally { await f.close(); } },
  } })));
}
