/* film.js — قطار الموت على كلمة، مع العلم داخل الكلمة وخانة كتابة تبدّل الكلمات.
   الحركة نفسها (FX.wordCoaster) من بلقن ماجد الزعابي (MIT). الإضافات هني: العلم يتعبى داخل الحروف، وخانة كتابة تحت السكة،
   والكلمة فوق تتبدل لحظة ما تنكتب الكلمة اليديدة. المثال الأصلي: ريل @abdulrahman.kwt «شنو الكلمة؟».

   ✏️ تعدّل CFG بس. الثواني كلها من بداية الفيديو. */
const CFG = {
  hook: 'السكة تكتب كلمة',      // نص يطلع فوق أول 3 ثواني ('' = بدون)
  lock: 14,                      // الثانية اللي توصل فيها الكاميرا فوق وتنقرا الكلمة الأولى (أقل شي 7)
  slow: 0.52,                    // سرعة الملاحقة قبل الصعود (1 = سرعة ماجد الأصلية بدون تبطيء، أقل = أهدى)
  words: [                       // أول كلمة = اللي تنكشف. والباقي يتبدلون بالخانة. 4 كلمات بالكثير.
    { word: 'كويت',     fill: 'kuwait' },
    { word: 'السعودية', fill: 'saudi',  at: 19.5, k: 1.14 },   // at = متى تتبدل (ثانية) · k = تصغير الكلمة (أكبر = أصغر)
    { word: 'عمان',     fill: 'oman',   at: 21.5, k: 1.3 },
    { word: 'فهد',      fill: '#E8590C', at: 23.5, k: 1.5 },
  ],
  fillDur: 0.9,                  // كم ثانية يتعبى العلم داخل الكلمة الأولى بعد الكشف
  bar: true,                     // خانة الكتابة تحت السكة
  barAt: 16,                     // متى تطلع الخانة (وتنكتب فيها الكلمة الأولى)
  barLabel: 'Claude',            // الكلمة تحت الخانة ('' = بدون)
  placeholder: 'اكتب كلمة…',
  end: 26,                       // طول الفيديو
};

/* ── الأعلام: كل علم = دالة ترسم على canvas. الأعلام هني تأكدنا من تصميمها من مصدرين (ويكيبيديا + FOTW).
   علم يديد؟ تأكد من تصميمه وألوانه من مصدرين قبل لا ترسمه. وأي علم فيه كتابة مقدسة (مثل الشهادة) لا ترسمه داخل الحروف:
   الحروف تقصه. استخدم لونه الأساسي بس. ── */
const FLAGS = {
  kuwait: g => { g.canvas.width = 1200; g.canvas.height = 600;
    g.fillStyle = '#007A3D'; g.fillRect(0, 0, 1200, 200); g.fillStyle = '#FFFFFF'; g.fillRect(0, 200, 1200, 200); g.fillStyle = '#CE1126'; g.fillRect(0, 400, 1200, 200);
    g.fillStyle = '#000000'; g.beginPath(); g.moveTo(0, 0); g.lineTo(300, 200); g.lineTo(300, 400); g.lineTo(0, 600); g.closePath(); g.fill(); },
  qatar: g => { g.canvas.width = 1400; g.canvas.height = 550;
    g.fillStyle = '#8A1538'; g.fillRect(0, 0, 1400, 550); g.fillStyle = '#FFFFFF'; g.beginPath(); g.moveTo(0, 0); g.lineTo(330, 0);
    for (let i = 0; i < 9; i++) { g.lineTo(500, (i + 0.5) * 550 / 9); g.lineTo(330, (i + 1) * 550 / 9); } g.lineTo(0, 550); g.closePath(); g.fill(); },
  oman: g => { g.canvas.width = 1400; g.canvas.height = 800;           // بدون الشعار
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 1400, 267); g.fillStyle = '#C8102E'; g.fillRect(0, 267, 1400, 266); g.fillStyle = '#009A44'; g.fillRect(0, 533, 1400, 267);
    g.fillStyle = '#C8102E'; g.fillRect(0, 0, 350, 800); },
  saudi: g => { g.canvas.width = g.canvas.height = 64; g.fillStyle = '#005430'; g.fillRect(0, 0, 64, 64); },   // الأخضر بس: الشهادة ما تنرسم داخل الحروف
};
const paint = fill => () => { const c = document.createElement('canvas'), g = c.getContext('2d');
  if (FLAGS[fill]) FLAGS[fill](g); else { c.width = c.height = 64; g.fillStyle = fill; g.fillRect(0, 0, 64, 64); } return c; };

