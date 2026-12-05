/* Pestaña 32.DP: editor del motor, copiar/exportar y hot-reload */
(function () {
  const DP = globalThis.DP, $ = DP.$;

  DP.initCode = function (ctx) {
    const ed = $('#codeEditor');

    const load = async () => {
      DP.engineSource = null;
      ed.value = await DP.getEngineSource();
    };
    load();

    $('#codeReload').onclick = async () => { await load(); DP.toast('Código recargado'); };

    $('#codeCopy').onclick = async () => {
      try { await navigator.clipboard.writeText(ed.value); DP.toast('Copiado'); }
      catch (_) { ed.select(); document.execCommand('copy'); DP.toast('Copiado'); }
    };

    $('#codeDownload').onclick = () => DP.download('engine.js', ed.value, 'text/javascript');

    $('#codeDemo').onclick = () => { ctx.engine.loadDemo(); DP.toast('Escena demo'); };

    $('#codeApply').onclick = () => {
      let Cls;
      try {
        Cls = new Function(ed.value + '\n;return globalThis.Engine32DP;')();
        if (typeof Cls !== 'function') throw new Error('El código no define Engine32DP');
      } catch (e) {
        DP.toast('Error: ' + e.message);
        ctx.rayz.log.error('32.DP: hot-reload rechazado: ' + e.message);
        return;
      }
      const old = ctx.engine;
      const mode = old.mode, dither = old.dither;
      old.destroy();
      ctx.engine = new Cls(ctx.canvas);
      ctx.engine.setMode(mode);
      ctx.engine.dither = dither;
      ctx.engine.start();
      DP.engineSource = ed.value;
      DP.setTestState(null);   // el código cambió: hay que volver a pasar Testlering
      ctx.rayz.log.info('32.DP: motor recargado. Testlering invalidado.');
      DP.toast('Motor recargado');
    };
  };
})();
