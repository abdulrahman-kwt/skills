#!/usr/bin/env python3
"""مقطع المتحدث — اللي منا فوق أداة ماجد (الموشن نفسه ما ينلمس):

  python3 clip.py prep    <proj> <clip.mp4>     فريمات المقطع (للكرت الأصلي/التليفون/الشاشة) + الصوت + مكان الوجه
  python3 clip.py sync    <proj>                 بعد voice.py و timeline.py: كل جملة وين مكانها بالمقطع الأصلي (assets/sync.json)
  python3 clip.py speaker <proj> <من>-<إلى> ...  المتحدث يطلع بالموشن بهالثواني (وقت الفيلم) — بأسلوب الشاشة ينقص بقص ماجد (personmask)
  python3 clip.py face    <proj> <x> <y> <طول>   مكان الوجه بالإيد (برا الماك، أو إذا الماك غلط فيه)
  python3 clip.py speaker <proj> off             ما يطلع

القص نفسه = أداة ماجد حرفياً: majed/video-ad-editor/scripts/personmask.swift (Vision بالماك).
"""
import json, os, subprocess, sys, shutil, statistics, wave
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
MAJED = HERE.parent / 'majed' / 'video-ad-editor'
CACHE = Path(os.environ.get('VAE_HOME') or Path.home() / '.video-ad-editor') / 'cache'


def run(cmd, **kw):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.exit('❌ ' + ' '.join(str(c) for c in cmd[:3]) + ' …\n' + (r.stderr or r.stdout)[-600:])
    return r.stdout


def probe(clip):
    j = json.loads(run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                        'stream=width,height,r_frame_rate:stream_side_data=rotation:format=duration', '-of', 'json', clip]))
    s = j['streams'][0]; a, b = s['r_frame_rate'].split('/'); w, h = s['width'], s['height']
    rot = abs(int(float((s.get('side_data_list') or [{}])[0].get('rotation', 0) or 0)))
    if rot in (90, 270): w, h = h, w
    return w, h, float(a) / float(b), float(j['format']['duration'])


def personmask():
    """يبني أداة قص ماجد مرة وحدة (نفس ملفه)."""
    if sys.platform != 'darwin' or not shutil.which('swiftc'): return None
    CACHE.mkdir(parents=True, exist_ok=True); src = MAJED / 'scripts' / 'personmask.swift'; out = CACHE / 'personmask'
    if not out.exists() or out.stat().st_mtime < src.stat().st_mtime:
        run(['swiftc', '-O', src, '-o', out])
    return out


def read_wav(p, sr=8000):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(p), '-ac', '1', '-ar', str(sr), '-f', 's16le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0


def prep(proj, clip):
    proj, clip = Path(proj), Path(clip); A = proj / 'assets'; (A / 'clip').mkdir(parents=True, exist_ok=True)
    w, h, fps, dur = probe(clip); fps = min(fps, 30.0)
    shutil.copy(clip, proj / 'clip.mp4') if clip.resolve() != (proj / 'clip.mp4').resolve() else None
    for f in (A / 'clip').glob('*.jpg'): f.unlink()
    # الفريمات كاملة بعرض 960 (للكرت والتليفون والشاشة) — نفس صيغة ألوان ماجد
    run(['ffmpeg', '-y', '-v', 'error', '-i', clip, '-vf', f'fps={fps},scale=960:-2:flags=lanczos', '-q:v', '4', A / 'clip' / '%04d.jpg'])
    n = len(list((A / 'clip').glob('*.jpg')))
    run(['ffmpeg', '-y', '-v', 'error', '-i', clip, '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', proj / 'clip.wav'])
    # الوجه: عينة كل نص ثانية بقص ماجد السريع → وسط الوجه (عشان القص الطولي يكون عليه)
    face = {'cx': .5, 'cy': .38, 'h': .22}; pm = personmask(); tmp = proj / '.work' / 'face'
    if pm:
        shutil.rmtree(tmp, ignore_errors=True); (tmp / 'in').mkdir(parents=True)
        run(['ffmpeg', '-y', '-v', 'error', '-i', clip, '-vf', 'fps=2,scale=640:-2', '-q:v', '5', tmp / 'in' / '%04d.jpg'])
        run([pm, tmp / 'in', tmp / 'out', 'fast', '0'])
        fs = [r['face'] for r in json.loads((tmp / 'out' / 'meta.json').read_text()) if r.get('face')]
        if fs:
            W = 640.0; H = W * h / w
            face = {'cx': round(statistics.median(f['x'] + f['w'] / 2 for f in fs) / W, 4), 'cy': round(statistics.median(f['y'] + f['h'] / 2 for f in fs) / H, 4),
                    'h': round(statistics.median(f['h'] for f in fs) / H, 4), 'seen': round(len(fs) / max(1, len(list((tmp / 'in').glob('*.jpg')))), 2)}
        shutil.rmtree(tmp, ignore_errors=True)
    else: face['guess'] = True
    (A / 'clip.json').write_text(json.dumps({'frames': n, 'fps': fps, 'w': w, 'h': h, 'dur': round(dur, 3), 'face': face}, ensure_ascii=False))
    print(f'✅ المقطع: {n} فريم · {fps:g} فريم/ث · {w}×{h} · {dur:.2f} ث · الوجه عند {face["cx"]:.2f},{face["cy"]:.2f}')
    if face.get('guess'): print(f'👁 مكان الوجه تخمين (الجهاز مو ماك). افتح {A / "clip" / f"{max(1, n // 3):04d}.jpg"} وشوفها بعينك، واكتب وسط الوجه وطوله بنسب من 0 إلى 1: mm.py face <proj> 0.50 0.35 0.22')


