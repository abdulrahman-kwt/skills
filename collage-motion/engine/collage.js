// collage-motion engine: small building blocks for a paper-collage film drawn on one 2D canvas.
// Everything is a pure function of the second `t`: the same t always draws the same frame (no timers, no CSS animation).
// The film file imports these, defines window.renderAt(t) and window.DUR, then calls ready().

export const W = 1080, H = 1920;
// What an iPhone really shows of a reel, and where Instagram puts its own text and buttons.
export const SAFE = { left: 131, right: 949, top: 150, bottom: 1620 };

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const seg = (t, a, b) => clamp((t - a) / (b - a));              // 0 before a, 1 after b
export const ease = {
  io: k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  out: k => 1 - Math.pow(1 - k, 3),
  in: k => k * k * k,
  back: k => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },   // small overshoot
};
// Paper cut-outs move in poses, not smoothly: 12 poses a second is what makes it read as stop-motion paper.
export const step = (t, n = 12) => Math.floor(t * n + 1e-6) / n;
// 0 → 1 → 0 window: fades in after a, fades out before b.
export const win = (t, a, b, fi = 0.2, fo = 0.15) => (t < a || t > b ? 0 : Math.min(seg(t, a, a + fi), 1 - seg(t, b - fo, b)));
// 0 → 1 → 0 hump between a and b (for "go and come back").
export const hump = (t, a, b) => Math.sin(Math.PI * seg(t, a, b));

const MONO = 'Menlo, Consolas, "SF Mono", "DejaVu Sans Mono", monospace';

// Creates the canvas and loads everything. Returns { X, img(name), P }.
//   pieces: path of pieces.json written by prep.mjs → P.<name> = { img, cx, cy, w, h } (its home in the 1080x1920 frame)
//   images: { name: 'assets/file.jpg' } for anything else (the background plate)     fonts: [{ family, url, weight }]
export async function createFilm({ pieces = null, images = {}, fonts = [] } = {}) {
  document.documentElement.style.background = '#111';
  document.body.style.cssText = 'margin:0;overflow:hidden';
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; canvas.style.cssText = 'display:block;width:1080px;height:1920px;transform-origin:0 0';
  document.body.appendChild(canvas);
  const X = canvas.getContext('2d');
  for (const f of fonts) { const ff = new FontFace(f.family, `url(${f.url})`, { weight: String(f.weight || 400) }); document.fonts.add(await ff.load()); }
  const open = async url => { const im = new Image(); im.src = url; try { await im.decode(); } catch (e) { throw new Error('image did not open: ' + url); } return im; };
  const store = {}, P = {};
  await Promise.all(Object.entries(images).map(async ([name, url]) => { store[name] = await open(url); }));
  if (pieces) {
    const base = pieces.replace(/[^/]*$/, ''), list = await (await fetch(pieces)).json();
    await Promise.all(list.map(async p => { const im = await open(base + p.file); P[p.name] = { img: im, cx: p.cx, cy: p.cy, w: p.w, h: p.w * im.naturalHeight / im.naturalWidth }; }));
  }
  const img = name => { if (!store[name]) throw new Error('no image named: ' + name); return store[name]; };
  return { X, img, P, canvas };
}

