/* Rayz OS · TaskQueue: cola con prioridades y dependencias.
   Estados: pending | running | done | failed | blocked */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};

  class TaskQueue {
    constructor() { this.tasks = []; this.byId = new Map(); this.seq = 0; }

    add(t) {
      const task = {
        status: 'pending', attempts: 0, tried: [], output: null, assignedTo: null,
        history: [], deps: [], priority: 5, createdAt: Date.now(), seq: ++this.seq, ...t
      };
      this.tasks.push(task);
      this.byId.set(task.id, task);
      return task;
    }

    // siguiente tarea ejecutable: pendiente, con dependencias cumplidas, mayor prioridad primero
    next(now = Date.now()) {
      const ready = this.tasks.filter(t =>
        t.status === 'pending' && (!t.notBefore || now >= t.notBefore) &&
        t.deps.every(d => { const x = this.byId.get(d); return x && x.status === 'done'; }));
      ready.sort((a, b) => b.priority - a.priority || a.seq - b.seq);
      return ready[0] || null;
    }

    // si una dependencia falló, la tarea dependiente queda bloqueada
    markBlocked() {
      let changed = false;
      for (const t of this.tasks) {
        if (t.status === 'pending' && t.deps.some(d => { const x = this.byId.get(d); return x && (x.status === 'failed' || x.status === 'blocked'); })) {
          t.status = 'blocked'; changed = true;
        }
      }
      return changed;
    }

    counts() {
      const c = { pending: 0, running: 0, done: 0, failed: 0, blocked: 0 };
      this.tasks.forEach(t => { c[t.status]++; });
      return c;
    }
    hasWork() { return this.tasks.some(t => t.status === 'pending' || t.status === 'running'); }
    retryFailed() { this.tasks.forEach(t => { if (t.status === 'failed' || t.status === 'blocked') { t.status = 'pending'; t.attempts = 0; t.tried = []; } }); }
  }

  R.TaskQueue = TaskQueue;
})();
