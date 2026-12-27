import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const SOURCES = ['garments', 'body', 'hair', 'sew', 'shape', 'look', 'poses'].map((f) => `src/character/${f}.ts`);
const SLOTS = ['hair', 'top', 'bottom', 'shoes', 'hat', 'face', 'neck', 'ring'];
const hash = (data: string | Buffer) => crypto.createHash('sha256').update(data).digest('hex').slice(0, 12);

/** Changes whenever the clothes do, so a test can tell that the pictures are out of date. */
export const wardrobeSource = (): string => hash(SOURCES.map((f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')).join('\n'));

/** Development server only: receives the picture sheets made by `__wardrobe()` in the browser. */
export function saveWardrobePlugin() {
  return {
    name: 'save-wardrobe',
    apply: 'serve',
    configureServer(server: { middlewares: { use(path: string, fn: (req: IncomingMessage, res: ServerResponse) => void): void } }) {
      server.middlewares.use('/__wardrobe', (req, res) => {
        const slot = (req.url ?? '').slice(1);
        const local = /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? '') && /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host ?? '');
        if (req.method !== 'POST' || !local || !SLOTS.includes(slot)) { res.statusCode = 403; res.end('Refused'); return; }
        const parts: Buffer[] = [];
        req.on('data', (c: Buffer) => parts.push(c));
        req.on('end', () => {
          fs.mkdirSync('public/wardrobe', { recursive: true });
          fs.writeFileSync(path.join('public/wardrobe', `${slot}.webp`), Buffer.concat(parts));
          if (slot === SLOTS[SLOTS.length - 1]) {
            const version = hash(Buffer.concat(SLOTS.map((s) => fs.readFileSync(`public/wardrobe/${s}.webp`))));
            fs.writeFileSync('src/character/wardrobe.json', JSON.stringify({ version, source: wardrobeSource() }, null, 2) + '\n');
          }
          res.end('ok');
        });
      });
    },
  };
}
