#!/usr/bin/env python3
"""السمع والتوقيت — جسر صغير منا فوق voice.py مال ماجد (ملفه ما ينلمس):

  python3 listen.py hear  <proj>   وِسبر medium يسمع المقطع مرة وحدة (بدون تلميح) ← heard.json + النص بالتوقيت
  python3 listen.py recut <proj>   بعد تعديل القص: الكلام اللي ما لمسه المستخدم يقعد مثل ما كان (ومعاه تصحيحاتنا)، والزايد بس من السمعة اليديدة
  python3 listen.py voice <proj>   يشغّل voice.py --own مال ماجد على نفس اللي انسمع ← vo/ + words.json

ليش الجسر: voice.py يعطي وِسبر نص السكربت كتلميح. ولما السكربت هو نفس كلام المقطع حرفياً، وِسبر
يعتبر الكلام انقال ويتخطاه (جربناها: رجّع 11 كلمة من 68 والباقي توزّع بالتساوي). فنسمع بدون تلميح مرة وحدة،
ونعطي voice.py نفس الكلمات؛ وكل شغله الباقي (تقسيم الأسطر، الحدود عند أهدأ نقطة، الجمل المعادة) مثل ما هو.
"""
import json, os, re, sys
from pathlib import Path
MOTION = Path(__file__).resolve().parent.parent / 'majed' / 'video-ad-editor' / 'motion'


def hear(proj):
    import whisper
    proj = Path(proj); wav = proj / 'clip.wav'
    r = whisper.load_model('medium').transcribe(str(wav), language='ar', word_timestamps=True, fp16=False, condition_on_previous_text=False)
    heard = [{'w': w['word'].strip(), 's': round(float(w['start']), 3), 'e': round(float(w['end']), 3)} for s in r['segments'] for w in s.get('words', []) if w['word'].strip()]
    (proj / 'heard.json').write_text(json.dumps(heard, ensure_ascii=False))
    lines(heard)


def lines(heard):
    # النص مقسوم على السكتات (للقراية وكتابة script.json)
    line, t0 = [], None
    for i, w in enumerate(heard):
        if t0 is None: t0 = w['s']
        line.append(w['w']); gap = (heard[i + 1]['s'] - w['e']) if i + 1 < len(heard) else 9
        if gap >= 0.35 or len(line) >= 12:
            print(f'[{t0:6.2f} – {w["e"]:6.2f}] ' + ' '.join(line)); line, t0 = [], None
    print(f'✅ heard.json — {len(heard)} كلمة')


