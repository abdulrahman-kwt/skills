#!/usr/bin/env node
/* طبقة الشكل: تاخذ فريمات فيلم ماجد (renders/frames) وتحطها داخل شكل الأسلوب، وتطلع الفيديو النهائي بصوته.
   node compose.js <proj> still 1 5 12      → renders/shape-preview/*.png (معاينة)
   node compose.js <proj> all [--workers 3] → <proj>/<الاسم>.mp4
   الأسلوب والعنوان واللون والخط من <proj>/look.json (تكتبه الصفحات). */
const fs = require('fs'), path = require('path'), http = require('http'), { spawnSync } = require('child_process');
const OURS = path.resolve(__dirname, '..'), MAJED = path.resolve(OURS, '../majed/video-ad-editor');
require(path.join(MAJED, 'motion/vendor.js'))();
let puppeteer; try { puppeteer = require('puppeteer-core'); } catch (e) { console.error('❌ الجهاز مو مجهز، شغّل bash ours/setup.sh: ' + e.message); process.exit(2); }
const glArgs = require(path.join(MAJED, 'scripts/_chrome_flags.js')), VF_ENCODE = glArgs.VF_ENCODE;
const argv = process.argv.slice(2), flag = (n, d) => { const i = argv.indexOf('--' + n); return i < 0 ? d : argv[i + 1]; };
const pos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
const [projArg, mode = 'still', ...rest] = pos; if (!projArg) { console.log('node compose.js <proj> still <t…> | all'); process.exit(1); }
const PROJ = path.resolve(projArg), J = f => JSON.parse(fs.readFileSync(path.join(PROJ, f), 'utf8')), has = f => fs.existsSync(path.join(PROJ, f));
const WORKERS = parseInt(flag('workers', '3')), CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const proj = J('project.json'), tl = J('timeline.json'), look = Object.assign({ shape: 'cards', prog: 'ltr', bw: true }, has('look.json') ? J('look.json') : {});
const R = path.join(PROJ, 'renders'), fdir = ['frames', 'frames_s0.5'].find(d => fs.existsSync(path.join(R, d)) && fs.readdirSync(path.join(R, d)).some(f => f.endsWith('.jpg')));
if (!fdir) { console.error('❌ ما فيه فريمات فيلم — ارسم الفيلم أول: python3 mm.py film <المشروع>'); process.exit(2); }
const fps = proj.fps || 60, nFilm = fs.readdirSync(path.join(R, fdir)).filter(f => /^f_\d+\.jpg$/.test(f)).length, dur = nFilm / fps;
const wave = (() => { try { const b = spawnSync('ffmpeg', ['-v', 'error', '-i', path.join(PROJ, 'clip.wav'), '-ac', '1', '-ar', '4000', '-f', 's16le', '-'], { maxBuffer: 1 << 28 }).stdout, n = 170, w = [], step = Math.floor(b.length / 2 / n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < step; k++) { const v = b.readInt16LE((i * step + k) * 2) / 32768; s += v * v; } w.push(Math.sqrt(s / step)); } const m = Math.max(...w, 1e-6); return w.map(v => +(v / m).toFixed(3)); } catch (e) { return []; } })();
const zooms = Object.fromEntries((proj.scenes || []).map(s => [s.id, !!s.zoom])), notes = Object.fromEntries((proj.scenes || []).map(s => [s.id, s.note])), extra = Object.fromEntries((proj.scenes || []).map(s => [s.id, { key: s.key, did: s.did }])), lineText = Object.fromEntries(tl.vo.map(l => [l.id, l.text]));
const data = { look, dur, clip: J('assets/clip.json'), sync: has('assets/sync.json') ? J('assets/sync.json') : [], film: { dir: fdir, n: nFilm, fps }, wave,
  rooms: JSON.parse(fs.readFileSync(path.join(__dirname, 'rooms.json'), 'utf8')).corners,
  vo: tl.vo.map(l => ({ id: l.id, start: l.start, end: l.end, text: l.text, words: l.words })),
  scenes: tl.scenes.map(s => ({ id: s.id, start: s.start, end: Math.min(s.end, dur), note: notes[s.id], zoom: zooms[s.id], key: (extra[s.id] || {}).key, did: (extra[s.id] || {}).did, text: (lineText[(s.lines || [])[0]] || '').split(' ').slice(0, 5).join(' ') })) };