// Call once after window.renderAt and window.DUR are set. Opened by hand in a browser, the film plays in a loop, fitted to the window.
export function ready() {
  window.READY = true;
  if (navigator.webdriver) return;
  const c = document.querySelector('canvas'), fit = () => { c.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H)})`; };
  fit(); addEventListener('resize', fit);
  const t0 = performance.now(); const loop = () => { window.renderAt(((performance.now() - t0) / 1000) % window.DUR); requestAnimationFrame(loop); }; loop();
}

// Draws one cut-out at its home plus a pose. pose: { dx, dy, rot (degrees), sc, sy (squash), lift 0..1 }.
// lift raises it off the paper: a little bigger, with a deeper, softer shadow.
export function drawPiece(X, p, pose = {}) {
  const L = pose.lift || 0, s = (pose.sc || 1) * (1 + 0.02 * L);
  X.save(); X.translate(p.cx + (pose.dx || 0), p.cy + (pose.dy || 0) - 6 * L); X.rotate((pose.rot || 0) * Math.PI / 180); X.scale(s, s * (pose.sy || 1));
  X.shadowColor = `rgba(52,30,8,${0.12 + 0.24 * L})`; X.shadowBlur = 8 + 22 * L; X.shadowOffsetX = 4 + 10 * L; X.shadowOffsetY = 6 + 14 * L;
  X.drawImage(p.img, -p.w / 2, -p.h / 2, p.w, p.h); X.restore();
}

// A flat paper circle (sun, moon) with the same shadow rules as a piece. d: { cx, cy, r, color }
export function drawDisc(X, d, pose = {}) {
  const L = pose.lift || 0;
  X.save(); X.translate(d.cx + (pose.dx || 0), d.cy + (pose.dy || 0) - 6 * L);
  X.shadowColor = `rgba(52,30,8,${0.10 + 0.22 * L})`; X.shadowBlur = 8 + 22 * L; X.shadowOffsetX = 4 + 10 * L; X.shadowOffsetY = 6 + 14 * L;
  X.fillStyle = d.color; X.beginPath(); X.arc(0, 0, d.r * (pose.sc || 1), 0, Math.PI * 2); X.fill(); X.restore();
}

function rr(X, x, y, w, h, r) { X.beginPath(); X.moveTo(x + r, y); X.arcTo(x + w, y, x + w, y + h, r); X.arcTo(x + w, y + h, x, y + h, r); X.arcTo(x, y + h, x, y, r); X.arcTo(x, y, x + w, y, r); X.closePath(); }

// Small code sticker ("falcon.fly()"). k: 0..1 how far it has appeared. Always kept inside the iPhone-safe width.
// o: { rot, size, bg, color }
export function tag(X, text, x, y, k, o = {}) {
  if (k <= 0) return;
  const size = o.size || 33, h = size * 1.64;
  X.save(); X.font = `600 ${size}px ${MONO}`; const w = X.measureText(text).width + size * 1.1;
  x = clamp(x, SAFE.left + w / 2, SAFE.right - w / 2);
  X.translate(x, y); X.rotate((o.rot ?? -3) * Math.PI / 180); const s = ease.back(clamp(k)); X.scale(s, s); X.globalAlpha = clamp(k * 3);
  X.shadowColor = 'rgba(40,24,8,.3)'; X.shadowBlur = 8; X.shadowOffsetY = 4;
  X.fillStyle = o.bg || '#2A1C12'; rr(X, -w / 2, -h / 2, w, h, 9); X.fill();
  X.shadowColor = 'transparent'; X.fillStyle = o.color || '#FBF7EE'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.direction = 'ltr';
  X.fillText(text, 0, 2); X.restore();
}

// Dashed selection ring around the piece that is about to change.
export function ring(X, cx, cy, r, k, color = '#D4532D') {
  if (k <= 0) return;
  X.save(); X.globalAlpha = clamp(k); X.strokeStyle = color; X.lineWidth = 5; X.setLineDash([22, 16]);
  X.beginPath(); X.arc(cx, cy, r * (0.9 + 0.1 * ease.out(clamp(k))), 0, Math.PI * 2); X.stroke(); X.restore();
}

// One line of Arabic text. o: { family, weight, size, color, alpha }
export function line(X, text, cx, y, o = {}) {
  X.save(); X.globalAlpha = o.alpha ?? 1; X.font = `${o.weight || 700} ${o.size || 60}px "${o.family || 'Plex'}"`;
  X.direction = 'rtl'; X.textAlign = 'center'; X.textBaseline = 'alphabetic'; X.fillStyle = o.color || '#2A1C12'; X.fillText(text, cx, y); X.restore();
}

// Word-by-word caption. caps: [[ 'the whole sentence', [second each word appears...], second the line leaves ], ...]
// The newest word is in the accent colour. Only one line shows at a time. o: { y, size, family, color, accent }
export function caption(X, t, caps, o = {}) {
  const c = caps.find(c => t >= c[1][0] - 0.04 && t < c[2]); if (!c) return;
  const words = c[0].split(' '), times = c[1], size = o.size || 58, y = o.y || 400, ink = o.color || '#2A1C12', acc = o.accent || '#D4532D';
  const at = i => times[i] ?? times[times.length - 1];
  X.save(); X.font = `${o.weight || 700} ${size}px "${o.family || 'Plex'}"`; X.direction = 'rtl'; X.textAlign = 'right'; X.textBaseline = 'alphabetic';
  const sp = X.measureText(' ').width, ws = words.map(w => X.measureText(w).width), total = ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1);
  if (total > SAFE.right - SAFE.left && !c.warned) { c.warned = true; console.log('caption wider than the iPhone-safe width, shorten it or lower size: ' + c[0]); }
  let x = W / 2 + total / 2, last = -1;
  for (let i = 0; i < words.length; i++) if (t >= at(i)) last = i;
  const out = 1 - seg(t, c[2] - 0.12, c[2]);
  for (let i = 0; i < words.length; i++) {
    const a = seg(t, at(i) - 0.04, at(i) + 0.1);
    if (a > 0) { X.globalAlpha = a * out; X.fillStyle = i === last ? acc : ink; X.fillText(words[i], x, y + (1 - a) * 10); }
    x -= ws[i] + sp;
  }
  X.restore();
}

// Speech bubble where the request is typed in Arabic. typed: 0..1 of the text shown. k: 0..1 appear. o: { x, y, w, h, size, family, t }
export function bubble(X, text, typed, k, o = {}) {
  if (k <= 0) return;
  const w = o.w || 700, h = o.h || 122, cx = o.x || W / 2, cy = o.y || 300, size = o.size || 50;
  X.save(); X.translate(cx, cy); const s = ease.back(clamp(k)); X.scale(s, s); X.globalAlpha = clamp(k * 3);
  X.shadowColor = 'rgba(40,24,8,.28)'; X.shadowBlur = 18; X.shadowOffsetY = 8; X.fillStyle = '#FBF7EE';
  rr(X, -w / 2, -h / 2, w, h, 26); X.fill();
  X.beginPath(); X.moveTo(w / 2 - 90, h / 2 - 2); X.lineTo(w / 2 - 50, h / 2 + 38); X.lineTo(w / 2 - 20, h / 2 - 2); X.closePath(); X.fill();
  X.shadowColor = 'transparent'; X.font = `700 ${size}px "${o.family || 'Plex'}"`; X.direction = 'rtl'; X.textAlign = 'right'; X.textBaseline = 'middle'; X.fillStyle = '#2A1C12';
  const shown = text.slice(0, Math.round(clamp(typed) * text.length));
  X.fillText(shown, w / 2 - 40, 3);
  if (typed < 1 && Math.floor((o.t ?? 0) * 2.5) % 2 === 0) { const tw = X.measureText(shown).width; X.fillStyle = '#D4532D'; X.fillRect(w / 2 - 40 - tw - 12, -size * 0.5, 5, size); }
  X.restore();
}

// The whole picture tilts and comes apart into sheets standing behind one another, each sheet holding one layer.
//   layers: [{ name: 'falcon', draw(X) { ...draw this layer alone on the full 1080x1920 frame... } }, ...]  front first, background last
//   k: 0 = flat picture filling the frame, 1 = tilted and fully apart.   t: only for the order the name tags pop in.
//   o: { bg, cy, scale, gapX, gapY, tagAt: second the first name appears, tagEvery }
export function stack(X, t, layers, k, o = {}) {
  if (k <= 0) return;
  const n = layers.length, sc = lerp(1, o.scale || 0.5, k), sx = lerp(1, 0.7, k), sh = -0.2 * k;
  const cx = W / 2, cy = lerp(H / 2, o.cy || 1060, k), gx = o.gapX || 72, gy = o.gapY || 42, mid = (n - 1) / 2;
  X.save(); X.globalAlpha = clamp(k * 1.6); X.fillStyle = o.bg || '#F2EEE2'; X.fillRect(0, 0, W, H); X.restore();
  const corners = [];
  for (let i = n - 1; i >= 0; i--) {
    const ox = (i - mid) * gx * k, oy = (i - mid) * gy * k;
    X.save(); X.translate(cx + ox, cy + oy); X.transform(sx * sc, sh * sc, 0, sc, 0, 0); X.translate(-W / 2, -H / 2);
    X.save(); X.beginPath(); X.rect(0, 0, W, H); X.clip(); layers[i].draw(X); X.restore();
    X.globalAlpha = clamp(k * 2); X.lineWidth = 2.6 / sc; X.strokeStyle = 'rgba(42,28,18,.8)'; X.strokeRect(0, 0, W, H);
    X.restore();
    corners[i] = [cx + ox - (W / 2) * sx * sc, cy + oy - (W / 2) * sh * sc - (H / 2) * sc];     // top-left corner of this sheet on screen
  }
  const a0 = o.tagAt ?? 0, ev = o.tagEvery ?? 0.12;
  for (let i = 0; i < n; i++) tag(X, 'layer ' + layers[i].name, corners[i][0] + 118, corners[i][1] + 2, Math.min(seg(t, a0 + i * ev, a0 + i * ev + 0.2), k), { rot: -11, size: 25 });
}