def recut(proj, was):
    """was = مجلد النسخة اللي قبل (heard/script/timeline + used.json: القص اللي كان عليه المقطع). القص اليديد بـ.work/cut.json."""
    proj, was = Path(proj), Path(was); R = lambda p: json.loads(Path(p).read_text())
    old, new, A, B = R(was / 'heard.json'), R(proj / 'heard.json'), R(was / 'used.json')['segments'], R(proj / '.work' / 'cut.json')['segments']
    def src(t, S):   # وقت المقطع المقصوص ← وقت الفيديو الأصلي
        for a, b in S:
            if t <= b - a: return a + t
            t -= b - a
        return S[-1][1] + t
    def dst(t, S):
        n = 0
        for a, b in S:
            if a <= t <= b: return n + t - a
            n += b - a
    norm = lambda w: re.sub(r'[^\w]|[\u064B-\u0652]', '', w).translate(str.maketrans('أإآىة', 'ااايه')); out, stay = [], []
    for i, w in enumerate(old):
        h = (w['e'] - w['s']) / 2; m = dst(src(w['s'] + h, A), B)
        if m is None: continue
        q = min((x for x in new if norm(x['w']) == norm(w['w'])), key=lambda x: abs((x['s'] + x['e']) / 2 - m), default=None)   # نفس الكلمة انسمعت يديد؟ وقتها هو الأدق
        if q and abs((q['s'] + q['e']) / 2 - m) < .3: s, e = q['s'], q['e']
        else: s, e = max(0, m - h), m + h
        out.append({**w, 's': round(s, 3), 'e': round(e, 3)}); stay.append(i)
    add = [w for w in new for m in [src((w['s'] + w['e']) / 2, B)] if dst(m, A) is None and not any(min(w['e'], o['e']) - max(w['s'], o['s']) > (w['e'] - w['s']) / 2 for o in out)]
    out = sorted(out + add, key=lambda w: w['s'])
    for x, y in zip(out, out[1:]): x['e'] = max(x['s'] + .02, min(x['e'], y['s']))
    (proj / 'heard.json').write_text(json.dumps(out, ensure_ascii=False)); lines(out)
    # أي جمل السكربت تغيرت؟ (إذا عدد كلمات السكربت نفس عدد المسموع، وإلا كلود يقارن بنفسه)
    sc = R(was / 'script.json'); sp = lambda l: l['text'].split()
    if sum(len(sp(l)) for l in sc) == len(old):
        k = 0
        for l in sc:
            n = len(sp(l)); gone = [w for j, w in enumerate(sp(l)) if k + j not in stay]; k += n
            print(f'{l["id"]}: ' + ('ما تغيرت' if not gone else 'انشالت كلها (شيلها هي ومشهدها)' if len(gone) == n else 'نقص منها: ' + ' '.join(gone)))
    if add: print('كلام زاد: ' + ' · '.join(f'{w["w"]} {w["s"]:.1f}ث' for w in add))
    f = proj / 'assets' / 'speaker.json'; S = R(f) if f.exists() else {}
    if S.get('ranges'):   # الفريمات من القص القديم: لو قعدت يطلع بلحظة غلط
        T = R(was / 'timeline.json')['scenes'] if (was / 'timeline.json').exists() else []
        print('⚠️ لحظة المتحدث داخل الموشن انشالت لأنها على القص القديم، لازم تعيدها بـ speaker بوقتها اليديد: ' + ' · '.join(next((s['id'] + ' ' for s in T if s['start'] <= (r['a'] + r['b']) / 2 < s['end']), '') + f'(كانت {r["a"]:.1f}–{r["b"]:.1f}ث)' for r in S['ranges']))
        f.write_text(json.dumps({'fps': 30, 'n': 1, 'ranges': [], 'faces': {}}))


def again(proj, span=None):
    """سمعة ثانية بموديل أكبر (إذا محفوظ على الجهاز) عشان الكلمات المشكوك فيها. ما يغير heard.json ولا التوقيت: للمقارنة بس.
    span = 'من-إلى' بثواني المقطع: يسمع هالجزء بروحه (جملة وحدة بروحها تنسمع أوضح من وسط المقطع)."""
    import whisper, subprocess, tempfile
    proj = Path(proj); wav = proj / 'clip.wav'; cache = Path.home() / '.cache' / 'whisper'; t0 = 0.0
    big = next((m for m in ('large-v3', 'large-v2', 'large') if (cache / f'{m}.pt').exists()), None)
    old = json.loads((proj / 'heard.json').read_text()) if (proj / 'heard.json').exists() else []
    if span:
        try: t0, t1 = (float(v) for v in span.split('-'))
        except Exception: sys.exit('المدى ينكتب من-إلى بالثواني، مثل 24-28')
        cut = Path(tempfile.mkdtemp()) / 'part.wav'
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-ss', str(max(0, t0 - .3)), '-to', str(t1 + .3), '-i', str(wav), str(cut)], check=True)
        wav = cut; old = [w for w in old if t0 - .3 <= w['s'] <= t1 + .3]; t0 = max(0, t0 - .3)
    elif not big: return print('ما فيه موديل أكبر محفوظ على الجهاز (large). جرب تسمع الجملة بروحها: mm.py relisten <المشروع> من-إلى. وإذا للحين مو واضحة لا تنكتب على الشاشة، واسأل المستخدم عنها.')
    big = big or 'medium'
    r = whisper.load_model(big).transcribe(str(wav), language='ar', fp16=False, condition_on_previous_text=False)
    print(f'── السمعة الأولى (medium) ──\n' + ' '.join(w['w'] for w in old)); print(f'── السمعة الثانية ({big}' + (' · الجزء بروحه' if span else '') + ') ──')
    for sg in r['segments']: print(f'[{sg["start"] + t0:6.2f} – {sg["end"] + t0:6.2f}] {sg["text"].strip()}')
    print('قارن السمعتين: الكلمة اللي تتفق عليها الثنتين مضمونة. المختلفة: خذ اللي يمشي مع معنى الجملة وصححها بـscript.json (الإملاء بس، نفس عدد الكلمات)، وإذا للحين مو متأكد لا تكتبها على الشاشة وقول للمستخدم.')


