// Prepares the pictures of a collage film. Everything is measured in the film's frame: 1080 x 1920, origin top-left.
//   node prep.mjs split <film>              assets/scene.* + assets/clean.*  →  assets/plate.jpg, assets/pieces/piece_N.png, assets/pieces.json
//                                           (cuts out of the scene whatever is missing from the clean background; for things that do NOT touch each other)
//       options: --thr 40 (how different a pixel must be; raise it if bits of paper come along)  --min 5000 (smallest piece, in pixels)
//   node prep.mjs trim <film> <picture> <name>     a picture of ONE thing alone (transparent, or on a plain flat colour) → assets/pieces/<name>.png + a row in pieces.json
//       options: --tol 60 (how close to the background colour counts as background)
//   node prep.mjs plate <film>              assets/clean.* → assets/plate.jpg (when you did not use split)
//   node prep.mjs grid <film>               check/grid.jpg : the scene with a ruler every 120 px, to read where a thing sits
//   node prep.mjs check <film>              check/compare.jpg : the scene | plate + pieces at home. They should look the same.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [cmd, dir, ...rest] = process.argv.slice(2);
if (!cmd || !dir || !fs.existsSync(dir)) { console.error('usage: node prep.mjs split|trim|plate|grid|check <film folder> ...   (see the top of this file)'); process.exit(1); }
const opt = (k, d) => { const i = rest.indexOf('--' + k); return i < 0 ? d : +rest[i + 1]; };
const A = path.join(dir, 'assets'), PD = path.join(A, 'pieces'), C = path.join(dir, 'check'), LIST = path.join(A, 'pieces.json');
fs.mkdirSync(PD, { recursive: true }); fs.mkdirSync(C, { recursive: true });
const url = f => `data:image/${/\.jpe?g$/i.test(f) ? 'jpeg' : /\.webp$/i.test(f) ? 'webp' : 'png'};base64,` + fs.readFileSync(f).toString('base64');
const find = base => ['png', 'jpg', 'jpeg', 'webp'].map(e => path.join(A, base + '.' + e)).find(f => fs.existsSync(f));
const need = base => { const f = find(base); if (!f) { console.error(`missing picture: ${path.join(A, base)}.png (or .jpg)`); process.exit(1); } return f; };
const save = (file, dataUrl) => fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
const readList = () => (fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : []);
const writeList = l => fs.writeFileSync(LIST, '[\n' + l.map(p => '  ' + JSON.stringify(p)).join(',\n') + '\n]\n');

