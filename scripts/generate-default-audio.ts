/** Synthesises stand-in WAV sounds for slots that have no recording. A slot that already has a file is left alone. */
import fs from 'node:fs';
import path from 'node:path';

const SR = 22050;
const out = path.resolve('public/assets/audio');
const force = process.argv.includes('--force');
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

class Track {
  buf: Float32Array;
  constructor(readonly sec: number, readonly loop = false) {
    this.buf = new Float32Array(Math.round(sec * SR));
  }
  private add(start: number, dur: number, fn: (t: number, i: number) => number) {
    const s0 = Math.round(start * SR), n = Math.round(dur * SR);
    for (let i = 0; i < n; i++) {
      const k = this.loop ? (s0 + i) % this.buf.length : s0 + i;
      if (k >= this.buf.length) break;
      const fade = Math.min(1, (n - i) / 300);
      this.buf[k] += fn(i / SR, i) * fade;
    }
    return this;
  }
  /** Struck wooden bar: warm and short. */
  marimba(at: number, f: number, g = 0.4, d = 0.5) {
    return this.add(at, d, (t) => g * Math.min(1, t * 400) * (Math.sin(6.2832 * f * t) * Math.exp(-t * 7 / d * 0.6) + 0.28 * Math.sin(6.2832 * f * 3.93 * t) * Math.exp(-t * 26) + 0.08 * Math.sin(6.2832 * f * 9.2 * t) * Math.exp(-t * 60)));
  }
  bell(at: number, f: number, g = 0.3, d = 0.9) {
    return this.add(at, d, (t) => g * Math.min(1, t * 600) * (Math.sin(6.2832 * f * t) * Math.exp(-t * 5 / d) + 0.45 * Math.sin(6.2832 * f * 2.76 * t) * Math.exp(-t * 9 / d) + 0.22 * Math.sin(6.2832 * f * 5.4 * t) * Math.exp(-t * 16 / d)));
  }
  /** Plucked string with a slight bend, in the spirit of a đàn tranh. */
  pluck(at: number, f: number, g = 0.3, d = 0.9) {
    const N = Math.round(SR / f), ring = Float32Array.from({ length: N }, rnd);
    let k = 0;
    return this.add(at, d, (t) => { const v = ring[k]; ring[k] = 0.5 * (ring[k] + ring[(k + 1) % N]) * 0.996; k = (k + 1) % N; return v * g * Math.exp(-t * 1.6 / d); });
  }
  bass(at: number, f: number, g = 0.35, d = 0.5) {
    return this.add(at, d, (t) => g * Math.min(1, t * 90) * Math.exp(-t * 3 / d) * (Math.sin(6.2832 * f * t) + 0.25 * Math.sin(12.566 * f * t)));
  }
  noise(at: number, d: number, g: number, lp = 0.5, decay = 30, hp = false) {
    let y = 0;
    return this.add(at, d, (t) => { const x = rnd(); y += lp * (x - y); return (hp ? x - y : y) * g * Math.exp(-t * decay); });
  }
  sweep(at: number, f0: number, f1: number, d: number, g = 0.3, shape: 'sin' | 'soft' = 'sin') {
    let ph = 0;
    return this.add(at, d, (t) => { const q = t / d; ph += (6.2832 * (f0 * Math.pow(f1 / f0, q))) / SR; const v = shape === 'sin' ? Math.sin(ph) : Math.tanh(2 * Math.sin(ph)); return v * g * Math.sin(Math.PI * Math.min(1, q * 0.96 + 0.04)); });
  }
  save(name: string, peak = 0.7) {
    const f = path.join(out, `${name}.wav`);
    if (['mp3', 'ogg', 'm4a'].some((e) => fs.existsSync(path.join(out, `${name}.${e}`)))) return;
    if (fs.existsSync(f) && !force) return;
    let m = 0;
    for (const v of this.buf) m = Math.max(m, Math.abs(v));
    const k = m ? peak / m : 0, n = this.buf.length, b = Buffer.alloc(44 + n * 2);
    b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(this.buf[i] * k * 32767), 44 + i * 2);
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(f, b);
  }
}
const N = (semi: number) => 440 * Math.pow(2, semi / 12); // semitones from A4
const seq = (tr: Track, notes: number[], gap: number, kind: 'marimba' | 'bell' | 'pluck' = 'marimba', g = 0.4) => { notes.forEach((n, i) => tr[kind](i * gap, N(n), g)); return tr; };

