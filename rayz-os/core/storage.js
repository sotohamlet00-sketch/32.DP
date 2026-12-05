/* Rayz OS · Storage: abstracción de persistencia (localStorage en navegador, ficheros en Node, memoria si no hay nada) */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};

  class Storage {
    constructor(ns = 'rayz') {
      this.ns = ns;
      this.mem = new Map();
      this.kind = 'mem';
      if (typeof localStorage !== 'undefined') {
        this.kind = 'local';
      } else if (typeof require !== 'undefined') {
        try {
          this.fs = require('fs');
          this.path = require('path');
          this.dir = this.path.join(process.cwd(), '.rayz-data');
          this.fs.mkdirSync(this.dir, { recursive: true });
          this.kind = 'fs';
        } catch (_) { this.kind = 'mem'; }
      }
    }

    _file(k) { return this.path.join(this.dir, this.ns + '_' + k.replace(/[^\w.-]/g, '_') + '.json'); }

    get(k, def = null) {
      try {
        let raw = null;
        if (this.kind === 'local') raw = localStorage.getItem(this.ns + ':' + k);
        else if (this.kind === 'fs') { const f = this._file(k); raw = this.fs.existsSync(f) ? this.fs.readFileSync(f, 'utf8') : null; }
        else raw = this.mem.has(k) ? this.mem.get(k) : null;
        return raw == null ? def : JSON.parse(raw);
      } catch (_) { return def; }
    }

    set(k, v) {
      const raw = JSON.stringify(v);
      try {
        if (this.kind === 'local') localStorage.setItem(this.ns + ':' + k, raw);
        else if (this.kind === 'fs') this.fs.writeFileSync(this._file(k), raw);
        else this.mem.set(k, raw);
      } catch (_) { this.mem.set(k, raw); }   // cuota llena: al menos en memoria
    }

    del(k) {
      try {
        if (this.kind === 'local') localStorage.removeItem(this.ns + ':' + k);
        else if (this.kind === 'fs') { const f = this._file(k); if (this.fs.existsSync(f)) this.fs.unlinkSync(f); }
      } catch (_) { /* nada */ }
      this.mem.delete(k);
    }
  }

  R.Storage = Storage;
})();
