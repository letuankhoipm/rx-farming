#!/usr/bin/env node
// Runs `deslop-please --lang ts --json` in provisions/ and writes
// monitor/deslop-report.json + monitor/deslop-report.html (self-contained).
//
//   node monitor/build-deslop-report.mjs                 # run the lint, then build
//   node monitor/build-deslop-report.mjs --from <file>   # build from a saved JSON

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const workspace = join(repo, 'provisions');
const command = 'deslop-please --lang ts --json';

function readReport() {
  const fromIdx = process.argv.indexOf('--from');
  if (fromIdx > -1) return readFileSync(resolve(process.argv[fromIdx + 1]), 'utf8');
  // deslop-please walks up to find the workspace root; run it in provisions/.
  const run = spawnSync('deslop-please', ['--lang', 'ts', '--json'], {
    cwd: workspace,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (run.error) throw run.error;
  // Exit 1 means "diagnostics found"; anything else with no JSON is a failure.
  if (!run.stdout.trim()) {
    process.stderr.write(run.stderr);
    process.exit(run.status || 2);
  }
  return run.stdout;
}

const raw = readReport();
const report = JSON.parse(raw);
const meta = {
  command,
  workspace,
  generatedAt: new Date().toISOString(),
};

writeFileSync(join(here, 'deslop-report.json'), raw.endsWith('\n') ? raw : raw + '\n');

const template = readFileSync(join(here, 'deslop-report.template.html'), 'utf8');
const payload = JSON.stringify({ meta, report }).replace(/</g, '\\u003c');
writeFileSync(join(here, 'deslop-report.html'), template.replace('/*__DATA__*/null', () => payload));

const counts = {};
for (const d of report.diagnostics) counts[d.lint] = (counts[d.lint] ?? 0) + 1;
console.log(`deslop: ${report.count} diagnostics`, counts);
console.log(`wrote ${join(here, 'deslop-report.html')}`);
