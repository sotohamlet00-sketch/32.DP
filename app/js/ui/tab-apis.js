/* Pestaña APIs: claves, modelos, permisos y modo simulación */
(function () {
  const DP = globalThis.DP, $ = DP.$;
  const SK = { logic: 'lógica', physics: 'física', optimization: 'optimización', ui: 'UI', graphics: 'gráficos', math: 'mates', refactor: 'refactor', testing: 'tests', docs: 'docs', research: 'investigación' };

  DP.initApis = function (ctx) {
    const rayz = ctx.rayz, reg = rayz.registry, box = $('#apiList');
    const mock = $('#apiMock');
    mock.checked = reg.mock;

    function render() {
      box.innerHTML = reg.list().map(p => {
        const top = Object.entries(p.skills).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => SK[e[0]]).join(', ');
        return '<div class="card" data-id="' + p.id + '">' +
          '<div class="row"><b>' + DP.esc(p.name) + '</b>' +
          '<span class="badge ' + (p.permitted ? 'ok' : 'no') + '">' + (p.permitted ? 'permiso concedido' : 'sin permiso') + '</span></div>' +
          '<input type="password" class="k" placeholder="API key" autocomplete="off" value="' + DP.esc(p.key) + '">' +
          '<input class="m" title="modelo" value="' + DP.esc(p.model) + '">' +
          '<div class="row"><label><input type="checkbox" class="en" ' + (p.enabled ? 'checked' : '') + '> Activa</label>' +
          '<label><input type="checkbox" class="pm" ' + (p.permitted ? 'checked' : '') + '> Permitir a Rayz OS</label>' +
          '<button class="test">Probar</button></div>' +
          '<div class="muted small res"></div>' +
          '<div class="muted small">Especialista en: ' + top + '</div></div>';
      }).join('');
    }
    render();

    box.addEventListener('change', e => {
      const card = e.target.closest('.card'); if (!card) return;
      const p = reg.get(card.dataset.id);
      if (e.target.classList.contains('k')) reg.setKey(p.id, e.target.value);
      if (e.target.classList.contains('m')) { p.model = e.target.value.trim() || p.model; reg.persist(); }
      if (e.target.classList.contains('en')) { p.enabled = e.target.checked; reg.persist(); }
      if (e.target.classList.contains('pm')) { reg.setPermission(p.id, e.target.checked); render(); }
    });

    box.addEventListener('click', async e => {
      if (!e.target.classList.contains('test')) return;
      const card = e.target.closest('.card'), p = reg.get(card.dataset.id), out = card.querySelector('.res');
      out.textContent = 'Probando…';
      try {
        const useMock = reg.mock || !p.key;
        const r = await RayzOS.Providers.call(p.id, { key: p.key, model: p.model, useMock }, 'Responde solo: ok', { maxTokens: 20 });
        out.textContent = (useMock ? '[simulado] ' : '✔ ') + (r.text || '').slice(0, 60);
      } catch (err) {
        out.textContent = '✖ ' + RayzOS.TokenBudget.classify(err) + ': ' + err.message.slice(0, 120);
      }
    });

    $('#apiGrant').onclick = () => {
      if (!confirm('¿Conceder permiso a Rayz OS para usar TODAS las IAs activas de forma autónoma (puede gastar tokens/créditos)?')) return;
      reg.grantAll(); render(); DP.toast('Permisos globales concedidos');
    };
    $('#apiRevoke').onclick = () => { reg.revokeAll(); render(); DP.toast('Permisos revocados'); };
    mock.onchange = () => {
      reg.mock = mock.checked; ctx.settings.mock = mock.checked; DP.saveSettings();
      rayz.log.info('Rayz OS: modo ' + (reg.mock ? 'SIMULACIÓN (sin gastar tokens)' : 'REAL (usa tus claves)'));
    };
  };
})();
