/* معاينة اللون والخط (منا): ينحط قبل محرك ماجد داخل صفحة الاختيار، ويعطيه نفس project.json بس بلون المستخدم وخطه (نفس اللي تسويه look_ بـmm.py). ما يغيّر ملف. */
(() => {
  const q = new URLSearchParams(location.search), acc = q.get('acc'), font = q.get('font'), get = window.fetch.bind(window);
  window.fetch = async (u, ...a) => { const r = await get(u, ...a); if (!r.ok || !/\/proj\/project\.json/.test(String(u && u.url || u))) return r;
    const j = await r.json(); if (acc) j.palette = { ...j.palette, acc }; if (font) { j.fonts = { ...j.fonts, display: font, body: font, 'IBM Plex Sans Arabic': font };
      const X = { Alexandria: ['Alexandria', '100 900'], Changa: ['Changa', '200 800'], 'El Messiri': ['ElMessiri', '400 700'], 'Reem Kufi': ['ReemKufi', '400 700'], Marhey: ['Marhey', '300 700'] }[font];   // نفس FACES بـmm.py
      if (X) j.extraFonts = [...(j.extraFonts || []).filter(f => f.family !== font), { family: font, file: `../ours/shapes/fonts/${X[0]}.ttf`, weight: X[1] }]; }
    if (font === '') { j.fonts = { ...j.fonts }; for (const k of ['display', 'body', 'IBM Plex Sans Arabic']) delete j.fonts[k]; }   // رجع للخط الأصلي
    return new Response(JSON.stringify(j), { status: 200, headers: { 'content-type': 'application/json' } }); };
})();
