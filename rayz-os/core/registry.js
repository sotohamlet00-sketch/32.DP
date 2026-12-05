/* Rayz OS · Registry: mapa de especialización de las IAs + salud/cooldown/permisos.
   skills: 0..10 por dominio. Editable: es el "mapa de qué IA es mejor para qué". */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};

  const DOMAINS = ['logic', 'physics', 'optimization', 'ui', 'graphics', 'math', 'refactor', 'testing', 'docs', 'research'];
  const PROFILES = {
    claude:     { name: 'Claude',     model: 'claude-sonnet-5-5', skills: { logic: 10, refactor: 10, testing: 9, physics: 8, math: 8, docs: 8, optimization: 7, ui: 7, graphics: 6, research: 5 } },
    grok:       { name: 'Grok',       model: 'grok-4',            skills: { optimization: 10, physics: 8, math: 8, graphics: 8, logic: 7, research: 7, refactor: 6, testing: 6, ui: 6, docs: 5 } },
    gemini:     { name: 'Gemini',     model: 'gemini-2.5-pro',    skills: { ui: 10, graphics: 10, docs: 8, research: 8, logic: 7, math: 7, refactor: 6, testing: 6, physics: 6, optimization: 6 } },
    deepseek:   { name: 'DeepSeek',   model: 'deepseek-chat',     skills: { math: 10, physics: 9, optimization: 8, logic: 8, refactor: 7, testing: 7, graphics: 5, docs: 5, ui: 4, research: 4 } },
    perplexity: { name: 'Perplexity', model: 'sonar-pro',         skills: { research: 10, docs: 8, logic: 4, math: 4, optimization: 4, testing: 4, ui: 4, refactor: 3, physics: 3, graphics: 3 } },
    chatgpt:    { name: 'ChatGPT',    model: 'gpt-4o',            skills: { docs: 9, ui: 8, logic: 8, testing: 8, refactor: 8, graphics: 7, math: 7, physics: 6, optimization: 6, research: 6 } }
  };

  class Registry {
    constructor(logger, storage) {
      this.log = logger; this.storage = storage;
      this.mock = true;            // true = simulación (no gasta tokens reales ni exige claves)
      this.persistKeys = true;     // el daemon lo pone a false (claves por variables de entorno)
      this.p = {};
      const saved = storage ? storage.get('registry', {}) : {};
      for (const id in PROFILES) {
        const s = saved[id] || {};
        this.p[id] = {
          id, name: PROFILES[id].name, skills: { ...PROFILES[id].skills },
          model: s.model || PROFILES[id].model,
          enabled: s.enabled !== false, permitted: !!s.permitted, key: s.key || '',
          status: 'ready', cooldownUntil: 0, fails: 0, ok: 0, lastError: null
        };
      }
    }

    persist() {
      if (!this.storage) return;
      const o = {};
      for (const id in this.p) {
        const p = this.p[id];
        o[id] = { model: p.model, enabled: p.enabled, permitted: p.permitted, key: this.persistKeys ? p.key : '' };
      }
      this.storage.set('registry', o);
    }

    list() { return Object.values(this.p); }
    get(id) { return this.p[id]; }
    setKey(id, k) { this.p[id].key = (k || '').trim(); this.persist(); }
    setPermission(id, v) { this.p[id].permitted = !!v; this.persist(); }
    grantAll() { this.list().forEach(p => { p.permitted = true; }); this.persist(); this.log.ok('Rayz OS: permisos globales CONCEDIDOS a todas las IAs'); }
    revokeAll() { this.list().forEach(p => { p.permitted = false; }); this.persist(); this.log.warn('Rayz OS: permisos revocados'); }
    hasCredentials(id) { return this.mock || !!this.p[id].key; }

    isUsable(id, now = Date.now()) {
      const p = this.p[id];
      return p.enabled && p.permitted && this.hasCredentials(id) &&
        p.status !== 'exhausted' && p.status !== 'auth-error' && now >= p.cooldownUntil;
    }

    markOk(id) { const p = this.p[id]; p.ok++; p.fails = Math.max(0, p.fails - 1); p.status = 'ready'; p.lastError = null; }

    markFail(id, kind, msg, cooldownMs) {
      const p = this.p[id];
      p.fails++; p.lastError = kind + ': ' + String(msg).slice(0, 160);
      if (kind === 'quota') { p.status = 'exhausted'; p.cooldownUntil = Date.now() + cooldownMs; }
      else if (kind === 'auth') { p.status = 'auth-error'; p.cooldownUntil = Infinity; }
      else { p.status = 'cooldown'; p.cooldownUntil = Date.now() + cooldownMs; }
    }

    reset(id) { const p = this.p[id]; p.status = 'ready'; p.cooldownUntil = 0; p.fails = 0; p.lastError = null; }

    // recupera IAs cuyo enfriamiento terminó
    refresh(now = Date.now()) {
      for (const p of this.list()) {
        if ((p.status === 'cooldown' || p.status === 'exhausted') && now >= p.cooldownUntil) {
          p.status = 'ready';
          this.log.info('Rayz OS: ' + p.name + ' vuelve a estar disponible');
        }
      }
    }
  }

  R.DOMAINS = DOMAINS;
  R.PROFILES = PROFILES;
  R.Registry = Registry;
})();