def voice(proj, extra):
    proj = Path(proj); hj = proj / 'heard.json'
    if not hj.exists(): sys.exit('شغّل أول: listen.py hear <proj>')
    heard = json.loads(hj.read_text())
    sys.path.insert(0, str(MOTION)); os.chdir(MOTION)
    import voice as V
    V.whisper_words = lambda *a, **k: [dict(h) for h in heard]
    sys.argv = ['voice.py', str(proj), '--own', str(proj / 'clip.wav'), '--whisper-model', 'medium'] + (extra or ['--keep-silence', '--keep-retakes'])
    import builtins, re as _re
    def _p(*x, **k):   # «⚠ حد … (-58 dB)»: أوطى من -45 سكوت، فما له داعي ينطبع ويلخبط
        m = _re.search(r'⚠ حد .*\((-?\d+) dB\)', ' '.join(str(v) for v in x))
        if m and int(m.group(1)) < -45: return
        if x and isinstance(x[0], str) and 'حدود داخل كلام' in x[0]: x = (_re.sub(r' · حدود داخل كلام: \d+', '', x[0]),) + x[1:]   # العدد يحسب حتى اللي أخفيناه، فيلخبط
        builtins.print(*x, **k)
        if m: builtins.print('     ↳ إذا الكلام متواصل وما في سكتة قريبة تنقل لها الحد، كمل: الصوت ياخذ المقطع الأصلي مثل ما هو، فما ينسمع قص.')
    V.print = _p
    V.main()
    # فحص: كلمات السكربت أوقاتها من السمع فعلاً (مو موزعة بالتساوي)
    W = json.loads((proj / 'vo' / 'words.json').read_text()); hs = sorted(h['s'] for h in heard); off = 0; tot = 0
    ts = [(L.get('orig_start', 0) or 0) + w['s'] for L in W['lines'] for w in L['words']]
    # voice.py يشيل السكوت من أول المقطع، فكل الأوقات تنزاح بنفس الرقم: نقيس بعد ما نشيل الإزاحة الثابتة
    from collections import Counter
    sh = Counter(round((h - t) * 20) / 20 for t in ts for h in hs if abs(h - t) < 1.5).most_common(1)
    sh = sh[0][0] if sh else 0
    exact = [h - t for t in ts for h in hs if abs(h - t - sh) < 0.06]; sh = sorted(exact)[len(exact) // 2] if exact else sh
    ws = [w.get('w') or w.get('word') or w.get('text') or '?' for L in W['lines'] for w in L['words']]; bad = []
    for t, w in zip(ts, ws):
        tot += 1
        if min(abs(t + sh - h) for h in hs) > 0.12: off += 1; bad.append(f'{w} ({t:.1f}ث)')
    print('── الكلمات بأرقامها (الرقم قبل الكلمة ينحط بـctx.wordTime(\'lN\', رقم)، والثانية بعدها وقتها بالفيلم حق preview وspeaker) ──')
    for L in W['lines']: print(f'{L.get("id", "?")}: ' + ' · '.join(f'{i}:{w.get("w") or w.get("word") or w.get("text") or "?"} {(L.get("orig_start", 0) or 0) + w["s"]:.1f}ث' for i, w in enumerate(L['words'])))
    print(f'فحص التوقيت: {tot - off} من {tot} كلمة على وقتها المسموع' + (' · مو على وقتها: ' + '، '.join(bad[:6]) if bad else '') + ('' if off <= tot * 0.25 else '  ⚠️ وايد كلمات مو على وقتها — راجع نص script.json مع heard.json'))


if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) >= 2 and a[0] == 'hear': hear(a[1])
    elif len(a) >= 3 and a[0] == 'recut': recut(a[1], a[2])
    elif len(a) >= 2 and a[0] == 'voice': voice(a[1], a[2:])
    elif len(a) >= 2 and a[0] == 'again': again(a[1], a[2] if len(a) > 2 else None)
    else: sys.exit(__doc__)
