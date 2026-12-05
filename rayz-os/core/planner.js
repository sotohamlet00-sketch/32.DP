/* Rayz OS · Planner: divide un objetivo grande en tareas pequeñas con dependencias.
   Cada paso: [título, dominio, [índices de dependencias]] */
(function () {
  const R = globalThis.RayzOS = globalThis.RayzOS || {};

  const TEMPLATES = [
    { re: /colisi|collision|hitbox/i, steps: [
      ['Estructuras AABB/círculo y API pública de colisiones', 'logic'],
      ['Broad-phase con spatial hash', 'optimization', [0]],
      ['Narrow-phase y vector de penetración', 'physics', [0]],
      ['Resolución de contactos y respuesta', 'physics', [2]],
      ['Tests unitarios de colisiones', 'testing', [1, 3]],
      ['Integración en el bucle de Engine32DP', 'refactor', [4]]] },
    { re: /fisica|física|physics|gravedad/i, steps: [
      ['Cuerpo rígido, masa y velocidad (integrador)', 'physics'],
      ['Gravedad, fricción y límites', 'math', [0]],
      ['Optimización del paso de simulación', 'optimization', [1]],
      ['Tests de estabilidad numérica', 'testing', [1]]] },
    { re: /render|dibuj|sprite|pixel|3d|shader|iluminaci/i, steps: [
      ['Diseño del pipeline de render 2D/3D', 'graphics'],
      ['Batching de sprites y atlas', 'optimization', [0]],
      ['Rasterizado 3D por software (z-sort/z-buffer)', 'graphics', [0]],
      ['Iluminación plana y paletas', 'graphics', [2]],
      ['Pruebas de rendimiento de render', 'testing', [1, 3]]] },
    { re: /\bui\b|interfaz|menu|menú|editor|panel/i, steps: [
      ['Maquetación y componentes de la interfaz', 'ui'],
      ['Estado y eventos de la interfaz', 'logic', [0]],
      ['Accesibilidad y modo móvil', 'ui', [0]],
      ['Documentación de uso', 'docs', [1, 2]]] },
    { re: /audio|sonido|musica|música|sfx/i, steps: [
      ['Motor de audio WebAudio (buses y mezcla)', 'logic'],
      ['Sintetizador chiptune simple', 'math', [0]],
      ['Pruebas de latencia y memoria', 'testing', [0]]] },
    { re: /input|control|teclado|touch|gamepad/i, steps: [
      ['Capa unificada de entrada (teclado/touch/gamepad)', 'logic'],
      ['Mapeo de acciones configurable', 'refactor', [0]],
      ['Pruebas de entrada', 'testing', [1]]] }
  ];

  const GENERIC = [
    ['Diseñar API y estructuras de datos', 'logic'],
    ['Implementar el núcleo', 'logic', [0]],
    ['Optimizar las rutas críticas', 'optimization', [1]],
    ['Pruebas unitarias', 'testing', [1]],
    ['Documentación breve', 'docs', [2, 3]]
  ];

  class Planner {
    constructor(opts = {}) { this.maxLines = opts.maxLines || 60; }

    buildPrompt(goal, title, domain) {
      return 'Objetivo global: ' + goal + '\n' +
        'Tarea concreta: ' + title + '\n' +
        'Especialidad: ' + domain + '\n' +
        'Restricciones: JavaScript ES2020 sin dependencias, motor 32.DP (canvas 640x360), ' +
        'máximo ' + this.maxLines + ' líneas. Responde con UN bloque ```js y 2 líneas de explicación.';
    }

    plan(goal) {
      const tpl = TEMPLATES.find(t => t.re.test(goal));
      const steps = tpl ? tpl.steps : GENERIC;
      const base = Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
      return steps.map((s, i) => ({
        id: base + '-' + i, goal, title: s[0], domain: s[1],
        deps: (s[2] || []).map(j => base + '-' + j),
        prompt: this.buildPrompt(goal, s[0], s[1]), priority: 5
      }));
    }
  }

  R.Planner = Planner;
})();
