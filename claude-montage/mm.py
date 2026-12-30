#!/usr/bin/env python3
"""موشن مقتطفات — المشغّل (مالنا). الموشن كله من محرك ماجد (majed/)، وهذا بس يربط الخطوات ويحط قاعدة كل أسلوب.

  python3 mm.py start  <proj> [clip.mp4]          صفحة المقطع (يختار الأسلوب ويحط الفيديو ويشيل الكلام اللي ما يبيه) — شغّله بالخلفية
  python3 mm.py start  <proj> --pick 0-16,21-62   المستخدم قال «اختر لي أفضل جزء»: يقص الكلمات اللي اخترتها (أرقامها بـtranscript.txt) ويرجع له «راجع القص»
  python3 mm.py studio <proj>                     صفحة الاختيار (اللون والعنوان والخط… و«أنشئ الفيديو») — شغّله بالخلفية
  python3 mm.py studio <proj> --go                ضغط «أنشئ الفيديو» ووقف شي وصلّحته: يكمل الفيديو بنفس صفحته بدون ضغطة ثانية (ومعاه --text-ok إذا شفت ملاحظات الكلام وكلها مقصودة)
  python3 mm.py new   <proj> <clip.mp4> --shape cards|screen|phone   مشروع يديد: فريمات المقطع + السمع (وِسبر) + قاعدة الأسلوب
  python3 mm.py relisten <proj> [من-إلى]          سمعة ثانية بموديل أكبر للكلمات المشكوك فيها (للمقارنة بس)
  python3 mm.py voice <proj>                      بعد ما تكتب script.json: توقيت الكلمات (ماجد) + التايم لاين + ربط الفيلم بالمقطع
  python3 mm.py look  <proj>                      ينقل look.json (لون، خط…) لـproject.json مال ماجد
  python3 mm.py face  <proj> 0.50 0.35 0.22       مكان الوجه بالإيد (برا الماك، أو إذا طلع غلط)
  python3 mm.py speaker <proj> 15.4-18.3 | off    لحظة المتحدث (2–3 ث) — ممنوعة بأسلوب التليفون
  python3 mm.py moves <proj> --family F --cues a,b,c   لوحة الحركات من بنك ماجد (للوكيل بس، ما تنعرض للمستخدم)
  python3 mm.py preview <proj> 1 5 12 …           لقطات فحص من الفيلم (--safe)
  python3 mm.py film  <proj>                      يفحص الكلام، ويرسم الفيلم كامل + صوته (ماجد)
  python3 mm.py shot  <proj> 3 17 30              لقطات من الشكل النهائي
  python3 mm.py video <proj>                      الفيديو النهائي داخل شكل الأسلوب
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent; OURS = HERE / 'ours'; VAE = HERE / 'majed' / 'video-ad-editor'; MOTION = VAE / 'motion'
sys.path.insert(0, str(OURS)); import device
LOCKED = ['explainer', 'archive', 'swiss', 'terminal', 'riso', 'newsprint', 'blueprint', 'vhs', 'brutal']   # ستايلات ماجد اللي تقفل اللون: ما تنختار لأن المستخدم مختار لونه
AREA = {'cards': 'الفريم كله 1080×1920 (ينعرض داخل كرت «بعد»)', 'screen': 'الفريم كله 1080×1920 (ينعرض داخل الشاشة، والكاميرا تدش عليه)', 'phone': 'فوق التليفون بس: x 0–1080 · y 0–1110 (ctx.win)، والخلفية هي الغرفة نفسها (لا تعبي خلفية ولا أرضية بعرض الفريم)، والمهم فوق y = 930 لأن تحته يذوب بالغرفة'}
# خطوط بصفحة الاختيار مو موجودة عند ماجد: نحط ملفها بالمشروع ونسجلها بـextraFonts (باب محركه الجاهز)، وإلا يطلع الكلام بخط الجهاز
FACES = {'Alexandria': ('Alexandria.ttf', '100 900'), 'Changa': ('Changa.ttf', '200 800'), 'El Messiri': ('ElMessiri.ttf', '400 700'), 'Reem Kufi': ('ReemKufi.ttf', '400 700'), 'Marhey': ('Marhey.ttf', '300 700')}
HOW = {'cards': 'مستطيل: فريم المتحدث كامل 2–3 ث بجملة مهمة', 'screen': 'كرت: المتحدث بكرت كبير أبيض وأسود تحت 2–3 ث بجملة مهمة', 'phone': 'ما يطلع بالموشن أبد (هو داخل التليفون طول الوقت)'}


def env():
    e = dict(os.environ)
    for c in [VAE / 'node_modules', Path.home() / '.video-ad-editor' / 'node' / 'node_modules']:
        if (c / 'puppeteer-core').exists(): e['NODE_PATH'] = str(c) + (os.pathsep + e['NODE_PATH'] if e.get('NODE_PATH') else ''); break
    else: sys.exit('❌ puppeteer-core مو موجود. الجهاز مو مجهز. شغّل: bash ours/setup.sh  (الخطوة 0 بـSKILL.md)')
    hang = str(OURS / 'nohang.js').replace('\\', '\\\\')
    if hang not in e.get('NODE_OPTIONS', ''): e['NODE_OPTIONS'] = (e.get('NODE_OPTIONS', '') + f' --require "{hang}"').strip()   # كروم تسكر ومحدّثه ماسك الأنبوب: الرسم ما يعلق
    return e


def run(cmd, cwd=None, check=True):
    r = subprocess.run([sys.executable if c == 'python3' else str(c) for c in cmd], cwd=cwd, env=env())   # نفس البايثون اللي فيه المكتبات
    if check and r.returncode: sys.exit(r.returncode)


def J(p): return json.loads(Path(p).read_text())
def W(p, o): Path(p).write_text(json.dumps(o, ensure_ascii=False, indent=1))


def new(a):
    if len(a) < 2: sys.exit(__doc__)
    proj, clip = Path(a[0]).resolve(), Path(a[1]).resolve(); shape = a[a.index('--shape') + 1] if '--shape' in a else None
    if shape not in AREA: sys.exit('اختار الأسلوب: --shape cards (قبل وبعد) | screen (داخل الشاشة) | phone (التليفون)')
    if not clip.exists(): sys.exit(f'ما لقيت المقطع: {clip}')
    if (proj / '.work' / 'listened.json').exists() and not (proj / '.work' / 'used.json').exists() and not os.environ.get('MONTAGE_APPROVED'):
        sys.exit(f'⛔ المستخدم بدا بالصفحة على هالمشروع وما ضغط «اعتمد القص» للحين. لا تقص ولا تبني بنفسك.\nطلب منك تختار الجزء؟ python3 mm.py start "{proj}" --pick <أرقام الكلمات من transcript.txt>\nالصفحة تسكرت؟ python3 mm.py start "{proj}"\nقال هو إنه ما يبي الصفحة؟ سوّ المشروع بمجلد يديد.')
    for d in ['scenes', 'assets', 'vo']: (proj / d).mkdir(parents=True, exist_ok=True)
    shutil.copy(OURS / 'rules' / 'stage.js', proj / 'scenes' / 'stage.js'); W(proj / 'assets' / 'rule.json', {'shape': shape})
    if not (proj / 'assets' / 'speaker.json').exists(): W(proj / 'assets' / 'speaker.json', {'fps': 30, 'n': 1, 'ranges': [], 'faces': {}})   # فاضي لين ينشغل speaker، عشان المعاينة ما تطبع خطأ 404
    lk = proj / 'look.json'; look = J(lk) if lk.exists() else {}; look['shape'] = shape; W(lk, look)
    if not (proj / 'project.json').exists():
        W(proj / 'project.json', {'name': proj.name, 'fps': 60, 'width': 1080, 'height': 1920, 'palette': {'bg': '#0B1016', 'ink': '#F3F1EB', 'acc': '#D97757', 'mut': '#8794A0'}, 'fonts': {}, 'timing': {'keepOriginal': True, 'snap': 'none', 'leadIn': 0, 'gap': 0, 'startPad': 0, 'tail': 0.6}, 'stage': 'scenes/stage.js', 'scenes': []})
    run(['python3', OURS / 'clip.py', 'prep', proj, clip]); run(['python3', OURS / 'listen.py', 'hear', proj]); look_(proj)
    print(f'\n✅ المشروع جاهز: {proj}\n   الأسلوب: {shape}\n   مساحة الموشن: {AREA[shape]}\n   المتحدث: {HOW[shape]}\n   الخطوة الياية: اكتب script.json (الجمل من الكلام اللي فوق حرفياً) ثم: python3 mm.py voice "{proj}"')


def look_(proj):
    """اختيارات المستخدم ← مشروع ماجد: اللون = لون الهوية عند ماجد (acc)، والخط = خط الكلام عنده. والباقي (عنوان، حساب، أبيض وأسود، شريط التقدم، الغرفة) لطبقة الشكل بس."""
    proj = Path(proj); lk = proj / 'look.json'
    if not lk.exists(): return
    L, P = J(lk), J(proj / 'project.json')
    if L.get('color'): P.setdefault('palette', {})['acc'] = L['color']
    if L.get('font'):
        f = L['font']; P['fonts'] = dict(P.get('fonts') or {}, display=f, body=f); P['fonts']['IBM Plex Sans Arabic'] = f   # بعض حركات ماجد تقيس باسم خطه الثابت، فنربطه بخط المستخدم
        if f in FACES:
            (proj / 'assets').mkdir(exist_ok=True); n, w = FACES[f]; shutil.copy(OURS / 'shapes' / 'fonts' / n, proj / 'assets' / n)
            P['extraFonts'] = [x for x in P.get('extraFonts') or [] if x.get('family') != f] + [{'family': f, 'file': 'assets/' + n, 'weight': w}]
    elif 'font' in L:   # رجع للخط الأصلي من الصفحة
        P['fonts'] = {k: v for k, v in (P.get('fonts') or {}).items() if k not in ('display', 'body', 'IBM Plex Sans Arabic')}
    if P.get('style') in LOCKED: print(f'⚠️ الستايل {P["style"]} يقفل اللون والمستخدم مختار لونه — اختار ستايل ثاني أو بدون (35_moves.py plan --style none)')
    (proj / 'scenes').mkdir(exist_ok=True); shutil.copy(OURS / 'rules' / 'stage.js', proj / 'scenes' / 'stage.js')   # قواعد الأساليب دايماً آخر نسخة
    if L.get('shape') == 'phone': (proj / 'assets').mkdir(exist_ok=True); shutil.copy(OURS / 'shapes' / 'room' / 'far.png', proj / 'assets' / 'room.png')   # الغرفة اللي ينرسم فوقها الموشن
    P['stage'] = 'scenes/stage.js'; W(proj / 'project.json', P)
    print(f'✓ look.json ← project.json  (اللون {P.get("palette", {}).get("acc")} · الخط {P.get("fonts", {}).get("body", "خط ماجد")})')
    if L.get('plain'): print('👤 المستخدم اختار «بدون ملامح وجه بالموشن»: أي إنسان أو حيوان مرسوم راسه سادة، بدون عيون ولا حواجب ولا خشم ولا فم (SKILL.md، القاعدة 12). شوفها بعينك باللقطات.')


def drawn(proj):
    """قاعدة 10: المشاهد لازم فيها رسم وحركة، مو كلام بس."""
    import re
    pj = Path(proj) / 'project.json'
    if not pj.exists(): return
    src = ''.join(f.read_text() for f in sorted((Path(proj) / 'scenes').glob('*.js')) if f.name != 'stage.js') if (Path(proj) / 'scenes').exists() else ''
    if not src: return
    fx = len(re.findall(r'FX\.\w+\(', src)); dr = len(re.findall(r'drawPath\(|\.arc\(|\.lineTo\(|bezierCurveTo\(|drawImage\(|\.ellipse\(', src))
    sp = Path(proj) / 'script.json'
    if sp.exists():
        said = sum(len(l.get('text', '').split()) for l in J(sp))
        shown = sum(len(m.split()) for m in set(re.findall(r"text:\s*['\"`]([^'\"`]*[\u0600-\u06FF][^'\"`]*)['\"`]", src)))
        if said and shown > max(4, said * .45):
            sys.exit(f'⛔ الكلام على الشاشة {shown} كلمة من {said} منطوقة: هذا كابشن، مو كلمات مهمة (القاعدة 9، والحد 45%). خل كلمة أو كلمتين لكل جملة، والباقي يشرحه الرسم.')
    if fx == 0 or dr < 3:
        sys.exit(f'⛔ المشاهد كلام بس (حركات ماجد: {fx} · رسم: {dr}). القاعدة 10 بـSKILL.md: كل جملة لها رسم يشرحها، والكلمة المهمة فوقه بحركة من اللوحة. شوف مثال المشهد بالخطوة 4 وعدّل، وبعدها أعد الأمر.')

def sfx_ok(proj):
    """أسماء الأصوات (وأصوات البنك بعد) والنقلات تنفحص قبل الرسم، مو بعده."""
    import re
    proj = Path(proj); f = proj / 'sfx.json'
    if f.exists():
        au = (MOTION / 'audio.py').read_text(); known = set(re.findall(r'\n    def (\w+)\(self', au))
        bank = set()
        if not bank:
            try:
                import numpy as np; bank = set(json.loads(bytes(np.load(VAE / 'sfx' / 'bank.npz')['_index']).decode('utf-8')))
            except Exception: bank = set()
        d = J(f); items = d if isinstance(d, list) else d.get('sfx', d.get('events', []))
        ks = {str(e.get('type', e.get('kind', ''))) for e in items if isinstance(e, dict)} - {''}
        bad = sorted(k for k in ks if not k.startswith(('bank:', 'lib:')) and k.replace('-', '_') not in known)
        if bad: sys.exit('⛔ sfx.json فيه نوع صوت مو معروف: ' + ' '.join(bad) + ' · أصوات البنك تنكتب "bank:<الاسم>" (مثل bank:air)، و gain رقم ضرب (1 = مثل ما هو، 0.5 = نص) مو ديسيبل.')
        badb = sorted(k for k in ks if k.startswith('bank:') and bank and k[5:] not in bank)
        if badb: sys.exit('⛔ sfx.json فيه صوت مو موجود بالبنك: ' + ' '.join(badb) + ' · الموجود: ' + ' '.join('bank:' + k for k in sorted(bank)))
        W_ = said_words(proj); lost = []
        for e in items:
            m = re.match(r'(word|line|line-end):([^:+\s]+?)(?::(-?\d+))?(?:[+-][\d.]+)?$', str(e.get('at', ''))) if isinstance(e, dict) else None
            if m and W_ and (m[2] not in W_ or m[1] == 'word' and not -len(W_[m[2]]) <= int(m[3] or 0) < len(W_[m[2]])): lost.append(str(e['at']))
        if lost: sys.exit('⛔ sfx.json فيه صوت على كلمة أو جملة مو موجودة: ' + ' · '.join(lost) + '. الأغلب القص تعدّل وأرقام الكلمات زحفت: شوف الأرقام اليديدة بـ voice وعدّلها.')
    # بالتليفون مساحة الموشن فوق بس (y 0–1110): النقلة اللي تتحرك بالطول أو تدور حول نص الفريم تطلع المساحة فاضية بنصها
    if J(proj / 'look.json').get('shape') == 'phone' if (proj / 'look.json').exists() else False:
        for sc in J(proj / 'project.json').get('scenes', []):
            t = sc.get('transition') or {}; ty = t.get('type', ''); 
            if (ty in ('push', 'wipe') and t.get('dir') in ('up', 'down')) or ty == 'zoom' or (ty == 'iris' and not t.get('at')):
                sys.exit(f'⛔ المشهد {sc.get("id")}: نقلة {ty}' + (f' ({t.get("dir")})' if t.get('dir') else '') + ' ما تمشي بأسلوب التليفون (المساحة فوق بس). استخدم crossfade أو cut أو dip أو push/wipe بالعرض (rtl/ltr)، و iris لازم معاها at داخل المساحة.')

def room(proj, cmd):
    """مساحة الجهاز تكفي؟ نقوله قبل الرسم، مو بنصه. (الفريمات المؤقتة: 8 ميقا لكل ثانية بالفيلم و22 بالشكل، مقيوسة)"""
    try: s = J(proj / 'timeline.json').get('duration') or 30
    except Exception: s = 30
    need = int(s * (30 if cmd == 'film' else 22)) + 500; free = shutil.disk_usage(proj).free >> 20
    if free < need: sys.exit(f'⛔ مساحة الجهاز ما تكفي: الرسم يحتاج {need} ميقا فاضية، والموجود {free}. هذي ما تنصلح منك: قول للمستخدم يفضي مساحة (يفرّغ الزبالة أسرع شي)، وبعدها عيد نفس الأمر.')


def black_ok(proj, f, what):
    """المتصفح إذا ما لحق على مشهد ثقيل يطلّع لقطات سودة ويكمل عادي. نمسكها هني قبل ما نقول «تم»."""
    import re
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(f), '-an', '-vf', 'scale=270:-2,blackdetect=d=0.001:pix_th=0.03:pic_th=0.999', '-f', 'null', '-'], capture_output=True, text=True)
    if r.returncode: sys.exit(f'⛔ ما قدرت أفتح {what} وأفحصه: {f}\n{r.stderr[-600:]}')
    got = []
    for a, b in re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', r.stderr):
        a, b = float(a), float(b)
        if got and a - got[-1][1] < .5: got[-1][1] = b; got[-1][2] += b - a
        else: got.append([a, b, b - a])
    if not got: print(f'✓ فحص السواد: {what} سليم'); return
    at = ' · '.join(f'{a:.2f}–{b:.2f}' for a, b, _ in got[:8]) + (f' · و{len(got) - 8} غيرهم' if len(got) > 8 else ''); secs = sum(g[2] for g in got)
    bg = str((J(proj / 'project.json').get('palette') or {}).get('bg', '')).lstrip('#')
    if len(bg) == 6 and max(int(bg[i:i + 2], 16) for i in (0, 2, 4)) <= 10:   # خلفية المستخدم سودة أصلاً: ممكن تكون لحظة فاضية عادية
        print(f'⚠️ {what} فيه {secs:.2f} ث سودة بالكامل عند: {at}. الخلفية نفسها سودة، فشوف هالأوقات بعينك: لحظة فاضية عادية ولا مشهد ما انرسم؟'); return
    if what != 'الفيلم': sys.exit(f'⛔ {what} فيه لقطات سودة ({secs:.2f} ث) عند: {at}\nلا تسلّمه. الفيلم نفسه انفحص قبل، فالأغلب التركيب ما لحق: عيد python3 mm.py video "{proj}". وإذا طلع مرة ثانية بنفس الوقت، شوف الفيلم هناك (mm.py shot).')
    (proj / 'renders' / 'final-nobed.mp4').unlink(missing_ok=True)   # حق رسمة قبل: ما نخلي صفحة الاختيار تاخذ فيلم قديم
    sys.exit(f'⛔ {what} فيه لقطات سودة ({secs:.2f} ث) عند: {at}\nالأغلب مشهد أو نقلة ثقيلة بهالوقت. لا تسلّمه ولا تفتح صفحة الاختيار: شوف شنو يشتغل هناك وخففه (غباش الحركة `motionBlur.ranges` بـproject.json، أو نقلة فيها غباش كبير، أو عناصر وايد مع بعض)، وبعدها عيد: python3 mm.py film "{proj}"')


def look_was(proj, save=False):
    """اللون والخط اللي انرسم فيهم آخر فيلم."""
    f, lk = proj / 'renders' / 'film-look.json', proj / 'look.json'; L = J(lk) if lk.exists() else {}
    if save:   # ما كتب اللون أو الخط بـlook.json؟ نكتب اللي انرسم فيه الفيلم، عشان الصفحة تعرفه وما تعيد الرسم على الفاضي
        P = J(proj / 'project.json'); had = dict(L); acc, body = (P.get('palette') or {}).get('acc'), (P.get('fonts') or {}).get('body')
        if acc and not L.get('color'): L['color'] = acc
        if body and 'font' not in L: L['font'] = body
        if L != had: W(lk, L)
        W(f, {k: L.get(k) for k in ('color', 'font')}); return
    return J(f) if f.exists() else None


def text_ok(proj, seen):
    """قبل رسم الفيلم بثواني: الكلام نزل سطر؟ راكب على كلام أو رسم؟ لونه ما ينقرا؟ (ours/textcheck.js). يطلع بكود 3."""
    was, L = look_was(proj), J(proj / 'look.json') if (proj / 'look.json').exists() else {}
    cmd = ['node', OURS / 'textcheck.js', proj] + (['--was', was.get('font') or ''] if was and (was.get('font') or '') != (L.get('font') or '') else []) + (['--ok'] if seen else [])
    r = subprocess.run([str(c) for c in cmd], env=env())
    if r.returncode == 3 and not seen:
        print(f'⛔ ما رسمت الفيلم. افتح اللقطات وشوفها بعينك، وعدّل الكلام بهالمشاهد (كبره، مكانه، لونه)، وعيد نفس الأمر.\nوإذا شفتها وكلها مقصودة ومقروءة: python3 mm.py film "{proj}" --text-ok'); sys.exit(3)
    if r.returncode not in (0, 3): print('⚠️ فحص الكلام ما اشتغل، فكملت بدونه. شوف الكلام بعينك بـpreview.')


def said_words(proj):
    """كلمات كل جملة مثل ما هي بالتايم لاين (نفس أرقام wordTime و word:l2:3)."""
    f = Path(proj) / 'timeline.json'
    return {l['id']: [w.get('w', '') for w in l.get('words', [])] for l in J(f).get('vo', [])} if f.exists() else {}


def moved(proj, old):
    """جملة تغيرت كلماتها بعد ما انبنت المشاهد؟ أرقام الكلمات اللي وراها تزحف، فنقول وين تنستخدم وشنو الرقم اليديد."""
    import difflib, re
    proj = Path(proj); new = said_words(proj); sx = (proj / 'sfx.json').read_text() if (proj / 'sfx.json').exists() else ''
    files = [f for f in sorted((proj / 'scenes').glob('*.js')) if f.name != 'stage.js']; first = True
    for k, a in old.items():
        b = new.get(k)
        if a == b: continue
        use = [f'scenes/{f.name}' for f in files if re.search(rf'[\'"`]{re.escape(k)}[\'"`]', f.read_text())]; snd = sorted({int(n) for n in re.findall(rf'word:{re.escape(k)}:(-?\d+)', sx)}); at = {}
        if not use and not snd and not re.search(rf'line(-end)?:{re.escape(k)}\b', sx): continue
        if first: print('⚠️ كلمات تغيرت أرقامها، والمشاهد والأصوات للحين على الأرقام القديمة. عدّلها قبل film:'); first = False
        if b is None: print(f'  {k}: انشالت. تستخدمها: ' + '، '.join(use + (['sfx.json'] if sx and k in sx else []))); continue
        for t, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
            for i in range(i1, i2): at[i] = j1 + i - i1 if t == 'equal' or t == 'replace' and i2 - i1 == j2 - j1 else None
        say = lambda i: f'{i}«{a[i]}» ← ' + ('انشالت' if at[i] is None else str(at[i])); ch = [say(i) for i in range(len(a)) if at[i] != i]
        print(f'  {k}: ' + ('، '.join(ch) or 'زاد كلام بآخرها') + (' · المشاهد: ' + '، '.join(use) if use else '') + (' · sfx.json: ' + '، '.join(f'word:{k}:{n}' for n in snd) if snd else ''))


def tl(proj):
    """التايم لاين (ماجد) + ربط وقت الفيلم بوقت المقطع (منا)."""
    run(['python3', MOTION / 'timeline.py', proj], cwd=MOTION); run(['python3', OURS / 'clip.py', 'sync', proj])


def heavy():
    """أمر ثقيل واحد بالمرة على الجهاز (وسبر أو رندر)، حتى لو أكثر من محادثة شغالة."""
    f = open(Path.home() / '.claude-montage.lock', 'w')
    try: device.grab(f, False)
    except OSError:
        print('⏳ فيه أمر ثقيل ثاني شغال على الجهاز (رندر أو سمع من محادثة ثانية). أنطره يخلص وأبدي بروحي…', flush=True); device.grab(f, True)
    return f

def main():
    device.ready(); a = sys.argv[1:]
    if not a or a[0] in ('-h', '--help'): sys.exit(__doc__)
    c, r = a[0], a[1:]
    if c in ('new', 'film', 'video', 'relisten'): _lk = heavy()
    if c == 'new': return new(r)
    if c in ('start', 'studio'):
        if not r: sys.exit(__doc__)
        return run(['python3', '-u', OURS / 'pages' / 'server.py', c] + r)
    if not r or r[0] in ('-h', '--help'): sys.exit(__doc__)
    proj = Path(r[0]).resolve(); x = r[1:]
    if not (proj / 'project.json').exists(): sys.exit(f'مو مشروع: {proj} (ابدأ بـ mm.py new)')
    if c in ('film', 'video'): room(proj, c)
    if c == 'relisten':
        if not r: sys.exit('python3 mm.py relisten <المشروع> [من-إلى بثواني المقطع، مثل 24-28]')
        return run(['python3', OURS / 'listen.py', 'again', Path(r[0]).resolve()] + r[1:2])
    if c == 'voice':
        if not (proj / 'script.json').exists(): sys.exit('اكتب script.json أول (شوف majed/video-ad-editor/motion/README.md)')
        old = said_words(proj); run(['python3', OURS / 'listen.py', 'voice', proj])
        if J(proj / 'project.json').get('scenes'): tl(proj); moved(proj, old)
        else: print('✓ التوقيت جاهز. الخطوة الياية: اكتب المشاهد وسجّلها بـproject.json (scenes)، وبعدها: mm.py preview')
    elif c == 'look': look_(proj)
    elif c == 'face': run(['python3', OURS / 'clip.py', 'face', proj] + x)
    elif c == 'speaker': run(['python3', OURS / 'clip.py', 'speaker', proj] + x)
    elif c == 'moves':
        if '--style' not in x: x += ['--style', 'none']
        FAM = ['calm', 'punch', 'onetake', 'editorial', 'auto']; CUE = ['number', 'list', 'price', 'cta', 'contrast', 'emphasis', 'reveal', 'tech', 'hit']
        if '--family' in x and x[x.index('--family') + 1] not in FAM: sys.exit('⛔ العائلة تكون وحدة من: ' + ' '.join(FAM))
        if '--cues' in x:
            bad = [c for c in x[x.index('--cues') + 1].split(',') if c.strip() not in CUE]
            if bad: sys.exit('⛔ إشارة مو معروفة: ' + ' '.join(bad) + ' · المسموح: ' + ' '.join(CUE))
        else: sys.exit('⛔ حط --cues (وحدة أو أكثر حسب كلام المقطع): ' + ' '.join(CUE))
        mh = Path.home() / '.claude-montage'; mh.mkdir(exist_ok=True); e2 = dict(env(), VAE_HOME=str(mh))   # سجل حركات الأداة بروحه، ما يدش سجل بلقن ماجد
        import re
        src0 = (MOTION / 'moves.js').read_text() if (MOTION / 'moves.js').exists() else ''; off = {'postCard'}
        for mm_ in re.finditer(r'\n  FX\.(\w+) = \(([^)]*)\) => \{(.*?)(?=\n  FX\.\w+ = |\Z)', src0, re.S):
            if re.search(r'\bo\.(video|person|face|faceAt)\b', re.sub(r'//[^\n]*', '', re.split(r'\n  \};', mm_.group(3))[0])): off.add(mm_.group(1))
        cat0 = json.loads((MOTION / 'moves' / 'catalog.json').read_text()); off |= {m['id'] for m in (cat0 if isinstance(cat0, list) else cat0.get('moves', [])) if m.get('mask') or m.get('face') == 'required'}   # ماجد نفسه معلّمها: تبي قص المتحدث أو وجهه
        pf = mh / 'profile.json'; pr = J(pf) if pf.exists() else {}; mv = pr.setdefault('moves', {}); mv['off'] = sorted(set(mv.get('off', [])) | off); W(pf, pr)   # حركات المتحدث والبوست ما تنختار أبد: المتحدث عندنا له قاعدته
        out = subprocess.run([sys.executable, VAE / 'scripts' / '35_moves.py', 'plan', '--title', J(proj / 'project.json').get('name', proj.name)] + x, cwd=VAE, env=e2, capture_output=True, text=True).stdout
        print(out)
        try: P = json.loads(out[out.index('{'):out.rindex('}') + 1])
        except Exception: P = {}
        ids = [i for i in P.get('core', []) + P.get('accents', []) + P.get('moments', []) if isinstance(i, str)]
        ref = (VAE / 'references' / 'moves.md').read_text().split('\n'); src = (MOTION / 'moves.js').read_text() if (MOTION / 'moves.js').exists() else ''
        import re
        print('── شلون تنادي كل حركة باللوحة (انسخ وعدّل القيم؛ بمشاهدنا الأول ctx بدل MV، و ctx.wordTime / ctx.lineSpan للتوقيت) ──')
        cat = json.loads((MOTION / 'moves' / 'catalog.json').read_text()); cat = {m['id']: m for m in (cat if isinstance(cat, list) else cat.get('moves', []))}
        for i in ids:
            m = re.search(r'\n  FX\.' + re.escape(i) + r' = \(([^)]*)\) => \{(.*?)(?=\n  FX\.\w+ = |\Z)', src, re.S)
            keys = []; body = re.sub(r'//[^\n]*', '', re.split(r'\n  \};', m.group(2))[0]) if m else ''   # جسم الحركة نفسها بس، بدون التعليقات والدوال اللي بعدها
            if m:
                for k in re.findall(r'\bo\.(\w+)', body):
                    if k not in keys: keys.append(k)
            d = cat.get(i, {})
            if i in ('postCard',) or (m and re.search(r'\bo\.(video|person|face|faceAt)\b', body)):
                print(f'⛔ {i} — لا تستخدمها هني (حركة متحدث أو بوست: المتحدث عندنا له قاعدته SPK.show). تجاهلها.'); continue
            print(f'• {i} — {d.get("name", "")}: {d.get("desc", "")[:110]}')
            print(f'   ctx.FX.{i}(ctx, t, {{ ' + ', '.join(keys[:14]) + ' })' if m else '   (افتح references/moves.md ودوّر على اسمها)')
            for h in [l.strip()[:300] for l in ref if re.search(r'FX\.' + re.escape(i) + r'\(', l)][:1]: print('   مثال: ' + h)
        print('اللي يناسب كلام المقطع من فوق ناده فعلاً بمشهد؛ واللي ما يخص الكلام اطلب بداله بإشارة ثانية (--cues) أو خذ غيره من motion/moves/catalog.json. والجملة اللي فيها رقم/سعر/مقارنة/قائمة لها حركة جاهزة: اطلبها بـ--cues بدل ما ترسمها من عندك.')
    elif c == 'preview': drawn(proj); sfx_ok(proj); shutil.rmtree(proj / 'renders' / 'preview', ignore_errors=True); look_(proj); tl(proj); run(['node', MOTION / 'render.js', proj, 'preview'] + (x or ['1']) + ['--safe', '--scale', '0.5'], cwd=MOTION)
    elif c == 'film':
        seen = '--text-ok' in x; x = [i for i in x if i != '--text-ok']
        drawn(proj); sfx_ok(proj); look_(proj); tl(proj); text_ok(proj, seen); run(['node', MOTION / 'render.js', proj, 'all', '--fresh'], cwd=MOTION); black_ok(proj, proj / 'renders' / 'video.mp4', 'الفيلم'); run(['python3', MOTION / 'audio.py', proj] + (x or ['--no-bed']), cwd=MOTION); look_was(proj, save=True)
    elif c == 'shot': run(['node', OURS / 'shapes' / 'compose.js', proj, 'still'] + x)
    elif c == 'video': run(['node', OURS / 'shapes' / 'compose.js', proj, 'all'] + x); L = J(proj / 'look.json'); black_ok(proj, proj / f'{L.get("name") or L.get("shape", "cards")}.mp4', 'الفيديو النهائي')
    else: sys.exit(__doc__)


if __name__ == '__main__': main()
