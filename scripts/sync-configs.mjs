import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const configDir = path.join(root, 'assets/config');
const BASE_URL = 'https://raw.githubusercontent.com/darkreader/darkreader/main/src/config';
const FILES = [
  'dynamic-theme-fixes.config',
  'dark-sites.config',
  'detector-hints.config',
];

await fs.mkdir(configDir, {recursive: true});

for (const file of FILES) {
  const url = `${BASE_URL}/${file}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  const text = await res.text();
  await fs.writeFile(path.join(configDir, file), text, 'utf8');
  console.log(`Synced ${file} (${text.length} bytes)`);
}
