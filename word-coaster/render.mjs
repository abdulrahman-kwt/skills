// يرسم فيلم word-coaster فريم فريم ويطلّع MP4 (1080x1920). نفس الثانية تطلع نفس الصورة على أي جهاز.
//   node render.mjs my-coaster                      → my-coaster/video.mp4
//   node render.mjs my-coaster --stills 2,9,15,20   → my-coaster/check/sheet.png (لقطات مقصوصة مثل ما يعرضها الآيفون)
//   node render.mjs my-coaster --audio voice.wav    → يحط الصوت على الفيديو
//   خيارات: --fps 30 (أسرع رندر، الافتراضي من project.json) · --workers 2 · --out name.mp4
// المحرك: بلقن ماجد الزعابي (majed-video 6.11.0، MIT). شوف CREDITS.md.
import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const projArg = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (!projArg) { console.error('usage: node render.mjs <project-folder> [--stills 2,9,15] [--audio voice.wav] [--fps 30] [--out out.mp4]'); process.exit(1); }
const PROJ = path.resolve(projArg);
if (!fs.existsSync(path.join(PROJ, 'project.json'))) { console.error('ما لقيت project.json داخل ' + PROJ); process.exit(1); }
const ENGINE = fs.existsSync(path.join(PROJ, 'engine', 'engine.html')) ? path.join(PROJ, 'engine') : path.join(HERE, 'engine');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  let f = null;
  if (u.startsWith('/proj/')) f = path.join(PROJ, u.slice(6));
  else if (u.startsWith('/engine/')) f = path.join(ENGINE, u.slice(8));
  if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const gl = process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ args: [...gl, '--ignore-gpu-blocklist', '--enable-webgl', '--force-color-profile=srgb', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
async function openPage() {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) console.log('page error:', m.text()); });
  page.on('pageerror', e => console.log('page error:', e.message));
  await page.goto(`http://127.0.0.1:${port}/engine/engine.html?proj=/proj/&render=1&scale=1`);
  await page.waitForFunction('window.MOTION && (MOTION.ready || MOTION.error)', null, { timeout: 120000 });
  const err = await page.evaluate('MOTION.error');
  if (err) { console.error('الفيلم ما اشتغل:\n' + err); await browser.close(); server.close(); process.exit(1); }
  return page;
}
const b64 = d => Buffer.from(d.slice(d.indexOf(',') + 1), 'base64');
const run = a => { const r = spawnSync(ffmpegPath, ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' }); if (r.status) { console.error('ffmpeg failed'); process.exit(r.status); } };

const page = await openPage();
const info = await page.evaluate('MOTION.info');
const fps = +opt('fps', info.fps || 60), dur = info.duration;
console.log(`🎬 ${info.W}x${info.H} · ${fps} fps · ${dur.toFixed(2)} s`);

if (opt('stills', null)) {
  const dir = path.join(PROJ, 'check'); fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (/^s\d+\.jpg$/.test(f)) fs.rmSync(path.join(dir, f));
  const ts = opt('stills').split(',').map(Number);
  for (let i = 0; i < ts.length; i++) fs.writeFileSync(path.join(dir, `s${String(i).padStart(3, '0')}.jpg`), b64(await page.evaluate(t => MOTION.frameJPEG(t, 0.92), ts[i])));
  const cols = Math.min(4, ts.length), rows = Math.ceil(ts.length / cols);
  run(['-framerate', '1', '-i', path.join(dir, 's%03d.jpg'), '-vf', `crop=887:1920:96:0,scale=400:-1,tile=${cols}x${rows}`, '-frames:v', '1', path.join(dir, 'sheet.png')]);
  console.log('✅ ' + path.join(dir, 'sheet.png') + '  | الثواني: ' + ts.join(', '));
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'word-coaster-')), n = Math.round(dur * fps);
  const pages = [page]; for (let i = 1; i < +opt('workers', 2); i++) pages.push(await openPage());
  let next = 0, done = 0; const T0 = Date.now();
  await Promise.all(pages.map(async pg => {
    while (next < n) {
      const f = next++;
      fs.writeFileSync(path.join(dir, `f${String(f).padStart(6, '0')}.jpg`), b64(await pg.evaluate(t => MOTION.frameJPEG(t, 0.95), f / fps)));
      if (++done % 60 === 0 || done === n) process.stdout.write(`\r  ${done}/${n} فريم · باقي ${(((Date.now() - T0) / done) * (n - done) / 1000).toFixed(0)} ث   `);
    }
  }));
  console.log('');
  const out = path.resolve(opt('out', path.join(PROJ, 'video.mp4'))), a = ['-framerate', String(fps), '-i', path.join(dir, 'f%06d.jpg')];
  const audio = opt('audio', null); if (audio) a.push('-i', path.resolve(audio));
  a.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(fps));
  if (audio) a.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
  a.push('-movflags', '+faststart', out);
  run(a); fs.rmSync(dir, { recursive: true, force: true });
  console.log('✅ ' + out);
}
await browser.close(); server.close();
