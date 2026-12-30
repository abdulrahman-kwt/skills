#!/usr/bin/env python3
"""تنبيه «فيه نسخة جديدة» والتحديث (مالنا). يقرا رقم النسخة من GitHub بس، وما يرسل شي عن المستخدم. بدون نت يسكت.

  python3 ours/update.py          فيه أحدث؟ يطبع سطر حق كلود. ما فيه، أو ما فيه نت؟ ما يطبع شي
  python3 ours/update.py now      ينزّل الأحدث ويحطه بنفس المكان (بعد موافقة المستخدم). النسخة القديمة تنحفظ
  python3 ours/update.py later    المستخدم قال لا: ما نعيد عليه لين تنزل نسخة أحدث منها
"""
import json, os, re, shutil, subprocess, sys, tarfile, tempfile, time, zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent; HOME = Path.home() / '.claude-montage'; MEMO = HOME / 'update.json'
NEWEST = 'https://raw.githubusercontent.com/abdulrahman-kwt/skills/main/montage-version.json'   # ملف ثابت برا مجلد الأداة: فيه رقم النسخة واسم مجلدها، فاسم المجلد يقدر يتغير بنسخة ياية
FOLDER = 'claude-montage'
PACK = 'https://codeload.github.com/abdulrahman-kwt/skills/tar.gz/refs/heads/main'


def nums(s):
    """«2.1» و«2.1.0» نفس النسخة. أي شي مو رقم نسخة يرجع None."""
    s = (s or '').strip()
    if not re.fullmatch(r'\d{1,4}(\.\d{1,4}){0,3}', s): return None
    n = [int(x) for x in s.split('.')]; return tuple(n + [0] * (4 - len(n)))


def read(f):
    try: return Path(f).read_text(encoding='utf-8').strip()
    except (OSError, UnicodeDecodeError): return ''


def curl(url, wait, out=None):
    try: r = subprocess.run(['curl', '-fsSL', '-m', str(wait), '--proto', '=https'] + (['-o', str(out)] if out else []) + [url], capture_output=True, timeout=wait + 2)
    except (OSError, subprocess.SubprocessError): return None
    return r.stdout.decode('utf-8', 'replace') if r.returncode == 0 else None


def news(asked=False):
    """رقم النسخة الأحدث، أو None. asked = المستخدم هو اللي طلب التحديث، فـ«مو الحين» القديمة ما تنحسب."""
    global FOLDER
    try: j = json.loads(curl(NEWEST, 30 if asked else 4) or '{}'); new, fo = str(j.get('version') or '').strip(), str(j.get('folder') or 'claude-montage')
    except (ValueError, AttributeError, TypeError): return None
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,40}', fo): return None
    FOLDER = fo; a, b = nums(read(ROOT / 'ours' / 'VERSION')), nums(new)
    if not b or (a and b <= a): return None
    if not asked:
        try: no = nums(json.loads(read(MEMO) or '{}').get('no'))
        except (ValueError, AttributeError, TypeError): no = None
        if no and b <= no: return None
    return new


def plugin():
    """منصّبة بلوجن؟ يرجع اسم المتجر واسم البلوجن من مكانها."""
    p = ROOT.parts
    for i in range(len(p) - 4):
        if p[i:i + 2] == ('plugins', 'cache'): return p[i + 2], p[i + 3]


