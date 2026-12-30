#!/bin/bash
# تجهيز «موشن مقتطفات» (منا): قائمة وحدة فيها الموجود، واللي ينزل بروحه بعد الموافقة، واللي على المستخدم.
#   bash ours/setup.sh             يفحص بس، ما ينزّل شي (كود 0 جاهز · 10 ناقص)
#   bash ours/setup.sh --install   ينزّل الناقص بعد موافقة المستخدم (كود 11 = باقي شي)
# نفس برامج تجهيز ماجد (majed/…/00_setup.sh)، ومعاهم اللي ما يذكرهم: Homebrew وNode ونسخة بايثون وموديل السمع.
# الماك مجرب. الويندوز (Git Bash وwinget) ولينكس تجريبي: إذا شي وقف هناك، كلود يصلحه ويكمل.
case "$(uname -s)" in Darwin) OS=mac ;; MINGW*|MSYS*|CYGWIN*) OS=win ;; *) OS=linux ;; esac
export PYTHONUTF8=1 PYTHONIOENCODING=utf-8
if [ $OS = win ]; then
  [ -n "$USERPROFILE" ] && HOME="$(cygpath -u "$USERPROFILE")" && export HOME
  winpath(){ local p; p="$(powershell.exe -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')" 2>/dev/null | tr -d '\r')"; [ -n "$p" ] && export PATH="$PATH:$(cygpath -u -p "$p")"; }
  winpath   # اللي توه نزل ينشاف بدون ما يسكر المحادثة
fi
BINS="${MM_BINS-/opt/homebrew/bin /usr/local/bin}"
find_chrome(){
  [ -n "$CHROME" ] && { echo "$CHROME"; return; }
  if [ $OS = win ]; then set -- "${PROGRAMFILES:-C:/Program Files}/Google/Chrome/Application/chrome.exe" "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe" "$LOCALAPPDATA/Google/Chrome/Application/chrome.exe"
  elif [ $OS = linux ]; then set -- /usr/bin/google-chrome /usr/bin/google-chrome-stable /usr/bin/chromium /usr/bin/chromium-browser
  else set -- "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "$HOME/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"; fi
  for c in "$@"; do [ -f "$c" ] && { echo "$c"; return; }; done
}
for d in $BINS; do case ":$PATH:" in *":$d:"*) ;; *) [ -d "$d" ] && PATH="$d:$PATH" ;; esac; done; export PATH
NODES="$HOME/.video-ad-editor/node"; HERE="$(cd "$(dirname "$0")/.." && pwd)"; MODEL="$HOME/.cache/whisper/medium.pt"
have(){ command -v "$1" >/dev/null 2>&1; }