// ---- everything below this line runs inside the hidden browser page
const LIB = () => {
  const W = 1080, H = 1920;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const load = async u => { const im = new Image(); im.src = u; await im.decode(); return im; };
  const cover = im => { const c = mk(W, H), x = c.getContext('2d'), s = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s; x.imageSmoothingQuality = 'high'; x.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); return c; };
  const shape = im => { const r = im.naturalWidth / im.naturalHeight; return Math.abs(r - 0.5625) > 0.03 ? `picture is ${im.naturalWidth}x${im.naturalHeight}, not 9:16: its sides or top get cropped` : null; };
  // majority smoothing of a 0/1 mask through a blur: drops specks, closes pinholes
  const smooth = (m, w, h, px) => { const c = mk(w, h), x = c.getContext('2d'), d = x.createImageData(w, h); for (let i = 0; i < m.length; i++) { const v = m[i] ? 255 : 0; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0); const c2 = mk(w, h), x2 = c2.getContext('2d'); x2.fillStyle = '#000'; x2.fillRect(0, 0, w, h); x2.filter = `blur(${px}px)`; x2.drawImage(c, 0, 0); return x2.getImageData(0, 0, w, h).data; };
  // flood from the picture's border over pixels where ok(i) is true; returns the reached set
  const flood = (w, h, ok) => { const seen = new Uint8Array(w * h), q = new Int32Array(w * h); let a = 0, b = 0; const push = i => { if (!seen[i] && ok(i)) { seen[i] = 1; q[b++] = i; } }; for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); } while (a < b) { const i = q[a++], x = i % w; if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (h - 1)) push(i + w); } return seen; };
  const jpg = (c, q = 0.92) => c.toDataURL('image/jpeg', q);

  window.plate = async u => { const im = await load(u); return { jpg: jpg(cover(im), 0.94), warn: shape(im) }; };

  window.grid = async u => {
    const c = cover(await load(u)), x = c.getContext('2d'); x.font = '600 26px Menlo, monospace'; x.textBaseline = 'top';
    for (let v = 120; v < H; v += 120) {
      x.fillStyle = 'rgba(255,0,90,.55)'; if (v < W) x.fillRect(v - 1, 0, 2, H); x.fillRect(0, v - 1, W, 2);
      x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 5;
      if (v < W) { x.strokeText(v, v + 5, 6); x.fillText(v, v + 5, 6); } x.strokeText(v, 6, v + 5); x.fillText(v, 6, v + 5);
    }
    return jpg(c, 0.88);
  };

  window.split = async (su, cu, thr, min) => {
    const sim = await load(su), cim = await load(cu), sc = cover(sim), cc = cover(cim), n = W * H;
    const s = sc.getContext('2d').getImageData(0, 0, W, H).data, c = cc.getContext('2d').getImageData(0, 0, W, H).data;
    // the image tool shifts the colours of the whole picture a little when it edits: measure that on the unchanged part and take it out
    const off = [0, 0, 0]; let cnt = 0;
    for (let i = 0; i < n; i += 7) { const j = i * 4, d = Math.abs(s[j] - c[j]) + Math.abs(s[j + 1] - c[j + 1]) + Math.abs(s[j + 2] - c[j + 2]); if (d < thr) { off[0] += s[j] - c[j]; off[1] += s[j + 1] - c[j + 1]; off[2] += s[j + 2] - c[j + 2]; cnt++; } }
    if (cnt) for (let k = 0; k < 3; k++) off[k] /= cnt;
    const diff = new Uint16Array(n); let m = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const j = i * 4; diff[i] = Math.abs(s[j] - c[j] - off[0]) + Math.abs(s[j + 1] - c[j + 1] - off[1]) + Math.abs(s[j + 2] - c[j + 2] - off[2]); m[i] = diff[i] > thr ? 1 : 0; }
    const sm = smooth(m, W, H, 3); for (let i = 0; i < n; i++) m[i] = sm[i * 4] > 112 ? 1 : 0;
    const outside = flood(W, H, i => !m[i]); for (let i = 0; i < n; i++) if (!outside[i]) m[i] = 1;      // holes inside a thing belong to it
    const hist = new Uint32Array(766); let no = 0; for (let i = 0; i < n; i++) if (!m[i]) { hist[Math.min(765, diff[i])]++; no++; }
    let acc = 0, p95 = 0; for (let v = 0; v < 766; v++) { acc += hist[v]; if (acc >= no * 0.95) { p95 = v; break; } }
    // connected blobs
    const lab = new Int32Array(n), q = new Int32Array(n), blobs = [];
    for (let i0 = 0; i0 < n; i0++) {
      if (!m[i0] || lab[i0]) continue;
      const id = blobs.length + 1; let a = 0, b = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; lab[i0] = id; q[b++] = i0;
      while (a < b) { const i = q[a++], x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && m[i - 1] && !lab[i - 1]) { lab[i - 1] = id; q[b++] = i - 1; } if (x < W - 1 && m[i + 1] && !lab[i + 1]) { lab[i + 1] = id; q[b++] = i + 1; }
        if (y > 0 && m[i - W] && !lab[i - W]) { lab[i - W] = id; q[b++] = i - W; } if (y < H - 1 && m[i + W] && !lab[i + W]) { lab[i + W] = id; q[b++] = i + W; } }
      blobs.push({ id, area: b, x0, x1, y0, y1 });
    }
    const keep = blobs.filter(b => b.area >= min).sort((a, b) => b.area - a.area), small = blobs.length - keep.length, out = [];
    const sheet = mk(W * 2, H), sx = sheet.getContext('2d'); sx.drawImage(sc, 0, 0); sx.fillStyle = '#00D046'; sx.fillRect(W, 0, W, H);
    keep.forEach((b, k) => {
      const pad = 8, x0 = Math.max(0, b.x0 - pad), y0 = Math.max(0, b.y0 - pad), x1 = Math.min(W - 1, b.x1 + pad), y1 = Math.min(H - 1, b.y1 + pad), w = x1 - x0 + 1, h = y1 - y0 + 1;
      const mm = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mm[y * w + x] = lab[(y + y0) * W + x + x0] === b.id ? 1 : 0;
      const soft = smooth(mm, w, h, 1.1), pc = mk(w, h), px = pc.getContext('2d'), d = px.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = (y * w + x) * 4, g = ((y + y0) * W + x + x0) * 4; d.data[j] = s[g]; d.data[j + 1] = s[g + 1]; d.data[j + 2] = s[g + 2]; d.data[j + 3] = soft[j]; }
      px.putImageData(d, 0, 0);
      out.push({ png: pc.toDataURL('image/png'), cx: x0 + w / 2, cy: y0 + h / 2, w, touchesEdge: b.x0 <= 1 || b.y0 <= 1 || b.x1 >= W - 2 || b.y1 >= H - 2 });
      sx.drawImage(pc, W + x0, y0); sx.strokeStyle = '#FF005A'; sx.lineWidth = 4; sx.strokeRect(x0, y0, w, h);
      sx.font = '700 54px Menlo, monospace'; sx.fillStyle = '#FF005A'; sx.fillText(String(k + 1), x0 + 8, y0 + 54); sx.fillText(String(k + 1), W + x0 + 8, y0 + 54);
    });
    const half = mk(W, H / 2); half.getContext('2d').drawImage(sheet, 0, 0, W, H / 2);
    return { pieces: out, small, p95, plate: jpg(cc, 0.94), sheet: jpg(half, 0.88), warn: shape(sim) || shape(cim) };
  };

  window.trim = async (u, tol) => {
    const im = await load(u), w = im.naturalWidth, h = im.naturalHeight, c = mk(w, h), x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, w, h), p = d.data; let clear = 0, edge = 0; const bg = [0, 0, 0];
    for (let i = 0; i < w; i += 3) for (const y of [0, h - 1]) { const j = (y * w + i) * 4; edge++; if (p[j + 3] < 200) clear++; bg[0] += p[j]; bg[1] += p[j + 1]; bg[2] += p[j + 2]; }
    let how = 'already transparent';
    if (clear < edge * 0.5) {                                         // flat background: remove it from the border inwards
      how = 'removed flat background'; for (let k = 0; k < 3; k++) bg[k] /= edge;
      const far = i => { const j = i * 4; return Math.abs(p[j] - bg[0]) + Math.abs(p[j + 1] - bg[1]) + Math.abs(p[j + 2] - bg[2]); };
      const out = flood(w, h, i => far(i) < tol), m = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) m[i] = out[i] ? 0 : 1;
      const soft = smooth(m, w, h, 1.2); for (let i = 0; i < w * h; i++) p[i * 4 + 3] = Math.min(p[i * 4 + 3], soft[i * 4]);
      x.putImageData(d, 0, 0);
    }
    let x0 = w, x1 = -1, y0 = h, y1 = -1; for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) if (p[(y * w + i) * 4 + 3] > 12) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return { error: 'nothing left after removing the background: lower --tol' };
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, s = Math.min(1, 1100 / Math.max(bw, bh)), o = mk(Math.round(bw * s), Math.round(bh * s)), ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(c, x0, y0, bw, bh, 0, 0, o.width, o.height);
    const g = mk(o.width, o.height), gx = g.getContext('2d'); gx.fillStyle = '#00D046'; gx.fillRect(0, 0, g.width, g.height); gx.drawImage(o, 0, 0);
    return { png: o.toDataURL('image/png'), green: jpg(g, 0.88), w: o.width, h: o.height, how, filled: (bw * bh) / (w * h) };
  };

  window.check = async (su, pu, list) => {
    const sc = cover(await load(su)), r = mk(W, H), x = r.getContext('2d'); x.drawImage(await load(pu), 0, 0, W, H);
    for (const p of list) { const im = await load(p.url), ph = p.w * im.naturalHeight / im.naturalWidth; x.drawImage(im, p.cx - p.w / 2, p.cy - ph / 2, p.w, ph); }
    const a = sc.getContext('2d').getImageData(0, 0, W, H).data, b = x.getImageData(0, 0, W, H).data; let sum = 0; for (let i = 0; i < a.length; i += 16) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    const o = mk(W, H / 2), ox = o.getContext('2d'); ox.drawImage(sc, 0, 0, W / 2, H / 2); ox.drawImage(r, W / 2, 0, W / 2, H / 2);
    return { jpg: jpg(o, 0.9), diff: sum / (a.length / 16) / 3 };
  };
};

