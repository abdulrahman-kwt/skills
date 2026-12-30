/* كروم أحياناً يشغّل محدّث Google بالخلفية، والمحدّث يمسك أنبوب كروم حتى بعد ما كروم يتسكر، فـnode ما يطلع والفيديو يعلق.
   هني: أول ما كروم يتسكر نفك أنابيبه. ينحط بـNODE_OPTIONS من mm.py، فملفات ماجد تقعد مثل ما هي. */
const cp = require('child_process'), spawn = cp.spawn;
cp.spawn = function (cmd, ...a) {
  const c = spawn.call(this, cmd, ...a);
  if (/chrome|chromium|msedge/i.test(String(cmd))) c.once('exit', () => { setTimeout(() => { for (const s of c.stdio || []) if (s) s.destroy(); }, 1000).unref(); });
  return c;
};
require('module').syncBuiltinESMExports();
