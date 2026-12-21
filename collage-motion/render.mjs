// Renders a collage film to MP4, frame by frame (so the result is identical on every machine).
// Run it from the work folder (the one that holds engine/ and the film's folder):
//   node render.mjs my-collage                      → my-collage/video.mp4 (1080x1920, 30 fps)
//   node render.mjs my-collage --stills 1,4.5,9     → my-collage/check/sheet.png : those seconds side by side, cropped like an iPhone shows a reel
//   node render.mjs my-collage --audio voice.wav    → adds the sound
//   options: --fps 30  --out name.mp4  --keep (keep the frames folder)  --cols 4 (stills per row)  --full (stills not cropped)
// Anything the film prints with console.log shows up here as "film: ...".
import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const film = args[0] && !args[0].startsWith('--') ? args[0].replace(/\/+$/, '') : null;
if (!film || !fs.existsSync(path.join(film, 'film.html'))) { console.error('usage: node render.mjs <film folder> [--stills 1,2,3] [--audio a.wav] [--fps 30] [--out out.mp4]   (the folder must hold film.html)'); process.exit(1); }
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const filmDir = path.resolve(film), root = path.dirname(filmDir), name = path.basename(filmDir);
const fps = +opt('fps', 30), stills = opt('stills', null), audio = opt('audio', null), out = path.resolve(opt('out', path.join(filmDir, 'video.mp4')));

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
let failed = null;
page.on('console', m => { if (m.type() === 'error') console.log('page error:', m.text()); else if (m.type() === 'log') console.log('film:', m.text()); });
page.on('pageerror', e => { failed = e.message; });
page.on('requestfailed', r => console.log('file not found:', r.url().replace(`http://127.0.0.1:${port}/`, '')));
page.on('response', r => { if (r.status() === 404) console.log('file not found:', r.url().replace(`http://127.0.0.1:${port}/`, '')); });
await page.goto(`http://127.0.0.1:${port}/${encodeURIComponent(name)}/film.html`);
for (let i = 0; i < 300 && !failed; i++) { if (await page.evaluate('window.READY===true')) break; await new Promise(r => setTimeout(r, 200)); if (i === 299) failed = 'the film never called ready()'; }
if (failed) { console.error('film failed to start:', failed); await browser.close(); server.close(); process.exit(1); }
const dur = await page.evaluate('window.DUR');
const run = (a) => { const r = spawnSync(ffmpegPath, ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' }); if (r.status) process.exit(r.status); };

if (stills) {
  const dir = path.join(filmDir, 'check'); fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (/^s\d+\.png$/.test(f)) fs.rmSync(path.join(dir, f));
  const ts = stills.split(',').map(Number); let i = 0;
  for (const t of ts) { await page.evaluate(`window.renderAt(${t})`); await page.screenshot({ path: path.join(dir, `s${String(i++).padStart(3, '0')}.png`) }); }
  const cols = Math.min(+opt('cols', 4), ts.length), rows = Math.ceil(ts.length / cols);
  // crop=887:1920:96:0 is what an iPhone actually shows of a reel
  run(['-framerate', '1', '-i', path.join(dir, 's%03d.png'), '-vf', `${args.includes('--full') ? '' : 'crop=887:1920:96:0,'}scale=400:-1,tile=${cols}x${rows}`, '-frames:v', '1', path.join(dir, 'sheet.png')]);
  console.log('sheet:', path.join(dir, 'sheet.png'), '| seconds:', ts.join(', '), '| film length:', dur, '| full frames: check/s000.png ...');
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'collage-motion-')); const n = Math.round(dur * fps);
  for (let i = 0; i < n; i++) {
    await page.evaluate(`window.renderAt(${i / fps})`);
    await page.screenshot({ path: path.join(dir, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 95 });
    if (i % 60 === 0) console.log(`frame ${i}/${n}`);
  }
  const a = ['-framerate', String(fps), '-i', path.join(dir, 'f%05d.jpg')];
  if (audio) a.push('-i', path.resolve(audio));
  a.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p');
  if (audio) a.push('-c:a', 'aac', '-b:a', '224k', '-shortest');
  a.push('-movflags', '+faststart', out); run(a);
  if (!args.includes('--keep')) fs.rmSync(dir, { recursive: true, force: true });
  console.log('video:', out, `(${n} frames, ${dur}s)`);
}
await browser.close(); server.close();