/* ── الوقت: الملاحقة أبطأ لين قبل الصعود بشوي، وبعدها ترجع سرعة ماجد ── */
const sm = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const cl = k => Math.min(1, Math.max(0, k));
const R0 = CFG.lock - 5.4, RR = 2, S0 = CFG.slow;
const clock = r => { if (r <= R0) return S0 * r; const u = Math.min(r - R0, RR); let acc = 0; const n = 40;
  for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * u; acc += (S0 + (1 - S0) * sm(x / RR)) * u / n; } return S0 * R0 + acc + Math.max(0, r - R0 - RR); };
const W0 = CFG.words[0], WC = { s: 0, word: W0.word, at: clock(CFG.lock), dur: clock(CFG.lock), riders: 50, weight: 900 };
const SW = CFG.words.slice(1).map(o => Object.assign({}, o, { wc: { s: o.at, word: o.word, view: 'top', riders: 50, weight: 900 } }));
const FILL = { value: 0 }, FULL = { value: 1 };

/* الأرضية اللي بشكل الحروف تصير العلم، وتتعبى من اليمين لليسار حسب U.value (0 → 1) */
function flagPlaza(ctx, W, mk, U) {
  const T = ctx.THREE; let plaza = null;
  W.st.scene.traverse(m => { if (m.isMesh && m.geometry.type === 'ShapeGeometry') plaza = m; });
  if (!plaza) return;
  const g = plaza.geometry; g.computeBoundingBox(); const bb = g.boundingBox, w = bb.max.x - bb.min.x, h = bb.max.y - bb.min.y;
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[2 * i] = (p.getX(i) - bb.min.x) / w; uv[2 * i + 1] = (p.getY(i) - bb.min.y) / h; }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  const tx = new T.CanvasTexture(mk()); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 16;
  const base = { value: plaza.material.color.clone() };
  const m = new T.MeshStandardMaterial({ map: tx, roughness: 1, envMapIntensity: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = sh => { sh.uniforms.uP = U; sh.uniforms.uBase = base;
    sh.fragmentShader = 'uniform float uP; uniform vec3 uBase;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n float ed = mix(1.08, -0.08, uP); float e = smoothstep(ed - 0.06, ed + 0.06, vMapUv.x);\n diffuseColor.rgb = mix(uBase, diffuseColor.rgb, e);'); };
  plaza.material = m;
}
/* من فوق: العدسة توسع شوي عشان الكلمة تقعد داخل قص الآيفون (x من 131 لين 949)، والكلمة ترتفع شوي عن الخانة */
function fitTop(W, K, lift) {
  const st = W.st, d0 = st.draw.bind(st), cam = st.camera;
  st.draw = (X, opt) => {
    const top = sm((cam.position.y / W.HT - 0.55) / 0.4), k = 1 + (K - 1) * top;
    if (k > 1.0001) { cam.fov = 2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) * k) * 180 / Math.PI; cam.updateProjectionMatrix(); }
    const z0 = cam.position.z, dz = lift / 960 * cam.position.y * Math.tan(cam.fov * Math.PI / 360);
    cam.position.z = z0 + dz; cam.updateMatrixWorld(); const r = d0(X, opt); cam.position.z = z0; return r;
  };
}
function spark(X, x, y, r, color) { X.save(); X.translate(x, y); X.fillStyle = color;
  for (let i = 0; i < 12; i++) { X.rotate(Math.PI / 6); X.beginPath(); X.roundRect(-r * 0.09, -r, r * 0.18, r * (i % 2 ? 0.8 : 1), r * 0.09); X.fill(); } X.restore(); }