if (mode === 'data') { fs.writeFileSync(path.join(R, 'shape-data.json'), JSON.stringify(data)); console.log('✓ renders/shape-data.json'); process.exit(0); }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf' };
const srv = http.createServer((q, s) => { if (q.url === '/favicon.ico') { s.writeHead(204); return s.end(); } const u = decodeURIComponent(q.url.split('?')[0]), f = u.startsWith('/proj/') ? path.join(PROJ, u.slice(6)) : u.startsWith('/ours/') ? path.join(OURS, u.slice(6)) : null;
  if (!f || !(f.startsWith(PROJ) || f.startsWith(OURS)) || !fs.existsSync(f)) { if (!/favicon/.test(u)) console.error("  404 " + u); s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(s); });
(async () => {
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: [...glArgs(), '--hide-scrollbars', '--force-color-profile=srgb', '--autoplay-policy=no-user-gesture-required'] });
  const open = async () => { const p = await browser.newPage(); await p.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/favicon/.test(m.text()) && errs.push(m.text()));
    await p.goto(base + '/ours/shapes/shape.html'); const info = await p.evaluate(d => SHAPE.init(d), data); if (errs.length) throw new Error('الشكل: ' + errs.join(' | ')); return { p, info, errs }; };
  const first = await open(), lead = first.info.lead, total = dur + lead, shot = async (pg, T, type) => { await pg.p.evaluate(t => SHAPE.seek(t), T); if (pg.errs.length) throw new Error(pg.errs.join(' | ')); return pg.p.screenshot({ type, quality: type === 'jpeg' ? 96 : undefined, clip: { x: 0, y: 0, width: 1080, height: 1920 } }); };
  if (mode === 'still') { const dir = path.join(R, 'shape-preview'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    for (const t of rest.map(Number)) { const f = path.join(dir, `t${t.toFixed(2).padStart(6, '0')}.png`); fs.writeFileSync(f, await shot(first, t, 'png')); console.log('  ✓ ' + path.relative(PROJ, f)); } await browser.close(); srv.close(); return; }
  const dir = path.join(R, 'shape'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const N = Math.round(total * fps), pages = [first]; for (let i = 1; i < WORKERS; i++) pages.push(await open()); let next = 0, done = 0, t0 = Date.now();
  await Promise.all(pages.map(async pg => { for (;;) { const f = next++; if (f >= N) return; fs.writeFileSync(path.join(dir, `f_${String(f).padStart(6, '0')}.jpg`), await shot(pg, f / fps, 'jpeg')); if (++done % 300 === 0) console.log(`  ${done}/${N} · ${((Date.now() - t0) / done).toFixed(0)} ms/فريم`); } }));
  await browser.close(); srv.close();
  const silent = path.join(R, 'shape.mp4'), run = a => { const r = spawnSync('ffmpeg', a, { stdio: ['ignore', 'inherit', 'inherit'] }); if (r.status !== 0) throw new Error('ffmpeg failed'); };
  run(['-y', '-v', 'error', '-framerate', String(fps), '-i', path.join(dir, 'f_%06d.jpg'), '-vf', VF_ENCODE, '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-profile:v', 'high', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-r', String(fps), '-movflags', '+faststart', silent]);
  // الصوت = ميكس ماجد (audio.py) مثل ما هو؛ بالتليفون يتأخر مع الفيلم (LEAD)
  const snd = ['final-nobed.mp4', 'final.mp4'].map(f => path.join(R, f)).find(f => fs.existsSync(f)); const out = path.join(PROJ, (look.name || look.shape) + '.mp4');
  if (fs.existsSync(out)) { let k = 1; const old = () => out.replace(/\.mp4$/, `-السابق${k > 1 ? '-' + k : ''}.mp4`); while (fs.existsSync(old())) k++; fs.copyFileSync(out, old()); }   // حدّث الفيديو: كل اللي قبله يقعد
  const clean = () => fs.rmSync(dir, { recursive: true, force: true });   // فريمات الشكل كبيرة (نص جيجا لنص دقيقة) وما نحتاجها بعد الفيديو
  if (!snd) { fs.copyFileSync(silent, out); clean(); console.log('⚠️ بدون صوت (شغّل audio.py أول): ' + out); return; }
  // ماجد يخلي الصوت الحقيقي واطي عشان ما يضغطه. نرفعه لين -14 (مقاس الريلات) برفع عادي بس: يوقف قبل ما توصل أعلى نقطة للحد، فالصوت نفسه ما يتغير
  const lv = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', snd, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '', last = r => parseFloat((lv.match(r) || []).pop()?.split(':')[1]);
  const up = Math.min(-14 - last(/I:\s+-?[\d.]+/g), -1.5 - last(/Peak:\s+-?[\d.]+/g)), gain = up > .3 && up < 30 ? `volume=${up.toFixed(1)}dB,` : '';
  run(['-y', '-v', 'error', '-i', silent, '-i', snd, '-filter_complex', `[1:a]${gain}adelay=${Math.round(lead * 1000)}:all=1,apad[a]`, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', out]);
  clean(); console.log(`✅ ${out}  (${total.toFixed(2)} ث · ${look.shape})`);
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
