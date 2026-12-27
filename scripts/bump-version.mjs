/**
 * Raises the version in package.json and moves the waiting notes in src/changelog.json into a release.
 * Notes waiting in "next" mean new features: 1.2.3 -> 1.3.0. Without notes, the commit titles are
 * listed instead: 1.2.3 -> 1.2.4. Run by .github/workflows/version.yml. Prints the new version.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
const titles = (...args) => execFileSync('git', ['log', '--no-merges', '--format=%s', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  .split('\n').filter((s) => s && !/^Release v\d/.test(s));

function pushed() {
  const before = process.env.BEFORE ?? '';
  if (/^[0-9a-f]{40}$/.test(before) && !/^0+$/.test(before)) {
    try { return titles(`${before}..HEAD`); } catch { /* history was rewritten */ }
  }
  return titles('-1');
}

const pkg = read('package.json');
const log = read('src/changelog.json');
const [major, minor, patch] = pkg.version.split('.').map(Number);
const version = log.next.length ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
const notes = log.next.length ? log.next : pushed().slice(0, 8).map((s) => ({ vi: s, en: s }));
pkg.version = version;
log.releases.unshift({ version, date: new Date().toISOString().slice(0, 10), notes });
log.next = [];
write('package.json', pkg);
write('src/changelog.json', log);
console.log(version);
