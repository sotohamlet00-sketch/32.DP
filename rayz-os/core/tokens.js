/* Rayz OS · TokenBudget: presupuesto local de tokens por IA + clasificación de errores de API */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};

  class TokenBudget {
    constructor(registry, logger) {
      this.registry = registry; this.log = logger;
      // límite de sesión por IA (ajústalo a tu plan real)
      this.limits = { claude: 150000, grok: 150000, gemini: 200000, deepseek: 200000, perplexity: 100000, chatgpt: 150000 };
      this.used = {};
    }
    estimate(text) { return Math.ceil((text || '').length / 3.6); }
    remaining(id) { return Math.max(0, (this.limits[id] || 100000) - (this.used[id] || 0)); }
    canAfford(id, n) { return this.remaining(id) >= n; }
    spend(id, n) { this.used[id] = (this.used[id] || 0) + n; }
    // 0.15..1: penaliza a las IAs con poco presupuesto en el ranking
    factor(id) { return Math.max(0.15, Math.min(1, this.remaining(id) / (this.limits[id] || 1))); }
    resetAll() { this.used = {}; }

    // quota (sin tokens/saldo) | rate (demasiadas peticiones) | auth | server | network | unknown
    static classify(err) {
      const s = err && err.status;
      const m = ((err && err.message) || '').toLowerCase();
      if (s === 402 || /quota|insufficient|credit|billing|exceeded your|out of tokens|token limit|balance/.test(m)) return 'quota';
      if (s === 429 || /rate.?limit|too many requests/.test(m)) return 'rate';
      if (s === 401 || s === 403 || /api key|unauthorized|permission denied|invalid x-api-key/.test(m)) return 'auth';
      if (s >= 500 || /overloaded|unavailable|internal server/.test(m)) return 'server';
      if (s === 0 || /network|failed to fetch|timeout|econn|enotfound/.test(m)) return 'network';
      return 'unknown';
    }
  }

  R.TokenBudget = TokenBudget;
})();
