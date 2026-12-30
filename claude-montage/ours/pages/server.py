#!/usr/bin/env python3
"""الصفحتين (مالنا) — يفتحون على جهاز المستخدم بس (127.0.0.1)، والفيديو ما يطلع من الجهاز.

  python3 server.py start  <proj> [clip.mp4]   صفحة المقطع: يختار الأسلوب، يحط الفيديو، يشيل الكلام اللي ما يبيه
  python3 server.py start  <proj> --pick 0-16,21-62   كلود اختار الجزء: ينقص وينفتح للمستخدم على «راجع القص»
  python3 server.py studio <proj>              صفحة الاختيار: اللون والعنوان والخط… ثم «أنشئ الفيديو»

الصفحة توقف بروحها لما المستخدم يخلص، وتطبع للوكيل سطر يبدأ بـ THE USER … يقول شنو صار.
"""
import json, os, re, shutil, subprocess, sys, threading, time, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote

HERE = Path(__file__).resolve().parent; OURS = HERE.parent; ROOT = OURS.parent; MM = ROOT / 'mm.py'; VAE = ROOT / 'majed' / 'video-ad-editor'
sys.path.insert(0, str(OURS)); import device, update
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.otf': 'font/otf', '.woff2': 'font/woff2', '.woff': 'font/woff', '.jpeg': 'image/jpeg', '.mp3': 'audio/mpeg'}
KINDS = ['.mp4', '.mov', '.m4v', '.webm', '.mkv']
S = {'job': {'state': 'idle'}, 'seen': time.time(), 'film': None, 'done': False}
say = lambda *a: print(*a, flush=True)


def rj(p, d=None):
    try: return json.loads(Path(p).read_text())
    except Exception: return d
def wj(p, o): Path(p).write_text(json.dumps(o, ensure_ascii=False, indent=1))


# ───────── المسودة: كل شي يسويه بالصفحة ينحفظ أول بأول ─────────
# الصفحة ممكن تتسكر بأي لحظة (نام الجهاز، سكّر التبويب، وقفت محادثة كلود)، فما نخلي شغله بالمتصفح بس.
RUN = str(int(time.time()))   # كل تشغيل بروحه: صفحة قديمة ما تكتب على جلسة أحدث
KEYS = ('shape', 'name', 't1', 't2', 'color', 'font', 'handle', 'bw', 'prog', 'screen', 'bg', 'ink', 'soft', 'file', 'ask', 'model', 'who', 'about')
DL = threading.Lock(); draft_at = lambda P, mode: P / '.work' / f'{mode}-draft.json'


def draft(P, mode, b):
    """b فاضي = خلاص وصلت لكلود أو اعتمدها، فالمسودة تنشال."""
    f = draft_at(P, mode)
    with DL:
        if b is None: f.unlink(missing_ok=True); return
        if S['done']: return
        if mode == 'studio': b = {'base': rj(P / 'look.json', {}), 'look': {k: v for k, v in (b.get('look') or {}).items() if k in KEYS}, 'n': b.get('n') or {}, 'notes': b.get('notes') or []}
        else: b = {**{k: b.get(k) for k in ('step', 'A', 'B', 'lang', 'gone', 'short', 'color', 'plain', 'before')}, 'clip': S['film'] and S['film']['file']}
        f.parent.mkdir(exist_ok=True); t = f.with_suffix('.tmp'); wj(t, b); os.replace(t, f)


def mine(P):
    """اختيارات المستخدم اللي ما أرسلها. وإذا كلود غيّر نفس الخانة بعدها، اللي كتبه كلود يمشي."""
    d = rj(draft_at(P, 'studio'), {}); base, now = d.get('base', {}), rj(P / 'look.json', {})
    return {k: v for k, v in d.get('look', {}).items() if v != base.get(k) and now.get(k) == base.get(k)}


def unsent(P, mode):
    """الصفحة تسكرت وهو ما خلص: نقول لكلود شنو محفوظ."""
    d = rj(draft_at(P, mode))
    if not d: return ''
    if mode == 'start': return '\nاللي سواه محفوظ (البداية والنهاية والكلام اللي شاله)، ويرجع له لما تفتح الصفحة على نفس المجلد.'
    N, m = notes(d.get('notes')), mine(P)
    return ('\nملاحظات كتبها وما أرسلها (محفوظة، وترجع له بمكانها لما تفتح الصفحة):\n' + '\n'.join(N) if N else '') + ('\nاختياراته اللي ما أرسلها محفوظة بعد: ' + '، '.join(m) if m else '')


def probe(f):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', str(f)], capture_output=True, text=True)
    try: d = json.loads(r.stdout)
    except Exception: return {}
    v = next((s for s in d.get('streams', []) if s.get('codec_type') == 'video'), None); a = any(s.get('codec_type') == 'audio' for s in d.get('streams', []))
    return {'w': v and v.get('width'), 'h': v and v.get('height'), 'audio': a, 'dur': float(d.get('format', {}).get('duration') or 0)}


class TextFix(Exception): pass   # الكلام يبي ضبط على الخط أو اللون اليديد: شغل كلود، مو خطأ
# المستخدم يضغط «أنشئ الفيديو» مرة وحدة: إذا وقف شي، كلود يصلحه ويكمل بـ--go، والصفحة تنطره وترجع بروحها بنفس التبويب
GO = 'المستخدم ضغط «أنشئ الفيديو» وصفحته تنطر، فلا تطلب منه يضغط مرة ثانية. بعد التصليح شغّل بالخلفية:\npython3 mm.py studio "{}" --go\nيفحص ويرسم ويطلّع الفيديو بنفسه، والصفحة ترجع له بروحها والفيديو يكمل فيها (الخطوة 7).'


