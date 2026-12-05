/* Rayz OS · Validator: revisa la salida de cada IA antes de aceptarla.
   Si no hay código, no compila (sintaxis) o usa eval(), se rechaza y la tarea pasa a otra IA. */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};

  class Validator {
    constructor(analyzer) { this.analyzer = analyzer; }

    extractBlocks(text) {
      const re = /```(\w*)\n([\s\S]*?)```/g;
      const out = [];
      let m;
      while ((m = re.exec(text || ''))) out.push({ lang: m[1], code: m[2] });
      return out;
    }

    check(task, text) {
      const blocks = this.extractBlocks(text);
      if (!blocks.length) return { ok: false, code: '', issues: ['sin bloque de código'] };
      const js = blocks.filter(b => !b.lang || /^(js|javascript)$/i.test(b.lang));
      const code = (js.length ? js : [blocks[0]]).map(b => b.code).join('\n\n');
      const rep = this.analyzer.analyze(code, task.title);
      const crit = rep.findings.filter(x => x.sev === 'critical');
      if (crit.length) return { ok: false, code, issues: crit.map(x => x.rule + ': ' + x.msg) };
      return { ok: true, code, issues: rep.findings.filter(x => x.sev === 'major').map(x => x.rule + ': ' + x.msg) };
    }
  }

  R.Validator = Validator;
})();
