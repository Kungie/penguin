// Two noots when the work is done, one that goes up when Penguin waits for you. Made here from a few harmonics, no file.
import { isMac, native } from './kit.js';

const RATE = 22050;
/** One honk: pitch glides from a to b to c, with the closed "oo" of a beak that hardly opens. */
function honk(out, at, long, [a, b, c], loud) {
  const from = Math.round(at * RATE), n = Math.round(long * RATE); let turn = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n, pitch = t < 0.3 ? a + (b - a) * (t / 0.3) : b + (c - b) * ((t - 0.3) / 0.7);
    turn += (2 * Math.PI * pitch * (1 + 0.012 * Math.sin(2 * Math.PI * 31 * i / RATE))) / RATE;
    let v = 0;
    for (let k = 1; k <= 9; k++) { const f = pitch * k; v += Math.sin(turn * k) * (Math.exp(-(((f - 420) / 260) ** 2)) + 0.55 * Math.exp(-(((f - 980) / 330) ** 2)) + 0.1 / k); }
    out[from + i] += Math.tanh(v * 1.3) * loud * Math.min(1, t / 0.08) * Math.min(1, (1 - t) / 0.35);
  }
}
const make = { done: [0.62, (o) => { honk(o, 0, 0.19, [300, 372, 338], 0.5); honk(o, 0.27, 0.3, [292, 356, 286], 0.55); }], ask: [0.34, (o) => honk(o, 0, 0.3, [280, 330, 452], 0.5)] };
const made = {};
function wav(which) {
  if (made[which]) return made[which];
  const [long, play] = make[which], n = Math.round(long * RATE), out = new Float32Array(n); play(out);
  const b = new DataView(new ArrayBuffer(44 + n * 2)), word = (at, s) => { for (let i = 0; i < 4; i++) b.setUint8(at + i, s.charCodeAt(i)); };
  word(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); word(8, 'WAVE'); word(12, 'fmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); word(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, out[i])) * 32000, true);
  return (made[which] = new Uint8Array(b.buffer));
}
export function noot(which = 'done') {
  const bytes = wav(which);
  if (isMac) { let s = ''; for (const x of bytes) s += String.fromCharCode(x); return void native('sound', { data: btoa(s) }); }
  const a = new AudioContext();
  void a.decodeAudioData(bytes.slice().buffer).then((sound) => { const s = a.createBufferSource(), g = a.createGain(); g.gain.value = 0.5; s.buffer = sound; s.connect(g).connect(a.destination); s.onended = () => a.close(); s.start(); });
}
