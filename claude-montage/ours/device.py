"""فروق الأجهزة بمكان واحد (منا): الماك والويندوز ولينكس. الويندوز تجريبي: انكتب من الماك وما انجرب على جهاز فعلي."""
import os, sys, time
from pathlib import Path

WIN = sys.platform == 'win32'


def chrome():
    """مكان كروم (نفس الأماكن اللي يدوّر فيها تجهيز ماجد)، أو None."""
    if WIN: L = [Path(d) / 'Google' / 'Chrome' / 'Application' / 'chrome.exe' for d in (os.environ.get(k) for k in ('ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA')) if d]
    elif sys.platform == 'darwin': L = [d / 'Google Chrome.app' / 'Contents' / 'MacOS' / 'Google Chrome' for d in (Path('/Applications'), Path.home() / 'Applications')]
    else: L = [Path(p) for p in ('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser')]
    return next((p for p in L if p.is_file()), None)


def ready():
    """أول ما تشتغل الأداة: البرامج اللي توها نزلت تنشاف حتى لو المحادثة مفتوحة من قبل، والعربي ما ينكسر على الويندوز."""
    have = os.environ.get('PATH', '').split(os.pathsep)
    if WIN:
        if not sys.flags.utf8_mode:
            import subprocess
            sys.exit(subprocess.run([sys.executable, '-X', 'utf8', *sys.argv], env=dict(os.environ, PYTHONUTF8='1', PYTHONIOENCODING='utf-8')).returncode)
        import winreg
        for root, key in ((winreg.HKEY_LOCAL_MACHINE, r'SYSTEM\CurrentControlSet\Control\Session Manager\Environment'), (winreg.HKEY_CURRENT_USER, 'Environment')):
            try:
                with winreg.OpenKey(root, key) as k: more = os.path.expandvars(winreg.QueryValueEx(k, 'Path')[0]).split(os.pathsep)
            except OSError: continue
            have += [d for d in more if d and d not in have]
    else:
        for d in ('/usr/local/bin', '/opt/homebrew/bin'):
            if Path(d).is_dir() and d not in have: have.insert(0, d)
    os.environ['PATH'] = os.pathsep.join(have)
    if not os.environ.get('CHROME') and chrome(): os.environ['CHROME'] = str(chrome())


def grab(f, wait):
    """يقفل الملف. مقفول من برنامج ثاني: wait=False يرمي OSError على طول، وTrue ينطر لين يفضى."""
    if not WIN:
        import fcntl
        return fcntl.flock(f, fcntl.LOCK_EX | (0 if wait else fcntl.LOCK_NB))
    import msvcrt
    while True:
        f.seek(0)
        try: return msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            if not wait: raise
            time.sleep(1)
