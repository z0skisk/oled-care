import esbuild from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const testsDir = path.join(root, 'tests');
const tmpDir = path.join(root, '.tmp-tests');

await fs.rm(tmpDir, {recursive: true, force: true});

let entries = [];
try {
  const files = await fs.readdir(testsDir);
  entries = files.filter((f) => f.endsWith('.test.ts')).sort();
} catch {
  entries = [];
}

if (entries.length === 0) {
  console.log('No test files found.');
  process.exit(0);
}

await fs.mkdir(tmpDir, {recursive: true});

const outFiles = [];
for (const file of entries) {
  const out = path.join(tmpDir, file.replace(/\.ts$/, '.mjs'));
  await esbuild.build({
    entryPoints: [path.join(testsDir, file)],
    outfile: out,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: ['node20'],
    logLevel: 'silent',
  });
  outFiles.push(out);
}

const result = spawnSync(process.execPath, ['--test', ...outFiles], {stdio: 'inherit'});
await fs.rm(tmpDir, {recursive: true, force: true});
process.exit(result.status ?? 1);
