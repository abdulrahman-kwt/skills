# البرومبتات

البرومبتات بالإنجليزي لأن الموديلات تفهمها أحسن. غيّر اللي بين `{}` بس.

## 1) الصورة الأصلية (إذا ما عنده صورة)
```
Studio photo of {SUBJECT}, centered, the whole subject visible inside the frame, plain flat evenly lit {BG_COLOR} background with no vignette and no shadow gradient, soft even light, sharp, realistic, no text, no logos.
```
- `{SUBJECT}`: الشي نفسه، وبأي وضع. مثال: `a single adult man's open right hand, palm facing the camera, fingers spread`.
- `{BG_COLOR}`: لون سادة يفرق عن لون الجسم. مثال: `warm orange`.
- النسبة: `3:4` أو `4:3` حسب شكل الجسم.

## 2) نسخة الأشعة (الصورة الأصلية مرجع)
```
Edit the image in place. Do not move, resize or re-pose {SUBJECT_SHORT}: keep its exact silhouette, same position, same framing. Only change the rendering: turn it into an X-ray scan. The background becomes deep near-black navy. Inside the exact same outline the subject is translucent glowing blue-white like a radiograph, showing {INSIDE}. No text, no labels, no arrows, no logos.
```
- `{SUBJECT_SHORT}`: كلمة أو كلمتين. مثال: `the hand`.
- `{INSIDE}`: اللي تبيه يبين. كل ما كان أدق، طلع أحسن.
- **الموديل:** واحد يعدّل بمكانه، والنسبة `auto` (نفس نسبة الصورة). لا تختار نسبة ثانية.

### أمثلة `{INSIDE}` مجربة
- **إيد:** `all the bones: finger phalanges, metacarpals, wrist carpal bones, radius and ulna`
- **صبارة بحوض:** `a bright central core, water-storing tissue glowing soft blue, vertical ribs, and the roots visible inside the pot spreading through the soil`
- **يد ألعاب:** `its internals: green circuit board, a rectangular battery in the center, two round vibration motors in the grips, thumbstick mechanisms, wires and screws`
- **ساعة يد:** `the mechanical movement inside the case: brass gears, the mainspring barrel, the balance wheel, jewels and screws, and the crown stem`
- **سمچة:** `its skeleton: the skull with the eye socket, gill cover bones, the backbone, ribs, and the fin rays in the dorsal and tail fins`
- **بعير:** `its skeleton (skull, neck vertebrae, spine, ribs, pelvis, leg bones), the single hump filled with a large soft glowing yellow mass of fat, a red heart in the chest, a large stomach in the belly`

## ملاحظات
- لو الأشعة طلعت بوقفة ثانية، لا تعدّل البرومبت وايد. غيّر الموديل لواحد «تعديل بمكانه».
- لون شي معين داخل الأشعة (مثل الدهن أصفر) ينكتب بالبرومبت بوضوح.
- الأشعة رسم، مو أشعة حقيقية: ممكن عدد العظام أو شكلها يطلع غلط. لا تسمّي عظمة بعينها إلا إذا متأكد.
