/* ==================================================================
   RAYZ OS · Orquestador (el cerebro)
   - Divide metas en tareas pequeñas (Planner) y las encola (TaskQueue)
   - Asigna cada tarea a la IA más especialista y sana (Router = score)
   - Detecta fallos / falta de tokens, los registra y hace FAILOVER
     a la siguiente IA especialista disponible
   - Valida salidas (Validator), guarda contexto (ContextMemory)
     y hace backups automáticos (BackupManager)
   ================================================================== */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};

  const LABEL = {
    logic: 'Lógica', physics: 'Física', optimization: 'Optimización', ui: 'UI', graphics: 'Gráficos',
    math: 'Matemáticas', refactor: 'Refactor', testing: 'Testing', docs: 'Documentación', research: 'Investigación'
  };
  const short = s => String(s).replace(/\s+/g, ' ').slice(0, 110);

  class RayzOS {
    constructor(opts = {}) {
      this.storage = opts.storage || new R.Storage('rayz');
      this.log = opts.logger || new R.Logger();
      this.registry = new R.Registry(this.log, this.storage);
      this.budget = new R.TokenBudget(this.registry, this.log);
      this.queue = new R.TaskQueue();
      this.memory = new R.ContextMemory(this.storage, this.log);
      this.analyzer = new R.StaticAnalyzer();
      this.validator = new R.Validator(this.analyzer);
      this.backup = new R.BackupManager(this.storage, this.memory, this.log);
      this.planner = new R.Planner({ maxLines: 60 });
      this.cfg = {
        concurrency: 2, maxAttempts: 6, tickMs: 300, backupEvery: 5, maxOutputTokens: 1500,
        cooldown: { rate: 15000, network: 8000, server: 30000, unknown: 20000, quota: 3600000 },
        ...(opts.cfg || {})
      };
      this.running = false; this.paused = false; this.inflight = 0;
      this.doneSinceBackup = 0; this._timer = null; this._noAiLogged = false; this._idleLogged = true;
      this.listeners = new Set();
    }

    /* ---------- ciclo de vida ---------- */
    onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    _emit() { this.listeners.forEach(fn => { try { fn(); } catch (_) { /* listener roto */ } }); }
    start() {
      if (this.running) return;
      this.running = true;
      this.log.ok('Rayz OS: daemon iniciado (concurrencia ' + this.cfg.concurrency + ', modo ' + (this.registry.mock ? 'simulación' : 'real') + ')');
      this._loop();
    }
    stop() { this.running = false; clearTimeout(this._timer); this.log.warn('Rayz OS: daemon detenido'); this._emit(); }
    pause() { this.paused = true; this.log.warn('Rayz OS: en pausa'); this._emit(); }
    resume() { this.paused = false; this.log.info('Rayz OS: reanudado'); this._emit(); }

    /* ---------- entrada de trabajo ---------- */
    submitGoal(goal, opts = {}) {
      const tasks = this.planner.plan(goal);
      tasks.forEach(t => { if (opts.priority) t.priority = opts.priority; this.queue.add(t); });
      this.memory.decide('Objetivo: ' + goal);
      this.log.info('Rayz OS: objetivo "' + goal + '" dividido en ' + tasks.length + ' tareas pequeñas');
      tasks.forEach((t, i) => this.log.info('   ' + (i + 1) + '. [' + LABEL[t.domain] + '] ' + t.title));
      this._idleLogged = false;
      this._emit();
      return tasks;
    }

    submitTasks(list, goal = 'Correcciones') {
      const base = Date.now().toString(36);
      const added = list.map((x, i) => {
        const domain = x.domain || 'logic';
        const title = x.title + (x.detail ? ' — ' + x.detail : '');
        return this.queue.add({
          id: base + '-f' + i, goal, title: x.title, domain, deps: [], priority: x.priority || 6,
          prompt: this.planner.buildPrompt(goal, title, domain)
        });
      });
      this.log.info('Rayz OS: ' + added.length + ' tareas recibidas de "' + goal + '"');
      this._idleLogged = false;
      this._emit();
      return added;
    }

    /* ---------- bucle y despacho ---------- */
    _loop() {
      if (!this.running) return;
      try { if (!this.paused) this._tick(); }
      catch (e) { this.log.error('Rayz OS: error interno: ' + e.message); }
      this._timer = setTimeout(() => this._loop(), this.cfg.tickMs);
    }

    _tick() {
      const now = Date.now();
      this.registry.refresh(now);
      // detección proactiva: presupuesto local de tokens agotado
      for (const p of this.registry.list()) {
        if (p.status === 'ready' && p.enabled && this.budget.remaining(p.id) < this.cfg.maxOutputTokens) {
          this.registry.markFail(p.id, 'quota', 'presupuesto de tokens agotado', this.cfg.cooldown.quota);
          this.log.error('Rayz OS: ' + p.name + ' sin tokens (presupuesto local agotado). Marcado como agotado.');
        }
      }
      if (this.queue.markBlocked()) this._emit();

      while (this.inflight < this.cfg.concurrency) {
        const t = this.queue.next(now);
        if (!t) break;
        let ranked = this.rank(t);
        // si ya probamos a todas las IAs usables, empezamos otra ronda (hasta maxAttempts)
        if (!ranked.length && t.tried.length && this._anyUsable(now) && t.attempts < this.cfg.maxAttempts) {
          t.tried = [];
          ranked = this.rank(t);
        }
        if (!ranked.length) {
          if (t.attempts >= this.cfg.maxAttempts) { this._fail(t, 'sin IAs disponibles tras ' + t.attempts + ' intentos'); continue; }
          if (!this._noAiLogged) {
            this._noAiLogged = true;
            this.log.warn('Rayz OS: ninguna IA disponible ahora (permisos, claves, cooldown o tokens). Tareas en espera.');
          }
          break;
        }
        this._noAiLogged = false;
        this._dispatch(t, ranked);
      }
    }

    _anyUsable(now) { return this.registry.list().some(p => this.registry.isUsable(p.id, now)); }

    score(id, task) {
      const p = this.registry.get(id);
      return (p.skills[task.domain] || 1) * this.budget.factor(id) / (1 + p.fails * 0.25);
    }

    // IAs candidatas ordenadas: especialidad × presupuesto restante ÷ fallos recientes
    rank(task) {
      const now = Date.now();
      const need = this.budget.estimate(task.prompt) + this.cfg.maxOutputTokens;
      return this.registry.list().map(p => p.id)
        .filter(id => this.registry.isUsable(id, now) && !task.tried.includes(id) && this.budget.canAfford(id, need))
        .map(id => ({ id, score: this.score(id, task) }))
        .sort((a, b) => b.score - a.score);
    }

    _dispatch(t, ranked) {
      const pid = ranked[0].id, p = this.registry.get(pid);
      t.status = 'running'; t.assignedTo = pid; t.attempts++; this.inflight++;
      const waiting = ranked.slice(1, 3).map(r => this.registry.get(r.id).name);
      this.log.info((t.attempts > 1 ? 'Rayz OS FAILOVER: ' : 'Rayz OS: ') + p.name + ' asignado a ' + LABEL[t.domain] + ' → ' + t.title +
        (waiting.length ? '. ' + waiting.join(', ') + ' en espera (respaldo)' : ''));
      this._emit();
      this._run(t, pid).finally(() => { this.inflight--; this._emit(); });
    }

    async _run(t, pid) {
      const p = this.registry.get(pid);
      const prompt = this.memory.contextFor(t) + '\n\n' + t.prompt;
      const est = this.budget.estimate(prompt);
      const t0 = Date.now();
      try {
        const res = await R.Providers.call(pid,
          { key: p.key, model: p.model, useMock: this.registry.mock || !p.key },
          prompt, { maxTokens: this.cfg.maxOutputTokens });
        const used = res.tokens || (est + this.budget.estimate(res.text));
        this.budget.spend(pid, used);

        const v = this.validator.check(t, res.text);
        if (!v.ok) {
          t.tried.push(pid);
          t.history.push({ pid, result: 'invalid', issues: v.issues });
          p.fails++;
          this.log.warn('Rayz OS: salida de ' + p.name + ' rechazada (' + short(v.issues.join('; ')) + '). Reasignando.');
          this._retryOrFail(t);
          return;
        }
        this.registry.markOk(pid);
        this.memory.addArtifact(t, v.code, p.name);
        t.output = v.code; t.status = 'done';
        t.history.push({ pid, result: 'ok', tokens: used, ms: Date.now() - t0 });
        this.log.ok('Rayz OS: ✔ "' + t.title + '" completada por ' + p.name + ' (' + used + ' tokens, ' + (Date.now() - t0) + ' ms)');
        this._afterDone();
      } catch (e) {
        const kind = R.TokenBudget.classify(e);
        this.registry.markFail(pid, kind, e.message, this.cfg.cooldown[kind] || this.cfg.cooldown.unknown);
        t.tried.push(pid);
        t.history.push({ pid, result: 'error', kind, msg: e.message });
        this.log.error('Rayz OS: ✖ ' + p.name + ' falló [' + kind + ']: ' + short(e.message) +
          (kind === 'quota' ? ' → SIN TOKENS: marcado agotado' : kind === 'auth' ? ' → clave inválida: desactivado' : ' → en enfriamiento'));
        this._retryOrFail(t);
      }
    }

    _retryOrFail(t) {
      if (t.attempts >= this.cfg.maxAttempts) { this._fail(t, 'máximo de intentos'); return; }
      t.status = 'pending';
      t.notBefore = Date.now() + 400;
      const next = this.rank(t);
      if (next.length) this.log.warn('Rayz OS: "' + t.title + '" se reasignará a ' + this.registry.get(next[0].id).name + ' (mejor especialista disponible en ' + LABEL[t.domain] + ')');
    }

    _fail(t, why) {
      t.status = 'failed';
      this.log.error('Rayz OS: ✖✖ tarea "' + t.title + '" FALLÓ definitivamente (' + why + ')');
      this._emit();
    }

    _afterDone() {
      if (++this.doneSinceBackup >= this.cfg.backupEvery) { this.doneSinceBackup = 0; this.backup.snapshot('auto'); }
      if (!this.queue.hasWork() && !this._idleLogged) {
        this._idleLogged = true;
        const c = this.queue.counts();
        this.log.ok('Rayz OS: cola vacía · ' + c.done + ' completadas, ' + c.failed + ' fallidas, ' + c.blocked + ' bloqueadas');
        this.backup.snapshot('fin-de-cola');
      }
    }

    status() {
      return {
        running: this.running, paused: this.paused, inflight: this.inflight, mock: this.registry.mock,
        counts: this.queue.counts(),
        providers: this.registry.list().map(p => ({ id: p.id, name: p.name, status: p.status, enabled: p.enabled, permitted: p.permitted, fails: p.fails, ok: p.ok, tokensLeft: this.budget.remaining(p.id), lastError: p.lastError })),
        tasks: this.queue.tasks.map(t => ({ id: t.id, title: t.title, domain: t.domain, status: t.status, by: t.assignedTo, attempts: t.attempts }))
      };
    }
  }

  R.RayzOS = RayzOS;
})();
