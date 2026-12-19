// Smoke test of the .vsix contents (CI, after `npm run package`): the files `vsce` would package must be
// exactly the expected ones, so a broken .vscodeignore (sources or tests shipped) or a missing build output
// fails the build. Update EXPECTED when a shipped file is added on purpose.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';

const EXPECTED = [
  'CHANGELOG.md',
  'LICENSE',
  'README.md',
  'dist/extension.js',
  'dist/media/main.js',
  'dist/media/mermaid.min.js',
  'media/icon-dark.svg',
  'media/icon-light.svg',
  'media/icon.png',
  'media/preview.css',
  'package.json',
  'package.nls.json',
  ...['de', 'es', 'fr', 'fr-ca', 'ja', 'vi', 'zh-cn'].flatMap((locale) => [
    `package.nls.${locale}.json`,
    `l10n/bundle.l10n.${locale}.json`,
  ]),
];

const output = execSync('npx vsce ls', { encoding: 'utf8' });
const listed = output
  .split(/\r?\n/)
  .map((line) => line.trim().replaceAll('\\', '/'))
  .filter(Boolean);

const missing = EXPECTED.filter((file) => !listed.includes(file));
const extra = listed.filter((file) => !EXPECTED.includes(file));
const empty = EXPECTED.filter((file) => existsSync(file) && statSync(file).size === 0);

for (const file of missing) console.error(`missing from the package: ${file}`);
for (const file of extra) console.error(`unexpected file in the package: ${file}`);
for (const file of empty) console.error(`empty file in the package: ${file}`);

if (missing.length || extra.length || empty.length) process.exit(1);

// npm audit cannot see dependencies embedded in prebuilt scripts. Check the
// version in DOMPurify's license banner in both shipped browser bundles.
const locked = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages['node_modules/dompurify'].version;
for (const file of ['dist/media/main.js', 'dist/media/mermaid.min.js']) {
  const versions = [...readFileSync(file, 'utf8').matchAll(/@license DOMPurify (\S+)/g)].map((match) => match[1]);
  if (!versions.length || versions.some((version) => version !== locked)) {
    throw new Error(`${file}: expected DOMPurify ${locked}, found ${versions.join(', ') || 'no version'}`);
  }
}
console.log(`package contents ok (${listed.length} files)`);