const browser = await chromium.launch(); const page = await browser.newPage();
await page.setContent('<!doctype html><meta charset="utf-8">'); await page.addScriptTag({ content: `(${LIB})()` });
const done = async (code = 0) => { await browser.close(); process.exit(code); };

if (cmd === 'plate') {
  const r = await page.evaluate(u => plate(u), url(need('clean'))); save(path.join(A, 'plate.jpg'), r.jpg);
  if (r.warn) console.log('note:', r.warn); console.log('background:', path.join(A, 'plate.jpg'));
} else if (cmd === 'grid') {
  save(path.join(C, 'grid.jpg'), await page.evaluate(u => grid(u), url(need('scene')))); console.log('ruler:', path.join(C, 'grid.jpg'), '(numbers are pixels in the 1080x1920 frame)');
} else if (cmd === 'split') {
  const thr = opt('thr', 40), min = opt('min', 5000);
  const r = await page.evaluate(([s, c, t, m]) => split(s, c, t, m), [url(need('scene')), url(need('clean')), thr, min]);
  save(path.join(A, 'plate.jpg'), r.plate); save(path.join(C, 'split.jpg'), r.sheet);
  for (const f of fs.readdirSync(PD)) if (/^piece_\d+\.png$/.test(f)) fs.rmSync(path.join(PD, f));
  const old = readList().filter(p => !/^piece_\d+$/.test(p.name)), list = r.pieces.map((p, i) => { const name = 'piece_' + (i + 1); save(path.join(PD, name + '.png'), p.png); return { name, file: `pieces/${name}.png`, cx: Math.round(p.cx), cy: Math.round(p.cy), w: p.w }; });
  writeList([...old, ...list]);
  if (r.warn) console.log('note:', r.warn);
  console.log(`pieces: ${list.length} | specks ignored: ${r.small} | background changed outside the pieces (p95): ${r.p95}`);
  r.pieces.forEach((p, i) => console.log(`  piece_${i + 1}: centre ${Math.round(p.cx)},${Math.round(p.cy)}  width ${p.w}${p.touchesEdge ? '  (touches the frame edge)' : ''}`));
  if (r.p95 > thr * 0.6) console.log('WARNING: the clean background differs a lot from the scene outside the pieces. Bits of paper may stick to the pieces: raise --thr above ' + r.p95 + ', or redo the clean picture asking it to keep everything else identical.');
  if (!list.length) console.log('WARNING: nothing found. Is clean.* really the scene with the moving things removed? Try a lower --thr.');
  console.log('look at:', path.join(C, 'split.jpg'), '(left: boxes on the scene, right: each piece alone on green). Then give the pieces real names in', LIST);
} else if (cmd === 'trim') {
  const [src, name] = rest; if (!src || !name || !fs.existsSync(src)) { console.error('usage: node prep.mjs trim <film> <picture file> <name>'); await done(1); }
  const r = await page.evaluate(([u, t]) => trim(u, t), [url(src), opt('tol', 60)]);
  if (r.error) { console.error(r.error); await done(1); }
  save(path.join(PD, name + '.png'), r.png); save(path.join(C, `trim-${name}.jpg`), r.green);
  const list = readList(), had = list.find(p => p.name === name);
  if (had) had.file = `pieces/${name}.png`; else list.push({ name, file: `pieces/${name}.png`, cx: 540, cy: 960, w: Math.min(500, r.w) });
  writeList(list);
  console.log(`${name}: ${r.w}x${r.h}, ${r.how}. look at: ${path.join(C, `trim-${name}.jpg`)} (on green: no leftover background, no holes)`);
  if (r.filled > 0.97) console.log('WARNING: the piece fills the whole picture: the background was not removed. Is it one flat colour? Try a higher --tol.');
  if (!had) console.log(`placed at the middle for now: set its cx, cy, w in ${LIST} (read them off check/grid.jpg), then run check.`);
} else if (cmd === 'check') {
  const plateF = path.join(A, 'plate.jpg'); if (!fs.existsSync(plateF)) { console.error('missing assets/plate.jpg: run split or plate first'); await done(1); }
  const list = readList().filter(p => !p.alt).map(p => ({ ...p, url: url(path.join(A, p.file)) }));
  const r = await page.evaluate(([s, p, l]) => check(s, p, l), [url(need('scene')), url(plateF), list]); save(path.join(C, 'compare.jpg'), r.jpg);
  console.log(`difference from the scene: ${r.diff.toFixed(1)} (0 = identical; under 6 is a good match)`); console.log('look at:', path.join(C, 'compare.jpg'), '(left: the scene, right: background + pieces at home)');
} else { console.error('unknown command: ' + cmd); await done(1); }
await done();
