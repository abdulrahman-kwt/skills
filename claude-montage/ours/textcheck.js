#!/usr/bin/env node
/* فحص الكلام (منا): يرسم لحظات من الفيلم مرة بالكلام ومرة بدونه، ويقارن. يمسك خمس أشياء:
   كلمتين لازقين أو راكبين · كلمة راكبة على الرسم · لون ما ينقرا على اللي وراه · كلمة طالعة برا المساحة · كلمة طالعة من ورقتها أو كرتها.
   node textcheck.js <proj> → يطبع اللي لقاه ويطلع بكود 3، أو «✓» وكود 0. واللقطات بـ<proj>/.chk/text/ */
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const MAJED = path.resolve(__dirname, '../majed/video-ad-editor'); require(path.join(MAJED, 'motion/vendor.js'))();
const puppeteer = require('puppeteer-core'), flags = require(path.join(MAJED, 'scripts/_chrome_flags.js'));
const PROJ = path.resolve(process.argv[2] || '.'), CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const WAS = process.argv.includes('--was') ? process.argv[process.argv.indexOf('--was') + 1] : null;   // خط الفيلم قبل التغيير ('' = خط ماجد)
const DBG = process.argv.includes('--debug'), J = f => { try { return JSON.parse(fs.readFileSync(path.join(PROJ, f), 'utf8')); } catch (e) { return {}; } };
const phone = J('look.json').shape === 'phone';
// كلمات حركة التظليل (FX.highlight): التظليل وراها مقصود، فنفحص وضوح لونها بس
const src = fs.readdirSync(path.join(PROJ, 'scenes')).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(PROJ, 'scenes', f), 'utf8')).join('\n'), marked = [...src.matchAll(/FX\.highlight\([^;]*?text:\s*['"`]([^'"`]+)['"`]/g)].flatMap(m => m[1].split(/\s+/));

function hook() {   // قبل ما يحمّل المحرك: نسجل كل كلمة تنكتب ومكانها، ونقدر نخفي الكلام
  const P = CanvasRenderingContext2D.prototype; window.TXT = { log: [], mute: false }; window.MARKED = new Set();
  for (const n of ['fillText', 'strokeText']) { const f = P[n]; P[n] = function (s, x, y, ...a) {
    const T = window.TXT, out = document.getElementById('out');
    if (n === 'fillText' && !T.mute && out && this.canvas.width === out.width && this.canvas.height === out.height && /\S/.test(s)) {
      const m = this.measureText(s), M = this.getTransform(), c = [[-m.actualBoundingBoxLeft, -m.actualBoundingBoxAscent], [m.actualBoundingBoxRight, m.actualBoundingBoxDescent], [-m.actualBoundingBoxLeft, m.actualBoundingBoxDescent], [m.actualBoundingBoxRight, -m.actualBoundingBoxAscent]].map(([u, v]) => new DOMPoint(x + u, y + v).matrixTransform(M));
      const X = c.map(p => p.x), Y = c.map(p => p.y), sz = parseFloat((this.font.match(/([\d.]+)px/) || [0, 40])[1]) * Math.hypot(M.c, M.d);
      T.log.push({ s: String(s).trim(), x: Math.min(...X), y: Math.min(...Y), r: Math.max(...X), b: Math.max(...Y), a: this.globalAlpha, sz, blur: this.filter !== 'none', font: this.font, dir: this.direction, al: this.textAlign, bl: this.textBaseline, ls: this.letterSpacing, fill: String(this.fillStyle), raw: s, px: x, py: y, ex: a, M: [M.a, M.b, M.c, M.d, M.e, M.f] }); }
    if (!T.mute) return f.call(this, s, x, y, ...a); }; }
}

function where(t) { const T = window.TXT, K = MOTION.info.scale; T.log = []; MOTION.renderFrame(t); return T.log.filter(w => w.a > .85 && w.sz > 34 * K).map(w => ({ s: w.s, y: w.M[5] / K + w.py * w.M[3] / K, sz: w.sz / K })); }

function look(t, phone) {   // لحظة وحدة: وين الكلام، وشنو وراه
  const M = window.MOTION, T = window.TXT, c = document.getElementById('out'), W = c.width, H = c.height, K = M.info.scale;
  const shot = (tt, mute) => { T.log = []; T.mute = mute; M.renderFrame(tt); T.mute = false; return T.log; };
  const next = shot(t + .1, false), L = shot(t, false); const g = document.createElement('canvas'); g.width = W; g.height = H; const G = g.getContext('2d', { willReadFrequently: true });
  let ws = []; for (const w of L) { if (w.a < .85 || w.blur || w.sz < 34 * K) continue;
    if (!next.some(n => n.s === w.s && Math.abs(n.x - w.x) < 24 * K && Math.abs(n.y - w.y) < 24 * K && n.a > .85)) continue;   // للحين يتحرك
    if (ws.some(v => v.s === w.s && Math.abs(v.x - w.x) < w.sz * .4 && Math.abs(v.y - w.y) < w.sz * .4)) continue;   // نفس الكلمة مرسومة مرتين (ظل أو طبقة)
    ws.push(w); }
  if (!ws.length) return [];
  G.drawImage(c, 0, 0); const A = G.getImageData(0, 0, W, H).data; shot(t, true); G.drawImage(c, 0, 0); const B = G.getImageData(0, 0, W, H).data, bad = [];
  // حروف كل كلمة بروحها: منها نعرف شنو باين منها وشنو مغطى
  for (const w of ws) { G.setTransform(1, 0, 0, 1, 0, 0); G.clearRect(0, 0, W, H); G.save(); G.setTransform(...w.M); G.font = w.font; G.direction = w.dir; G.textAlign = w.al; G.textBaseline = w.bl; if (w.ls) G.letterSpacing = w.ls; G.fillStyle = '#000'; G.fillText(w.raw, w.px, w.py, ...w.ex); G.restore();
    const x0 = Math.max(0, w.x | 0), y0 = Math.max(0, w.y | 0), mw = Math.min(W, Math.ceil(w.r)) - x0, mh = Math.min(H, Math.ceil(w.b)) - y0; w.g = []; w.px = []; w.all = 0; w.lost = 0; const col = /^#[0-9a-f]{6}$/i.test(w.fill) ? [1, 3, 5].map(i => parseInt(w.fill.slice(i, i + 2), 16)) : null; if (mw < 1 || mh < 1) continue; const m = G.getImageData(x0, y0, mw, mh).data;
    for (let q = 3, n = 0; q < m.length; q += 4, n++) if (m[q] > 230) { w.all++; const o = ((y0 + (n / mw | 0)) * W + x0 + n % mw) * 4; if (Math.abs(A[o] - B[o]) + Math.abs(A[o + 1] - B[o + 1]) + Math.abs(A[o + 2] - B[o + 2]) > 36) (w.g.push(o), w.px.push(x0 + n % mw)); else if (col && Math.abs(A[o] - col[0]) + Math.abs(A[o + 1] - col[1]) + Math.abs(A[o + 2] - col[2]) < 36) w.lost++; } w.hid = w.all ? 1 - w.g.length / w.all : 1; w.gone = w.hid >= .6 && w.all > 40 && w.lost / w.all > .55; }   // gone: مرسومة وبنفس لون اللي وراها، مو مخفية ورا شي
  const same0 = w => w.gone && bad.push({ k: 'gone', a: w.s, box: [w.x / K, w.y / K, w.r / K, w.b / K].map(Math.round), n: 1 }); ws.forEach(same0);
  ws = ws.filter(w => w.all > 40 && w.hid < .6);   // الباقي مخفي ورا مشهد أو قناع
  const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, lum = (D, i) => .2126 * lin(D[i]) + .7152 * lin(D[i + 1]) + .0722 * lin(D[i + 2]);
  const box = w => [w.x / K, w.y / K, w.r / K, w.b / K].map(Math.round), low = phone ? 1110 * K : H;
  ws.forEach((w, i) => {
    if (w.x < 12 * K || w.r > W - 12 * K || w.y < 0 || w.b > low) bad.push({ k: 'out', a: w.s, box: box(w) });
    for (const v of ws.slice(i + 1)) { if (v.s === w.s) continue; const oy = Math.min(w.b, v.b) - Math.max(w.y, v.y), ox = Math.min(w.r, v.r) - Math.max(w.x, v.x), h = Math.min(w.b - w.y, v.b - v.y), ww = Math.min(w.r - w.x, v.r - v.x), s = Math.min(w.sz, v.sz);
      const same = Math.max(w.sz, v.sz) / s < 1.3 && oy > h * .5;
      if (same && /^[\d٠-٩]$/.test(w.s) && /^[\d٠-٩]$/.test(v.s) && ox < ww * .35) continue;   // خانتين من نفس الرقم (عداد ماجد يكتب كل خانة بروحها)
      if (same && ox > -s * .06) bad.push({ k: 'touch', a: w.s, b: v.s, box: box(w), n: +(-ox / s).toFixed(2) });
      else if (!same && oy > h * .22 && ox > ww * .2) bad.push({ k: 'over', a: w.s, b: v.s, box: box(w) }); }
    // اللي ورا الحروف
    const px = w.g; if (px.length < 40) return;
    let dim = 0; const hist = {}; for (const j of px) { const a = lum(A, j), b = lum(B, j), q = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); if (q < 1.7) dim++; const key = (B[j] >> 4) + ',' + (B[j + 1] >> 4) + ',' + (B[j + 2] >> 4); hist[key] = (hist[key] || 0) + 1; }
    const top = Object.entries(hist).sort((p, q) => q[1] - p[1])[0][0].split(',').map(v => v * 16 + 8); let cov = w.hid > .3 ? w.all - px.length : 0;   // أقل من جذي = خط شطب أو سهم يعدي فوقها، مقصود
     for (const j of px) { const a = lum(A, j), b = lum(B, j); if ((Math.max(a, b) + .05) / (Math.min(a, b) + .05) < 3 && Math.hypot(B[j] - top[0], B[j + 1] - top[1], B[j + 2] - top[2]) > 70) cov++; }
    w.dim = +(dim / px.length).toFixed(2); w.cov = window.MARKED?.has(w.s) ? 0 : +(cov / w.all).toFixed(2);
    if (window.MARKED?.has(w.s) && w.lost / w.all > .06) w.dim = Math.max(w.dim, .51);   // طرف الكلمة طالع برا التظليل وبلون الخلفية: نقاط تختفي
    if (w.dim > .5) bad.push({ k: 'dim', a: w.s, box: box(w), n: w.dim }); else if (w.cov > .14) bad.push({ k: 'cover', a: w.s, box: box(w), n: w.cov });
    else if (!window.MARKED?.has(w.s)) {   // طرف الكلمة طالع من الورقة أو الكرت اللي تحتها: من يمين أو يسار، كل اللي بالطرف وراه لون ثاني وما ينقرا عليه
      const q = px.map((j, i) => { const a = lum(A, j), b = lum(B, j); return [w.px[i], (Math.max(a, b) + .05) / (Math.min(a, b) + .05) < 3 && Math.hypot(B[j] - top[0], B[j + 1] - top[1], B[j + 2] - top[2]) > 70]; }).sort((a, b) => a[0] - b[0]);
      const run = z => { let i = 0; while (i < z.length && z[i][1]) i++; return i && i < z.length ? [i, Math.abs(z[i][0] - z[0][0])] : [0, 0]; }, e = [run(q), run([...q].reverse())].sort((a, b) => b[0] - a[0])[0];
      // أو لازقة بحافتها: عمود برا الكلمة بشوي، وأغلبه لون ثاني
      const far = j => Math.hypot(B[j] - top[0], B[j + 1] - top[1], B[j + 2] - top[2]) > 70, flat = px.filter(j => !far(j)).length / px.length > .85;
      const wall = x => { x = Math.round(x); if (x < 2 || x > W - 3) return false; let n = 0, m = 0; for (let y = Math.max(0, w.y | 0); y < Math.min(H, w.b); y += 2, n++) if (far((y * W + x) * 4)) m++; return m > n * .85; }, gap = w.sz * .05;
      if (e[0] / px.length > .012 && e[1] > 5 * K || flat && w.r - w.x > 300 * K && (wall(w.x - gap) || wall(w.r + gap))) bad.push({ k: 'spill', a: w.s, box: box(w), n: +(e[0] / px.length).toFixed(2) }); } });
  return window.DBG ? [...bad, ...ws.map(w => ({ k: 'dbg', a: w.s, dim: w.dim, cov: w.cov, hid: +w.hid.toFixed(3), box: box(w) }))] : bad;
}

(async () => {
  const srv = spawn(process.execPath, [path.join(MAJED, 'motion/render.js'), PROJ, 'serve'], { stdio: ['ignore', 'pipe', 'inherit'] }); process.on('exit', () => srv.kill());
  const url = await new Promise((ok, no) => { let s = ''; srv.stdout.on('data', d => { s += d; const m = s.match(/http:\/\/127\.0\.0\.1:\d+/); if (m) ok(m[0]); }); srv.on('exit', () => no(new Error('المحرك ما اشتغل:\n' + s))); setTimeout(() => no(new Error('المحرك تأخر')), 30000); });
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...flags(), '--force-color-profile=srgb', '--hide-scrollbars', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] }); let code = 0;
  try {
    const open = async font => { const p = await browser.newPage(); await p.evaluateOnNewDocument(hook);
      if (font != null) { await p.setRequestInterception(true); p.on('request', q => { if (!/\/proj\/project\.json/.test(q.url())) return q.continue(); const j = J('project.json'); j.fonts = font ? { ...j.fonts, display: font, body: font, 'IBM Plex Sans Arabic': font } : {}; q.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(j) }); }); } await p.goto(url + '/motion/engine.html?proj=/proj/&render=1&scale=0.5&blur=0', { waitUntil: 'load' }); await p.waitForFunction('window.MOTION && (MOTION.ready || MOTION.error)', { timeout: 30000, polling: 100 });   // polling: الصفحة اللي بالخلفية كروم ينوّم رسمها
       const e = await p.evaluate('MOTION.error'); if (e) throw new Error(e); await p.evaluate(ws => { for (const w of ws) MARKED.add(w); }, marked); if (DBG) await p.evaluate('window.DBG = 1'); return p; };
    const pages = await Promise.all([open(), open()]), info = await pages[0].evaluate('({ dur: MOTION.info.duration, sc: MOTION.state.scenes.map(s => ({ id: s.id, a: s.start, b: s.end, d: s.transition && s.transition.type !== "cut" ? (s.transition.dur ?? .4) : 0 })) })');
    const ts = []; for (let t = .2; t < info.dur - .1; t += .05) if (!info.sc.some(s => s.d && Math.abs(t - s.a) < s.d / 2 + .02)) ts.push(+t.toFixed(2));
    const all = []; await Promise.all(pages.map(async (p, n) => { for (let i = n; i < ts.length; i += pages.length) for (const x of await p.evaluate(look, ts[i], phone)) all.push({ t: ts[i], ...x }); }));
    if (WAS != null) { const old = await open(WAS); for (let i = 0; i < ts.length; i += 2) { const [a, b] = await Promise.all([old.evaluate(where, ts[i]), pages[0].evaluate(where, ts[i])]);
      for (const w of b) { const o = a.filter(x => x.s === w.s).sort((p, q) => Math.abs(p.y - w.y) - Math.abs(q.y - w.y))[0]; if (o && w.y - o.y > w.sz * .6) all.push({ t: ts[i], k: 'drop', a: w.s, box: [0, Math.round(w.y - w.sz), 1080, Math.round(w.y)] }, { t: ts[i], k: 'drop', a: w.s, box: [0, Math.round(w.y - w.sz), 1080, Math.round(w.y)] }); } } }
    for (const x of all) if (x.k === 'drop') x.keep = all.some(y => y.k === 'drop' && y.a === x.a && y.t > x.t && y.t - x.t < .35 && Math.abs(y.box[1] - x.box[1]) < 40) ? 1 : 0;   // وقت دخلة الكلمة مكانها يتحرك
    all.sort((a, b) => a.t - b.t); if (DBG) for (const x of all.filter(x => x.k === 'dbg')) console.log(x.t, x.a, 'dim', x.dim, 'cov', x.cov, 'hid', x.hid, x.box.join(','));
    const G = new Map(); for (const x of all) { if (x.k === 'dbg' || x.keep === 0) continue; const sc = info.sc.findIndex((s, i) => x.t < s.b || i === info.sc.length - 1), key = [sc, x.k, x.a, x.b || ''].join('|'), g = G.get(key) || { ...x, sc, from: x.t, c: 0 }; g.to = x.t; g.c++; if (x.k === 'drop') { g.t = x.t; g.box = x.box; } if ((x.n || 0) >= (g.n || 0) && x.k !== 'touch') { g.n = x.n; g.t = x.t; } G.set(key, g); }
    let found = [...G.values()].filter(g => g.c >= ({ gone: 12, spill: 8 }[g.k] || 4)).map(g => g.k === 'gone' ? { ...g, k: 'dim' } : g);   // أقل من خُمس ثانية = مرور سريع، مو مشكلة (والمختفية نص ثانية: ممكن قاعدة تطلع من ورا شي)
    // اللي شافه كلود بعينه وقبله (--text-ok) ما نوقف عليه المستخدم مرة ثانية لما يغير لونه، إلا إذا زاد أو تغير الخط
    const okf = path.join(PROJ, '.work', 'text-ok.json'), font = J('look.json').font || '', id = g => [info.sc[g.sc].id, g.k, g.a, g.b || '', font].join('|'), was = J('.work/text-ok.json');
    if (process.argv.includes('--ok')) { fs.mkdirSync(path.dirname(okf), { recursive: true }); fs.writeFileSync(okf, JSON.stringify({ ...was, ...Object.fromEntries(found.map(g => [id(g), g.n || 0])) }, null, 1)); }
    else { const n = found.length; found = found.filter(g => !(id(g) in was && (g.n || 0) <= was[id(g)] + .05)); if (n > found.length) console.log(`✓ ${n - found.length} ملاحظات شفتها وقبلتها من قبل، فتخطيناها`); }
    const dir = path.join(PROJ, '.chk', 'text'); fs.rmSync(dir, { recursive: true, force: true });
    if (!found.length) console.log(`✓ فحص الكلام: ${ts.length} لحظة، وكل الكلام مرتب ومقروء`);
    else { fs.mkdirSync(dir, { recursive: true }); code = 3; console.log(`⚠️ فحص الكلام: ${found.length} ملاحظات`);
      const SAY = { drop: g => `«${g.a}» نزلت سطر لأن الخط اليديد أعرض`, out: g => `«${g.a}» طالعة برا المساحة`, touch: g => `«${g.a}» و«${g.b}» لازقين ببعض`, over: g => `«${g.a}» و«${g.b}» راكبين على بعض`, cover: g => `«${g.a}» راكبة على الرسم`, spill: g => `«${g.a}» طرفها طالع من الشكل اللي تحتها أو لازق بحافته`, dim: g => `«${g.a}» لونها قريب من اللي وراها وما تنقرا` };
      for (const g of found) { const f = path.join(dir, `${info.sc[g.sc].id}-${g.t}.png`); if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from((await pages[0].evaluate(t => MOTION.framePNG(t), g.t)).split(',')[1], 'base64'));
        console.log(`• المشهد ${g.sc + 1} (${info.sc[g.sc].id}) · ${g.from}–${g.to}ث: ${SAY[g.k](g)} · مكانها x ${g.box[0]}–${g.box[2]} y ${g.box[1]}–${g.box[3]}`); }
      console.log(`اللقطات: ${dir}`); }
  } finally { await browser.close(); srv.kill(); }
  process.exit(code);
})().catch(e => { console.error('❌ فحص الكلام ما اشتغل: ' + (e.stack || e)); process.exit(1); });
