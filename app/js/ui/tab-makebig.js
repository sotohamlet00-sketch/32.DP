/* Pestaña MakeBig: creador de juegos. Solo se desbloquea si el motor actual superó Testlering. */
(function () {
  const DP = globalThis.DP, $ = DP.$;

  DP.initMake = function (ctx) {
    const locked = $('#makeLocked'), form = $('#makeForm');

    async function refresh() {
      const st = DP.testState();
      let ok = !!(st && st.passed);
      if (ok) {                       // el aprobado solo vale para el código exacto que se testeó
        const src = await DP.getEngineSource();
        ok = st.hash === DP.hash(src);
      }
      locked.hidden = ok; form.hidden = !ok;
    }
    refresh();
    document.addEventListener('dp:teststate', refresh);
    $('#makeGo').onclick = () => DP.showTab('test');

    const cfg = () => ({
      title: $('#mName').value.trim() || 'Mi juego',
      template: $('#mTpl').value,
      gravity: +$('#mGrav').value || 900,
      speed: +$('#mSpeed').value || 140,
      colorMode: $('#mColor').value,
      engine: 'Engine32DP ' + Engine32DP.VERSION
    });

    $('#mPreview').onclick = () => {
      const c = cfg();
      ctx.engine.loadGame(c);
      DP.setColorMode(c.colorMode);
      DP.toast('Previsualizando: ' + c.title);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    $('#mSave').onclick = () => {
      const c = cfg();
      DP.download(c.title.replace(/\W+/g, '_') + '.game.json', JSON.stringify(c, null, 2), 'application/json');
    };
    $('#mRayz').onclick = () => {
      const c = cfg();
      DP.submitGoal('Crear juego "' + c.title + '" plantilla ' + c.template + ' con controles y colisiones');
      DP.toast('Meta enviada a Rayz OS');
    };
  };
})();