def bg(what, fn):
    S['job'] = {'state': 'busy', 'what': what, 't0': time.time(), 'p': 0}
    def go():
        try: fn(); S['job'] = {'state': 'idle'} if what in ('open', 'listen') else {'state': 'done', 'what': what, 'p': 1}   # «done» عند الصفحة يعني القص خلص
        except TextFix as e:
            S['job'] = {'state': 'fix', 'what': what, 'why': 'text'}; say(str(e)); S['done'] = True
        except Exception as e:
            if what == 'video': S['job'] = {'state': 'fix', 'what': what, 'why': 'fail'}; say(f'THE VIDEO FAILED\n{e}'); S['done'] = True; return
            S['job'] = {'state': 'error', 'what': what, 'why': getattr(e, 'why', '')}; say(f'{what.upper()} FAILED:\n{e}')
    threading.Thread(target=go, daemon=True).start()


def sh(cmd, **k):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **k)
    if r.returncode: raise RuntimeError((r.stdout + r.stderr)[-3000:])
    return r.stdout


# ───────── صفحة المقطع ─────────
def use(P, f, then=None):
    """then = قص الجزء اللي اختاره كلود: الصفحة تنفتح على «راجع القص»."""
    i = probe(f)
    if not i.get('w') or not i.get('audio') or not i.get('dur'): return 'sound' if i.get('w') else 'picture'
    S['film'] = dict(i, file=str(f), at=int(time.time() * 1000)); work = P / '.work'; work.mkdir(exist_ok=True)
    def proxy(): sh(['ffmpeg', '-y', '-v', 'error', '-i', f, '-vf', "scale='if(gt(iw,ih),-2,360)':'if(gt(iw,ih),360,-2)',format=yuv420p", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-g', '15', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', work / 'proxy.mp4'])
    def go():
        if not then or abs(probe(work / 'proxy.mp4').get('dur', 0) - i['dur']) > .5: proxy()
        if then: then()
    bg('cut' if then else 'open', go); return None


def heard_part(P, H, a, b):
    """الجزء [a, b] من اللي انسمع ← transcript.json. كلمة على الحد: تنحسب إذا نصها داخل الجزء."""
    inside = [a - .01 <= (w[1] + w[2]) / 2 <= b + .01 for w in H['words']]; words, starts = [], []
    ends = H['starts'][1:] + [len(H['words'])]
    for s, e in zip(H['starts'], ends):
        got = [H['words'][i] for i in range(s, e) if inside[i]]
        if got: starts.append(len(words)); words += got
    wj(P / 'transcript.json', {**H, 'words': words, 'starts': starts, 'from': a, 'to': b})
    ends = starts[1:] + [len(words)]
    (P / 'transcript.txt').write_text('\n'.join(f'[{s}-{e - 1}] {words[s][1]:.1f}s  ' + ' '.join(w[0] for w in words[s:e]) for s, e in zip(starts, ends)))


def listen(P, a, b, lang):
    H = rj(P / '.work' / 'listened.json')   # سمعنا هالجزء من قبل؟ ناخذ منه على طول
    if H and H.get('clip') == str(Path(S['film']['file']).resolve()) and H.get('asked') == lang and H['from'] - .01 <= a and b <= H['to'] + .01: return heard_part(P, H, a, b)
    f = S['film']['file']; wav = P / '.work' / 'listen.wav'
    sh(['ffmpeg', '-y', '-v', 'error', '-ss', f'{a:.3f}', '-to', f'{b:.3f}', '-i', f, '-vn', '-ac', '1', '-ar', '16000', wav])
    code = "import sys,json,whisper\nlang=sys.argv[2]\nm=whisper.load_model('small' if lang=='en' else 'medium')\nr=m.transcribe(sys.argv[1],language=None if lang=='auto' else lang,word_timestamps=True,fp16=False,condition_on_previous_text=False)\nprint(json.dumps({'lang':r.get('language'),'segs':[[[w['word'].strip(),w['start'],w['end']] for w in s.get('words',[]) if w['word'].strip()] for s in r['segments']]}))"
    try: out = sh([sys.executable, '-c', code, wav, lang])
    except RuntimeError as e:
        if 'No module named' in str(e): e.why = 'whisper'
        raise
    d = json.loads(out.strip().splitlines()[-1]); words, starts = [], []
    for s in d['segs']:
        if not s: continue
        starts.append(len(words)); words += [[w, round(x + a, 3), round(y + a, 3)] for w, x, y in s]
    H = {'clip': str(Path(f).resolve()), 'dur': S['film']['dur'], 'lang': d['lang'], 'asked': lang, 'from': a, 'to': b, 'words': words, 'starts': starts}
    wj(P / '.work' / 'listened.json', H); heard_part(P, H, a, b)