def sync(proj):
    """كل جملة (vo/<id>.wav) نلقى مكانها بصوت المقطع الأصلي، فيطلع المتحدث وحلجه على صوته بالضبط."""
    proj = Path(proj); tl = json.loads((proj / 'timeline.json').read_text()); sr = 8000
    full = read_wav(proj / 'clip.wav', sr); out = []; last = 0.0
    from scipy.signal import fftconvolve
    for L in tl['vo']:
        p = proj / 'vo' / (L['id'] + '.wav')
        if not p.exists(): continue
        x = read_wav(p, sr)
        if len(x) < sr // 4: continue
        c = fftconvolve(full, x[::-1], mode='valid'); k = int(np.argmax(c)); e = float(np.sqrt(np.sum(x * x) * np.sum(full[k:k + len(x)] ** 2)) + 1e-9)
        score = float(c[k]) / e; at = k / sr
        # ملف الجملة ممكن يبدأ قبل أول كلمة: بدايته بالفيلم = start بالتايم لاين
        out.append([round(float(L['start']), 4), round(at, 4), round(len(x) / sr, 3), round(score, 3), L['id']]); last = at
    bad = [o for o in out if o[3] < 0.5]
    (proj / 'assets' / 'sync.json').write_text(json.dumps(out, ensure_ascii=False))
    for o in out: print(f'  {o[4]:>4}: الفيلم {o[0]:6.2f} ← المقطع {o[1]:6.2f}  (فرق {o[1]-o[0]:+.3f}) تطابق {o[3]:.2f}')
    if bad: print('⚠️ جمل تطابقها ضعيف (شيّك عليها بعينك):', ' '.join(o[4] for o in bad))
    else: print('✅ كل الجمل لقينا مكانها بالمقطع')


def clip_t(syncmap, t):
    k = syncmap[0]
    for q in syncmap:
        if t >= q[0] - 1e-6: k = q
    return k[1] + (t - k[0])