new Track(0.09).marimba(0, N(7), 0.4, 0.09).save('ui-click', 0.32);
seq(new Track(0.35), [3, 10], 0.06).save('ui-open', 0.35);
new Track(0.3).marimba(0, N(-10), 0.4, 0.16).marimba(0.1, N(-13), 0.4, 0.2).save('ui-error', 0.45);
seq(new Track(1.1), [3, 7, 10, 15], 0.1, 'bell').save('turn-start', 0.55);
const roll = new Track(1.15);
for (let i = 0, t = 0; t < 0.95; i++) { roll.noise(t, 0.05, 0.9, 0.35, 90).marimba(t, 700 + Math.abs(rnd()) * 900, 0.18, 0.05); t += 0.045 + i * 0.0045 + Math.abs(rnd()) * 0.02; }
roll.save('dice-roll', 0.55);
new Track(0.3).noise(0, 0.08, 1, 0.25, 60).marimba(0, 420, 0.5, 0.12).noise(0.1, 0.06, 0.6, 0.3, 70).marimba(0.1, 560, 0.3, 0.1).save('dice-land', 0.6);
seq(new Track(0.9), [10, 15, 19, 22], 0.07, 'bell').save('dice-double', 0.55);
new Track(0.14).marimba(0, 620, 0.5, 0.12).noise(0, 0.02, 0.35, 0.4, 140).save('token-step', 0.42);
new Track(0.35).bass(0, 150, 0.8, 0.2).marimba(0.01, 420, 0.4, 0.2).noise(0, 0.04, 0.4, 0.2, 80).save('token-land', 0.6);
new Track(1.3).sweep(0, 220, 880, 1.1, 0.18, 'soft').noise(0, 1.2, 0.35, 0.12, 1.5).bell(1, N(15), 0.25, 0.3).save('token-fly', 0.45);
seq(new Track(1), [3, 7, 10, 15, 19], 0.075, 'bell').save('salary', 0.5);
const buy = new Track(1.1).noise(0, 0.05, 0.9, 0.2, 60).bass(0, 110, 0.8, 0.16);
[3, 10, 15].forEach((n, i) => buy.bell(0.14 + i * 0.09, N(n), 0.35, 0.8)); buy.save('buy', 0.6);
const build = new Track(0.95);
[0, 0.16, 0.32].forEach((t, i) => build.noise(t, 0.05, 0.8, 0.3, 80).marimba(t, 330 + i * 90, 0.5, 0.12)); build.bell(0.5, N(15), 0.4, 0.45).save('build', 0.58);
const cin = new Track(0.7); [0, 0.06, 0.12, 0.19].forEach((t, i) => cin.bell(t, 2100 + i * 260, 0.25, 0.35)); cin.save('coin-in', 0.4);
const cout = new Track(0.6); [0, 0.08, 0.16].forEach((t, i) => cout.bell(t, 2100 - i * 330, 0.25, 0.3)); cout.marimba(0.16, N(-9), 0.4, 0.3).save('coin-out', 0.42);
new Track(0.45).noise(0, 0.16, 0.8, 0.6, 18, true).sweep(0, 400, 1000, 0.14, 0.12).bell(0.16, N(12), 0.25, 0.28).save('card-flip', 0.45);
new Track(1.2).pluck(0, N(-14), 0.8, 0.5).pluck(0.22, N(-15), 0.8, 0.5).pluck(0.44, N(-17), 0.9, 0.7).bass(0.44, N(-29), 0.7, 0.6).save('jail', 0.6);
seq(new Track(0.9), [-2, 3, 10], 0.1, 'pluck', 0.7).save('release', 0.55);
const fest = new Track(1.7); [0, 0.14, 0.28, 0.35, 0.42].forEach((t) => fest.bass(t, 95, 0.8, 0.18).noise(t, 0.05, 0.4, 0.2, 60));
[7, 10, 15, 19, 22].forEach((n, i) => fest.bell(0.55 + i * 0.08, N(n), 0.3, 0.7)); fest.save('festival', 0.58);
new Track(1).bell(0, N(-2), 0.5, 0.9).bell(0.22, N(3), 0.5, 0.75).save('auction-start', 0.5);
new Track(0.25).marimba(0, N(10), 0.5, 0.2).noise(0, 0.03, 0.4, 0.3, 90).save('auction-bid', 0.45);
const won = new Track(1); [0, 0.18].forEach((t) => won.noise(t, 0.06, 1, 0.2, 60).bass(t, 130, 0.9, 0.14)); won.bell(0.36, N(15), 0.35, 0.6).save('auction-won', 0.6);
seq(new Track(0.9), [3, 7, 3, 10], 0.1).save('trade', 0.5);
new Track(1.7).pluck(0, N(-2), 0.7, 0.6).pluck(0.25, N(-4), 0.7, 0.6).pluck(0.5, N(-7), 0.7, 0.6).pluck(0.78, N(-14), 0.9, 0.9).bass(0.78, N(-26), 0.8, 0.9).save('bankrupt', 0.6);
const win = new Track(3); [3, 3, 3, 7, 10, 7, 10, 15].forEach((n, i) => win.marimba([0, 0.13, 0.26, 0.4, 0.66, 0.92, 1.05, 1.3][i], N(n), 0.5, 0.6));
[15, 19, 22, 27].forEach((n) => win.bell(1.3, N(n), 0.22, 1.6)); [0, 0.4, 0.66, 1.3].forEach((t) => win.bass(t, 98, 0.8, 0.3)); win.save('win', 0.65);

