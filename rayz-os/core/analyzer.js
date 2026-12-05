/* Rayz OS · StaticAnalyzer: análisis estático heurístico (sin dependencias) para JS.
   Lo usan Testlering (motor) y el Validator (salidas de las IAs). */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};

  const FN_RE = /(\bfunction\b[^(]*\(|=>\s*\{|^\s*(?:static\s+|async\s+|get\s+|set\s+)*[A-Za-z_$][\w$]*\s*\([^)]*\)\s*\{)/;
  const CTRL_RE = /^\s*(if|for|while|switch|catch|else|return|do)\b/;
  const LOOP_RE = /^\s*(for|while)\b.*\{\s*$/;

  class StaticAnalyzer {
    analyze(code, name = 'code') {
      const f = [];
      const lines = String(code).split('\n');
      const add = (sev, rule, line, msg) => f.push({ sev, rule, line, msg, file: name });

      try { new Function(code); }       // solo parsea, no ejecuta
      catch (e) { add('critical', 'syntax', 0, 'Error de sintaxis: ' + e.message); }

      let depth = 0, functions = 0, maxFnLen = 0;
      const fnStack = [], loopStack = [];

      lines.forEach((ln, i) => {
        const n = i + 1, t = ln.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) {
          if (/TODO|FIXME|HACK/.test(t)) add('minor', 'todo', n, 'Pendiente: ' + t.slice(0, 60));
          return;
        }
        const clean = ln.replace(/(['"`])(?:\\.|(?!\1).)*\1/g, '""').replace(/\/\/.*$/, '');

        if (/\beval\s*\(/.test(clean)) add('critical', 'eval', n, 'Uso de eval()');
        if (/\bnew Function\s*\(/.test(clean)) add('major', 'new-function', n, 'new Function() dinámico');
        if (/\bvar\s+[\w$]/.test(clean)) add('minor', 'var', n, 'Usar let/const en vez de var');
        if (/console\.(log|debug)\s*\(/.test(clean)) add('minor', 'console', n, 'console.log olvidado');
        if (/[^=!<>]==[^=]/.test(clean)) add('minor', 'loose-eq', n, 'Igualdad laxa (==)');
        if (/catch\s*(\([^)]*\))?\s*\{\s*\}/.test(clean)) add('major', 'empty-catch', n, 'catch vacío: oculta errores');
        if (ln.length > 180) add('minor', 'long-line', n, 'Línea de más de 180 caracteres');

        const opens = (clean.match(/\{/g) || []).length;
        const closes = (clean.match(/\}/g) || []).length;

        if (LOOP_RE.test(clean)) {
          loopStack.push(depth);
          if (loopStack.length >= 3) add('major', 'nested-loops', n, 'Bucles anidados (3 o más niveles)');
        }
        if (opens > closes && FN_RE.test(clean) && !CTRL_RE.test(clean)) {
          fnStack.push({ depth, start: n });
          functions++;
        }

        depth += opens - closes;

        while (loopStack.length && depth <= loopStack[loopStack.length - 1]) loopStack.pop();
        while (fnStack.length && depth <= fnStack[fnStack.length - 1].depth) {
          const fn = fnStack.pop();
          const len = n - fn.start + 1;
          if (len > maxFnLen) maxFnLen = len;
          if (len > 80) add('major', 'long-function', fn.start, 'Función de ' + len + ' líneas (>80)');
        }
      });

      return { findings: f, metrics: { lines: lines.length, functions, maxFnLen } };
    }
  }

  R.StaticAnalyzer = StaticAnalyzer;
})();
