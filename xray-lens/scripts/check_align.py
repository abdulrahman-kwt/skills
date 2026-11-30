#!/usr/bin/env python3
"""check_align.py — يفحص إن صورة الأشعة راكبة على الصورة الأصلية، ويجهّز الصورتين للعدسة.

  python3 check_align.py <photo> <xray> <out_dir>

يكتب بـ<out_dir>: photo.jpg و xray.jpg (نفس المقاس بالضبط) و grid.jpg (الأشعة وعليها شبكة من 0 لين 1 عشان تحدد مكان الأسامي) و check.jpg (4 أعمدة: الصورة، الأشعة، نص ونص، والثنتين شفافين فوق بعض)،
ويطبع JSON: لون خلفية كل صورة، وهل نسبة الصورتين وحدة.
السكربت ما يحكم على التطابق (جربنا القياس بالأرقام وطلع يغلط مع الظل والأشعة الشفافة). الحكم لعينك: افتح check.jpg.
يحتاج: pip install pillow numpy
"""
import sys, json, os
import numpy as np
from PIL import Image, ImageDraw

def bg_of(a):
    # الخلفية = وسيط شريط فوق وشريطين على الجنب (النص الفوقي)، عشان جسم يوصل لتحت ما يخرب اللون
    h, w, _ = a.shape; k = max(3, w // 40)
    return np.median(np.concatenate([a[:k].reshape(-1, 3), a[:h // 2, :k].reshape(-1, 3), a[:h // 2, -k:].reshape(-1, 3)]), axis=0)

def main():
    if len(sys.argv) < 4: print(__doc__); sys.exit(1)
    photo, xray, out = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(out, exist_ok=True)
    P = Image.open(photo).convert('RGB'); Xr = Image.open(xray).convert('RGB')
    same_ratio = abs(P.width / P.height - Xr.width / Xr.height) < 0.01
    W = min(P.width, 1600); H = round(P.height * W / P.width)
    P = P.resize((W, H), Image.LANCZOS); Xr = Xr.resize((W, H), Image.LANCZOS)
    sw = 400; sh = round(H * sw / W)
    a = np.asarray(P.resize((sw, sh))).astype(int); b = np.asarray(Xr.resize((sw, sh))).astype(int)
    bga, bgx = bg_of(a), bg_of(b)
    P.save(os.path.join(out, 'photo.jpg'), quality=93); Xr.save(os.path.join(out, 'xray.jpg'), quality=93)
    t = 420; th = round(H * t / W); p2, x2 = P.resize((t, th)), Xr.resize((t, th)); half = p2.copy(); half.paste(x2.crop((t // 2, 0, t, th)), (t // 2, 0))
    g = Image.new('RGB', (t * 4 + 30, th), 'black'); g.paste(p2, (0, 0)); g.paste(x2, (t + 10, 0)); g.paste(half, (2 * t + 20, 0)); g.paste(Image.blend(p2, x2, .5), (3 * t + 30, 0)); g.save(os.path.join(out, 'check.jpg'), quality=88)
    gr = Xr.resize((800, round(H * 800 / W))); d = ImageDraw.Draw(gr)
    for i in range(1, 10):
        x = gr.width * i / 10; y = gr.height * i / 10; d.line([(x, 0), (x, gr.height)], fill=(255, 220, 60), width=1); d.line([(0, y), (gr.width, y)], fill=(255, 220, 60), width=1); d.text((x + 3, 3), f'x {i / 10:.1f}', fill=(255, 255, 255)); d.text((3, y + 3), f'y {i / 10:.1f}', fill=(255, 255, 255))
    gr.save(os.path.join(out, 'grid.jpg'), quality=88)
    hx = lambda c: '#%02x%02x%02x' % tuple(int(round(v)) for v in c)
    print(json.dumps({'same_ratio': same_ratio, 'check': os.path.join(out, 'check.jpg'), 'photo_bg': hx(bga), 'xray_bg': hx(bgx), 'size': [W, H], 'out': out}, ensure_ascii=False))

if __name__ == '__main__': main()
