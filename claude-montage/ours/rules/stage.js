/* قواعد الأساليب فوق موشن ماجد — هذا كل اللي منا داخل الفيلم:
   1) مساحة الموشن: window (التليفون: فوق التليفون · قبل وبعد والشاشة: الفريم كله، 9:16 مثل ما ماجد يرسم).
   2) المتحدث: SPK.show — شلون يطلع المتحدث قاعدة منا، مو حركة من بنك ماجد:
      قبل وبعد = فيديو مستطيل عريض بخلفيته · داخل الشاشة = كرت كبير أبيض وأسود بإطار لون المستخدم · التليفون = ما يطلع.
   الملف ينحط بـproject.json كـ"stage" وهو نفسه لكل الأساليب؛ الأسلوب ينقرا من assets/rule.json. */
(() => {
  const A = '/proj/assets/', load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const J = async f => { try { const r = await fetch(A + f, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const AREAS = { cards: null, screen: null, phone: { x: 0, y: 0, w: 1080, h: 1110, r: 0 } };
  const SAFE = { cards: { x0: 90, x1: 990, y0: 150, y1: 1620 }, screen: { x0: 90, x1: 990, y0: 150, y1: 1620 }, phone: { x0: 131, x1: 949, y0: 150, y1: 930 } };
  const S = { t: 0, rule: { shape: 'cards' }, sync: [], sp: null, fr: {}, cut: {}, wide: {}, acc: '#F2A63B', bg: '#0B1016' };
  /* وقت الفيلم ← وقت المقطع الأصلي (كل جملة بمكانها من assets/sync.json) */
  const clipT = t => { const m = S.sync; if (!m.length) return t; let k = m[0]; for (const q of m) if (t >= q[0] - 1e-6) k = q; return k[1] + (t - k[0]); };
  const fno = t => S.sp ? Math.max(1, Math.min(S.sp.n, Math.floor(clipT(t) * S.sp.fps + 1e-4) + 1)) : 0;
  const cover = (Y, im) => { if (!im) return; const sc = Math.max(1080 / im.width, 1920 / im.height); Y.drawImage(im, 540 - im.width * sc / 2, 960 - im.height * sc / 2, im.width * sc, im.height * sc); };
  const SPK = window.SPK = {
    get shape() { return S.rule.shape; }, get area() { return AREAS[S.rule.shape] || { x: 0, y: 0, w: 1080, h: 1920, r: 0 }; }, get safe() { return SAFE[S.rule.shape]; },
    /* كيف يطلع المتحدث بهالأسلوب: rect مستطيل عريض · card كرت كبير أبيض وأسود · none ما يطلع بالموشن (cut المقصوص باقي بالكود وما ينادى) */
    get how() { return { cards: 'rect', screen: 'card', phone: 'none' }[S.rule.shape]; },
    ranges: () => (S.sp && S.sp.ranges) || [],
    ok: t => !!S.fr[fno(t == null ? S.t : t)],
    video: Y => cover(Y, S.fr[fno(S.t)]),
    videoAt: (Y, t) => cover(Y, S.fr[fno(t)]),
    face: t => { const f = S.sp && S.sp.faces && S.sp.faces[fno(t == null ? S.t : t)]; return f ? { x: f[0] - f[2] / 2, y: f[1] - f[3] / 2, w: f[2], h: f[3] } : null; },   // نفس شكل MV.faceAt عند ماجد
    clipT,
  };
  /* كلمة تركب بمساحتها بأي خط يختاره المستخدم: يرجع نفس الكبر، أو أصغر لين ما تتعدى max */
  SPK.fit = (ctx, text, size, max = 860) => { const w = ctx.text.layout(ctx.X, text, { family: 'display', size, maxWidth: 9000 }).width; return w > max ? Math.floor(size * max / w) : size; };
  SPK.person = Y => cover(Y, S.cut[fno(S.t)]); SPK.person.ok = () => !!S.cut[fno(S.t)];
  /* ===== قاعدة طلعة المتحدث (منا) =====
     SPK.show(ctx, t, { s, out, y? }) — s/out وقت الدخلة والطلعة بالفيلم (2 إلى 3 ثواني).
     ترجع المستطيل اللي أخذه المتحدث {x,y,w,h} عشان الكلمة تنحط فوقه أو تحته، أو null إذا ما انرسم شي. */
  const ez = x => { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); };
  const rr = (Y, x, y, w, h, r) => { Y.beginPath(); Y.moveTo(x + r, y); Y.arcTo(x + w, y, x + w, y + h, r); Y.arcTo(x + w, y + h, x, y + h, r); Y.arcTo(x, y + h, x, y, r); Y.arcTo(x, y, x + w, y, r); Y.closePath(); };
  SPK.show = (ctx, t, o) => { const Y = ctx.X || ctx, how = SPK.how, n = fno(t); if (how === 'none' || !S.sp) return null;
    const p = ez((t - o.s) / .4) * (1 - ez((t - (o.out - .35)) / .35)); if (p <= 0) return null; const k = .9 + .1 * p;
    if (how === 'card' || (how === 'cut' && !S.cut[n])) { const im = S.fr[n]; if (!im) return null;
      /* داخل الشاشة وقدام المتحدث شي (مايك، كوب) أو ما في قص: نفس روح المقصوص بدون قص. كرت كبير تحت، أبيض وأسود، إطاره بلون المستخدم، والخلفية وراه لون سادة. */
      const W = 900, H = 900, x0 = 90, y0 = o.y != null ? o.y - H * .38 : 880, cs = Math.max(1080 / im.width, 1920 / im.height), f = SPK.face((o.s + o.out) / 2) || SPK.face(t);
      const sh = Math.min(im.height, im.width * H / W), sw = sh * W / H, fcx = f ? (f.x + f.w / 2 - (540 - im.width * cs / 2)) / cs : im.width / 2, fcy = f ? (f.y + f.h / 2 - (960 - im.height * cs / 2)) / cs : im.height * .4;
      const sx = Math.max(0, Math.min(im.width - sw, fcx - sw / 2)), sy = Math.max(0, Math.min(im.height - sh, fcy - sh * .38));
      { const w = SPK.area; Y.save(); Y.globalAlpha *= Math.min(1, p * 4); Y.fillStyle = o.bg || S.bg; Y.fillRect(w.x, w.y, w.w, w.h); Y.restore(); }
      Y.save(); Y.globalAlpha *= p; Y.translate(0, (1 - p) * 140); Y.shadowColor = 'rgba(0,0,0,.5)'; Y.shadowBlur = 60; Y.shadowOffsetY = 24; rr(Y, x0, y0, W, H, 44); Y.fillStyle = '#000'; Y.fill(); Y.shadowColor = 'transparent';
      Y.save(); rr(Y, x0, y0, W, H, 44); Y.clip(); if (o.gray !== false) Y.filter = 'grayscale(1) contrast(1.08)'; Y.drawImage(im, sx, sy, sw, sh, x0, y0, W, H); Y.restore();
      rr(Y, x0, y0, W, H, 44); Y.lineWidth = 8; Y.strokeStyle = o.color || S.acc; Y.stroke(); Y.restore();
      return { x: 0, y: y0 - 30, w: 1080, h: 1920 - (y0 - 30) }; }
    if (how === 'rect' || !S.cut[n]) { const im = S.wide[n] || S.fr[n]; if (!im) return null;
      const W = 940, H = Math.round(W * Math.min(im.height / im.width, 9 / 16) ), cx = 540, cy = o.y != null ? o.y : 880; let sh = H / W * im.width, sy = Math.max(0, (im.height - sh) * .35), dw = W;
      // مقطع بالطول: نقص على مكان الوجه، والراس كامل. وإذا الوجه قريب وما يسعه المستطيل، نصغّر الصورة ونعبي الجوانب من نفسها مغبشة
      const f = im.height > sh + 2 && (SPK.face((o.s + o.out) / 2) || SPK.face(t)), fr = S.fr[n] || im;
      if (f) { const D = fr.height * Math.max(1080 / fr.width, 1920 / fr.height), c = (f.y + f.h / 2 - (960 - D / 2)) / D * im.height, need = Math.min(im.height, f.h / D * im.height * 1.7); if (need > sh) { dw = W * sh / need; sh = need; } sy = Math.max(0, Math.min(im.height - sh, c - sh * .55)); }
      Y.save(); Y.globalAlpha *= p; Y.translate(cx, cy); Y.scale(k, k); Y.shadowColor = 'rgba(0,0,0,.55)'; Y.shadowBlur = 60; Y.shadowOffsetY = 24; rr(Y, -W / 2, -H / 2, W, H, 28); Y.fillStyle = '#000'; Y.fill(); Y.shadowColor = 'transparent';
      Y.save(); rr(Y, -W / 2, -H / 2, W, H, 28); Y.clip(); if (dw < W - 1) { const bh = H / W * im.width; Y.save(); Y.filter = 'blur(26px) brightness(.72)'; Y.drawImage(im, 0, Math.min(im.height - bh, sy + (sh - bh) / 2), im.width, bh, -W / 2 - 40, -H / 2 - 40, W + 80, H + 80); Y.restore(); } if (dw < W - 1) {   // طرف الصورة يذوب بالخلفية، فما يبين خط
        const c = S.soft || (S.soft = document.createElement('canvas')), Z = Math.round(dw), e = 46; c.width = Z; c.height = H; const q = c.getContext('2d'), g = q.createLinearGradient(0, 0, Z, 0); q.drawImage(im, 0, sy, im.width, sh, 0, 0, Z, H);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(e / Z, '#000'); g.addColorStop(1 - e / Z, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); q.globalCompositeOperation = 'destination-in'; q.fillStyle = g; q.fillRect(0, 0, Z, H); q.globalCompositeOperation = 'source-over'; Y.drawImage(c, -Z / 2, -H / 2); }
      else Y.drawImage(im, 0, sy, im.width, sh, -dw / 2, -H / 2, dw, H); Y.restore();
      rr(Y, -W / 2, -H / 2, W, H, 28); Y.lineWidth = 4; Y.strokeStyle = 'rgba(255,255,255,.92)'; Y.stroke(); Y.restore();
      return { x: cx - W / 2, y: cy - H / 2, w: W, h: H }; }
    /* cut (نفس فيديو ياسر الحزيمي، ريل 38): المتحدث مقصوص وكبير، أبيض وأسود، طالع من تحت المساحة، ووراه دائرة بلون المستخدم. ما ينقص داخل الدائرة. */
    const pm = S.cut[n], R0 = 480, f = SPK.face((o.s + o.out) / 2) || SPK.face(t) || { x: 340, y: 500, w: 400, h: 400 };
    const fx = f.x + f.w / 2, fy = f.y + f.h / 2, px = 470, R = R0 * ez((t - o.s) / .5); let py = o.y != null ? o.y : 1260;
    // الجسم لازم يوصل لتحت الفريم: إذا المقطع عريض والجسم يخلص قبل الحافة، نكبر المتحدث شوي (لين ربع) والباقي ننزله، فما يبين خط قص تحته
    const bot = pm ? 960 + pm.height * Math.max(1080 / pm.width, 1920 / pm.height) / 2 : 1920, q0 = 300 / f.w, q = Math.min(Math.max(q0, (1960 - py) / Math.max(1, bot - fy)), q0 * 1.25);
    py = Math.max(py, 1960 - q * (bot - fy));
    // حافة صورة المقطع ما تبين داخل الفريم: إذا الجسم مقصوص من يسار أو يمين المقطع الأصلي، نزيح المتحدث لين الحافة تطلع برا
    let pxx = px; if (pm) { const cs = Math.max(1080 / pm.width, 1920 / pm.height), L0 = 540 - pm.width * cs / 2, R1 = 540 + pm.width * cs / 2, le = pxx + q * (L0 - fx), re = pxx + q * (R1 - fx); if (le > 0 && re > 1080) pxx -= Math.min(le, re - 1080); else if (re < 1080 && le < 0) pxx += Math.min(1080 - re, -le); }
    { const w = SPK.area; Y.save(); Y.globalAlpha *= Math.min(1, p * 4); Y.fillStyle = o.bg || S.bg; Y.fillRect(w.x, w.y, w.w, w.h); Y.restore(); }   // الخلفية ورا المتحدث لون سادة (لون خلفية الفيلم)، مو المشهد
    Y.save(); Y.globalAlpha *= p; Y.beginPath(); Y.arc(pxx + 170, py + 60, R, 0, 7); Y.fillStyle = o.color || S.acc; Y.fill();
    Y.translate(pxx, py + (1 - p) * 140); Y.scale(q, q); Y.translate(-fx, -fy); if (o.gray !== false) Y.filter = 'grayscale(1) contrast(1.08)'; cover(Y, pm); Y.restore();
    return { x: 0, y: py - f.h * q * .95, w: 1080, h: 1920 - (py - f.h * q * .95) }; };
  SPK.personAt = (Y, t) => cover(Y, S.cut[fno(t)]);   // مثل MV.personAt عند ماجد (للحركات اللي تبي نسخ متأخرة)
  MOTION.stage({
    window: () => AREAS[S.rule.shape] || null,
    async setup() {
      S.rule = (await J('rule.json')) || S.rule; S.sync = (await J('sync.json')) || []; S.sp = S.rule.shape === 'phone' ? null : await J('speaker.json');
      try { const pj = await (await fetch('/proj/project.json', { cache: 'no-store' })).json(); const c = pj && ((pj.palette && pj.palette.acc) || pj.acc); if (c) S.acc = c; if (pj && pj.palette && pj.palette.bg) S.bg = pj.palette.bg; } catch (e) {}
      if (S.rule.shape === 'phone') { S.room = await load(A + 'room.png');
        /* أي تعبئة للفريم كله بلون الخلفية تنلغي، عشان الغرفة تبين ورا الرسم حتى لو المشهد عبّى خلفيته */
        const same = c => typeof c === 'string' && c.toLowerCase() === String(S.bg).toLowerCase();
        for (const C of [self.CanvasRenderingContext2D, self.OffscreenCanvasRenderingContext2D]) { if (!C || C.prototype.__room) continue; const f0 = C.prototype.fillRect; C.prototype.__room = 1;
          C.prototype.fillRect = function (x, y, w, h) { if (S.room && !S.pass && same(this.fillStyle)) { const m = this.getTransform(); if (Math.abs(w * m.a * h * m.d) >= this.canvas.width * this.canvas.height * .4) return; } return f0.call(this, x, y, w, h); }; } }
      if (!S.sp) return; const pad = n => String(n).padStart(4, '0');
      for (const r of S.sp.ranges || []) for (let i = r.f0; i <= r.f1; i += 40) await Promise.all(Array.from({ length: Math.min(40, r.f1 - i + 1) }, async (_, k) => { const n = i + k;
        if (!S.fr[n]) S.fr[n] = await load(A + 'spk/' + pad(n) + '.jpg'); if (S.rule.shape === 'cards' && !S.wide[n]) S.wide[n] = await load(A + 'clip/' + pad(n) + '.jpg'); if (r.cut && !S.cut[n]) S.cut[n] = await load(A + 'spk/' + pad(n) + '.png'); }));
    },
    /* التليفون: الموشن ينرسم فوق الغرفة نفسها (نفس صورة طبقة الشكل)، مو فوق لون سادة */
    under(t, lt, ctx) { S.t = t; if (S.room) { S.pass = 1; ctx.X.drawImage(S.room, 0, 0, 1080, 1920); S.pass = 0; } },
  });
})();
