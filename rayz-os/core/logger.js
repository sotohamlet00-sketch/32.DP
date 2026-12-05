/* Rayz OS · Logger: buffer circular + suscriptores (alimenta la consola visual y el SSE del daemon) */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};

  class Logger {
    constructor(max = 500) { this.max = max; this.buf = []; this.subs = new Set(); }
    on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
    log(level, msg, meta) {
      const e = { t: Date.now(), level, msg: String(msg), meta };
      this.buf.push(e);
      if (this.buf.length > this.max) this.buf.shift();
      this.subs.forEach(fn => { try { fn(e); } catch (_) { /* un suscriptor roto no tumba al resto */ } });
      return e;
    }
    info(m, x) { return this.log('info', m, x); }
    ok(m, x) { return this.log('ok', m, x); }
    warn(m, x) { return this.log('warn', m, x); }
    error(m, x) { return this.log('error', m, x); }
  }

  R.Logger = Logger;
})();
