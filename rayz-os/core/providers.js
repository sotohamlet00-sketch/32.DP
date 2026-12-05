/* Rayz OS · Providers: adaptadores HTTP de las 6 IAs + simulador (mock) con inyección de fallos.
   Los nombres de modelo son editables en la pestaña APIs: compruébalos en la documentación de cada proveedor. */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  async function http(url, opts) {
    let r;
    try { r = await fetch(url, opts); }
    catch (e) { const x = new Error('network: ' + e.message); x.status = 0; throw x; }
    const txt = await r.text();
    let j = null;
    try { j = JSON.parse(txt); } catch (_) { /* no era JSON */ }
    if (!r.ok) {
      const raw = j && ((j.error && (j.error.message || j.error)) || j.message);
      const e = new Error(typeof raw === 'string' ? raw : (raw ? JSON.stringify(raw) : txt.slice(0, 200)));
      e.status = r.status;
      throw e;
    }
    return j;
  }

  // ChatGPT, Grok, DeepSeek y Perplexity comparten formato "chat/completions"
  const oai = url => async (cfg, prompt, o) => {
    const j = await http(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.key },
      body: JSON.stringify({ model: cfg.model, max_tokens: o.maxTokens, messages: [{ role: 'system', content: o.system }, { role: 'user', content: prompt }] })
    });
    return { text: j.choices[0].message.content, tokens: (j.usage && j.usage.total_tokens) || 0 };
  };

  const ADAPTERS = {
    claude: async (cfg, prompt, o) => {
      const j = await http('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify({ model: cfg.model, max_tokens: o.maxTokens, system: o.system, messages: [{ role: 'user', content: prompt }] })
      });
      return { text: j.content.filter(b => b.type === 'text').map(b => b.text).join('\n'), tokens: j.usage ? j.usage.input_tokens + j.usage.output_tokens : 0 };
    },
    chatgpt: oai('https://api.openai.com/v1/chat/completions'),
    grok: oai('https://api.x.ai/v1/chat/completions'),
    deepseek: oai('https://api.deepseek.com/chat/completions'),
    perplexity: oai('https://api.perplexity.ai/chat/completions'),
    gemini: async (cfg, prompt, o) => {
      const j = await http('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(cfg.model) + ':generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: o.system }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: o.maxTokens }
        })
      });
      const parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
      return { text: (parts || []).map(p => p.text || '').join(''), tokens: j.usageMetadata ? j.usageMetadata.totalTokenCount : 0 };
    }
  };

  function mkErr(kind) {
    const map = {
      quota: [402, 'insufficient credit: token quota exceeded'],
      rate: [429, 'rate limit: too many requests'],
      auth: [401, 'invalid api key'],
      server: [503, 'service unavailable'],
      network: [0, 'network: failed to fetch']
    };
    const [status, msg] = map[kind] || [500, 'unknown error'];
    const e = new Error(msg); e.status = status; return e;
  }

  // Simulador: latencia realista, fallos aleatorios de rate-limit y fallos inyectables
  class Mock {
    constructor() { this.dead = new Set(); this.queued = []; this.rate = 0.06; this.minMs = 350; this.maxMs = 1100; }
    kill(id) { this.dead.add(id); }          // "sin tokens" permanente
    revive(id) { this.dead.delete(id); }
    failNext(id, kind) { this.queued.push({ id, kind }); }
    async call(id, prompt) {
      await sleep(this.minMs + Math.random() * (this.maxMs - this.minMs));
      const i = this.queued.findIndex(x => x.id === id);
      if (i >= 0) throw mkErr(this.queued.splice(i, 1)[0].kind);
      if (this.dead.has(id)) throw mkErr('quota');
      if (Math.random() < this.rate) throw mkErr('rate');
      const title = ((prompt.match(/Tarea concreta: (.*)/) || [])[1] || 'tarea');
      const words = title.replace(/[^a-z0-9áéíóúñ]+/gi, ' ').trim().split(' ').slice(0, 4);
      const fn = 'dp_' + words.map((w, k) => k ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()).join('').replace(/[^\w]/g, '');
      const text = '```js\nfunction ' + fn + '(ctx) {\n  // [simulado por ' + id + '] ' + title + '\n  const out = { ok: true, by: "' + id + '" };\n  return out;\n}\n```\nImplementación simulada por ' + id + '.';
      return { text, tokens: Math.ceil((prompt.length + text.length) / 3.6) };
    }
  }

  const SYSTEM_DEFAULT = 'Eres un ingeniero senior de motores de juego en JavaScript. Responde SOLO con un bloque de código y máximo 2 líneas de explicación.';

  R.Providers = {
    mock: new Mock(),
    async call(id, cfg, prompt, o = {}) {
      o = { system: SYSTEM_DEFAULT, maxTokens: 1500, timeoutMs: 60000, ...o };
      if (cfg.useMock) return this.mock.call(id, prompt, o);
      if (!ADAPTERS[id]) throw mkErr('unknown');
      let timer;
      const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(Object.assign(new Error('network: timeout'), { status: 0 })), o.timeoutMs); });
      try { return await Promise.race([ADAPTERS[id](cfg, prompt, o), timeout]); }
      finally { clearTimeout(timer); }
    }
  };
})();
