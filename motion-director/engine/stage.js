// The stage: one clock for picture and sound. Do not edit; the film goes in <film folder>/film.js.
//
//   import { stage, ss, clamp, mix, pulse } from '../engine/stage.js';
//   stage({
//     dur: 14,                         // seconds
//     setup(canvas) {},                // may be async: build the scene once
//     resize(w, h, dpr) {},            // canvas size changed (vertical phone, or wide desktop)
//     draw(t) {},                      // paint second t. ONLY from t: no Math.random(), no clock, no "previous frame"
//     sound(ac, out) {},               // schedule every sound at its second: osc.start(4.2) ... connect to `out`
//   });
//
// The button and the video use the same recorded sound, so what you hear is what gets exported.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };   // smooth 0→1 between seconds a and b
export const mix = (a, b, k) => a + (b - a) * k;
export const pulse = (t, at, decay = 6) => t < at ? 0 : Math.exp(-(t - at) * decay);                    // 1 at the hit, then fades: shakes, flashes
export const rng = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;               // repeatable "random"
export function noise(ac, seconds = 1, seed = 7) { const r = rng(seed), b = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; return s; }

export async function stage({ dur, setup, resize, draw, sound }) {
  const SR = 48000, css = document.createElement('style');
  css.textContent = `*{margin:0;box-sizing:border-box}html,body{height:100%;background:#000;overflow:hidden}canvas{position:fixed;inset:0;width:100%;height:100%;display:block}
#go{position:fixed;inset:0;margin:auto;width:150px;height:150px;border:1px solid #ffffff40;border-radius:50%;background:#000000b0;color:#fff;font:600 24px/1.3 system-ui,sans-serif;cursor:pointer}#go[hidden]{display:none}#go:focus-visible{outline:3px solid #fff;outline-offset:8px}`;
  document.head.append(css);
  const canvas = document.createElement('canvas'), go = document.createElement('button'); go.id = 'go'; go.textContent = 'شغّلها'; go.dir = 'rtl'; document.body.append(canvas, go);
  const rec = new URLSearchParams(location.search).has('rec'); if (rec) go.hidden = true;
  let now = 0, playing = false, ac, src, buf;
  const fit = () => { const w = innerWidth, h = innerHeight, d = rec ? 1 : Math.min(devicePixelRatio || 1, 2); canvas.width = w * d; canvas.height = h * d; resize?.(w, h, d); };
  const mixdown = async () => {
    if (buf || !sound) return buf;
    const oc = new OfflineAudioContext(2, Math.ceil(SR * dur), SR), out = oc.createGain(); out.connect(oc.destination);
    await sound(oc, out); buf = await oc.startRendering();
    let peak = 0; for (let c = 0; c < 2; c++) for (const v of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
    if (peak > 0) for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= .84 / peak; }   // same loudness ceiling every time, never clips
    return buf;
  };
  await setup?.(canvas); fit(); draw(0);
  addEventListener('resize', () => { fit(); draw(now); });
  const stop = () => { playing = false; try { src?.stop(); } catch { } };
  go.onclick = async () => {
    go.hidden = true; ac ??= new AudioContext({ sampleRate: SR }); await ac.resume(); await mixdown();
    const t0 = ac.currentTime + .08; if (buf) { src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.start(t0); }
    playing = true; const loop = () => { if (!playing) return; now = clamp(ac.currentTime - t0, 0, dur); draw(now); if (now >= dur) { stop(); go.textContent = 'مرة ثانية'; go.hidden = false; } else requestAnimationFrame(loop); }; loop();
  };
  window.DUR = dur;
  window.renderAt = t => { stop(); now = t; draw(t); };
  window.wav = async () => {   // 16-bit WAV as base64, or '' for a silent film
    await mixdown(); if (!buf) return '';
    const n = buf.length, v = new DataView(new ArrayBuffer(44 + n * 4)), s = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt()));
    s(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 4, true);
    const L = buf.getChannelData(0), R = buf.getChannelData(1); for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, clamp(L[i], -1, 1) * 32767, true); v.setInt16(46 + i * 4, clamp(R[i], -1, 1) * 32767, true); }
    const u = new Uint8Array(v.buffer); let b = ''; for (let i = 0; i < u.length; i += 32768) b += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(b);
  };
  window.READY = true;
}