def now():
    new = news(True)
    if not new:
        return say('✅ عندك آخر نسخة.' if curl(NEWEST, 10) else '⚠️ ما قدرت أوصل GitHub. الأداة شغالة عادي، جرّب التحديث بعدين.')
    if plugin():
        m, n = plugin(); return say(f'الأداة منصّبة بلوجن. حدّثها بـ: claude plugin marketplace update {m} && claude plugin update {n}@{m}\nوبعدها المستخدم يفتح محادثة جديدة. ما عنده أمر claude؟ من برنامج كلود: Customize ← Plugins ← Update.')
    if any((d / '.git').exists() for d in (ROOT, ROOT.parent)): return say('هالمجلد منسوخ بـgit. حدّثه بـgit pull من مكانه.')
    HOME.mkdir(exist_ok=True); near = HOME
    if os.stat(HOME).st_dev != os.stat(ROOT).st_dev: near = ROOT.parent.parent / 'claude-montage-previous'; near.mkdir(exist_ok=True)   # الأداة بقرص ثاني: التبديل لازم يكون بنفس القرص
    old = near / 'previous'; tmp = Path(tempfile.mkdtemp(prefix='.claude-montage-', dir=near))
    try:
        say(f'⬇️ أنزّل النسخة {new} (حوالي 55 ميقا)…')
        if curl(PACK, 900, tmp / 'pack.tgz') is None: return say('⚠️ التنزيل ما كمل. نسختك الحالية ما تغيرت.', 1)
        try:
            with tarfile.open(tmp / 'pack.tgz') as t:
                ms = [m for m in t.getmembers() if m.name.split('/')[1:2] == [FOLDER] and (m.isfile() or m.isdir()) and '..' not in m.name.split('/') and not m.name.startswith('/')]
                t.extractall(tmp / 'x', ms, **({'filter': 'data'} if hasattr(tarfile, 'data_filter') else {}))   # بايثون الماك القديم ما يعرف filter
        except (tarfile.TarError, OSError, EOFError, zlib.error): return say('⚠️ الملف نزل ناقص. نسختك الحالية ما تغيرت.', 1)
        got = next((tmp / 'x').glob('*/' + FOLDER), None)
        if not got or nums(read(got / 'ours' / 'VERSION')) != nums(new) or not all((got / f).is_file() for f in ('SKILL.md', 'mm.py', 'ours/pages/server.py', 'majed/video-ad-editor/motion/render.js')):
            return say('⚠️ النسخة اللي نزلت مو كاملة. نسختك الحالية ما تغيرت.', 1)
        lib = Path('majed/video-ad-editor/node_modules')
        if (ROOT / lib).is_dir() and not (got / lib).exists(): shutil.copytree(ROOT / lib, got / lib, symlinks=True)
        to = ROOT if ROOT.name in (FOLDER, 'skill') or ROOT.parent.name != 'skills' else ROOT.parent / FOLDER   # اسم المجلد تغيّر بهالنسخة: الجديدة تنحط باسمها، والقديمة تنشال من جنبها
        if to != ROOT and to.exists(): return say(f'⚠️ فيه مجلد ثاني بنفس الاسم الجديد: {to}. انقله للزبالة (بعد موافقة المستخدم) وعيد الأمر. نسختك الحالية ما تغيرت.', 1)
        if old.exists(): shutil.rmtree(old)
        try: os.rename(ROOT, old)   # نقلة وحدة: يا تصير كلها يا ما يتغير شي
        except OSError: return say('⚠️ ما قدرت أبدّل المجلد (ممكن مستخدم الحين). سكّر صفحات الأداة وعيد الأمر. نسختك الحالية ما تغيرت.', 1)
        try: os.rename(got, to)
        except OSError: os.rename(old, ROOT); return say('⚠️ ما قدرت أحط النسخة الجديدة، ورجّعت نسختك مثل ما كانت.', 1)
        say(f'✅ صارت النسخة {new}. اقرا {to / "SKILL.md"} من جديد، وكمّل من الخطوة 0. (القديمة محفوظة بـ{old})')
    finally: shutil.rmtree(tmp, ignore_errors=True)


def later():
    new = news(True)
    if new: HOME.mkdir(exist_ok=True); MEMO.write_text(json.dumps({'no': new, 'at': int(time.time())}), encoding='utf-8')
    say('تمام، ما أذكّره فيها مرة ثانية.')


def say(m, code=0): print(m, flush=True); return code


if __name__ == '__main__':
    a = sys.argv[1:2]
    if a == ['now']: sys.exit(now())
    if a == ['later']: sys.exit(later())
    if a: sys.exit(__doc__)
    n = news()
    if n: print(f'🆕 فيه نسخة أحدث من الأداة: {n} (عنده {read(ROOT / "ours" / "VERSION") or "نسخة قديمة"}). اسأل المستخدم قبل ما تبدأ: أحدّثها لك الحين؟ (حوالي 55 ميقا، وفيديوهاتك ما تنلمس)\n   وافق: "{sys.executable}" "{Path(__file__).resolve()}" now\n   قال لا: نفس الأمر بـlater بدل now، وكمّل عادي')
