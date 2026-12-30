/* أسلوب التليفون: الإيد والتليفون والسكرول (مالنا). الموشن صورة جاهزة من محرك ماجد تنرسم فوق التليفون بس. */
(() => {
const PHONE = {
  HQ: [[507.9, 879.1], [703.9, 915.8], [563.8, 1370.2], [368.3, 1315.6]], DY: 250, FPS: 25, W: 390, H: 844,
  SB: [124, 805, 709, 981], SCROLL: [.05, .3], buttons: true,
};
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('404 ' + src)); i.src = src; });
const cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const shade = (c, k) => { const m = /^#([0-9a-f]{6})$/i.exec(c || '') || [0, 'D97757']; return `rgb(${[0, 2, 4].map(i => Math.round(parseInt(m[1].slice(i, i + 2), 16) * k))})`; };   // نفس اللون أغمق
const c01 = v => Math.max(0, Math.min(1, v));

function reelUi(x, a) {
  x.save(); x.globalAlpha = a; x.fillStyle = x.strokeStyle = '#fff'; x.lineWidth = 4.6; x.lineCap = x.lineJoin = 'round';
  const X = 352, L = (...q) => { x.beginPath(); x.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) x.lineTo(q[i], q[i + 1]); x.stroke(); };
  let y = 392; x.beginPath(); x.moveTo(X, y + 15); x.bezierCurveTo(X - 30, y - 6, X - 20, y - 30, X, y - 13); x.bezierCurveTo(X + 20, y - 30, X + 30, y - 6, X, y + 15); x.stroke();
  y = 462; x.beginPath(); x.arc(X, y, 15, .9, Math.PI * 2 + .35); x.lineTo(X + 17, y + 17); x.closePath(); x.stroke();
  y = 532; L(X - 14, y + 2, X - 14, y - 8, X + 9, y - 8); L(X + 3, y - 15, X + 10, y - 8, X + 3, y - 1); L(X + 14, y - 2, X + 14, y + 8, X - 9, y + 8); L(X - 3, y + 1, X - 10, y + 8, X - 3, y + 15);
  y = 602; x.beginPath(); x.moveTo(X - 17, y - 13); x.lineTo(X + 17, y - 13); x.lineTo(X - 1, y + 16); x.lineTo(X - 5, y - 3); x.closePath(); x.stroke();
  y = 672; x.beginPath(); x.moveTo(X - 12, y - 15); x.lineTo(X + 12, y - 15); x.lineTo(X + 12, y + 16); x.lineTo(X, y + 6); x.lineTo(X - 12, y + 16); x.closePath(); x.stroke();
  x.lineWidth = 3; x.beginPath(); x.arc(38, 700, 19, 0, 7); x.stroke(); x.globalAlpha = a * .92; x.beginPath(); x.roundRect(68, 694, 128, 12, 6); x.fill();
  x.globalAlpha = a * .7; x.beginPath(); x.roundRect(46, 738, 232, 10, 5); x.fill(); x.restore();
}
/* يلبّس كانفس الشاشة على الأربع زوايا (منظور): شبكة خلايا صغيرة */
function warp(X, src, Q) {
  const [w, h] = [src.width, src.height], solve = () => { const A = [[0, 0], [w, 0], [w, h], [0, h]], M = []; A.forEach(([x, y], i) => { const [u, v] = Q[i]; M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
    for (let i = 0; i < 8; i++) { let p = i; for (let j = i; j < 8; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; for (let j = 0; j < 8; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k < 9; k++) M[j][k] -= f * M[i][k]; } } return M.map((q, i) => q[8] / q[i]); };
  const H = solve(), P = (x, y) => { const d = H[6] * x + H[7] * y + 1; return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d]; };
  const nx = 3, ny = 8, cw = w / nx, ch = h / ny;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x0 = i * cw, y0 = j * ch, a = P(x0, y0), b = P(x0 + cw, y0), d = P(x0, y0 + ch), e = 1.5;
    X.save(); X.transform((b[0] - a[0]) / cw, (b[1] - a[1]) / cw, (d[0] - a[0]) / ch, (d[1] - a[1]) / ch, a[0], a[1]);
    const sx = Math.max(0, x0 - e), sy = Math.max(0, y0 - e), sw = Math.min(w, x0 + cw + e) - sx, sh = Math.min(h, y0 + ch + e) - sy;
    X.drawImage(src, sx, sy, sw, sh, sx - x0, sy - y0, sw, sh); X.restore();
  }
}
const ST = {}, cubicOut = k => 1 - Math.pow(1 - c01(k), 3), AREA_H = 1110;
window.PHONE_SHAPE = {
  LEAD: 0.4,
  async init(D, canvas) {
    const A = '/ours/shapes/room/'; ST.D = D; ST.cv = canvas; canvas.width = 1080; canvas.height = 1920;
    ST.hand = await load(A + 'hand-phone.webp');
    ST.sw = await Promise.all(Array.from({ length: 25 }, (_, i) => load(`${A}hand-scroll/${String(i).padStart(2, '0')}.webp`)));
    ST.far = await load(A + 'far.png');   /* الغرفة المغبشة: نفس الصورة اللي ينرسم فوقها الموشن داخل الفيلم (assets/room.png)، فالموشن يبين كأنه بالغرفة مو بشاشة مقصوصة */
    ST.scr = cv(PHONE.W, PHONE.H); ST.plate = cv(1080, 1920); ST.lay = cv(1080, 1920); ST.was = null;
  },
  /* T = وقت الفيديو النهائي · film = صورة فريم الموشن (أو null وقت السكرول) · clip = فريم المقطع */
  draw(T, film, clip, filmAlpha) {
    const X = ST.cv.getContext('2d'), { W, H, SB } = PHONE, LEAD = this.LEAD; X.setTransform(1, 0, 0, 1, 0, 0); X.globalAlpha = 1;
    X.drawImage(ST.far, 0, 0, 1080, 1920);
    if (film && filmAlpha > 0) { X.globalAlpha = filmAlpha; X.drawImage(film, 0, 0, film.naturalWidth, film.naturalHeight * AREA_H / 1920, 0, 0, 1080, AREA_H); X.globalAlpha = 1; }
    const s = ST.scr.getContext('2d'), e = cubicOut((T - PHONE.SCROLL[0]) / (PHONE.SCROLL[1] - PHONE.SCROLL[0])); s.fillStyle = '#000'; s.fillRect(0, 0, W, H);
    if (e < 1) { s.save(); s.translate(0, -e * H); const g = s.createLinearGradient(0, 0, W, H); g.addColorStop(0, shade(ST.D.look.color, .8)); g.addColorStop(1, shade(ST.D.look.color, .24));   /* اللي قبل السكرول بلون المستخدم */ s.fillStyle = g; s.fillRect(0, 0, W, H); reelUi(s, 1); s.restore(); }
    s.save(); s.translate(0, (1 - e) * H);
    if (clip) { const sc = Math.max(W / clip.naturalWidth, H / clip.naturalHeight), dw = clip.naturalWidth * sc, fx = (ST.D.clip.face || {}).cx ?? .5; s.drawImage(clip, Math.max(W - dw, Math.min(0, W / 2 - fx * dw)), (H - clip.naturalHeight * sc) / 2, dw, clip.naturalHeight * sc); }
    if (PHONE.buttons) { const g = s.createLinearGradient(0, 600, 0, H); g.addColorStop(0, '#0000'); g.addColorStop(1, '#0009'); s.fillStyle = g; s.fillRect(0, 600, W, H - 600); reelUi(s, .92); } s.restore();
    const n = Math.min(24, Math.floor(T * 36)), fade = c01((T - .62) / .18), p = ST.plate.getContext('2d'), key = fade >= 1 ? 'still' : n + ':' + fade.toFixed(3);
    if (key !== ST.was) { ST.was = key; p.globalAlpha = 1; p.clearRect(0, 0, 1080, 1920); p.drawImage(ST.hand, 0, 0, 1080, 1920);
      if (fade < 1) { p.clearRect(...SB); p.drawImage(ST.sw[n], SB[0], SB[1]); if (fade > 0) { p.globalAlpha = fade; p.drawImage(ST.hand, ...SB, ...SB); p.globalAlpha = 1; } } }
    const l = ST.lay.getContext('2d'); l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, 1080, 1920);
    const q = Math.max(0, T - LEAD), rot = (Math.sin(q * .9) * .35 + Math.sin(q * 2.3 + 1) * .12) * Math.PI / 180;
    l.translate(Math.sin(q * .7 + 2) * 5, PHONE.DY + Math.sin(q * 1.1) * 6); l.translate(540, 1497.6); l.rotate(rot); l.scale(1.04, 1.04); l.translate(-540, -1497.6);
    const c = [0, 1].map(i => PHONE.HQ.reduce((m, v) => m + v[i], 0) / 4); warp(l, ST.scr, PHONE.HQ.map(v => v.map((k, i) => c[i] + (k - c[i]) * 1.02))); l.drawImage(ST.plate, 0, 0);
    l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'destination-in'; const g = l.createLinearGradient(0, 930, 0, 1085); g.addColorStop(0, '#0000'); g.addColorStop(1, '#000'); l.fillStyle = g; l.fillRect(0, 0, 1080, 1920);
    X.drawImage(ST.lay, 0, 0, 1080, 1920);
  },
};
})();