/* نص الخانة: الكلمة الأولى تنكتب، وقبل كل تبديل تنمسح القديمة وتنكتب اليديدة وتخلص لحظة التبديل */
function barState(ctx, t) {
  const ts = (w, k) => k <= 0 ? '' : ctx.text.typeSub(w, Math.ceil(k * [...w].length) / [...w].length);
  const T0 = CFG.barAt + 0.4, T1 = T0 + 0.7;
  if (t < T0) return { text: '', ph: true };
  let cur = W0.word, s = ts(cur, cl((t - T0) / (T1 - T0))), caret = t < T1 + 0.3, press = T1 + 0.2;
  for (const o of SW) { const d0 = o.at - 0.62, y0 = o.at - 0.45, y1 = o.at - 0.04; if (t < d0) break;
    if (t < y0) { s = ts(cur, 1 - cl((t - d0) / (y0 - d0))); caret = true; } else { s = ts(o.word, cl((t - y0) / (y1 - y0))); caret = t < o.at; }
    cur = o.word; press = o.at; }
  return { text: s, caret, press };
}
function drawBar(ctx, t) {
  const { X, P } = ctx, bin = ctx.at(t, CFG.barAt, CFG.barAt + 0.5, 'backOut'); if (bin <= 0) return;
  const B = barState(ctx, t), press = t < B.press ? 0 : Math.sin(Math.PI * cl((t - B.press) / 0.28));
  const y = 1330 + (1 - bin) * 220, w = 810, h = 176, x0 = 540 - w / 2;
  X.save(); X.globalAlpha = cl(bin * 1.5);
  X.shadowColor = 'rgba(37,44,59,.16)'; X.shadowBlur = 50; X.shadowOffsetY = 18; X.fillStyle = '#FFFFFF'; X.beginPath(); X.roundRect(x0, y - h / 2, w, h, h / 2); X.fill(); X.shadowColor = 'transparent';
  if (press > 0) { X.strokeStyle = P.acc; X.globalAlpha = cl(press * 1.4); X.lineWidth = 8; X.beginPath(); X.roundRect(x0, y - h / 2, w, h, h / 2); X.stroke(); X.globalAlpha = cl(bin * 1.5); }
  if (CFG.barLabel) { spark(X, 572, y + h / 2 + 62, 26, P.acc); ctx.text(X, CFG.barLabel, 532, y + h / 2 + 76, { family: 'num', weight: 700, size: 40, color: P.ink, align: 'right', dir: 'ltr' }); }
  const bs = 1 - 0.16 * press; X.save(); X.translate(x0 + 92, y); X.scale(bs, bs); X.fillStyle = B.text ? P.acc : '#D9D6CF'; X.beginPath(); X.arc(0, 0, 60, 0, 6.283); X.fill();
  X.strokeStyle = '#FFFFFF'; X.lineWidth = 9; X.lineCap = 'round'; X.lineJoin = 'round'; X.beginPath(); X.moveTo(0, 24); X.lineTo(0, -22); X.moveTo(-18, -4); X.lineTo(0, -22); X.lineTo(18, -4); X.stroke(); X.restore();
  const tx = x0 + w - 70;
  if (B.ph) ctx.text(X, CFG.placeholder, tx, y + 26, { family: 'body', weight: 500, size: 68, color: P.mut, align: 'right' });
  else { X.font = ctx.font('body', 700, 84); const tw = B.text ? X.measureText(B.text).width : 0;
    if (B.text) ctx.text(X, B.text, tx, y + 30, { family: 'body', weight: 700, size: 84, color: P.ink, align: 'right' });
    if (B.caret) { X.fillStyle = P.acc; X.fillRect(tx - tw - 14, y - 40, 7, 80); } }
  X.restore();
}

MOTION.scene({
  id: 'film', start: 0, end: CFG.end, blur: [[0.2, CFG.lock]],
  draw(t, lt, ctx) {
    if (!WC._W) ctx.FX.wordCoaster.info(ctx, WC);
    const W = WC._W;
    if (W && !W._fit) { W._fit = 1; flagPlaza(ctx, W, paint(W0.fill), FILL); fitTop(W, W0.k || 1.27, 0); }
    FILL.value = sm((t - (CFG.lock + 0.15)) / CFG.fillDur);
    const sw = SW.filter(o => t >= o.at).pop();
    if (!sw) ctx.FX.wordCoaster(ctx, clock(lt), WC);
    else { if (!sw.wc._W) ctx.FX.wordCoaster.info(ctx, sw.wc);
      const Wn = sw.wc._W; if (Wn && !Wn._fit) { Wn._fit = 1; flagPlaza(ctx, Wn, paint(sw.fill), FULL); fitTop(Wn, sw.k || 1.27, 70); }
      ctx.FX.wordCoaster(ctx, t, sw.wc); }
    const a = lt < 2.8 ? Math.min(1, lt / 0.25) : Math.max(0, 1 - (lt - 2.8) / 0.3);
    if (CFG.hook && a > 0) ctx.text(ctx.X, CFG.hook, 540, 300, { family: 'body', weight: 800, size: 84, color: ctx.P.ink, alpha: a });
    if (CFG.bar) drawBar(ctx, t);
  }
});
