/* Rayz OS · BackupManager: snapshots versionados de la memoria/artefactos (últimos N) con restauración */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};

  class BackupManager {
    constructor(storage, memory, logger, max = 10) {
      this.s = storage; this.memory = memory; this.log = logger; this.max = max;
    }

    snapshot(label = 'auto') {
      const list = this.s.get('backups', []);
      const snap = { id: 'b' + Date.now().toString(36), t: Date.now(), label, data: this.memory.export() };
      list.push(snap);
      while (list.length > this.max) list.shift();
      this.s.set('backups', list);
      this.log.info('Rayz OS: backup "' + label + '" guardado (' + snap.id + ', ' + Object.keys(snap.data.artifacts).length + ' artefactos)');
      return snap.id;
    }

    list() { return this.s.get('backups', []).map(b => ({ id: b.id, t: b.t, label: b.label })); }

    restore(id) {
      const snap = this.s.get('backups', []).find(b => b.id === id);
      if (!snap) { this.log.error('Rayz OS: backup no encontrado: ' + id); return false; }
      this.memory.import(snap.data);
      this.log.warn('Rayz OS: memoria restaurada desde ' + id);
      return true;
    }
  }

  R.BackupManager = BackupManager;
})();
