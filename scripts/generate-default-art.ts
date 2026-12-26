/** Draws the default SVG pictures. Existing files are kept unless --force is given. */
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve('public/assets/images');
const force = process.argv.includes('--force');
const save = (name: string, body: string, vb = '0 0 96 96') => {
  const f = path.join(out, `${name}.svg`);
  if (fs.existsSync(f) && !force) return;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const [, , w, h] = vb.split(' ');
  fs.writeFileSync(f, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${Number(w) * 4}" height="${Number(h) * 4}">${body}</svg>\n`);
};
const r = (x: number, y: number, w: number, h: number, c: string, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"${rx ? ` rx="${rx}"` : ''}/>`;
const c = (x: number, y: number, rad: number, f: string) => `<circle cx="${x}" cy="${y}" r="${rad}" fill="${f}"/>`;
const p = (d: string, f: string) => `<path d="${d}" fill="${f}"/>`;
const l = (d: string, s: string, w = 3) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ground = (col = '#8fcf6b') => `<ellipse cx="48" cy="82" rx="42" ry="9" fill="${col}"/>`;
const sea = ground('#56c3dc') + l('M18 81q5-4 10 0t10 0M54 85q5-4 10 0t10 0', '#c9f1f8', 2);
const sun = c(74, 22, 9, '#ffc844');
const palm = (x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${l('M0 0q-3-16 3-30', '#9a6236', 5)}${p('M3-30q-18-10-24 4 12-6 24-4zM3-30q16-14 26 0-14-4-26 0zM3-30q-10-16-20-12 12 2 20 12zM3-30q6-16 17-14-11 3-17 14z', '#2f9e5b')}${c(1, -27, 3, '#7a4a26')}</g>`;
const windows = (x: number, y: number, cols: number, rows: number, col = '#fff3b8', dx = 7, dy = 8) =>
  Array.from({ length: cols * rows }, (_, i) => r(x + (i % cols) * dx, y + Math.floor(i / cols) * dy, 4, 5, col, 1)).join('');

save('tiles/prop_highland', p('M2 80 32 26 52 60 64 42 94 80z', '#5f8f7b') + p('M32 26 23 42l7-3 5 5 6-4z', '#fff') + p('M64 42 57 52l6-1 4 4 4-3z', '#fff') + p('M4 82q20-16 44-6t44 0v6q-44 12-88 0z', '#8fcf6b') + l('M10 76q14-6 26 0M50 78q16-6 32 0', '#5fae4a', 2.5) + r(58, 66, 14, 10, '#c9804a', 1) + p('M55 67l10-9 10 9z', '#8a4b2a'));
save('tiles/prop_bay', sun + sea + p('M12 80q-2-34 12-42 12 6 12 42z', '#5b8a72') + p('M56 80q0-46 14-52 16 8 16 52z', '#6f9f84') + p('M14 52q4-14 10-14 8 2 9 12-8-5-19 2zM59 44q4-15 11-16 8 4 11 14-10-5-22 2z', '#8fcf6b') + p('M34 76h26l-5 8H39z', '#8a4b2a') + p('M46 74V44q-14 12-12 28zM48 74V48q10 8 9 24z', '#e8562f'));
save('tiles/prop_pagoda', ground() + r(28, 68, 40, 12, '#e9d9b6', 1) + r(34, 54, 28, 15, '#c63d2f') + r(38, 34, 20, 12, '#c63d2f') + p('M20 56q14-2 20-12h16q6 10 20 12l-4 4H24z', '#7a3420') + p('M28 36q10-2 14-12h12q4 10 14 12l-3 4H31z', '#7a3420') + r(46, 12, 4, 13, '#ffc844', 2) + r(43, 58, 10, 11, '#5a1f16', 5));
save('tiles/prop_port', sea + p('M10 66h62l-8 16H18z', '#d5483a') + r(10, 66, 62, 4, '#fff') + r(18, 52, 14, 14, '#ffc844', 1) + r(33, 52, 14, 14, '#3e8ed0', 1) + r(25, 38, 14, 14, '#4bb36b', 1) + r(56, 46, 10, 20, '#f6f1e4', 1) + l('M76 78V18M76 20H44M76 34 58 20M48 20v14', '#e0912f', 4));
save('tiles/prop_citadel', ground() + r(12, 58, 72, 22, '#a9785a', 1) + r(12, 56, 72, 4, '#d9b58f') + r(30, 40, 36, 16, '#c63d2f') + p('M20 42q12-2 16-12h24q4 10 16 12l-3 4H23z', '#e8a92c') + p('M32 30q6-2 8-8h16q2 6 8 8z', '#e8a92c') + p('M42 80V68q6-8 12 0v12z', '#4d2f22') + r(20, 66, 10, 8, '#8c5f45', 1) + r(66, 66, 10, 8, '#8c5f45', 1));
const lant = (x: number, y: number, s: number, col: string) => `<g transform="translate(${x} ${y}) scale(${s})">${l('M0-20v8', '#7a4a26', 2)}${r(-6, -13, 12, 4, '#ffc844', 1)}<ellipse cx="0" cy="0" rx="14" ry="11" fill="${col}"/>${l('M-6-9q-4 9 0 18M6-9q4 9 0 18', '#ffffff66', 2)}${r(-6, 9, 12, 4, '#ffc844', 1)}${l('M0 13v8', '#ffc844', 3)}</g>`;
save('tiles/prop_lantern', l('M4 16q44 18 88 0', '#7a4a26', 3) + lant(22, 44, 1, '#e8562f') + lant(50, 54, 1.25, '#f2b632') + lant(78, 42, 0.95, '#d63f73') + ground('#f5d79b'));
save('tiles/prop_bridge', sea + r(4, 60, 88, 6, '#5b6b7a', 2) + [18, 40, 62, 80].map((x) => r(x, 66, 5, 14, '#8fa0ae')).join('') + l('M6 58q12-34 26-2 12-36 28 0 8-20 18-26', '#ffb92e', 7) + p('M74 34l14-8 2 8-6 2 6 4-12 2z', '#ffb92e') + c(80, 31, 1.6, '#c63d2f') + p('M88 32l7-3-3 4 4 2z', '#e8562f'));
const beach = sun + sea + p('M4 82q24-20 48-10t40 10q-44 12-88 0z', '#f6dc9c');
save('tiles/prop_coast', beach + palm(26, 78, 1.25) + p('M56 74l6-22 6 22z', '#fff') + p('M69 74l1-18 8 18z', '#e8562f') + p('M52 75h30l-5 6H57z', '#8a4b2a'));
save('tiles/prop_beach', beach + l('M54 78 48 42', '#9a6236', 3) + p('M24 50q18-24 46-14-10 0-20 6-14-2-26 8z', '#e8562f') + p('M36 39q14-10 34-3-10 0-20 6-6-2-14-3z', '#fff') + r(56, 74, 22, 4, '#3e8ed0', 2) + palm(20, 80, 0.8));
save('tiles/prop_resort', beach + r(34, 34, 32, 42, '#fff8ea', 2) + r(34, 34, 32, 5, '#f2805a', 2) + windows(39, 44, 4, 3, '#62c6e0', 6, 9) + palm(18, 80, 0.95) + palm(80, 80, 0.85) + `<ellipse cx="50" cy="80" rx="16" ry="4" fill="#62d3ea"/>`);
save('tiles/prop_island_resort', sea + `<ellipse cx="48" cy="74" rx="34" ry="9" fill="#f6dc9c"/>` + palm(30, 72, 1.2) + r(48, 58, 20, 14, '#c9804a', 1) + p('M43 60l15-16 15 16z', '#e8b64a') + r(55, 63, 6, 9, '#5a2f1a', 1) + c(76, 20, 8, '#ffc844') + palm(74, 74, 0.7));
save('tiles/prop_pine', ground() + [[20, 78, 1], [76, 78, 1.1], [36, 70, 0.8]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">${r(-2, -8, 4, 8, '#8a4b2a')}${p('M-13-7 0-26 13-7zM-10-19 0-36 10-19zM-7-31 0-44 7-31z', '#2c8156')}</g>`).join('') + r(42, 58, 24, 20, '#fff3dd', 1) + p('M37 60l17-18 17 18z', '#d5483a') + r(50, 66, 8, 12, '#8a4b2a', 1) + r(60, 38, 5, 12, '#a9785a') + c(63, 32, 4, '#ffffffaa'));
save('tiles/prop_tower', sun + sea + p('M20 82q6-20 28-20t28 20z', '#7a9a6b') + p('M38 66l4-38h12l4 38z', '#fff') + p('M39.500 54h17l1 8H38.700zM41 40h14l1 7H40.300z', '#e0483a') + r(39, 24, 18, 5, '#34506b', 1) + r(43, 14, 10, 10, '#ffe28a', 1) + p('M41 15l7-8 7 8z', '#e0483a') + p('M53 17l26-6v14z', '#ffe28a88'));
const market = sea + p('M6 62h58l-9 14H16z', '#8a4b2a') + c(20, 58, 6, '#f28a2e') + c(30, 57, 7, '#ffc844') + c(41, 58, 6, '#6cbf4a') + c(25, 50, 5, '#e0483a') + c(36, 49, 5, '#f28a2e') + l('M60 60V26', '#9a6236', 3) + c(60, 26, 5, '#6cbf4a') + p('M50 72h40l-7 11H57z', '#b0643a') + p('M66 70q0-14 8-14t8 14z', '#7a4fb0') + p('M62 58q12-14 24 0z', '#f2d38a');
save('tiles/prop_market', market);
save('tiles/prop_floating_market', market);
save('tiles/prop_capital', ground() + r(28, 40, 40, 38, '#b9ad98', 1) + r(24, 72, 48, 8, '#94876f', 1) + r(42, 8, 12, 34, '#cfc4ae', 1) + r(36, 34, 24, 8, '#94876f', 1) + p('M44 8h8l-1-4h-6z', '#94876f') + r(47, 14, 2, 24, '#94876f') + p('M42 80V60q6-8 12 0v20z', '#5a4d3d') + l('M48 4V-2', '#777', 2) + p('M49 0h12v8H49z', '#e0302a') + p('M55 1.500l.9 1.800 2 .2-1.500 1.300.4 2-1.800-1-1.800 1 .4-2-1.500-1.300 2-.2z', '#ffd93b'));
save('tiles/prop_metropolis', ground('#b9c7cf') + r(12, 44, 18, 36, '#4a87b5', 1) + r(68, 36, 18, 44, '#e08a4a', 1) + p('M36 80V26q0-14 14-18v72z', '#2f6f9e') + p('M50 8q12 8 12 24v48H50z', '#5cb0d8') + p('M60 36h12l-2 5H60z', '#dfe9ee') + windows(16, 50, 2, 4, '#ffe9a0', 7, 7) + windows(72, 42, 2, 5, '#ffe9a0', 7, 7) + windows(41, 32, 1, 6, '#bfe4f5', 7, 8));
save('tiles/tile_train', ground('#c5cdd3') + l('M8 82h80', '#6a7884', 4) + p('M10 40q0-10 10-10h44q22 0 24 34 0 10-8 10H18q-8 0-8-8z', '#d5483a') + r(10, 54, 78, 5, '#fff') + r(18, 36, 12, 12, '#bfe4f5', 2) + r(34, 36, 12, 12, '#bfe4f5', 2) + p('M54 36h10q10 0 14 12H54z', '#bfe4f5') + [24, 40, 68].map((x) => c(x, 76, 6, '#34424e') + c(x, 76, 2.5, '#c5cdd3')).join(''));
save('tiles/tile_ship', sea + p('M8 60h80l-12 22H20z', '#2f5f86') + r(8, 60, 80, 5, '#fff') + r(24, 46, 44, 14, '#fff8ea', 2) + r(32, 34, 28, 12, '#fff8ea', 2) + windows(29, 50, 5, 1, '#56b3d8', 8) + p('M42 34V18h12v16z', '#e0483a') + r(42, 22, 12, 4, '#fff') + c(60, 12, 5, '#ffffffbb') + c(68, 7, 3.500, '#ffffff88'));
save('tiles/tile_bus', ground('#c5cdd3') + r(8, 30, 80, 44, '#f2a52e', 8) + r(8, 56, 80, 6, '#fff') + [14, 30, 46].map((x) => r(x, 37, 13, 14, '#bfe4f5', 2)).join('') + r(63, 37, 20, 28, '#bfe4f5', 3) + c(26, 76, 8, '#34424e') + c(26, 76, 3, '#c5cdd3') + c(70, 76, 8, '#34424e') + c(70, 76, 3, '#c5cdd3'));
save('tiles/tile_power', c(48, 40, 26, '#ffd34d') + c(48, 40, 34, '#ffd34d33') + r(37, 64, 22, 6, '#8fa0ae', 2) + r(39, 71, 18, 5, '#6a7884', 2) + r(42, 77, 12, 5, '#4a5762', 2) + p('M53 18 35 43h11l-4 19 19-26H50z', '#fff'));
save('tiles/tile_tax', p('M20 10h50l8 8v66l-7-5-7 5-8-5-8 5-8-5-7 5-7-5-6 5z', '#fffaf0') + l('M30 28h28M30 38h36M30 48h20', '#a9b6bf', 4) + c(66, 62, 17, '#e0483a') + l('M60 68l12-12', '#fff', 4) + c(60, 57, 3, '#fff') + c(72, 67, 3, '#fff'));
save('tiles/card_community', ground('#e6c68a') + r(12, 44, 72, 36, '#a8602f', 4) + p('M12 44q0-22 20-22h32q20 0 20 22z', '#c9804a') + r(12, 42, 72, 6, '#ffc844') + r(24, 22, 6, 58, '#ffc844') + r(66, 22, 6, 58, '#ffc844') + r(40, 38, 16, 18, '#ffe28a', 3) + c(48, 45, 3, '#7a4a26') + r(46.500, 46, 3, 6, '#7a4a26'));
save('tiles/card_chance', c(48, 48, 38, '#fff') + ['#e0483a', '#ffc844', '#4bb36b', '#3e8ed0', '#a35fc0', '#f2805a'].map((k, i) => { const a = (i * Math.PI) / 3, b = ((i + 1) * Math.PI) / 3; return p(`M48 48L${48 + 34 * Math.cos(a)} ${48 + 34 * Math.sin(a)}A34 34 0 0 1 ${48 + 34 * Math.cos(b)} ${48 + 34 * Math.sin(b)}z`, k); }).join('') + c(48, 48, 15, '#fff') + `<text x="48" y="57" font-family="Arial" font-weight="900" font-size="25" text-anchor="middle" fill="#c63d2f">?</text>` + p('M42 4h12l-6 14z', '#34506b'));
save('tiles/corner_start', p('M10 40h44V22l34 28-34 28V60H10z', '#e0483a') + p('M10 40h44V22l34 28-6 0-24-18v12H10z', '#f2805a'));
save('tiles/corner_island', sea + `<ellipse cx="48" cy="72" rx="32" ry="10" fill="#f6dc9c"/>` + palm(46, 72, 1.6));
save('tiles/corner_festival', ['#ffc844', '#e0483a', '#d63f73', '#4bb36b'].map((k, i) => { const x = [48, 24, 74, 50][i], y = [30, 52, 54, 68][i]; return Array.from({ length: 8 }, (_, j) => { const a = (j * Math.PI) / 4; return l(`M${x + 6 * Math.cos(a)} ${y + 6 * Math.sin(a)}L${x + 18 * Math.cos(a)} ${y + 18 * Math.sin(a)}`, k, 3.500); }).join(''); }).join(''));
save('tiles/corner_airport', `<g transform="rotate(-35 48 48)">${p('M44 8q4-8 8 0v28l34 20v8L52 54v20l10 8v6l-14-4-14 4v-6l10-8V54L10 64v-8l34-20z', '#3e8ed0')}</g>`);

const badge = (bg: string, inner: string) => c(48, 48, 44, bg) + inner;
save('cards/rocket', badge('#e3f1fb', p('M48 10q18 16 14 48H34q-4-32 14-48z', '#fff') + p('M48 10q9 8 12 20H36q3-12 12-20z', '#e0483a') + c(48, 40, 7, '#3e8ed0') + p('M34 46 22 64l13-3zM62 46l12 18-13-3z', '#e0483a') + p('M40 60h16l-8 24z', '#ffb92e')));
const coin = (x: number, y: number, s = 12) => c(x, y, s, '#e8a92c') + c(x, y, s * 0.78, '#ffd34d') + `<text x="${x}" y="${y + s * 0.42}" font-family="Arial" font-weight="900" font-size="${s * 1.2}" text-anchor="middle" fill="#a86f10">₫</text>`;
save('cards/dividend', badge('#e6f6e4', r(18, 58, 12, 18, '#4bb36b', 2) + r(36, 46, 12, 30, '#4bb36b', 2) + r(54, 34, 12, 42, '#4bb36b', 2) + l('M18 46 38 32l10 6 26-20M62 16h13v13', '#1f7a4a', 5) + coin(72, 62, 13)));
save('cards/festival', badge('#fdeaf1', lant(34, 44, 1.2, '#e0483a') + lant(64, 50, 1.1, '#f2b632') + l('M12 22q36 12 72 0', '#7a4a26', 3)));
save('cards/tax', badge('#fdeceb', r(16, 60, 64, 10, '#6a7884', 2) + l('M16 60q32-36 64 0M32 60V44M48 60V40M64 60V44', '#e0483a', 5) + r(22, 70, 8, 12, '#8fa0ae') + r(66, 70, 8, 12, '#8fa0ae')));
save('cards/shield', badge('#e3f1fb', p('M48 14l28 10v22q0 24-28 36-28-12-28-36V24z', '#3e8ed0') + p('M48 14v68q-28-12-28-36V24z', '#66aee4') + l('M36 48l9 9 17-19', '#fff', 7)));
save('cards/repair', badge('#fff3dc', `<g transform="rotate(45 48 48)">${r(43, 34, 10, 48, '#a8602f', 4)}${r(28, 16, 40, 20, '#6a7884', 4)}</g><g transform="rotate(-45 48 48)">${r(44, 30, 8, 52, '#8fa0ae', 4)}${p('M36 14v14l12 8 12-8V14l-7 10H43z', '#8fa0ae')}</g>`));
save('cards/treasure', badge('#fff3dc', r(20, 48, 56, 28, '#a8602f', 4) + p('M20 46q0-18 16-18h24q16 0 16 18z', '#c9804a') + coin(36, 44, 9) + coin(50, 40, 10) + coin(62, 45, 8) + r(20, 48, 56, 5, '#ffc844') + r(42, 48, 12, 14, '#ffe28a', 2)));
save('cards/gift', badge('#fdeaf1', r(20, 40, 56, 38, '#d63f73', 3) + r(16, 32, 64, 13, '#e8628e', 3) + r(42, 32, 12, 46, '#ffc844') + l('M48 32q-22-4-16-14 8-6 16 14 8-20 16-14 6 10-16 14z', '#ffc844', 5)));
save('cards/scholarship', badge('#e6f6e4', p('M48 22 90 40 48 58 6 40z', '#34506b') + p('M26 50v16q22 14 44 0V50l-22 9z', '#4a6d8c') + l('M82 43v22', '#ffc844', 4) + c(82, 68, 5, '#ffc844')));
save('cards/island', badge('#dfe9f0', p('M22 40q-10-2-8-12 4-10 14-6 6-14 22-10 12 4 12 14 14-2 14 8t-12 8z', '#7d93a5') + p('M50 36 38 56h9l-5 16 18-22h-9l5-14z', '#ffc844') + `<ellipse cx="48" cy="78" rx="26" ry="6" fill="#56c3dc"/>`));
save('cards/refund', badge('#e6f6e4', r(18, 34, 60, 36, '#4bb36b', 4) + r(23, 39, 50, 26, '#8ad49b', 2) + coin(48, 52, 11) + l('M30 24q18-12 36 0M66 24v-9M66 24h-9', '#1f7a4a', 5)));

console.log('Default art ready in', out);
