/**
 * Scans public/assets, writes manifest.json and refreshes the status tables in the READMEs.
 * Runs on `npm run dev`, `npm run build` and `npm run assets`.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { AssetSlot, AUDIO_EXTENSIONS, AUDIO_SLOTS, IMAGE_EXTENSIONS, IMAGE_SLOTS } from '../src/game/assetSlots';

const ROOT = path.resolve('public/assets');
const DEFAULTS = path.resolve('scripts/default-assets.json');
const hash = (f: string) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 12);
const size = (f: string) => { const k = fs.statSync(f).size / 1024; return k > 999 ? `${(k / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(k))} KB`; };

function writeIfChanged(file: string, text: string) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return;
  fs.writeFileSync(file, text);
}

export function syncAssets(options: { markDefaults?: boolean } = {}): { replaced: number; missing: string[] } {
  const defaults: Record<string, string> = fs.existsSync(DEFAULTS) ? JSON.parse(fs.readFileSync(DEFAULTS, 'utf8')) : {};
  const manifest: Record<'audio' | 'images', Record<string, string>> = { audio: {}, images: {} };
  let replaced = 0;
  const missing: string[] = [];

  const scan = (kind: 'audio' | 'images', slots: readonly AssetSlot[], exts: readonly string[]) => {
    const rows: { name: string; use: string; status: string; file: string }[] = [];
    for (const slot of slots) {
      const found = exts.map((e) => `${slot.name}.${e}`).filter((f) => fs.existsSync(path.join(ROOT, kind, f)));
      // A file you added always wins over the bundled default, whatever its extension.
      const isDefault = (f: string) => defaults[`${kind}/${f}`] === hash(path.join(ROOT, kind, f));
      if (options.markDefaults && found[0]) defaults[`${kind}/${found[0]}`] = hash(path.join(ROOT, kind, found[0]));
      const pick = found.find((f) => !isDefault(f)) ?? found[0];
      if (!pick) {
        missing.push(`${kind}/${slot.name}`);
        rows.push({ ...slot, status: '⬜ Empty', file: '' });
        continue;
      }
      const full = path.join(ROOT, kind, pick);
      const mine = !isDefault(pick);
      if (mine) replaced += 1;
      // The hash makes browsers fetch the new file right after you replace it.
      manifest[kind][slot.name] = `/assets/${kind}/${pick}?v=${hash(full)}`;
      rows.push({ ...slot, status: mine ? '✅ Yours' : '🔹 Default', file: `\`${pick.split('/').pop()}\` (${size(full)})` });
    }
    return rows;
  };

  const table = (rows: ReturnType<typeof scan>) =>
    ['| File name (no extension) | Used for | Status | Current file |', '|---|---|---|---|',
      ...rows.map((r) => `| \`${r.name.split('/').pop()}\` | ${r.use} | ${r.status} | ${r.file || '—'} |`)].join('\n');
  const fill = (readme: string, id: string, body: string) => {
    const file = path.join(ROOT, readme);
    if (!fs.existsSync(file)) return;
    const text = fs.readFileSync(file, 'utf8');
    const re = new RegExp(`(<!-- auto:${id} -->)[\\s\\S]*?(<!-- /auto:${id} -->)`);
    writeIfChanged(file, text.replace(re, (_m, a, b) => `${a}\n${body}\n${b}`));
  };

  const audio = scan('audio', AUDIO_SLOTS, AUDIO_EXTENSIONS);
  const images = scan('images', IMAGE_SLOTS, IMAGE_EXTENSIONS);
  fill('audio/README.md', 'audio', table(audio));
  for (const dir of ['ui', 'tiles', 'cards']) fill('images/README.md', dir, table(images.filter((r) => r.name.startsWith(`${dir}/`))));
  const count = (rows: typeof audio) => `${rows.filter((r) => r.status.startsWith('✅')).length}/${rows.length}`;
  fill('README.md', 'summary', `| Folder | Replaced with your files |\n|---|---|\n| [audio](audio/README.md) | ${count(audio)} |\n| [images](images/README.md) | ${count(images)} |`);
  writeIfChanged(path.join(ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  if (options.markDefaults) fs.writeFileSync(DEFAULTS, JSON.stringify(defaults, null, 1) + '\n');
  return { replaced, missing };
}

/** Re-syncs shortly after any file in public/assets changes. */
export function watchAssets(): void {
  let timer: NodeJS.Timeout | null = null;
  fs.watch(ROOT, { recursive: true }, (_e, file) => {
    if (!file || /README\.md$|manifest\.json$/.test(String(file))) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        const r = syncAssets();
        console.log(`[assets] Updated. ${r.replaced} of your own files in use.`);
      } catch (e) {
        console.warn('[assets]', (e as Error).message);
      }
    }, 400);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const r = syncAssets({ markDefaults: process.argv.includes('--mark-defaults') });
  console.log(`Manifest and READMEs updated. ${r.replaced} of your own files in use.`);
  if (r.missing.length) console.log('Empty slots (optional):', r.missing.join(', '));
}
