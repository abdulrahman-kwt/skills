/* طبقة الشكل (مالنا): تحط فيلم ماجد الجاهز داخل شكل الأسلوب. ما ترسم ولا شي من الموشن.
   SHAPE.init(D) مرة وحدة · await SHAPE.seek(T) لكل فريم (T = وقت الفيديو النهائي بالثواني). */
(() => {
  const $ = id => document.getElementById(id), c01 = v => Math.max(0, Math.min(1, v)), lerp = (a, b, k) => a + (b - a) * k;
  const eio = k => { k = c01(k); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }, pad = (n, w) => String(n).padStart(w, '0');
  const h = (tag, at = {}, kids = []) => { const e = document.createElement(tag); for (const k in at) k === 'text' ? e.textContent = at[k] : k === 'css' ? e.style.cssText = at[k] : e.setAttribute(k, at[k]); for (const c of [].concat(kids)) if (c) e.append(c); return e; };
  const mmss = t => `${pad(Math.floor(t / 60), 1)}:${pad(Math.floor(t % 60), 2)}`;
  let D, R = {}, LEAD = 0, LIVE = null;   // LIVE: بصفحة الاختيار بس، لما لونه أو خطه غير اللي انرسم فيه الفيلم، المحرك يرسم اللقطة وقتها
  const clipT = t => { const m = D.sync || []; if (!m.length) return t; let k = m[0]; for (const q of m) if (t >= q[0] - 1e-6) k = q; return k[1] + (t - k[0]); };
  const clipSrc = t => `/proj/assets/clip/${pad(Math.max(1, Math.min(D.clip.frames, Math.floor(clipT(t) * D.clip.fps + 1e-4) + 1)), 4)}.jpg`;
  const filmSrc = t => `/proj/renders/${D.film.dir}/f_${pad(Math.max(0, Math.min(D.film.n - 1, Math.round(t * D.film.fps))), 6)}.jpg${D.film.v ? '?' + D.film.v : ''}`;
  const film = async t => (LIVE && await LIVE(Math.max(0, Math.min(D.film.n - 1, Math.round(t * D.film.fps))) / D.film.fps)) || filmSrc(t);
  const facePos = img => { img.style.objectPosition = `${((D.clip.face || {}).cx ?? .5) * 100}% 50%`; return img; };
  const put = async (img, src) => { if (img.dataset.s === src) return; img.dataset.s = src; img.src = src; try { await img.decode(); } catch (e) { } };
  /* هوموقرافي: أربع نقاط ← أربع نقاط (3×3، آخر خانة 1) */
  const homog = (A, B) => { const M = []; A.forEach(([x, y], i) => { const [u, v] = B[i]; M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
    for (let i = 0; i < 8; i++) { let p = i; for (let j = i; j < 8; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; for (let j = 0; j < 8; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k < 9; k++) M[j][k] -= f * M[i][k]; } }
    return [...M.map((q, i) => q[8] / q[i]), 1]; };
  const css3 = H => `matrix3d(${H[0]},${H[3]},0,${H[6]},${H[1]},${H[4]},0,${H[7]},0,0,1,0,${H[2]},${H[5]},0,${H[8]})`;
  const apply = (H, [x, y]) => { const d = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d]; };
  const title = L => h('h1', {}, [h('span', { text: L.t1 || '' }), L.t2 ? h('br') : null, L.t2 ? h('b', { text: L.t2 }) : null]);
  // شريط فوق الفيلم: اسم المتحدث · الموضوع · رقم المشهد (يطلع بس إذا look.json فيه who أو about)
  const hbar = (L, big) => (L.who || L.about) ? h('div', { class: 'hb' + (big ? ' big' : '') }, [h('span', { text: L.who || '' }), h('span', { text: L.about || '' }), h('b', { text: '1' })]) : null;
  const foot = L => h('div', { id: 'foot' }, [L.prog === 'off' ? null : h('div', { id: 'prog' }, h('i', { id: 'bar' })), h('div', { id: 'by', text: L.handle || '' })]);
  const bar = k => { const b = $('bar'); if (!b) return; b.style.width = (c01(k) * 100) + '%'; b.style[D.look.prog === 'rtl' ? 'right' : 'left'] = 0;   /* الأصل من اليسار لليمين */ };

  /* ───── قبل وبعد ───── */
  const cards = {
    init(pg, L) {
      pg.className = 'cards' + (L.bw === false ? '' : ' bw'); pg.style.setProperty('--bg', L.bg || '#EAE6DD'); pg.style.setProperty('--ink', L.ink || '#1F1B16'); pg.style.setProperty('--soft', L.soft || '#8C857A');
      // كرت «قبل» نصه مغطى بكرت الفيلم: نحط وجه المتكلم بنص الجزء اللي ينشاف (218 من 300)
      const W = Math.max(300, 533 * D.clip.w / D.clip.h), fx = (D.clip.face || {}).cx ?? .5;
      pg.append(title(L), h('div', { id: 'up', text: 'بعد' }), h('div', { id: 'rl', text: 'قبل' }), h('div', { class: 'raw' }, R.raw = h('img', { css: `width:${W}px;left:${Math.max(300 - W, Math.min(0, 109 - fx * W))}px` })), h('div', { class: 'film' }, R.film = h('img')), foot(L));
    },
    async seek(T) { await Promise.all([film(T).then(u => put(R.film, u)), put(R.raw, clipSrc(T))]); bar(T / D.dur); },
  };

  /* ───── داخل الشاشة ───── */
  const screen = {
    async init(pg, L) {
      pg.className = 'screen'; const S = L.screen || {}, key = `${S.device || 'monitor'}-${S.room || 'warm'}`, Q = D.rooms[key];
      const sc = D.scenes, tw = 810, X = t => t / D.dur * tw;
      R.X = X; R.tt = []; const tm = (e, t) => { e.t = t; R.tt.push(e); return e; };
      const tl = h('div', { id: 'tl' }, [...Array.from({ length: Math.floor(D.dur) + 1 }, (_, i) => h('div', { class: 'tk', css: `left:${X(i)}px;height:${i % 5 ? 6 : 11}px` })),
        ...sc.map(s => (s.bk = h('div', { class: 'bk', css: `left:${X(s.start)}px;width:0` }, s.key ? (s.kw = h('div', { class: 'kw', css: `width:${Math.max(3, X(s.end - s.start) - 3)}px` }, h('span', { text: s.key }))) : []))),
        ...D.vo.flatMap(l => l.words.map(w => tm(h('div', { class: 'wd', css: `left:${X(w.s)}px;width:${Math.max(2, X(w.e - w.s) - 1.5)}px` }), w.s))),
        ...(D.wave || []).map((v, i, a) => tm(h('div', { class: 'wv', css: `left:${i / a.length * tw}px;top:${78 - v * 15}px;height:${Math.max(2, v * 30)}px` }), i / a.length * D.dur)),
        ...sc.map(s => tm(h('div', { class: 'dt', css: `left:${X(s.start)}px` }), s.start)), R.ph = h('div', { id: 'ph' })]);
      // المحادثة: طلب المستخدم ← شنو سمع كلود ← ولكل مشهد سطر يقول الفكرة وتحته «أشتغل عليها» اللي تنقلب لصورة المشهد
      const words = el => { const t = el.textContent; el.textContent = ''; t.split(' ').forEach(w => el.append(h('span', { text: w + ' ' }))); return el; }, nw = D.vo.reduce((n, l) => n + l.words.length, 0);
      R.M = [Object.assign(h('div', { class: 'u' }, [h('div', { class: 'file' }, [h('span', { text: L.file || 'clip.mp4' }), h('em', { text: 'MP4' })]), h('span', { text: L.ask || 'حوّل كلامه لموشن' })]), { t: -1 }),
        Object.assign(h('div', { class: 'act' }, h('span', { text: `سمعت ${nw} كلمة وقسمتها ${sc.length} مشاهد` })), { t: .25 }),
        ...sc.flatMap((s, i) => { const n = s.end - s.start, t0 = i ? s.start : .7; s.pic = h('div', { class: 'pic' });
          return [Object.assign(words(h('div', { class: 'msg', text: s.note || s.text || '' })), { t: t0, say: 1 }),
            Object.assign(h('div', { class: 'step' }, [h('div', { class: 'busy' }, [h('i', { text: '✳' }), 'أشتغل عليها...']), h('div', { class: 'ok', text: (s.did || `المشهد ${i + 1}`) + ' ›' }), s.pic]), { t: t0 + Math.min(.4, n * .22), pt: t0 + Math.min(1.1, n * .42), et: t0 + Math.min(2.1, n * .74), step: 1 })]; })];
      R.msgs = h('div', { id: 'msgs' }, R.M);
      const mon = h('div', { id: 'mon' }, [
        R.side = h('div', { id: 'side' }, [h('b', { text: 'الكلام' }), ...D.vo.map(l => (l.el = h('div', { text: mmss(l.start) })))]),
        R.mcol = h('div', { id: 'mcol' }, R.mc2 = h('div', {}, sc.map((s, i) => (s.mm = h('div', { class: 'mm' }))))),
        h('div', { id: 'chat' }, [h('div', { id: 'top' }, [h('b', {}, [h('i', { text: '✳' }), 'Claude']), h('span', { id: 'model', text: L.model || '' })]), R.msgs, h('div', { id: 'in' }, h('div', {}, ['اكتب ردّك…', h('p', {}, [h('i', { text: '+' }), h('span', { text: L.model || '' }), h('u')])]))]),
        h('div', { id: 'rl2', class: 'lb' }, ['الأصل', h('span', { text: L.handle || '' })]), h('div', { class: 'raw' }, R.raw = facePos(h('img'))),
        h('div', { id: 'up2', class: 'lb', text: 'بعد المونتاج' }), R.tc = h('div', { id: 'tc', class: 'lb' }), h('div', { class: 'film' }, [R.film = h('img'), R.hb = hbar(L)]), tl, h('div', { id: 'gl' }), R.cur = L.cursor ? h('div', { id: 'cur' }, [h('i'), h('u'), h('b', { text: 'Claude' })]) : null]);
      const Hm = homog([[0, 0], [1190, 0], [1190, 1000], [0, 1000]], Q), monw = h('div', { id: 'monw', css: 'transform:' + css3(Hm) }, mon);
      R.cam = h('div', { id: 'cam' }, [h('img', { id: 'room', src: `/ours/shapes/room/${key}.jpg` }), monw]);
      R.h1 = title(L); R.full = h('div', { id: 'full', class: 'film', css: 'display:none' }, [R.big = h('img'), R.hb2 = hbar(L, 1)]); R.ft = foot({ ...L, prog: 'off' }); R.ft.style.display = 'none';   /* بدون شريط تقدم فوق لما الكاميرا تدش */
      pg.append(R.cam, R.vig = h('div', { id: 'vig' }), R.h1, R.full, R.ft);
      // الكاميرا: مستطيل الفيلم داخل الشاشة ← الفريم كله
      const px = 1190 - 42 - 452, P4 = [[px, 58], [px + 452, 58], [px + 452, 862], [px, 862]].map(p => apply(Hm, p));
      R.Cf = homog(P4, [[0, 0], [1080, 0], [1080, 1920], [0, 1920]]); R.c = P4.reduce((m, p) => [m[0] + p[0] / 4, m[1] + p[1] / 4], [0, 0]);
      /* متى تدخل الكاميرا داخل الموشن = اختيار المستخدم (screen.zoom): -1 بدون · رقم مشهد · وبدون اختيار: المشاهد اللي عليها zoom بـproject.json */
      const pick = S.zoom === -1 ? [] : Number.isInteger(S.zoom) ? [sc[S.zoom]].filter(Boolean) : sc.filter(q => q.zoom), wins = [];
      for (const q of pick) { const w = wins[wins.length - 1]; if (w && Math.abs(w[1] - q.start) < .05) w[1] = q.end; else wins.push([q.start, q.end]); }
      R.wins = S.dive ? [S.dive] : wins;
      R.move = S.move || 'fly';
      for (const s of sc) { const u = `url(${await film(Math.max(s.start, s.end - Math.min(.45, (s.end - s.start) * .15)))})`; s.pic.style.backgroundImage = u; s.u = u; }
      sc.forEach(s => { if (s.kw && s.kw.firstChild.offsetWidth > s.kw.offsetWidth - 9) s.kw.remove(); });
    },
    async seek(T) {
      let k = 0, a = D.dur, b = D.dur; for (const w of R.wins) { const v = eio((T - w[0] + .5) / 1) * (1 - eio((T - w[1] + .5) / 1)); if (v > k) k = v; } const nx = R.wins.find(w => T < w[1]); if (nx) [a, b] = nx; const inside = k > .999;
      R.full.style.display = R.ft.style.display = inside ? '' : 'none'; document.getElementById('pg').classList.toggle('over', inside); R.cam.style.visibility = inside ? 'hidden' : '';
      const now = await film(T); await Promise.all(inside ? [put(R.big, now)] : [put(R.film, now), put(R.raw, clipSrc(T))]); bar(T / D.dur);
      // اقتراب هادي قبل الدخلة (fly)، وبعدين دخلة داخل مستطيل الفيلم
      const push = R.move === 'fly' ? 1 + .07 * eio(T / Math.max(1, a)) * (T < b ? 1 : 1 - eio((T - b) / 1.2)) : 1, [cx, cy] = R.c;
      const I = [push, 0, cx - cx * push, 0, push, cy - cy * push, 0, 0, 1], C = I.map((v, i) => lerp(v, R.Cf[i], k));
      R.cam.style.transform = css3(C); R.h1.style.opacity = 1 - c01(k * 14);   /* العنوان يختفي من أول حركة الكاميرا، فما يطلع فوق كتابة الشاشة */ R.vig.style.opacity = 1 - c01(k * 1.6);   // تظليل الغرفة يخف مع دخلة الكاميرا، فما يغمق الموشن ويختفي فجأة
      R.tc.textContent = `00:${pad(Math.floor(T / 60), 2)}:${pad(Math.floor(T % 60), 2)}`; R.ph.style.left = (T / D.dur * 810) + 'px';
      D.vo.forEach(l => l.el.classList.toggle('on', T >= l.start && T < l.end));
      const cur = D.vo.findIndex(l => T < l.end), si = cur < 0 ? D.vo.length - 1 : cur; R.side.scrollTop = 0; D.vo.forEach((l, i) => l.el.style.display = i >= Math.max(0, si - 9) ? '' : 'none');
      // المحادثة تنكتب مع الوقت
      const P = (t, a, d) => c01((t - a) / d), eo = k => 1 - Math.pow(1 - k, 3); let need = 0;
      R.M.forEach(d => { const on = T >= d.t; d.style.display = on ? '' : 'none'; if (!on) return; d.style.opacity = d.t < 0 ? 1 : eo(P(T, d.t, .25));
        if (d.step) { const [b, k, c] = d.children, q = P(T, d.et, .22), z = eo(P(T, d.pt, .3)); b.style.opacity = c01(1 - q * 2); b.firstChild.style.transform = `rotate(${(T - d.t) * 150}deg) scale(${1 + .14 * Math.sin((T - d.t) * 9)})`; k.style.opacity = c01(q * 2 - 1); c.style.opacity = z; c.style.transform = `scale(${lerp(.6, 1, z)})`; }
        else if (d.say) [...d.children].forEach((e, i) => { e.style.opacity = P(T, d.t + i * .055, .14); }); });
      R.M.forEach(d => { if (d.style.display === 'none') return; const o = Math.max(0, 68 + d.offsetTop + d.offsetHeight - 458); need = lerp(need, Math.max(need, o), d.t < 0 ? 1 : eo(P(T, d.t, .3))); }); R.msgs.style.transform = `translateY(${-need}px)`;
      // اللقطات الصغيرة تتراكم والحالية مضوية، والتايم لاين ينبني مع الوقت
      let ci = 0, sh = 0; const off = n => Math.max(0, n * 256 + 262 - 806);
      D.scenes.forEach((s, i) => { const p = i ? eo(P(T, s.start, .35)) : 1, on = T >= s.start && (T < s.end || i === D.scenes.length - 1); if (T >= s.start) ci = i; if (p > 0) sh = lerp(off(i - 1), off(i), p);
        s.mm.style.cssText = `top:${8 + i * 256}px;opacity:${p * (on ? 1 : .5)};transform:scale(${lerp(.7, 1, p)});box-shadow:${on ? '0 0 0 4px var(--a),0 0 18px var(--a)' : 'none'};background-image:${on && T < s.end - .5 ? `url(${now})` : s.u}`;   /* مصغرة المشهد الحالي تمشي مع الفيلم (ما تحرق آخره)، ولما يخلص تثبت على آخر لقطة منه */
        const w = Math.max(0, Math.min(T + .16, s.end) - s.start); s.bk.style.opacity = w > 0 && T >= s.start ? 1 : 0; s.bk.style.width = Math.max(0, R.X(w) - 2) + 'px'; s.bk.style.background = on ? 'var(--a)' : 'color-mix(in srgb,var(--a) 52%,#1c1e1f)'; });
      R.mc2.style.transform = `translateY(${-sh}px)`;
      for (const e of R.tt) { if (e.className === 'wv') e.style.background = e.t <= T ? 'var(--l)' : '#585b5c'; else e.style.opacity = T >= e.t ? 1 : 0; }
      for (const e of [R.hb, R.hb2]) if (e) e.lastChild.textContent = ci + 1;
      // الشريط فوق الفيلم: كتابته غامقة إذا أعلى الفيلم فاتح، وبيضا إذا غامق
      if (R.hb) { const im = inside ? R.big : R.film; try { R.lc = R.lc || Object.assign(document.createElement('canvas'), { width: 8, height: 2 }); const x = R.lc.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, im.naturalWidth, im.naturalHeight * .07, 0, 0, 8, 2); const d = x.getImageData(0, 0, 8, 2).data; let n = 0; for (let j = 0; j < d.length; j += 4) n += d[j] * .3 + d[j + 1] * .6 + d[j + 2] * .1; const lt = n / 16 > 140; R.hb.classList.toggle('lt', lt); R.hb2.classList.toggle('lt', lt); } catch (e) { } }
      // (اقتراح) مؤشر كلود: يروح لبداية قطعة المشهد بالتايم لاين ويضغط، وبعدها يطلع لصورة المشهد
      if (R.cur) { let x = 700, y = 520, rip = 0; D.scenes.forEach((s, i) => { const bx = 338 + R.X(s.start) + 16, by = 918, mx = 258, my = Math.min(800, 46 + 8 + i * 113 + 60 - sh), t0 = i ? s.start : .5, a = eio((T - t0 + .5) / .5), b = eio((T - t0 - .35) / .6); if (T >= t0 - .5) { x = lerp(lerp(x, bx, a), mx, b); y = lerp(lerp(y, by, a), my, b); rip = Math.max(rip, T >= t0 ? 1 - c01((T - t0) / .4) : 0); } });
        R.cur.style.transform = `translate(${x}px,${y}px)`; R.cur.children[1].style.cssText = `opacity:${rip};transform:scale(${1 + (1 - rip) * 1.6})`; }
    },
  };

  /* ───── التليفون ───── */
  const phone = {
    async init(pg, L) { pg.className = 'phone over'; R.cv = h('canvas'); R.film = new Image(); R.raw = new Image(); pg.append(R.cv, foot({ ...L, prog: 'off' })); LEAD = PHONE_SHAPE.LEAD;   /* بالتليفون ما في شريط تقدم فوق */ await PHONE_SHAPE.init(D, R.cv); },
    /* ⛔ ولا شي من الموشن وقت السكرول: الفيلم يبدي بعد ما المقطع يوصل (LEAD) */
    async seek(T) { const t = T - LEAD; await Promise.all([t >= 0 ? film(t).then(u => put(R.film, u)) : null, put(R.raw, clipSrc(Math.max(0, t)))]); PHONE_SHAPE.draw(T, t >= .3 ? R.film : null, R.raw, c01((t - .3) / .25));   /* الرسم يطلع بعد ما الإبهام يرجع مكانه (0.7 ث)، والصوت والمقطع يبدون عادي */ bar(T / (D.dur + LEAD)); },
  };

  const SH = { cards, screen, phone };
  window.SHAPE = {
    async init(data, live) {
      D = data; LIVE = live || null; const L = D.look, pg = $('pg'); pg.replaceChildren(); R = {};
      pg.style.setProperty('--a', L.color || '#D97757'); pg.style.setProperty('--l', `color-mix(in srgb, ${L.color || '#D97757'} 70%, #fff)`); pg.style.setProperty('--f', `"${L.font || 'Readex Pro'}"`);
      await SH[L.shape].init(pg, L); await document.fonts.load(`400 40px "${L.font || 'Readex Pro'}"`, 'عنوان'); await document.fonts.load('700 40px "Readex Pro"', 'بعد'); await document.fonts.ready;
      for (const t of pg.querySelectorAll('h1')) { t.style.fontSize = ''; const w = Math.max(...[...t.children].map(e => e.offsetWidth || 0)); if (w > t.clientWidth) t.style.fontSize = Math.floor(parseFloat(getComputedStyle(t).fontSize) * t.clientWidth / w) + 'px'; }   // عنوان طويل: يصغر لين يركب، وما ينقص
      return { lead: L.shape === 'phone' ? LEAD : 0, fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family) };
    },
    seek: T => SH[D.look.shape].seek(T),
  };
})();