def segments(W, keep, short):
    """الكلمات المختارة ← مقاطع زمنية: نشيل اللي انشال، ونقصّر السكتات الطويلة لو طلب."""
    segs = []
    for n, i in enumerate(keep):
        s, e = max(0, W[i][1] - .1), W[i][2] + .16; prev = keep[n - 1] if n else None
        # الهامش ما يدخل على كلمة انحذفت (وإلا الكلمة القصيرة تنسمع للحين)
        if i and (prev is None or prev != i - 1): s = min(W[i][1], max(s, W[i - 1][2]))
        if i + 1 < len(W) and (n + 1 >= len(keep) or keep[n + 1] != i + 1): e = max(W[i][2], min(e, W[i + 1][1]))
        glued = prev is not None and prev == i - 1 and not (short and W[i][1] - W[prev][2] > .8)
        if glued: segs[-1][1] = e
        elif prev is not None and prev == i - 1: segs[-1][1] = W[prev][2] + .3; segs.append([W[i][1] - .3, e])
        else: segs.append([s, e])
    out = []
    for s, e in segs:
        if out and s <= out[-1][1]: out[-1][1] = max(out[-1][1], e)
        else: out.append([round(s, 3), round(e, 3)])
    return out


def cut(P, keep, short, color):
    T = rj(P / 'transcript.json'); segs = segments(T['words'], keep, short); sel = '+'.join(f'between(t,{a},{b})' for a, b in segs)
    sh(['ffmpeg', '-y', '-v', 'error', '-i', S['film']['file'], '-vf', f"select='{sel}',setpts=N/FRAME_RATE/TB", '-af', f"aselect='{sel}',asetpts=N/SR/TB", '-c:v', 'libx264', '-preset', 'medium', '-crf', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', P / '.work' / 'cut.mp4'])
    on = set(keep); gone = [[w[1], w[2]] for i, w in enumerate(T['words']) if i not in on]
    wj(P / '.work' / 'cut.json', {'segments': segs, 'keep': keep, 'gone': gone, 'short': short, 'color': color})


def picker(P, text):
    """«اختر لي أفضل جزء»: كلود يعطي أرقام الكلمات من transcript.txt، والقص نفسه من هني. ما ينبني شي لين المستخدم يعتمد."""
    T = rj(P / 'transcript.json')
    if not T or not T.get('words'): sys.exit('الكلام ما انسمع للحين، فما في شي ينختار منه. افتح الصفحة: python3 mm.py start <proj>')
    n = len(T['words']); keep = set()
    for x in re.split(r'[,\s]+', text.strip()):
        m = re.fullmatch(r'(\d+)(?:-(\d+))?', x)
        if not m or int(m[2] or m[1]) < int(m[1]) or int(m[2] or m[1]) >= n: sys.exit(f'⛔ {x!r} مو أرقام كلمات صح. اكتبها من transcript.txt مثل 0-16,21-62 (آخر رقم {n - 1}).')
        keep |= set(range(int(m[1]), int(m[2] or m[1]) + 1))
    if len(keep) < 3: sys.exit('⛔ الجزء قصير وايد. اختار جملة كاملة على الأقل.')
    keep = sorted(keep); f = draft_at(P, 'start'); d = rj(f, {}); C = rj(P / '.work' / 'cut.json', {})
    def go():
        cut(P, keep, d.get('short', C.get('short', True)) is not False, bool(d.get('color', C.get('color'))))
        if d: wj(f, {**d, 'gone': None, 'step': 4, 'before': d.get('before') or d.get('gone')})   # اللي شاله قبل ما يغطي على اختيار كلود، وباجي اختياراته تقعد
        old = rj(P / '.work' / 'picks.json', []); wj(P / '.work' / 'picks.json', old + [f"{T['words'][keep[0]][1]:.1f}–{T['words'][keep[-1]][2]:.1f}ث"])
    return go


def approve(P, plain=False):
    """المستخدم شاف القص واعتمده ← المشروع. وإذا المشاهد مبنية من قبل، هذا تعديل قص: نحفظ نسخة ونقول للوكيل شنو تغيّر."""
    C = rj(P / '.work' / 'cut.json'); again = (P / 'script.json').exists(); old = ' '.join(w['w'] for w in rj(P / 'heard.json', []) or [])
    if again:
        b = P / '.work' / 'before-recut' / time.strftime('%m%d-%H%M%S'); b.mkdir(parents=True)
        for n in ('script.json', 'heard.json', 'project.json', 'timeline.json', 'sfx.json', 'clip.mp4', '.work/used.json'):
            if (P / n).exists(): shutil.copy(P / n, b / Path(n).name)
        if (P / 'scenes').exists(): shutil.copytree(P / 'scenes', b / 'scenes')
    shutil.copy(P / '.work' / 'cut.mp4', P / 'clip.mp4')
    L = rj(P / 'look.json', {}); L['bw'] = not C['color']; turned = bool(L.get('plain')) != plain; L['plain'] = plain; wj(P / 'look.json', L)
    out = sh([sys.executable, MM, 'new', P, P / 'clip.mp4', '--shape', L.get('shape', 'cards')], env={**os.environ, 'MONTAGE_APPROVED': '1'}); secs = sum(b - a for a, b in C['segments'])
    if again and (b / 'used.json').exists():   # الكلام اللي ما لمسه يقعد مثل ما كان، بدل ما ينسمع غير
        out = re.sub(r'(?m)^( *الخطوة الياية: اكتب script\.json.*|\[ *[\d.]+ – .*|✅ heard\.json.*)\n?', '', out) + sh([sys.executable, OURS / 'listen.py', 'recut', P, b])
    shutil.copy(P / '.work' / 'cut.json', P / '.work' / 'used.json')   # القص اللي عليه المقطع الحين
    if again and turned: out += '\nوغيّر خيار ملامح الوجه: ' + ('يبيها الحين بدون ملامح، فشيلها من كل إنسان وحيوان مرسوم (القاعدة 12).' if plain else 'يبي الشخصيات بملامح عادية.')
    if again: say(f'THE USER CHANGED THE CUT\nshape: {L.get("shape", "cards")}\nالمقطع اليديد: {P / "clip.mp4"}  ({secs:.1f} ث)\nنسخة من اللي قبل: {b}\nالكلام قبل: {old}\nالكلام الحين بتوقيته:\n{out}')
    else:
        T = rj(P / 'transcript.json', {}).get('words') or []; seen = ' '.join(T[i][0] for i in C.get('keep') or [] if i < len(T))
        say(f'THE USER CHOSE\nshape: {L.get("shape", "cards")}\nالمقطع المقصوص: {P / "clip.mp4"}  ({secs:.1f} ث)\n{out}\nالكلام اللي شافه المستخدم بالصفحة واعتمده: {seen}\n(كلمة تختلف بين السمعتين؟ خذ اللي يمشي مع معنى الجملة، وصححها بـheard.json قبل script.json.)')


# ───────── صفحة الاختيار ─────────
def voice_model():
    """أقوى موديل سمع موجود بالجهاز (ما ننزل شي). الكبير يبي ذاكرة 16 قيقا."""
    wd = Path(os.environ.get('XDG_CACHE_HOME', Path.home() / '.cache')) / 'whisper'
    try: big = os.sysconf('SC_PAGE_SIZE') * os.sysconf('SC_PHYS_PAGES') >= 15 << 30
    except (ValueError, OSError, AttributeError): big = False   # الويندوز ما يقول حجم الذاكرة، فناخذ الأخف
    return next((m for m in (('large-v3', 'large-v3-turbo') if big else ()) + ('medium', 'small') if (wd / f'{m}.pt').exists()), None)


EAR = {'p': None, 'lk': None, 'stop': None}; EARS = threading.Lock()


def ear_off():
    with EARS:
        p, lk, stop = EAR['p'], EAR['lk'], EAR['stop']; EAR.update(p=None, lk=None, stop=None)
    if stop: stop.cancel()
    if p and p.poll() is None: p.kill()
    if p: p.wait()
    if lk: lk.close()


def ear_on():
    """يبدي يحمّل الموديل أول ما يضغط المايك، فما ينطر بعد ما يخلص كلامه. وإذا الجهاز مشغول نقوله قبل ما يتكلم."""
    ear_off(); m = voice_model()
    if not m: return {'why': 'model'}
    lk = open(Path.home() / '.claude-montage.lock', 'w')
    try: device.grab(lk, False)
    except OSError: lk.close(); return {'why': 'busy'}   # رندر أو سمع ثاني شغال: ما نثقل الجهاز
    p = subprocess.Popen([sys.executable, '-W', 'ignore', str(OURS / 'pages' / 'ear.py'), m], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    stop = threading.Timer(200, ear_off); stop.daemon = True   # سكّر الصفحة وهو يسجل
    with EARS: EAR.update(p=p, lk=lk, stop=stop)
    stop.start(); return {'ok': True}


def voice_note(P, raw):
    """ملاحظة بالصوت ← كتابة، على نفس الجهاز (وِسبر). التسجيل نفسه ما ينحفظ."""
    work = P / '.work'; work.mkdir(exist_ok=True); a, w = work / 'note.bin', work / 'note.wav'
    try:
        if not EAR['p']:
            r = ear_on()
            if r.get('why'): return r
        a.write_bytes(raw); v = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(a), '-vn', '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr; k = re.search(r'max_volume: (-?[\d.]+)', v)
        if not k: raise RuntimeError(v[-400:])
        if float(k.group(1)) < -40: return {'why': 'quiet'}
        sh(['ffmpeg', '-y', '-v', 'error', '-i', a, '-vn', '-af', f'highpass=f=70,volume={min(30, max(0, -3 - float(k.group(1)))):.1f}dB', '-ac', '1', '-ar', '16000', w])
        out, err = EAR['p'].communicate(f'{w}\n', timeout=180); L = out.strip().splitlines()
        if not L: raise RuntimeError(err[-600:])
        x = json.loads(L[-1]); say(f'VOICE NOTE HEARD (sure {x["sure"]})'); x['text'] = x['text'].strip()[:1000]; return x if x['text'] else {'why': 'quiet'}
    except Exception as e: say(f'VOICE NOTE FAILED:\n{e}'); return {'why': 'error'}
    finally: ear_off(); a.unlink(missing_ok=True); w.unlink(missing_ok=True)


def notes(raw):
    """ملاحظات المستخدم على المشاهد ← سطور للوكيل."""
    out = []; mm = lambda s: f'{int(s // 60)}:{s % 60:04.1f}'
    for x in raw[:40] if isinstance(raw, list) else []:
        if not isinstance(x, dict) or not str(x.get('text') or '').strip(): continue
        num = lambda k: float(x[k]) if isinstance(x.get(k), (int, float)) else None; at, film = num('at'), num('film')
        w = 'على الفيديو كله' if at is None else f'عند {mm(at)} بالفيديو' + (f' ({film:.1f}ث بالفيلم · المشهد {int(num("n") or 0)} · {str(x.get("id"))[:40]})' if film is not None else '')
        out.append(f'{len(out) + 1}. {w}: {str(x["text"]).strip()[:1000]}')
    return out


def data(P):
    env = dict(os.environ); nm = [c for c in [ROOT / 'majed' / 'video-ad-editor' / 'node_modules', Path.home() / '.video-ad-editor' / 'node' / 'node_modules'] if (c / 'puppeteer-core').exists()]
    if nm: env['NODE_PATH'] = str(nm[0])
    sh(['node', OURS / 'shapes' / 'compose.js', P, 'data'], env=env); return rj(P / 'renders' / 'shape-data.json')


def make(P, look, more=False, ok=False):
    """«أنشئ الفيديو»: لو اللون أو الخط تغيّر عن اللي انرسم فيه الفيلم، ينرسم الفيلم من جديد (دقايق)، وبعدها الشكل.
    more = كلود صلّح شي ويكمل (--go): إذا المشاهد أحدث من الفيلم ينرسم من جديد. ok = شاف ملاحظات الكلام بعينه (--text-ok)."""
    drew = P / 'renders' / 'film-look.json'; newer = more and drew.exists() and any(f.stat().st_mtime > drew.stat().st_mtime for f in (P / 'scenes').rglob('*') if f.is_file())
    wj(P / 'look.json', look); was = rj(P / 'renders' / 'film-look.json', {}); now = {k: look.get(k) for k in ('color', 'font')}
    def step(cmd, a, b):
        p = subprocess.Popen([sys.executable, MM, cmd, P] + (['--text-ok'] if ok and cmd == 'film' else []), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True); tail = ''
        for line in p.stdout:
            tail = (tail + line)[-3000:]; m = re.search(r'(\d+)/(\d+)', line)
            if m and int(m.group(2)): S['job']['p'] = a + (b - a) * min(1, int(m.group(1)) / int(m.group(2)))
        rc = p.wait()
        if rc == 3 and cmd == 'film': raise TextFix('THE USER CHANGED THE FONT OR COLOR AND THE TEXT NEEDS FIXING\nاختياراته محفوظة بـlook.json، والفيلم ما انرسم للحين:\n' + tail[max(0, tail.find('⚠️ فحص الكلام')):].split('✓ look.json')[0].split('⛔')[0].rstrip() + '\nاضبط الكلام على خطه ولونه بدون ما تسأله، وشوفه بـpreview. ' + GO.format(P) + '\n(وإذا شفت اللقطات وكلها مقصودة ومقروءة: نفس الأمر ومعاه --text-ok)')
        if rc: raise RuntimeError(tail + '\nصلّح السبب. ' + GO.format(P) + '\nوإذا السبب مو من المشاهد (مساحة، برنامج ناقص) وما ينصلح منك، قوله بالمحادثة شنو يسوي.')
    if newer or was != now and (was or any(now.values())):
        step('film', 0, .6); step('video', .6, 1)
    else: step('video', 0, 1)
    say(f'THE USER MADE THE VIDEO\n{P / ((look.get("name") or look["shape"]) + ".mp4")}')


STYLES = []


def engine(at):
    """محرك ماجد داخل صفحة الاختيار، عشان المعاينة تطلع باللون والخط اللي اختارهم. ملفاته مثل ما هي، بس live.js ينحط قبله."""
    if at == '/motion/engine.html': return (VAE / 'motion' / 'engine.html').read_text().replace('<head>', '<head>\n<script src="/ours/pages/live.js"></script>', 1).encode()
    if at == '/motion/styles.js':   # نفس اللي يعطيه render.js
        if not STYLES: r = subprocess.run(['node', '-e', 'process.stdout.write(require(process.argv[1]).bundle())', str(VAE / 'motion' / 'styles.js')], capture_output=True); STYLES.append(r.stdout if r.returncode == 0 and r.stdout else (VAE / 'motion' / 'styles.js').read_bytes())
        return STYLES[0]


class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, o=None):
        b = json.dumps(o or {}).encode(); self.send_response(code); self.send_header('content-type', 'application/json'); self.send_header('cache-control', 'no-store'); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)

    def file(self, f):
        f = Path(f)
        if not f.is_file(): return self.send(404)
        size = f.stat().st_size; rng = re.match(r'bytes=(\d*)-(\d*)', self.headers.get('range') or ''); a, b = 0, size - 1
        if rng: a = int(rng.group(1) or 0); b = min(size - 1, int(rng.group(2) or size - 1))
        self.send_response(206 if rng else 200); self.send_header('content-type', TYPES.get(f.suffix.lower(), 'application/octet-stream')); self.send_header('accept-ranges', 'bytes'); self.send_header('cache-control', 'no-store'); self.send_header('content-length', str(b - a + 1))
        if rng: self.send_header('content-range', f'bytes {a}-{b}/{size}')
        self.end_headers()
        with open(f, 'rb') as h:
            h.seek(a); left = b - a + 1
            while left > 0:
                c = h.read(min(1 << 16, left))
                if not c: break
                try: self.wfile.write(c)
                except Exception: return
                left -= len(c)

    def ok_host(self): return re.match(r'^(127\.0\.0\.1|localhost):\d+$', self.headers.get('host') or '')

    def do_GET(self):
        if not self.ok_host(): return self.send(403)
        S['seen'] = time.time(); S['hit'] = True; u = urlparse(self.path); at = unquote(u.path); P = self.server.P; mode = self.server.mode
        if at == '/': return self.file(HERE / (mode + '.html'))
        if at == '/alive': return self.send(200, {'run': RUN})
        if at == '/status': j = S['job']; return self.send(200, dict(j, secs=time.time() - j['t0'] if j.get('t0') else 0))
        if at.startswith('/ours/'):
            f = (OURS / at[6:]).resolve(); return self.file(f) if str(f).startswith(str(OURS)) else self.send(404)
        if at.startswith('/proj/'):
            f = (P / at[6:]).resolve(); return self.file(f) if str(f).startswith(str(P)) else self.send(404)
        if mode == 'studio' and at.startswith(('/motion/', '/scripts/')):
            b = engine(at)
            if b is not None: self.send_response(200); self.send_header('content-type', TYPES[Path(at).suffix]); self.send_header('cache-control', 'no-store'); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b); return
            f = (VAE / at[1:]).resolve(); return self.file(f) if str(f).startswith(str(VAE)) else self.send(404)
        if mode == 'start':
            if at == '/info':
                dr = rj(P / '.work' / 'start-draft.json'); dr = dr if dr and S['film'] and dr.get('clip') == S['film']['file'] else None
                T = rj(P / 'transcript.json'); F = S['film']; said = T and F and T.get('clip') == str(Path(F['file']).resolve()) and {'words': T['words'], 'starts': T.get('starts') or [0], 'lang': T.get('lang'), 'asked': T.get('asked'), 'from': T.get('from'), 'to': T.get('to')}; C = rj(P / '.work' / 'cut.json', {}) if said else {}
                wd = Path(os.environ.get('XDG_CACHE_HOME', Path.home() / '.cache')) / 'whisper'
                return self.send(200, {'run': RUN, 'draft': dr, 'shape': rj(P / 'look.json', {}).get('shape'), 'name': P.name, 'film': F and {'dur': F['dur'], 'w': F['w'], 'h': F['h'], 'at': F['at'], 'file': Path(F['file']).name}, 'said': said or None, 'gone': C.get('gone') or [], 'short': C.get('short', True), 'color': bool(C.get('color')) if C and not (P / 'script.json').exists() else rj(P / 'look.json', {}).get('bw') is False, 'plain': bool(rj(P / 'look.json', {}).get('plain')), 'built': (P / 'script.json').exists(), 'picked': bool(rj(P / '.work' / 'picks.json')), 'model': {'ar': (wd / 'medium.pt').exists(), 'en': (wd / 'small.pt').exists()}})
            if at == '/news': S['ask'].join(6) if S.get('ask') else None; return self.send(200, {'new': S.get('new')})   # نسخة أحدث من الأداة؟
            if at == '/cutclip': return self.file(P / '.work' / 'cut.mp4')
            if at == '/clip': return self.file(P / '.work' / 'proxy.mp4')
        else:
            if at == '/info': return self.send(200, {'name': P.name, 'look': rj(P / 'look.json', {}), 'mine': mine(P), 'notes': rj(draft_at(P, 'studio'), {}).get('n') or {}, 'drawn': rj(P / 'renders' / 'film-look.json', {}), 'data': self.server.data, 'mic': bool(voice_model()), 'run': RUN, 'after': bool(S.get('after')), 'own': S.get('own'), 'voice': (P / 'renders' / 'final-nobed.mp4').exists()})
            if at == '/job/video': L = rj(P / 'look.json', {}); return self.file(P / ((L.get('name') or L.get('shape', 'cards')) + '.mp4'))
        self.send(404)

    def do_POST(self):
        if not self.ok_host(): return self.send(403)
        if self.headers.get('x-montage') != '1': return self.send(415)   # موقع ثاني ما يقدر يرسل هالهيدر بدون إذن
        S['seen'] = time.time(); u = urlparse(self.path); at = u.path; P = self.server.P; n = int(self.headers.get('content-length') or 0)
        if at == '/draft':   # حتى لو فيه قص أو رسم شغال
            if n > 4 << 20: return self.send(400)
            b = json.loads(self.rfile.read(n) or b'{}')
            if b.get('run') != RUN: return self.send(410)
            draft(P, self.server.mode, b); return self.send(200)
        if S['job']['state'] == 'busy': return self.send(409)
        if at == '/upload' and self.server.mode == 'start':
            ext = Path(parse_qs(u.query).get('name', [''])[0]).suffix.lower()
            if ext not in KINDS: return self.send(400, {'why': 'kind'})
            if n * 1.3 > shutil.disk_usage(P).free: return self.send(400, {'why': 'space'})
            f = P / f'source{ext}'
            for x in (P / 'transcript.json', P / 'transcript.txt', P / '.work' / 'listened.json', P / '.work' / 'cut.json', P / '.work' / 'picks.json', draft_at(P, 'start')): x.unlink(missing_ok=True)   # فيديو يديد = كلام يديد
            with open(f, 'wb') as h:
                left = n
                while left > 0:
                    c = self.rfile.read(min(1 << 20, left))
                    if not c: break
                    h.write(c); left -= len(c)
            bad = use(P, f)
            if bad: f.unlink(missing_ok=True)   # ما ينفع، فما يقعد بالمشروع (النسخة اللي عندنا بس، وملفه هو ما ينلمس)
            return self.send(400, {'why': bad}) if bad else self.send(200)
        if at == '/mic' and self.server.mode == 'studio':
            if json.loads(self.rfile.read(n) or b'{}').get('off'): ear_off(); return self.send(200, {})
            return self.send(200, ear_on())
        if at == '/voice' and self.server.mode == 'studio':
            if not 0 < n <= 30 << 20: return self.send(400, {'why': 'error'})
            return self.send(200, voice_note(P, self.rfile.read(n)))
        b = json.loads(self.rfile.read(n) or b'{}')
        if self.server.mode == 'start':
            if at == '/shape':
                if b.get('shape') not in ('cards', 'screen', 'phone'): return self.send(400)
                L = rj(P / 'look.json', {}); L['shape'] = b['shape']; wj(P / 'look.json', L); return self.send(200)
            F = S['film']
            if not F: return self.send(400)
            if at == '/listen':
                lang = b.get('lang') if b.get('lang') in ('ar', 'en') else 'auto'; a = max(0, float(b.get('from') or 0)); z = min(F['dur'], float(b.get('to') or F['dur']))
                if z - a < 1: return self.send(400)
                bg('listen', lambda: listen(P, a, z, lang)); return self.send(200)
            T = rj(P / 'transcript.json')
            if not T: return self.send(400)
            if at == '/choose':
                old = rj(P / '.work' / 'picks.json', []); say(f'THE USER WANTS YOU TO CHOOSE THE PART\nاقرا {P / "transcript.txt"} واختار أفضل جزء بنفسك (لا تسأله)، وشغّل بالخلفية:\npython3 mm.py start "{P}" --pick <أرقام الكلمات، مثل 0-16,21-62>\nالصفحة ترجع له بروحها على «راجع القص». لا تبني ولا مشهد قبل THE USER CHOSE.' + (f'\nاخترت له قبل: {" · ".join(old)}، ويبي جزء ثاني غيره.' if old else '')); self.send(200); S['done'] = True; return
            if at == '/cut':
                keep = sorted({i for i in (b.get('keep') or []) if isinstance(i, int) and 0 <= i < len(T['words'])})
                if len(keep) < 3: return self.send(400)
                bg('cut', lambda: cut(P, keep, not b.get('pauses'), bool(b.get('color')))); return self.send(200)
            if at == '/approve':
                if not (P / '.work' / 'cut.mp4').exists() or not (P / '.work' / 'cut.json').exists(): return self.send(400)
                def go(): approve(P, bool(b.get('plain'))); draft(P, 'start', None); S['done'] = True
                bg('approve', go); return self.send(200)
        else:
            old = rj(P / 'look.json', {}); L = {**old, **{k: v for k, v in b.items() if k in KEYS}}; L['shape'] = old.get('shape', 'cards')   # اللي الصفحة ما تعرفه (مثل cursor) يقعد مثل ما كتبه الوكيل
            if at == '/save' and b.get('notes'):
                N = notes(b['notes'])
                if not N: return self.send(400)
                wj(P / 'look.json', L); (P / 'notes.txt').open('a').write(time.strftime('── %Y-%m-%d %H:%M\n') + '\n'.join(N) + '\n')
                say(f'THE USER SENT NOTES\nملاحظاته على المشاهد (كتبها بالصفحة):\n' + '\n'.join(N) + f'\nواختياراته محفوظة بـ{P / "look.json"}\nنفّذها على طول بدون ما تعيد عليه السؤال، وبعدها studio (SKILL.md، الخطوة 7). صفحته تنطر وترجع بروحها.'); waits(P); S['done'] = True; draft(P, 'studio', None); self.send(200); return
            if at == '/save': wj(P / 'look.json', L); say(f'THE USER SAVED THE LOOK AND WANTS CHANGES\nاختياراته بـ{P / "look.json"} — اسأله شنو يبي يغيّر.'); S['done'] = True; draft(P, 'studio', None); self.send(200); return
            if at == '/video': bg('video', lambda: make(P, L)); return self.send(200)
        self.send(404)


