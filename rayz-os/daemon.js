#!/usr/bin/env node
/* Rayz OS · Daemon Node (segundo plano real)
   Uso:   node rayz-os/daemon.js                       -> sirve la app en http://localhost:8080/app/
          node rayz-os/daemon.js "Hacer colisiones"    -> además encola esa meta al arrancar
   Claves por variables de entorno (si no hay ninguna, arranca en modo simulación):
          ANTHROPIC_API_KEY XAI_API_KEY GEMINI_API_KEY DEEPSEEK_API_KEY PERPLEXITY_API_KEY OPENAI_API_KEY
   Endpoints: GET /rayz/status · GET /rayz/logs (SSE) · POST /rayz/goal {goal} · POST /rayz/tasks {tasks,goal} */
const http = require('http');
const fs = require('fs');
const path = require('path');

['storage', 'logger', 'registry', 'tokens', 'planner', 'queue', 'providers', 'memory', 'analyzer', 'backup', 'validator', 'orchestrator']
  .forEach(n => require('./core/' + n + '.js'));
const R = globalThis.RayzOS;

const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.PORT || 8080;
const ENV = { claude: 'ANTHROPIC_API_KEY', grok: 'XAI_API_KEY', gemini: 'GEMINI_API_KEY', deepseek: 'DEEPSEEK_API_KEY', perplexity: 'PERPLEXITY_API_KEY', chatgpt: 'OPENAI_API_KEY' };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

const rayz = new R.RayzOS();
rayz.registry.persistKeys = false;           // las claves NUNCA se escriben a disco
let real = 0;
for (const id in ENV) {
  const k = process.env[ENV[id]];
  if (k) { const p = rayz.registry.get(id); p.key = k; p.permitted = true; real++; }
}
rayz.registry.mock = real === 0;
if (rayz.registry.mock) rayz.registry.grantAll();

const clients = new Set();
rayz.log.on(e => {
  console.log(new Date(e.t).toISOString().slice(11, 19) + ' [' + e.level + '] ' + e.msg);
  clients.forEach(res => res.write('data: ' + JSON.stringify(e) + '\n\n'));
});

function readBody(req) {
  return new Promise(resolve => {
    let s = '';
    req.on('data', c => { s += c; if (s.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch (_) { resolve({}); } });
  });
}
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/rayz/status') return json(res, 200, rayz.status());
  if (url.pathname === '/rayz/logs') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    rayz.log.buf.forEach(e => res.write('data: ' + JSON.stringify(e) + '\n\n'));
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (url.pathname === '/rayz/goal' && req.method === 'POST') {
    const b = await readBody(req);
    if (!b.goal) return json(res, 400, { error: 'falta goal' });
    return json(res, 200, { tasks: rayz.submitGoal(String(b.goal)).length });
  }
  if (url.pathname === '/rayz/tasks' && req.method === 'POST') {
    const b = await readBody(req);
    if (!Array.isArray(b.tasks)) return json(res, 400, { error: 'falta tasks[]' });
    return json(res, 200, { tasks: rayz.submitTasks(b.tasks, b.goal).length });
  }
  // estáticos
  let p = url.pathname === '/' ? '/app/index.html' : decodeURIComponent(url.pathname);
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep) && file !== ROOT) { res.writeHead(403); return res.end('403'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log('Rayz OS daemon · http://localhost:' + PORT + '/app/  (' + (rayz.registry.mock ? 'MODO SIMULACIÓN' : real + ' IA(s) reales') + ')');
  rayz.start();
  if (process.argv[2]) rayz.submitGoal(process.argv.slice(2).join(' '));
});
process.on('SIGINT', () => { rayz.backup.snapshot('apagado'); process.exit(0); });
