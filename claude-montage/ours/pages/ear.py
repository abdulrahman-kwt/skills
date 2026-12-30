#!/usr/bin/env python3
"""ملاحظة بالصوت ← كتابة (منا). يحمّل موديل السمع والمستخدم قاعد يتكلم، وينطر سطر فيه مكان الملف، ويطبع النتيجة JSON."""
import json, sys, whisper, torch

name = sys.argv[1]
try:
    dev = 'mps' if torch.backends.mps.is_available() else 'cuda' if torch.cuda.is_available() else 'cpu'
    m = whisper.load_model(name, device=dev)
except Exception:
    dev = 'cpu'; m = whisper.load_model(name, device=dev)
f = sys.stdin.readline().strip()
if not f: sys.exit()   # ألغى التسجيل
hear = lambda: m.transcribe(f, language='ar', beam_size=5, fp16=dev != 'cpu', condition_on_previous_text=False)
try: r = hear()
except Exception:
    if dev == 'cpu': raise
    dev = 'cpu'; m = whisper.load_model(name, device=dev); r = hear()
s = [x for x in r['segments'] if x['no_speech_prob'] < .8]; n = sum(x['end'] - x['start'] for x in s) or 1
print(json.dumps({'text': ' '.join(x['text'].strip() for x in s), 'sure': round(sum(x['avg_logprob'] * (x['end'] - x['start']) for x in s) / n, 2)}))
