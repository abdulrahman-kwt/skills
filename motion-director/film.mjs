// Turns a film folder into one HTML file, check pictures, and an MP4 with its sound.
// Run it from the work folder (the one that holds engine/ and the film's folder):
//   node film.mjs my-film                         → my-film/index.html : the whole film in one file, opens with a double click
//   node film.mjs my-film --check                 → my-film/check/sheet.png : 12 seconds spread over the film, side by side
//   node film.mjs my-film --check 3,3.2,3.4       → the same for the seconds you name (use close ones around a fast move)
//   node film.mjs my-film --video                 → my-film/video.mp4 (1080x1920, 30 fps, with the sound)
//   options: --wide (1920x1080)   --fps 60
// --check reports how loud each second is. --video also reports sudden jumps, black stretches and moments where nothing moves.
import { chromium } from 'playwright';
import ffmpegBundled from 'ffmpeg-static';
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2), film = args[0];
if (!film || !fs.existsSync(path.join(film, 'film.js'))) { console.error('usage: node film.mjs <film folder> [--check [seconds]] [--video] [--wide] [--fps 30]   (the folder must hold film.js)'); process.exit(1); }
const has = k => args.includes('--' + k), val = (k, d) => { const v = args[args.indexOf('--' + k) + 1]; return has(k) && v && !v.startsWith('--') ? v : d; };
const dir = path.resolve(film), page0 = path.join(dir, 'index.html'), [W, H] = has('wide') ? [1920, 1080] : [1080, 1920];
// newer npm versions skip install scripts, so ffmpeg-static can be there without its program: fetch it once, else use the one on this computer
let ffmpeg = ffmpegBundled;
if (!ffmpeg || !fs.existsSync(ffmpeg)) {
  if (spawnSync('ffmpeg', ['-version']).status === 0) ffmpeg = 'ffmpeg';
  else { console.error('ffmpeg is missing. Run this once, then try again:\n  node node_modules/ffmpeg-static/install.js'); process.exit(1); }
}
const run = a => { const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' }); if (r.status) process.exit(r.status || 1); };

const js = (await build({ entryPoints: [path.join(dir, 'film.js')], bundle: true, minify: true, format: 'iife', charset: 'utf8', write: false, logLevel: 'error', loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.wav': 'dataurl', '.mp3': 'dataurl', '.glsl': 'text' } })).outputFiles[0].text;
fs.writeFileSync(page0, `<!doctype html><html lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${path.basename(dir)}</title></head><body><script>${js.replaceAll('</script', '<\\/script')}</script></body></html>`);
console.log('film:', page0, `(${(fs.statSync(page0).size / 1e6).toFixed(1)} MB)`);
if (!has('check') && !has('video')) process.exit(0);

// The browser that paints the frames: Playwright's own, else the Chrome or Edge already on this computer (hidden, with an empty profile of its own).
const args3d = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'];
let browser; for (const channel of [undefined, 'chrome', 'msedge']) { browser = await chromium.launch({ channel, args: args3d }).catch(() => null); if (browser) { console.log('browser:', channel || 'playwright chromium'); break; } }
if (!browser) { console.error('no browser found. Install Google Chrome, or run: npx playwright install chromium'); process.exit(1); }
const page = await browser.newPage({ viewport: { width: W, height: H } }); const errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
await page.goto(pathToFileURL(page0).href + '?rec=1');
const ok = await page.waitForFunction('window.READY===true', null, { timeout: 60000 }).then(() => true, () => false);
if (!ok) { console.error('the film did not start:', errors.join('\n') || 'no error was printed'); await browser.close(); process.exit(1); }
const dur = await page.evaluate('window.DUR'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'motion-director-'));

const wav = Buffer.from(await page.evaluate('window.wav()'), 'base64'), wavFile = path.join(tmp, 'sound.wav');
if (wav.length) {
  fs.writeFileSync(wavFile, wav); const bars = [];
  for (let s = 0; s < dur; s++) { let e = 0, n = 0; for (let i = 44 + s * 192000; i < Math.min(wav.length - 1, 44 + (s + 1) * 192000); i += 2) { e += (wav.readInt16LE(i) / 32768) ** 2; n++; } bars.push(n ? Math.round(10 * Math.log10(e / n + 1e-9)) : -90); }
  const q = []; let from = null; for (let k = 0; k <= Math.floor(dur * 10); k++) { let p = 0; const s0 = 44 + k * 19200; for (let i = s0; i < Math.min(wav.length - 1, s0 + 19200); i += 2) p = Math.max(p, Math.abs(wav.readInt16LE(i))); const hush = s0 < wav.length && p < 330; if (hush && from === null) from = k; if (!hush && from !== null) { q.push(`${from / 10}-${k / 10}s`); from = null; } }
  console.log('silent stretches (a pause before the big moment is good, others are holes):', q.join(', ') || 'none');
  console.log('sound, dB per second:', bars.map((b, i) => `${i}s ${b <= -60 ? 'SILENT' : b}`).join(' | '));
} else console.log('sound: NONE (the film has no sound function)');

const shot = async (t, f) => { await page.evaluate(`window.renderAt(${t})`); await page.screenshot({ path: f, type: 'jpeg', quality: 95 }); };
if (has('check')) {
  const ts = val('check', Array.from({ length: 12 }, (_, i) => +(dur * (i + .5) / 12).toFixed(2)).join(',')).split(',').map(Number), out = path.join(dir, 'check'); fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) if (/^s\d+\.jpg$/.test(f)) fs.rmSync(path.join(out, f));
  for (let i = 0; i < ts.length; i++) await shot(ts[i], path.join(out, `s${String(i).padStart(3, '0')}.jpg`));
  const cols = Math.min(has('wide') ? 3 : 6, ts.length), rows = Math.ceil(ts.length / cols);
  run(['-framerate', '1', '-i', path.join(out, 's%03d.jpg'), '-vf', `scale=${has('wide') ? 640 : 320}:-1,tile=${cols}x${rows}:padding=6:color=gray`, '-frames:v', '1', path.join(out, 'sheet.png')]);
  console.log('sheet:', path.join(out, 'sheet.png'), '| seconds:', ts.join(', '), '| film length:', dur, '| full size: check/s000.jpg ...');
}
if (has('video')) {
  const fps = +val('fps', 30), n = Math.round(dur * fps), out = path.join(dir, 'video.mp4');
  for (let i = 0; i < n; i++) { await shot(i / fps, path.join(tmp, `f${String(i).padStart(5, '0')}.jpg`)); if (i % 90 === 0) console.log(`frame ${i}/${n}`); }
  run(['-framerate', String(fps), '-i', path.join(tmp, 'f%05d.jpg'), ...(wav.length ? ['-i', wavFile, '-c:a', 'aac', '-b:a', '224k'] : []), '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-t', String(dur), '-movflags', '+faststart', out]);
  const r = spawnSync(ffmpeg, ['-i', out, '-vf', 'blackdetect=d=0.05:pix_th=0.04,freezedetect=n=-60dB:d=0.6', '-an', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const black = [...r.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map(m => `${m[1]}-${m[2]}s`), frozen = [...r.matchAll(/freeze_start: ([\d.]+)/g)].map(m => m[1] + 's');
  const d = [...spawnSync(ffmpeg, ['-loglevel', 'error', '-i', out, '-vf', 'scale=180:-2,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-an', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1e8 }).stdout.matchAll(/YAVG=([\d.]+)/g)].map(m => +m[1]);
  const jumps = d.map((v, i) => { const n = [...d.slice(Math.max(1, i - 4), i), ...d.slice(i + 1, i + 5)].sort((a, b) => a - b), m = n[n.length >> 1] || 0; return i && v > 2.2 * m + .8 ? `${(i / fps).toFixed(2)}s` : ''; }).filter(Boolean);
  console.log('sudden changes (fine if you cut or flash there, otherwise a jump to fix):', jumps.join(', ') || 'none');
  console.log('black stretches:', black.join(', ') || 'none', '| nothing moves from:', frozen.join(', ') || 'none'); console.log('video:', out, `(${n} frames, ${dur}s)`);
}
if (errors.length) console.log('page errors:', [...new Set(errors)].slice(0, 5).join('\n'));
fs.rmSync(tmp, { recursive: true, force: true }); await browser.close();
