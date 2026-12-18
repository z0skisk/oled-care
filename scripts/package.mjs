import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;

execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs')], {
  cwd: root,
  stdio: 'inherit',
});

for (const target of ['chrome', 'firefox']) {
  const srcDir = path.join(root, 'dist', target);
  const outZip = path.join(root, 'dist', `oled-care-v${version}-${target}.zip`);
  fs.rmSync(outZip, {force: true});

  if (process.platform === 'win32') {
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `Compress-Archive -Path '${srcDir}\\*' -DestinationPath '${outZip}' -Force`,
      ],
      {stdio: 'inherit'},
    );
  } else {
    execFileSync('zip', ['-qr', outZip, '.'], {cwd: srcDir, stdio: 'inherit'});
  }

  const kb = (fs.statSync(outZip).size / 1024).toFixed(1);
  console.log(`packaged ${path.relative(root, outZip)} (${kb} KB)`);
}