def waits(P):
    """أرسل ملاحظاته وصفحته تنطر: studio الياي يرجع لها بنفس التبويب."""
    f = P / '.work' / 'studio.json'; wj(f, {**rj(f, {}), 'wait': time.time()})


def show(url):
    """كروم أول (مثل ماجد: كتابة الصوت فيه أدق)، وإذا مو موجود فالمتصفح الافتراضي."""
    if sys.platform == 'darwin' and any((d / 'Google Chrome.app').exists() for d in (Path('/Applications'), Path.home() / 'Applications')):
        if subprocess.run(['open', '-a', 'Google Chrome', url], capture_output=True).returncode == 0: return
    if device.WIN and device.chrome():
        try: subprocess.Popen([str(device.chrome()), url]); return
        except OSError: pass
    webbrowser.open(url)


def serve(mode, last=None):
    """صفحة الاختيار منفذها ثابت (مثل ماجد) عشان المتصفح يتذكر إذن المايك."""
    for _ in range(25 if last else 0):   # نفس منفذ الصفحة اللي تنطر كلود، فترجع بروحها بنفس التبويب
        try: return ThreadingHTTPServer(('127.0.0.1', last), H)
        except OSError: time.sleep(.2)
    for port in (*(range(8840, 8860) if mode == 'studio' else ()), 0):
        try: return ThreadingHTTPServer(('127.0.0.1', port), H)
        except OSError: continue