def blocked(out, meta, w):
    """في شي قدام المتحدث (مايك، كوب، لابتوب)؟ قص الماك يعرف «إنسان» بس، فأي غرض قدامه يطلع فتحة بنص جسمه.
    المقياس: تحت الوجه، كم بكسل خلفية محصور بين جزئين من الجسم بنفس السطر، نسبة لمساحة الجسم. الوسيط على فريمات اللحظة.
    انقاس على 11 لقطة: اللي قدامها مايك 0.10 وفوق، واللي بدون 0.04 وتحت. الحد 0.06."""
    from PIL import Image
    face = {r['f'][:4]: r.get('face') for r in meta}; ps = sorted(out.glob('*.png')); vals = []
    for p in ps[::max(1, len(ps) // 24)]:
        a = np.asarray(Image.open(p).convert('L')) > 128; h = a.shape[0]; per = int(a.sum())
        if per < a.size * .02: continue
        f = face.get(p.stem); y0 = int(f['y'] + f['h'] * 1.2) if f else h // 3; gap = 0
        for y in range(max(0, y0), h, 2):
            xs = np.flatnonzero(a[y])
            if len(xs) > 1: d = np.diff(xs); gap += int(d[(d > 1) & (d < w * .25)].sum()) * 2
        vals.append(gap / per)
    return round(statistics.median(vals), 3) if vals else 0.0

def speaker(proj, spans):
    proj = Path(proj); A = proj / 'assets'; C = json.loads((A / 'clip.json').read_text()); spk = A / 'spk'
    if spans == ['off']:
        shutil.rmtree(spk, ignore_errors=True); (A / 'speaker.json').unlink(missing_ok=True); print('انشال المتحدث من الموشن.'); return
    rule = json.loads((A / 'rule.json').read_text()) if (A / 'rule.json').exists() else {'shape': 'cards'}
    how = {'cards': 'rect', 'screen': 'card', 'phone': 'none'}[rule['shape']]
    if how == 'none': sys.exit('⛔ بأسلوب التليفون المتحدث يقعد داخل التليفون وما يطلع بالموشن.')
    sm = json.loads((A / 'sync.json').read_text()) if (A / 'sync.json').exists() else [[0, 0, C['dur'], 1, '']]
    fps, n, w, h = C['fps'], C['frames'], C['w'], C['h']; ranges = []
    for s in spans:
        a, b = (float(v) for v in s.split('-')); d = b - a
        if not 1.5 <= d <= 3.6: print(f'⚠️ {s}: المتحدث يطلع 2 إلى 3 ثواني (هذا {d:.1f} ث)')
        f0 = max(1, int(clip_t(sm, a - 0.7) * fps) + 1); f1 = min(n, int(clip_t(sm, b + 0.9) * fps) + 2)   # هامش للدخلة والطلعة
        ranges.append({'a': a, 'b': b, 'f0': f0, 'f1': f1, 'cut': how == 'cut'})
    shutil.rmtree(spk, ignore_errors=True); spk.mkdir(parents=True)
    # قص طولي 9:16 بأعلى دقة من الأصل، والوجه بالنص
    ch = h - h % 2; cw = min(w, int(round(ch * 9 / 16)) // 2 * 2); x0 = int(max(0, min(w - cw, C['face']['cx'] * w - cw / 2)))
    if how in ('cut', 'card'): cw = w - w % 2; x0 = 0      # الكرت (والمقصوص) ياخذ الفريم بعرضه كله، والقاعدة تقصه على الوجه
    sc = max(1080.0 / cw, 1920.0 / ch); ox = 540 - cw * sc / 2; oy = 960 - ch * sc / 2
    faces = {}; pm = personmask()
    for r in ranges:
        tmp = proj / '.work' / 'spk'; shutil.rmtree(tmp, ignore_errors=True); (tmp / 'in').mkdir(parents=True)
        t0 = (r['f0'] - 1) / fps; cnt = r['f1'] - r['f0'] + 1
        run(['ffmpeg', '-y', '-v', 'error', '-i', proj / 'clip.mp4', '-vf', f'fps={fps},trim=start_frame={r["f0"]-1}:end_frame={r["f1"]},setpts=PTS-STARTPTS,crop={cw}:{ch}:{x0}:0', '-q:v', '2', '-start_number', r['f0'], tmp / 'in' / '%04d.jpg'])
        got = sorted((tmp / 'in').glob('*.jpg'))
        if pm:
            run([pm, tmp / 'in', tmp / 'out', 'accurate' if r['cut'] else 'fast', '2.5'])
            meta = json.loads((tmp / 'out' / 'meta.json').read_text())
            if r['cut']:
                force = os.environ.get('MM_SPEAKER', '').lower(); g0 = blocked(tmp / 'out', meta, cw)
                if force != 'cut' and (force == 'rect' or g0 > .06):
                    r['cut'] = False; print(f'ℹ️  في شي قدام المتحدث (مايك أو غرض، المقياس {g0}): القص يخليه فتحة بجسمه، فهاللحظة تطلع مستطيل وكل شي فيها طبيعي.')
                    for g in got: (spk / (g.stem + '.png')).unlink(missing_ok=True)
            for row in meta:
                if row.get('face'):
                    f = row['face']     # لإحداثيات التصميم 1080×1920 (cover)
                    faces[int(row['f'][:4])] = [round((f['x'] + f['w'] / 2) * sc + ox, 1), round((f['y'] + f['h'] / 2) * sc + oy, 1), round(f['w'] * sc, 1), round(f['h'] * sc, 1)]
        if not pm:   # نفس مكان الوجه لكل اللحظة
            q = C['face']; H = q['h'] * h * sc
            for g in got: faces[int(g.stem)] = [round((q['cx'] * w - x0) * sc + ox, 1), round(q['cy'] * h * sc + oy, 1), round(H, 1), round(H, 1)]
        for g in got: shutil.copy(g, spk / g.name)
        if r['cut']:
            if not pm or not (tmp / 'out').exists(): sys.exit('⛔ القص يحتاج ماك (أداة ماجد personmask). بدونه المتحدث يطلع مستطيل.')
            # تنظيف القص = أداة ماجد حرفياً (44_matte.py): يضيّق الحافة بكسل، وسيط زمني من 3 فريمات (يشيل التمويج)، وينظف لون الغرفة من الأطراف.
            # إذا إضافات ماجد منصبة (rembg = بيريف نت، 00_setup.sh --extras) يقص فيها (أنظف، بس ~13 ث للفريم)، وإلا ينظف قص الماك نفسه بثواني.
            bt = tmp / 'bt'; (bt / 'src').mkdir(parents=True); (bt / 'mask').mkdir()
            for g in got:
                shutil.copy(g, bt / 'src' / f'{int(g.stem):05d}.jpg'); m = tmp / 'out' / (g.stem + '.png')
                if m.exists(): shutil.copy(m, bt / 'mask' / f'{int(g.stem):05d}.png')
            ids = [int(g.stem) for g in got]; mt = [sys.executable, MAJED / 'scripts' / '44_matte.py', tmp, min(ids), max(ids)]
            bi = os.environ.get('MM_MATTE', '').lower() != 'apple' and subprocess.run([sys.executable, '-c', 'import rembg'], capture_output=True).returncode == 0
            if not bi or subprocess.run([str(v) for v in mt]).returncode: run(mt + ['--from-apple'])
            for g in got:
                p = bt / 'person' / f'{int(g.stem):05d}.png'
                if p.exists(): shutil.copy(p, spk / (g.stem + '.png'))
        shutil.rmtree(tmp, ignore_errors=True)
        print(f'✅ المتحدث {r["a"]:.2f}–{r["b"]:.2f} ث ({"مقصوص" if r["cut"] else "كرت" if how == "card" else "مستطيل"}) · فريمات {r["f0"]}–{r["f1"]}')
    if how == 'card':
        print('   مكانه بالفريم: كرت x 90–990 · y 880–1780 (أبيض وأسود، إطاره بلون المستخدم).')
        print('   وقت لحظته الخلفية تصير لون سادة ورسم المشهد ينغطى، فاللي ترسمه بعد SPK.show (الكلمة، ختم، سهم) لازم يكون كله فوق y = 850.')
    (A / 'speaker.json').write_text(json.dumps({'fps': fps, 'n': n, 'ranges': ranges, 'faces': faces}, ensure_ascii=False))


def face(proj, cx, cy, fh):
    """برا الماك ما فيه أداة ماجد اللي تعرف الوجه، فكلود يشوف لقطة بعينه ويكتب مكانه (نسب من 0 إلى 1)."""
    f = Path(proj) / 'assets' / 'clip.json'; C = json.loads(f.read_text()); v = [float(x) for x in (cx, cy, fh)]
    if not all(0 < x < 1 for x in v): sys.exit('الأرقام نسب من 0 إلى 1: وسط الوجه من اليسار، وسطه من فوق، وطوله.')
    C['face'] = dict(zip(('cx', 'cy', 'h'), v)); f.write_text(json.dumps(C, ensure_ascii=False)); print(f'✅ الوجه عند {v[0]:.2f},{v[1]:.2f}')


if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) >= 3 and a[0] == 'prep': prep(a[1], a[2])
    elif len(a) >= 2 and a[0] == 'sync': sync(a[1])
    elif len(a) >= 3 and a[0] == 'speaker': speaker(a[1], a[2:])
    elif len(a) == 5 and a[0] == 'face': face(*a[1:])
    else: sys.exit(__doc__)