// --- background loops, D minor pentatonic
const scale = [-7, -4, -2, 0, 3, 5, 8, 10, 12, 15];
function music(name: string, bpm: number, bars: number, density: number, lead: 'pluck' | 'marimba') {
  const beat = 60 / bpm, tr = new Track(bars * 4 * beat, true), roots = [-19, -23, -16, -21];
  let pos = 4;
  for (let b = 0; b < bars; b++) {
    const t0 = b * 4 * beat, root = roots[Math.floor(b / 2) % 4];
    tr.bass(t0, N(root - 12), 0.34, 1.1).bass(t0 + 2.5 * beat, N(root - 5), 0.2, 0.7);
    [0, 1, 2, 3].forEach((q) => { tr.marimba(t0 + (q + 0.5) * beat, N(root + [12, 19, 24, 19][q]), 0.11, 0.5); if (density > 0.5) tr.noise(t0 + (q + 0.5) * beat, 0.05, 0.05, 0.5, 70, true); });
    for (let e = 0; e < 8; e++) {
      const phrase = b % 4 === 3 ? density * 0.45 : density;
      if (Math.abs(rnd()) < phrase * (e % 2 ? 0.55 : 1)) {
        pos = Math.max(0, Math.min(scale.length - 1, pos + Math.round(rnd() * 2.2)));
        const swing = e % 2 ? 0.06 * beat : 0;
        tr[lead](t0 + e * 0.5 * beat + swing, N(scale[pos]), lead === 'pluck' ? 0.3 : 0.24, 1);
        if (Math.abs(rnd()) < 0.14) tr.bell(t0 + e * 0.5 * beat, N(scale[pos] + 12), 0.05, 1);
      }
    }
  }
  tr.save(name, 0.5);
}
music('bgm-game', 100, 16, 0.6, 'marimba');
console.log('Default audio ready in', out);
