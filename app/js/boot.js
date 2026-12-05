/* Arranque: motor + Rayz OS + pestañas */
(function () {
  const DP = globalThis.DP, $ = DP.$;
  const canvas = $('#screen');
  const rayz = new RayzOS.RayzOS();
  const settings = rayz.storage.get('settings', { mock: true, mode: 'mid', dither: true });
  rayz.registry.mock = settings.mock !== false;
  const ctx = { canvas, rayz, settings, engine: new Engine32DP(canvas) };
  DP.ctx = ctx;

  DP.saveSettings = () => rayz.storage.set('settings', ctx.settings);

  // Código fuente del motor (para editor y Testlering)
  DP.getEngineSource = async () => {
    if (DP.engineSource) return DP.engineSource;
    try { const r = await fetch('js/engine.js'); if (r.ok) return (DP.engineSource = await r.text()); } catch (_) { /* file:// */ }
    return (DP.engineSource = 'globalThis.Engine32DP = ' + ctx.engine.constructor.toString() + ';');
  };

  // Cabecera: modo de color y dither
  const sel = $('#colorMode'), dith = $('#dither');
  sel.value = settings.mode || 'mid';
  dith.checked = settings.dither !== false;
  const applyHeader = () => { ctx.engine.setMode(sel.value); ctx.engine.dither = dith.checked; };
  DP.applyHeader = applyHeader;
  sel.onchange = () => { settings.mode = sel.value; DP.saveSettings(); applyHeader(); };
  dith.onchange = () => { settings.dither = dith.checked; DP.saveSettings(); applyHeader(); };
  applyHeader();
  DP.setColorMode = m => { sel.value = m; sel.onchange(); };

  // Pestañas
  document.querySelectorAll('#tabs button').forEach(b => { b.onclick = () => DP.showTab(b.dataset.tab); });

  // FPS / info
  setInterval(() => {
    const e = ctx.engine;
    $('#fps').textContent = e.stats.fps + ' fps · ' + e.stats.frameMs.toFixed(1) + ' ms';
    $('#stageInfo').textContent = '640x360 · ' + e.colorCount + ' colores · ' + e.stats.entities + ' entidades · v' + Engine32DP.VERSION;
  }, 500);

  DP.initConsole(ctx);
  DP.initCode(ctx);
  DP.initTest(ctx);
  DP.initApis(ctx);
  DP.initGames(ctx);
  DP.initMake(ctx);

  ctx.engine.start();
  rayz.start();
})();