look(){
  AUTO=(); USER_=(); OK=(); GB=0; BREW=0
  PY=""; for p in python3 python $(for d in $BINS; do echo "$d/python3"; done) "$LOCALAPPDATA"/Programs/Python/Python3*/python.exe; do
    p="$(command -v "$p" 2>/dev/null)" || continue
    [ $OS = mac ] && [ "$p" = /usr/bin/python3 ] && ! xcode-select -p >/dev/null 2>&1 && continue      # بماك يديد هذا مو بايثون، بس يفتح نافذة تنزيل
    "$p" -c 'import sys; sys.exit(sys.version_info < (3, 11))' >/dev/null 2>&1 || continue
    [ -z "$PY" ] && PY="$p"
    "$p" -c 'import importlib.util as u, sys; sys.exit(not u.find_spec("whisper"))' 2>/dev/null && { PY="$p"; break; }
  done
  NEED=(); [ -n "$PY" ] && OK+=("Python") || NEED+=(python)
  have node && node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a==22&&b>=12)?0:1)' 2>/dev/null && OK+=("Node") || NEED+=(node)
  have ffmpeg && have ffprobe && OK+=("ffmpeg") || NEED+=(ffmpeg)
  if [ ${#NEED[@]} -gt 0 ]; then
    for n in "${NEED[@]}"; do case $n in
      python) AUTO+=("Python: اللغة اللي تشتغل فيها الأداة (أقل من 0.2 قيقا)");;
      node)   AUTO+=("Node: يشغّل رسم الموشن (أقل من 0.2 قيقا)");;
      ffmpeg) AUTO+=("ffmpeg: يفتح الفيديو ويطلّعه (أقل من 0.2 قيقا)");; esac; GB=$((GB+2)); done
    if [ $OS = win ]; then have winget || { BREW=1; USER_+=("App Installer (winget): منه تنزل باقي البرامج. يحدّثه من Microsoft Store، مجاني"); }
    elif [ $OS = linux ]; then :
    else have brew && OK+=("Homebrew") || { BREW=1; USER_+=("Homebrew: منه تنزل باقي البرامج. يفتح برنامج Terminal، يلصق هالسطر، ويكتب كلمة سر الماك (وتنزل معاه أدوات Apple، حوالي 1.5 قيقا على الجهاز):
      /bin/bash -c \"\$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)\""); GB=$((GB+15)); }; fi
  fi
  LIBS=(); for m in whisper:openai-whisper numpy:numpy cv2:opencv-python-headless scipy:scipy PIL:pillow; do
    [ -n "$PY" ] && "$PY" -c "import importlib.util as u, sys; sys.exit(not u.find_spec('${m%%:*}'))" 2>/dev/null || LIBS+=("${m##*:}"); done
  [ ${#LIBS[@]} -eq 0 ] && OK+=("مكتبات السمع والصور") || { AUTO+=("مكتبات السمع والصور (Whisper وأخواتها): يسمع الكلام ويعرف وقت كل كلمة (حوالي 0.8 قيقا)"); GB=$((GB+8)); }
  M=0; [ -f "$MODEL" ] && [ "$(wc -c < "$MODEL")" -gt 1400000000 ] && { M=1; OK+=("موديل السمع"); } || { AUTO+=("موديل السمع: الملف اللي يفهم العربي (1.4 قيقا)"); GB=$((GB+14)); }
  N=0; { [ -d "$HERE/majed/video-ad-editor/node_modules/puppeteer-core" ] || [ -d "$NODES/node_modules/puppeteer-core" ]; } && { N=1; OK+=("أداة الرسم"); } || AUTO+=("puppeteer-core: يخلي الأداة ترسم داخل كروم (صغير)")
  C=0; if [ -f "$(find_chrome)" ]; then C=1; OK+=("Google Chrome")
  elif [ $OS = win ] && have winget; then AUTO+=("Google Chrome: الأداة ترسم الموشن فيه وتفتح صفحاتها عليه"); else USER_+=("Google Chrome: الأداة ترسم الموشن فيه وتفتح صفحاتها عليه. ينزّله من https://www.google.com/chrome ويركبه بالجهاز")
  fi
}
show(){
  [ $OS != mac ] && echo "🧪 تجريبي على هالجهاز: الأداة مجربة على الماك، وهني كلود ينزّل الناقص ويضبط اللي يوقف معاه."
  local s; s="$(printf '%s، ' "${OK[@]}")"; [ ${#OK[@]} -gt 0 ] && echo "✅ الموجود: ${s%، }"
  [ ${#USER_[@]} -gt 0 ] && { echo; echo "👤 على المستخدم (كلود ما يقدر يسويها عنه):"; printf '  • %s\n' "${USER_[@]}"; }
  [ ${#AUTO[@]} -gt 0 ] && { echo; echo "⬇️ ينزل بروحه بعد موافقته:"; printf '  • %s\n' "${AUTO[@]}"; }
  [ $GB -gt 0 ] && { echo; echo "📦 المجموع على الجهاز: تقريباً $((GB/10)).$((GB%10)) قيقا"; }
  local free; free=$(df -k "$HOME" | awk 'NR==2{print int($4/1048576)}'); [ $((free*10)) -lt $((GB+50)) ] && echo "⚠️ الفاضي بالجهاز $free قيقا بس. قول له يفضّي مكان أول."
  [ $OS = mac ] && [ "$(uname -m)" = x86_64 ] && [ ${#LIBS[@]} -gt 0 ] && echo "⚠️ هذا ماك إنتل: مكتبة السمع ما عاد تنزل نسخ يديدة له، فممكن ما تركب. قول له قبل ما ينزّل شي."
}
done_(){ local p="$PY" h="$HERE"; [ $OS = win ] && { p="$(cygpath -m "$p")"; h="$(cygpath -m "$h")"; }; echo "✅ كل شي جاهز."; echo "   نادِ الأداة بـ: \"$p\" \"$h/mm.py\" …"; "$PY" "$h/ours/update.py" 2>/dev/null; return 0; }

look
if [ ${#AUTO[@]} -eq 0 ] && [ ${#USER_[@]} -eq 0 ]; then done_; exit 0; fi
if [ "$1" != --install ]; then show; exit 10; fi

[ $BREW = 1 ] && { echo "⏸ أول شي اللي على المستخدم، منه تنزل باقي البرامج:"; show; exit 11; }
BAD=(); LOG="$(mktemp)"
try(){ local n="$1"; shift; echo "⬇️ ${n}…"; "$@" >"$LOG" 2>&1 && echo "   ✓" || { BAD+=("$n"); echo "   ✗ ما نزل. آخر اللي قاله:"; tail -4 "$LOG" | sed 's/^/     /'; }; }
pip_(){ "$PY" -m pip install --user --break-system-packages "$@" || "$PY" -m pip install --user "$@"; }
wg(){ winget install --id "$1" -e --silent --accept-package-agreements --accept-source-agreements; }
if [ $OS = win ]; then
  for n in "${NEED[@]}"; do case $n in python) try Python wg Python.Python.3.13;; node) try Node wg OpenJS.NodeJS.LTS;; ffmpeg) try ffmpeg wg Gyan.FFmpeg;; esac; done
  [ $C = 0 ] && try "Google Chrome" wg Google.Chrome
  winpath
elif [ $OS = linux ]; then [ ${#NEED[@]} -gt 0 ] && BAD+=("${NEED[*]} (نزّلهم بمدير برامج لينكس عنده، مثل apt، وعيد الأمر)")
else for n in "${NEED[@]}"; do if brew list --formula "$n" >/dev/null 2>&1; then try "$n (تحديث)" brew upgrade "$n"; else try "$n" brew install "$n"; fi; done; fi
hash -r; look
if [ -n "$PY" ]; then
  B=(); W=0; for l in "${LIBS[@]}"; do [ "$l" = openai-whisper ] && W=1 || B+=("$l"); done
  [ ${#B[@]} -gt 0 ] && try "مكتبات الصور" pip_ --only-binary :all: "${B[@]}"
  [ $W = 1 ] && try "Whisper" pip_ openai-whisper
  [ $M = 0 ] && try "موديل السمع (1.4 قيقا، ياخذ وقته)" "$PY" -c 'import os, whisper; whisper._download(whisper._MODELS["medium"], os.path.expanduser("~/.cache/whisper"), False)'
fi
[ $N = 0 ] && have npm && try "puppeteer-core" npm install --silent --prefix "$NODES" puppeteer-core
imp(){ "$PY" -c 'import whisper, numpy, cv2, scipy, PIL'; }
look; [ $OS = win ] && [ -n "$PY" ] && [ ${#LIBS[@]} -eq 0 ] && ! imp >/dev/null 2>&1 && try "مكتبة مايكروسوفت اللي يحتاجها السمع (Visual C++)" wg Microsoft.VCRedist.2015+.x64
[ -n "$PY" ] && [ ${#LIBS[@]} -eq 0 ] && ! imp >"$LOG" 2>&1 && { BAD+=("فحص المكتبات"); tail -3 "$LOG"; }
if [ ${#AUTO[@]} -eq 0 ] && [ ${#USER_[@]} -eq 0 ] && [ ${#BAD[@]} -eq 0 ]; then done_; exit 0; fi
echo; echo "❌ باقي شي:"; [ ${#BAD[@]} -gt 0 ] && printf '  • ما نزل: %s\n' "${BAD[@]}"; show; exit 11
