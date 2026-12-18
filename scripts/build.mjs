import esbuild from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

const DEFINES = {
  __CHROMIUM_MV3__: 'true',
  __CHROMIUM_MV2__: 'false',
  __FIREFOX_MV2__: 'false',
  __DEBUG__: 'false',
  __LOG__: 'false',
  __PLUS__: 'false',
  __TEST__: 'false',
  __THUNDERBIRD__: 'false',
  __WATCH__: 'false',
};

const ENTRYPOINTS = [
  {in: 'src/background/index.ts', out: 'background/index.js'},
  {in: 'src/engine/proxy.ts', out: 'engine/proxy.js'},
  {in: 'src/content/theme-client.ts', out: 'content/theme.js'},
  {in: 'src/oled/index.ts', out: 'oled/inject.js'},
  {in: 'src/popup/index.ts', out: 'popup/index.js'},
];

async function copyDir(src, dest) {
  await fs.mkdir(dest, {recursive: true});
  const entries = await fs.readdir(src, {withFileTypes: true});
  for (const entry of entries) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(s, d);
    } else {
      await fs.copyFile(s, d);
    }
  }
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'));
}

async function buildTarget(target) {
  const outDir = path.join(root, 'dist', target);
  await fs.rm(outDir, {recursive: true, force: true});
  await fs.mkdir(outDir, {recursive: true});

  await Promise.all(
    ENTRYPOINTS.map((entry) =>
      esbuild.build({
        entryPoints: [path.join(root, entry.in)],
        outfile: path.join(outDir, entry.out),
        bundle: true,
        format: 'iife',
        target: target === 'firefox' ? ['firefox128'] : ['chrome119'],
        platform: 'browser',
        define: DEFINES,
        logLevel: 'silent',
      }),
    ),
  );

  await fs.mkdir(path.join(outDir, 'popup'), {recursive: true});
  await fs.copyFile(path.join(root, 'src/popup/index.html'), path.join(outDir, 'popup/index.html'));
  await fs.copyFile(path.join(root, 'src/popup/popup.css'), path.join(outDir, 'popup/popup.css'));

  await copyDir(path.join(root, 'assets/config'), path.join(outDir, 'config'));
  await copyDir(path.join(root, 'assets/icons'), path.join(outDir, 'icons'));
  await copyDir(path.join(root, 'assets/_locales'), path.join(outDir, '_locales'));

  const base = await readJson(path.join(root, 'manifests/base.json'));
  const specific = await readJson(path.join(root, `manifests/${target}.json`));
  const manifest = {...base, ...specific};
  await fs.writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}

const args = process.argv.slice(2);
const targets = args.length > 0 ? args : ['chrome', 'firefox'];

for (const target of targets) {
  if (target !== 'chrome' && target !== 'firefox') {
    console.error(`Unknown target: ${target}`);
    process.exit(1);
  }
  await buildTarget(target);
  console.log(`Built dist/${target}`);
}
