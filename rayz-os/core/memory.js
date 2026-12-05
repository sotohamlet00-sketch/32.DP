/* Rayz OS · ContextMemory: memoria de contexto del proyecto.
   Guarda resumen, decisiones y artefactos (código producido) y construye contexto recortado para cada tarea. */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};

  class ContextMemory {
    constructor(storage, logger) {
      this.s = storage; this.log = logger;
      const d = storage.get('memory', {}) || {};
      this.summary = d.summary || 'Proyecto 32.DP: motor pixel-art 2D/3D ultraligero, canvas 640x360, JavaScript sin dependencias.';
      this.decisions = d.decisions || [];
      this.artifacts = d.artifacts || {};
    }

    export() { return { summary: this.summary, decisions: this.decisions, artifacts: this.artifacts }; }
    import(d) {
      this.summary = d.summary; this.decisions = d.decisions || []; this.artifacts = d.artifacts || {};
      this.save();
    }
    save() { this.s.set('memory', this.export()); }

    decide(text) {
      this.decisions.push({ t: Date.now(), text });
      if (this.decisions.length > 40) this.decisions.shift();
      this.save();
    }

    addArtifact(task, code, by) {
      this.artifacts[task.id] = { title: task.title, domain: task.domain, goal: task.goal, by, code, t: Date.now() };
      this.compact();
      this.save();
    }

    // contexto para una tarea: resumen + últimas decisiones + resultados de sus dependencias, recortado a maxTokens
    contextFor(task, maxTokens = 1200) {
      let out = 'Contexto del proyecto:\n' + this.summary + '\n';
      const dec = this.decisions.slice(-5).map(d => '- ' + d.text);
      if (dec.length) out += 'Decisiones recientes:\n' + dec.join('\n') + '\n';
      for (const dep of task.deps || []) {
        const a = this.artifacts[dep];
        if (a) out += '\n[Resultado previo: ' + a.title + ']\n' + a.code + '\n';
      }
      const maxChars = Math.floor(maxTokens * 3.6);
      return out.length > maxChars ? out.slice(0, maxChars) + '\n…(contexto recortado)' : out;
    }

    // mantiene como máximo 'max' artefactos completos; los antiguos se reducen a su cabecera
    compact(max = 60) {
      const ids = Object.keys(this.artifacts).sort((a, b) => this.artifacts[a].t - this.artifacts[b].t);
      for (const id of ids.slice(0, Math.max(0, ids.length - max))) {
        const a = this.artifacts[id];
        if (!a.compacted) { a.code = a.code.split('\n').slice(0, 12).join('\n') + '\n// …compactado'; a.compacted = true; }
      }
    }
  }

  R.ContextMemory = ContextMemory;
})();
