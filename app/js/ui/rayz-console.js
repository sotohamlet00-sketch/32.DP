/* Consola visual de Rayz OS: logs en tiempo real, estado de IAs, envío de metas */
(function () {
  const DP = globalThis.DP, $ = DP.$;

  DP.initConsole = function (ctx) {
    const rayz = ctx.rayz;
    const logEl = $('#rzLog'), provEl = $('#rzProv');
    const fmt = t => new Date(t).toTimeString().slice(0, 8);

    const addLine = e => {
      const d = document.createElement('div');
      d.className = 'ln ' + e.level;
      d.innerHTML = '<span class="ts">' + fmt(e.t) + '</span> ' + DP.esc(e.msg);
      logEl.appendChild(d);
      while (logEl.childElementCount > 300) logEl.firstChild.remove();
      logEl.scrollTop = logEl.scrollHeight;
    };
    rayz.log.buf.forEach(addLine);
    let unsub = rayz.log.on(addLine);
    DP.daemon = false;

    function renderProviders() {
      const reg = rayz.registry;
      const chips = reg.list().map(p => {
        let st = p.status, cls = 'wait';
        if (!p.enabled) { st = 'off'; cls = ''; }
        else if (!p.permitted) { st = 'sin permiso'; cls = 'bad'; }
        else if (!reg.mock && !p.key) { st = 'sin clave'; cls = 'bad'; }
        else if (p.status === 'ready') cls = 'ready';
        else if (p.status === 'exhausted' || p.status === 'auth-error') cls = 'bad';
        const rem = Math.round(rayz.budget.remaining(p.id) / 1000);
        return '<span class="chip ' + cls + '">' + DP.esc(p.name) + ' · ' + st + ' · ' + rem + 'k</span>';
      }).join('');
      const c = rayz.queue.counts();
      provEl.innerHTML = chips + '<span class="chip">cola: ' + c.pending + ' pend · ' + c.running + ' act · ' + c.done + ' ok · ' + c.failed + ' fallo</span>';
      $('#rzState').textContent = DP.daemon ? '● daemon' : (rayz.paused ? '⏸ pausa' : rayz.running ? '● activo' : '○ detenido');
      $('#rzState').style.color = rayz.running && !rayz.paused ? 'var(--ok)' : 'var(--warn)';
    }
    rayz.onChange(renderProviders);
    setInterval(renderProviders, 1000);
    renderProviders();

    // API pública de la UI para enviar trabajo (local o daemon)
    const post = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    DP.submitGoal = goal => DP.daemon ? post('/rayz/goal', { goal }) : rayz.submitGoal(goal);
    DP.submitTasks = (tasks, goal) => DP.daemon ? post('/rayz/tasks', { tasks, goal }) : rayz.submitTasks(tasks, goal);

    const send = () => {
      const v = $('#rzGoal').value.trim();
      if (!v) return;
      DP.submitGoal(v);
      $('#rzGoal').value = '';
    };
    $('#rzSend').onclick = send;
    $('#rzGoal').onkeydown = e => { if (e.key === 'Enter') send(); };
    $('#rzPause').onclick = () => { rayz.paused ? rayz.resume() : rayz.pause(); renderProviders(); };
    $('#rzBackup').onclick = () => { const id = rayz.backup.snapshot('manual'); DP.toast('Backup ' + id); };
    $('#rzClear').onclick = () => { logEl.innerHTML = ''; };
    $('#rzFail').onclick = () => {
      RayzOS.Providers.mock.kill('claude');
      rayz.log.warn('Rayz OS [demo]: Claude simulado sin tokens. Las próximas tareas harán failover.');
    };

    // ¿Hay un daemon Node sirviendo esta página? Entonces las IAs trabajan en segundo plano real.
    if (location.protocol.startsWith('http')) {
      fetch('/rayz/status').then(r => r.ok ? r.json() : Promise.reject()).then(() => {
        DP.daemon = true;
        unsub(); rayz.stop();
        logEl.innerHTML = '';
        const es = new EventSource('/rayz/logs');
        es.onmessage = m => { try { addLine(JSON.parse(m.data)); } catch (_) { /* línea inválida */ } };
        ['rzPause', 'rzBackup', 'rzFail'].forEach(id => { $('#' + id).style.display = 'none'; });
        addLine({ t: Date.now(), level: 'ok', msg: 'Conectado al daemon Rayz OS (Node).' });
        renderProviders();
      }).catch(() => { /* sin daemon: modo en página */ });
    }
  };
})();
