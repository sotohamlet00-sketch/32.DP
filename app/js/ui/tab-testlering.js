/* Pestaña Testlering: análisis estático + benchmark real, ritmado a 10 min (o acelerado) */
(function () {
  const DP = globalThis.DP, $ = DP.$;

  const DOMAIN_OF = {
    syntax: 'logic', eval: 'logic', 'empty-catch': 'logic', 'new-function': 'logic', leak: 'logic',
    perf: 'optimization', 'nested-loops': 'optimization', stress: 'optimization',
    'long-function': 'refactor', var: 'refactor', console: 'refactor', 'loose-eq': 'refactor',
    todo: 'refactor', 'long-line': 'refactor'
  };
  const PENALTY = { critical: 25, major: 8, minor: 1 };

  DP.initTest = function (ctx) {
    let running = false;
    const bar = $('#tBar'), phaseEl = $('#tPhase'), repEl = $('#tReport'), runBtn = $('#tRun');

    // espera hasta 'ms' actualizando la barra de 'from' a 'to' (0..1)
    async function pace(ms, from, to) {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        const k = Math.min(1, (Date.now() - t0) / ms);
        bar.style.width = ((from + (to - from) * k) * 100).toFixed(1) + '%';
        await DP.sleep(120);
      }
      bar.style.width = (to * 100) + '%';
    }

    async function run() {
      if (running) return;
      running = true; runBtn.disabled = true; repEl.innerHTML = '';
      const total = +$('#tDur').value;
      const engine = ctx.engine;
      const wasRunning = engine.running, prevMode = engine.mode, saved = engine.entities.slice();
      engine.stop();
      const findings = [], metrics = {};
      const src = await DP.getEngineSource();

      const phases = [
        { name: 'Sintaxis y análisis estático', w: 2, fn: async () => {
          const rep = new RayzOS.StaticAnalyzer().analyze(src, 'engine.js');
          rep.findings.forEach(f => findings.push(f));
          Object.assign(metrics, rep.metrics);
        } },
        { name: 'Benchmark de render (4 modos de color)', w: 4, fn: async () => {
          metrics.bench = {};
          for (const m of Object.keys(Engine32DP.MODES)) {
            engine.setMode(m);
            await DP.sleep(10);
            const r = engine.benchmark(20);
            metrics.bench[m] = r;
            if (r.avgMs > 33) findings.push({ sev: 'major', rule: 'perf', line: 0, file: 'engine.js', msg: 'Modo ' + m + ': ' + r.avgMs.toFixed(1) + ' ms/frame (>33 ms)' });
          }
          engine.setMode(prevMode);
        } },
        { name: 'Estrés de entidades (300 rects)', w: 2, fn: async () => {
          for (let i = 0; i < 300; i++) engine.add({ type: 'rect', x: (i * 7) % 600, y: (i * 11) % 340, w: 12, h: 12, color: '#ff0066', layer: 1 });
          const r = engine.benchmark(15);
          metrics.stress = r;
          if (r.avgMs > 40) findings.push({ sev: 'major', rule: 'stress', line: 0, file: 'engine.js', msg: '300 entidades: ' + r.avgMs.toFixed(1) + ' ms/frame' });
          engine.entities = saved.slice();
        } },
        { name: 'Estabilidad de memoria', w: 1, fn: async () => {
          const before = engine.entities.length;
          for (let i = 0; i < 2000; i++) engine.remove(engine.add({ type: 'rect', x: 0, y: 0, w: 1, h: 1, color: '#000' }));
          if (engine.entities.length !== before) findings.push({ sev: 'critical', rule: 'leak', line: 0, file: 'engine.js', msg: 'Fuga de entidades al añadir/quitar' });
          metrics.heapMB = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null;
        } },
        { name: 'Compilando reporte', w: 1, fn: async () => {} }
      ];
      const sumW = phases.reduce((a, p) => a + p.w, 0);
      let acc = 0;
      for (const p of phases) {
        const share = p.w / sumW, t0 = Date.now();
        phaseEl.textContent = '⏳ ' + p.name + '…';
        bar.style.width = (acc * 100) + '%';
        try { await p.fn(); }
        catch (e) { findings.push({ sev: 'critical', rule: 'syntax', line: 0, file: 'engine.js', msg: 'Fallo en fase "' + p.name + '": ' + e.message }); }
        const left = total * share - (Date.now() - t0);
        await pace(Math.max(0, left), acc, acc + share);
        acc += share;
      }
      engine.entities = saved;
      engine.setMode(prevMode);
      if (wasRunning) engine.start();
      phaseEl.textContent = '✔ Testlering terminado.';
      report(findings, metrics, src);
      running = false; runBtn.disabled = false;
    }

    function report(findings, metrics, src) {
      const order = { critical: 0, major: 1, minor: 2 };
      findings.sort((a, b) => order[a.sev] - order[b.sev]);
      const cnt = { critical: 0, major: 0, minor: 0 };
      findings.forEach(f => cnt[f.sev]++);
      const score = Math.max(0, 100 - cnt.critical * PENALTY.critical - cnt.major * PENALTY.major - cnt.minor * PENALTY.minor);
      const passed = cnt.critical === 0 && score >= 70;

      const bench = metrics.bench ? Object.keys(metrics.bench).map(m => m + ' ' + metrics.bench[m].avgMs.toFixed(1) + 'ms').join(' · ') : '-';
      let html = '<div class="card"><b>Reporte · puntuación ' + score + '/100 ' +
        (passed ? '<span class="badge ok">APROBADO</span>' : '<span class="badge no">NO APROBADO</span>') + '</b>' +
        '<div class="muted small">Líneas: ' + metrics.lines + ' · funciones: ' + metrics.functions + ' · función más larga: ' + metrics.maxFnLen + ' líneas</div>' +
        '<div class="muted small">Render: ' + bench + '</div>' +
        (metrics.stress ? '<div class="muted small">Estrés: ' + metrics.stress.avgMs.toFixed(1) + ' ms/frame</div>' : '') +
        '<div class="muted small">Críticos ' + cnt.critical + ' · Mayores ' + cnt.major + ' · Menores ' + cnt.minor + '</div>';
      if (findings.length) {
        html += '<table><tr><th>Sev</th><th>Regla</th><th>Línea</th><th>Detalle</th></tr>' +
          findings.slice(0, 40).map(f => '<tr class="sev-' + f.sev + '"><td>' + f.sev + '</td><td>' + f.rule + '</td><td>' + (f.line || '-') + '</td><td>' + DP.esc(f.msg) + '</td></tr>').join('') +
          '</table>' + (findings.length > 40 ? '<div class="muted small">…y ' + (findings.length - 40) + ' más.</div>' : '');
      } else html += '<div class="sev-minor">Sin hallazgos.</div>';
      html += '<div id="tAsk"></div></div>';
      repEl.innerHTML = html;

      if (passed) DP.setTestState({ passed: true, score, hash: DP.hash(src), at: Date.now() });
      else DP.setTestState(null);

      if (findings.length) {
        $('#tAsk').innerHTML = '<hr><div>¿Enviar los ' + findings.length + ' hallazgos a las IAs (Rayz OS) para que los corrijan?</div>' +
          '<div class="row"><button id="tYes" class="primary">Sí, enviar</button><button id="tNo">No</button></div>';
        $('#tYes').onclick = () => {
          const groups = {};
          findings.forEach(f => { (groups[f.rule] = groups[f.rule] || []).push(f); });
          const tasks = Object.keys(groups).map(rule => ({
            title: 'Corregir "' + rule + '" (' + groups[rule].length + ' casos) en engine.js',
            detail: groups[rule].slice(0, 3).map(f => (f.line ? 'L' + f.line + ': ' : '') + f.msg).join(' | '),
            domain: DOMAIN_OF[rule] || 'refactor',
            priority: groups[rule][0].sev === 'critical' ? 9 : groups[rule][0].sev === 'major' ? 7 : 4
          }));
          DP.submitTasks(tasks, 'Mejoras de Testlering');
          $('#tAsk').innerHTML = '<div class="sev-minor">✔ ' + tasks.length + ' tareas enviadas a Rayz OS. Mira la consola.</div>';
        };
        $('#tNo').onclick = () => { $('#tAsk').innerHTML = '<div class="muted">No se envió nada.</div>'; };
      }
    }

    runBtn.onclick = run;
  };
})();
