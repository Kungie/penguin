#!/usr/bin/env node
if (process.argv[2] === 'do') await import('../src/do.ts').then((m) => m.run(process.argv.slice(3))).catch((e) => { process.stderr.write(`${e.message}\n`); process.exitCode = 1; });
else if (process.argv[2] === 'there') await import('../src/far/there.ts');
else await import('../src/main.ts');