def main():
    a = sys.argv[1:]
    if len(a) < 2 or a[0] not in ('start', 'studio'): sys.exit(__doc__)
    pick = None
    if '--pick' in a: i = a.index('--pick'); pick = a[i + 1] if len(a) > i + 1 else ''; del a[i:i + 2]
    mode, P = a[0], Path(a[1]).resolve(); P.mkdir(parents=True, exist_ok=True); pf = P / '.work' / 'page.json'; last = rj(pf, {}).get('port')
    go_on = mode == 'studio' and '--go' in a; sf = P / '.work' / 'studio.json'
    after = mode == 'studio' and not go_on and time.time() - rj(sf, {}).get('wait', 0) < 7200; S['after'] = after   # صفحته تنطر من بعد ما أرسل ملاحظاته
    then = picker(P, pick) if pick is not None and mode == 'start' else None
    if mode == 'start': pf.parent.mkdir(exist_ok=True); wj(pf, {'run': RUN, 'port': last})   # صفحة أقدم لنفس المشروع تشوفه وتوقف بروحها
    if mode == 'studio': sf.parent.mkdir(exist_ok=True); was = rj(sf, {}); wj(sf, {**was, 'run': RUN})   # صفحة أقدم لنفس المشروع توقف وتعطينا منفذها، فما تقعد على فيديو قديم
    srv = serve(mode, last if then else was.get('port') if mode == 'studio' else None)
    if mode == 'start': wj(pf, {'run': RUN, 'port': srv.server_address[1]})
    srv.P, srv.mode, srv.data = P, mode, None
    if mode == 'start':
        c, u = rj(P / '.work' / 'cut.json'), P / '.work' / 'used.json'   # مشروع من نسخة قبل: إذا القص المحفوظ هو نفسه اللي عليه المقطع، نعرف منه الكلام اللي ما تغير
        if c and not u.exists() and (P / 'script.json').exists() and abs(probe(P / 'clip.mp4').get('dur', 0) - sum(b - a for a, b in c['segments'])) < .2: wj(u, c)
        clips = [x for x in a[2:] if not x.startswith('--')]
        if clips and not rj(P / 'look.json', {}).get('shape'): say('ملاحظة: الأسلوب مو مختار، فالصفحة تبدي من اختيار الأسلوب والمستخدم يحط الفيديو بنفسه.'); clips = []
        old = rj(P / 'transcript.json', {}).get('clip'); src = Path(old) if old and Path(old).exists() else max((f for k in KINDS for f in [P / f'source{k}'] if f.exists()), key=lambda f: f.stat().st_mtime, default=None)
        if not clips and src and rj(P / 'look.json', {}).get('shape'): use(P, src, then)   # نفس المشروع انفتح مرة ثانية: يرجع لمكانه بدون رفع يديد
        if clips:
            bad = use(P, Path(clips[0]).resolve())
            if bad: sys.exit(f'هالملف ما فيه {"صوت" if bad == "sound" else "صورة"}.')
    else:
        if not (P / 'renders').exists(): sys.exit('الفيلم ما انرسم للحين: python3 mm.py film <proj>')
        sf.parent.mkdir(exist_ok=True); wj(sf, {'port': srv.server_address[1], 'run': RUN}); srv.data = data(P); L = rj(P / 'look.json', {}); own = P / '.work' / 'claude-color.json'
        if L.get('color') and not own.exists(): wj(own, L['color'])   # اقتراح كلود الأول يقعد بين الألوان
        S['own'] = rj(own); L = rj(P / 'look.json', {}); D = rj(P / 'renders' / 'film-look.json', {})
        if any(D.get(k) and not L.get(k) for k in ('color', 'font')): L = {**L, **{k: D[k] for k in ('color', 'font') if D.get(k) and not L.get(k)}}; wj(P / 'look.json', L)   # look.json انكتب بعد الفيلم بدون لونه
        if not (P / 'renders' / 'film-look.json').exists(): wj(P / 'renders' / 'film-look.json', {k: L.get(k) for k in ('color', 'font')})
    if mode == 'start': S['ask'] = threading.Thread(target=lambda: S.update(new=update.news()), daemon=True); S['ask'].start()   # على جنب: الصفحة ما تنطره
    if go_on: bg('video', lambda: make(P, L, True, '--text-ok' in a))
    url = f'http://127.0.0.1:{srv.server_address[1]}/'; say(f'the page is open: {url}\n' + ('والفيديو قاعد يكمل فيها' if go_on else 'تقعد مفتوحة لين يخلص أو يسكرها')); threading.Thread(target=srv.serve_forever, daemon=True).start()
    for _ in range(50 if then else 650 if go_on or after else 0):   # الصفحة اللي تنطر رجعت؟ ما نفتح ثانية (كروم يبطّئ التبويب المخفي لدقيقة، والفيديو ياخذ أكثر)
        if S.get('hit') or S['done'] or go_on and S['job']['state'] != 'busy': break
        time.sleep(.1)
    if '--no-open' not in a and not ((then or go_on or after) and (S.get('hit') or S['done'])): show(url)
    tick = time.time()
    while True:
        time.sleep(1); now = time.time()
        if now - tick > 5: S['seen'] = now   # الجهاز كان نايم: المستخدم ما سكّر الصفحة، فنبدي المهلة من يديد
        tick = now
        if S['done'] and S['job']['state'] != 'busy': time.sleep(1.5); break
        if mode == 'start' and rj(pf, {}).get('run', RUN) != RUN: say('انفتحت صفحة أحدث لنفس المشروع، فهذي وقفت.'); break
        if mode == 'studio' and S['job']['state'] != 'busy' and rj(sf, {}).get('run', RUN) != RUN: say('انفتحت صفحة أحدث لنفس المشروع، فهذي وقفت.'); break
        if mode == 'studio' and S['job'].get('what') == 'video' and S['job']['state'] in ('done', 'error') and not S.get('told'): S['told'] = True; S['seen'] = time.time()
        if S['job']['state'] != 'busy' and time.time() - S['seen'] > 240:
            say(('the page was closed before finishing' if not S.get('told') else 'the page was closed') + unsent(P, mode)); break


if __name__ == '__main__': main()
