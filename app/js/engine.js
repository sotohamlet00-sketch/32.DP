/* ==================================================================
   32.DP ENGINE v0.1 · motor pixel-art 2D/3D ultraligero
   Resolución interna 640x360 · escalado nearest-neighbor (CSS)
   Post-proceso: cuantización de paleta + dithering Bayer 4x4
   ================================================================== */
class Engine32DP {
  static W = 640;
  static H = 360;
  static VERSION = '0.1.0';
  // niveles por canal [R,G,B] -> colores totales = R*G*B
  static MODES = {
    low:   { name: 'Bajo',  levels: [4, 4, 2] },    //   32
    mid:   { name: 'Medio', levels: [4, 4, 4] },    //   64
    high:  { name: 'Alto',  levels: [8, 4, 4] },    //  128
    ultra: { name: 'Ultra', levels: [12, 13, 8] }   // 1248
  };
  static BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  static CUBE_V = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
  static CUBE_F = [
    { i: [0,1,2,3], n: [0,0,-1] }, { i: [5,4,7,6], n: [0,0,1] },
    { i: [4,0,3,7], n: [-1,0,0] }, { i: [1,5,6,2], n: [1,0,0] },
    { i: [3,2,6,7], n: [0,1,0] },  { i: [4,5,1,0], n: [0,-1,0] }
  ];

  constructor(canvas) {
    this.canvas = canvas;
    canvas.width = Engine32DP.W;
    canvas.height = Engine32DP.H;
    this.ctx = canvas.getContext('2d', { willReadFrequently: true });
    this.ctx.imageSmoothingEnabled = false;
    this.mode = 'mid';
    this.dither = true;
    this.entities = [];
    this.systems = [];
    this.keys = {};
    this.pointer = { x: 320, y: 180, down: false, tap: false };
    this.camera = { x: 0, y: 0, z: -6, fov: 280 };
    this.clearColor = '#101820';
    this.time = 0;
    this.running = false;
    this.stats = { fps: 0, frameMs: 0, entities: 0 };
    this._id = 0; this._last = 0; this._frames = 0; this._acc = 0;
    this._rgbCache = new Map();
    this._bindInput();
    this.loadDemo();
  }

  get colorCount() {
    const l = Engine32DP.MODES[this.mode].levels;
    return l[0] * l[1] * l[2];
  }
  setMode(m) { if (Engine32DP.MODES[m]) this.mode = m; }

  /* ---------- entrada ---------- */
  _bindInput() {
    if (typeof window === 'undefined') return;
    const c = this.canvas;
    const local = e => {
      const r = c.getBoundingClientRect();
      this.pointer.x = (e.clientX - r.left) * Engine32DP.W / r.width;
      this.pointer.y = (e.clientY - r.top) * Engine32DP.H / r.height;
    };
    this._h = {
      kd: e => { this.keys[e.key] = true; },
      ku: e => { this.keys[e.key] = false; },
      pd: e => { this.pointer.down = true; this.pointer.tap = true; local(e); },
      pm: e => local(e),
      pu: () => { this.pointer.down = false; }
    };
    window.addEventListener('keydown', this._h.kd);
    window.addEventListener('keyup', this._h.ku);
    c.addEventListener('pointerdown', this._h.pd);
    c.addEventListener('pointermove', this._h.pm);
    window.addEventListener('pointerup', this._h.pu);
  }
  destroy() {
    this.stop();
    if (!this._h || typeof window === 'undefined') return;
    window.removeEventListener('keydown', this._h.kd);
    window.removeEventListener('keyup', this._h.ku);
    this.canvas.removeEventListener('pointerdown', this._h.pd);
    this.canvas.removeEventListener('pointermove', this._h.pm);
    window.removeEventListener('pointerup', this._h.pu);
  }

  /* ---------- escena ---------- */
  add(e) {
    e.id = e.id || 'e' + (++this._id);
    if (e.layer === undefined) e.layer = 0;
    this.entities.push(e);
    return e;
  }
  remove(e) { const i = this.entities.indexOf(e); if (i >= 0) this.entities.splice(i, 1); }
  clear() { this.entities.length = 0; this.systems.length = 0; this.time = 0; }
  addSystem(fn) { this.systems.push(fn); }

  /* ---------- bucle ---------- */
  start() {
    if (this.running || typeof requestAnimationFrame === 'undefined') return;
    this.running = true;
    this._last = performance.now();
    const loop = now => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this._last) / 1000);
      this._last = now;
      const t0 = performance.now();
      this.update(dt);
      this.render();
      const ms = performance.now() - t0;
      this.stats.frameMs = this.stats.frameMs * 0.9 + ms * 0.1;
      this._frames++; this._acc += dt;
      if (this._acc >= 0.5) { this.stats.fps = Math.round(this._frames / this._acc); this._frames = 0; this._acc = 0; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  stop() { this.running = false; }

  update(dt) {
    this.time += dt;
    for (const s of this.systems) s(dt, this);
    this.pointer.tap = false;
    this.stats.entities = this.entities.length;
  }

  /* ---------- render ---------- */
  render() {
    const ctx = this.ctx, W = Engine32DP.W, H = Engine32DP.H;
    ctx.fillStyle = this.clearColor;
    ctx.fillRect(0, 0, W, H);
    const list = this.entities.slice().sort((a, b) => a.layer - b.layer);
    for (const e of list) this._draw(e);
    this.postProcess();
  }

  _draw(e) {
    const ctx = this.ctx;
    switch (e.type) {
      case 'gradient': {
        const a = this._rgb(e.top), b = this._rgb(e.bottom), H = Engine32DP.H;
        for (let y = 0; y < H; y += 2) {
          const t = y / H;
          ctx.fillStyle = `rgb(${(a[0] + (b[0] - a[0]) * t) | 0},${(a[1] + (b[1] - a[1]) * t) | 0},${(a[2] + (b[2] - a[2]) * t) | 0})`;
          ctx.fillRect(0, y, Engine32DP.W, 2);
        }
        break;
      }
      case 'rect':
        ctx.fillStyle = e.color; ctx.fillRect(e.x | 0, e.y | 0, e.w, e.h); break;
      case 'sprite':
        ctx.drawImage(this._sprite(e), e.x | 0, e.y | 0); break;
      case 'text':
        ctx.fillStyle = e.color || '#fff';
        ctx.font = (e.size || 10) + 'px monospace';
        ctx.textBaseline = 'top';
        ctx.fillText(e.text, e.x | 0, e.y | 0); break;
      case 'cube': this._drawCube(e); break;
    }
  }

  _sprite(e) {
    if (e._cache) return e._cache;
    const s = e.scale || 1, rows = e.rows;
    const c = document.createElement('canvas');
    c.width = rows[0].length * s; c.height = rows.length * s;
    const g = c.getContext('2d');
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const col = e.palette[row[x]];
        if (col) { g.fillStyle = col; g.fillRect(x * s, y * s, s, s); }
      }
    });
    e.w = c.width; e.h = c.height;
    return (e._cache = c);
  }

  _rgb(hex) {
    let v = this._rgbCache.get(hex);
    if (!v) {
      const n = parseInt(hex.slice(1), 16);
      v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      this._rgbCache.set(hex, v);
    }
    return v;
  }

  _drawCube(e) {
    const ctx = this.ctx, cam = this.camera, W = Engine32DP.W, H = Engine32DP.H;
    const cy = Math.cos(e.rotY), sy = Math.sin(e.rotY), cx = Math.cos(e.rotX), sx = Math.sin(e.rotX);
    const rot = (x, y, z) => {
      const X = x * cy + z * sy; let Z = -x * sy + z * cy;
      const Y = y * cx - Z * sx; Z = y * sx + Z * cx;
      return [X, Y, Z];
    };
    const half = e.size / 2;
    const V = Engine32DP.CUBE_V.map(v => {
      const r = rot(v[0] * half, v[1] * half, v[2] * half);
      return [r[0] + e.x - cam.x, r[1] + e.y - cam.y, r[2] + e.z - cam.z];
    });
    const base = this._rgb(e.color), L = [0.3, 0.6, -0.7];
    const faces = [];
    for (const f of Engine32DP.CUBE_F) {
      const n = rot(f.n[0], f.n[1], f.n[2]);
      const pts = f.i.map(i => V[i]);
      const cz = (pts[0][2] + pts[1][2] + pts[2][2] + pts[3][2]) / 4;
      const cxm = (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) / 4;
      const cym = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) / 4;
      if (n[0] * cxm + n[1] * cym + n[2] * cz >= 0) continue;   // backface
      if (pts.some(p => p[2] < 0.1)) continue;
      const shade = 0.3 + 0.7 * Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
      faces.push({ pts, z: cz, shade });
    }
    faces.sort((a, b) => b.z - a.z);
    for (const f of faces) {
      ctx.beginPath();
      f.pts.forEach((p, i) => {
        const px = W / 2 + p[0] * cam.fov / p[2], py = H / 2 - p[1] * cam.fov / p[2];
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = `rgb(${base[0] * f.shade | 0},${base[1] * f.shade | 0},${base[2] * f.shade | 0})`;
      ctx.fill();
    }
  }

  /* ---------- post-proceso: paleta limitada ---------- */
  postProcess() {
    const W = Engine32DP.W, H = Engine32DP.H;
    const img = this.ctx.getImageData(0, 0, W, H), d = img.data;
    const lv = Engine32DP.MODES[this.mode].levels;
    const L = [lv[0] - 1, lv[1] - 1, lv[2] - 1];
    const S = [255 / L[0], 255 / L[1], 255 / L[2]];
    const B = Engine32DP.BAYER, dith = this.dither;
    for (let y = 0, p = 0; y < H; y++) {
      for (let x = 0; x < W; x++, p += 4) {
        const t = dith ? B[((y & 3) << 2) | (x & 3)] / 16 - 0.5 : 0;
        for (let c = 0; c < 3; c++) {
          let i = Math.round((d[p + c] + t * S[c]) / S[c]);
          i = i < 0 ? 0 : i > L[c] ? L[c] : i;
          d[p + c] = i * S[c];
        }
      }
    }
    this.ctx.putImageData(img, 0, 0);
  }

  /* ---------- benchmark (usado por Testlering) ---------- */
  benchmark(frames = 20) {
    let total = 0, max = 0;
    for (let i = 0; i < frames; i++) {
      const t0 = performance.now();
      this.update(1 / 60);
      this.render();
      const ms = performance.now() - t0;
      total += ms; if (ms > max) max = ms;
    }
    return { avgMs: total / frames, maxMs: max };
  }

  /* ---------- escenas ---------- */
  loadDemo() {
    const W = Engine32DP.W, H = Engine32DP.H;
    this.clear();
    this.add({ type: 'gradient', layer: -10, top: '#0b1026', bottom: '#d9694a' });
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 40; i++) this.add({ type: 'rect', layer: -9, x: rnd() * W, y: rnd() * H * 0.6, w: 2, h: 2, color: '#fff6c9' });
    this.add({ type: 'rect', layer: -5, x: 0, y: 300, w: W, h: 60, color: '#2d6a4f' });
    const hero = this.add({
      type: 'sprite', layer: 5, x: 60, y: 276, scale: 3,
      rows: ['..aaaa..', '.abbbba.', '.abcbcba', '.abbbbba', '..abbba.', '.deaaed.', '.d.ee.d.', '..ee.ee.'],
      palette: { a: '#2b2d42', b: '#f2cc8f', c: '#e63946', d: '#3d405b', e: '#81b29a' }
    });
    const cube = this.add({ type: 'cube', layer: 0, x: 0, y: 0.4, z: 0, size: 2.2, rotX: 0.5, rotY: 0, color: '#4cc9f0' });
    this.add({ type: 'text', layer: 9, x: 8, y: 8, size: 12, text: '32.DP · demo 2D+3D', color: '#ffffff' });
    this.addSystem((dt, g) => {
      cube.rotY += dt * 0.9; cube.rotX += dt * 0.4;
      const sp = 140 * dt;
      if (g.keys.ArrowLeft || g.keys.a) hero.x -= sp;
      if (g.keys.ArrowRight || g.keys.d) hero.x += sp;
      if (g.keys.ArrowUp || g.keys.w) hero.y -= sp;
      if (g.keys.ArrowDown || g.keys.s) hero.y += sp;
      if (g.pointer.down) {
        hero.x += Math.sign(g.pointer.x - hero.x - 12) * Math.min(sp, Math.abs(g.pointer.x - hero.x - 12));
        hero.y += Math.sign(g.pointer.y - hero.y - 12) * Math.min(sp, Math.abs(g.pointer.y - hero.y - 12));
      }
      hero.x = Math.max(0, Math.min(W - 24, hero.x));
      hero.y = Math.max(0, Math.min(H - 24, hero.y));
    });
  }

  loadGame(cfg = {}) {
    const W = Engine32DP.W, H = Engine32DP.H;
    const tpl = cfg.template || 'platformer';
    const speed = +cfg.speed || 120, grav = +cfg.gravity || 900;
    this.clear();
    this.add({ type: 'gradient', layer: -10, top: '#1d2b53', bottom: '#7e8ab8' });
    const title = this.add({ type: 'text', layer: 9, x: 8, y: 8, size: 12, color: '#fff', text: cfg.title || 'Mi juego' });
    const HERO = {
      type: 'sprite', layer: 5, scale: 3,
      rows: ['..aaaa..', '.abbbba.', '.abcbcba', '.abbbbba', '..abbba.', '.deaaed.', '.d.ee.d.', '..ee.ee.'],
      palette: { a: '#2b2d42', b: '#f2cc8f', c: '#e63946', d: '#3d405b', e: '#81b29a' }
    };
    if (tpl === 'cube3d') {
      const cube = this.add({ type: 'cube', x: 0, y: 0, z: 0, size: 2.6, rotX: 0.4, rotY: 0, color: '#f72585' });
      this.addSystem(dt => { cube.rotY += dt * speed / 100; cube.rotX += dt * speed / 250; });
    } else if (tpl === 'topdown') {
      const hero = this.add({ ...HERO, x: 300, y: 160 });
      const coins = [];
      for (let i = 0; i < 8; i++) coins.push(this.add({ type: 'rect', layer: 2, x: 40 + i * 70, y: 60 + (i * 53) % 240, w: 10, h: 10, color: '#ffd166' }));
      let score = 0;
      this.addSystem((dt, g) => {
        const sp = speed * dt;
        if (g.keys.ArrowLeft || g.keys.a) hero.x -= sp;
        if (g.keys.ArrowRight || g.keys.d) hero.x += sp;
        if (g.keys.ArrowUp || g.keys.w) hero.y -= sp;
        if (g.keys.ArrowDown || g.keys.s) hero.y += sp;
        if (g.pointer.down) {
          hero.x += Math.sign(g.pointer.x - hero.x - 12) * Math.min(sp, Math.abs(g.pointer.x - hero.x - 12));
          hero.y += Math.sign(g.pointer.y - hero.y - 12) * Math.min(sp, Math.abs(g.pointer.y - hero.y - 12));
        }
        hero.x = Math.max(0, Math.min(W - 24, hero.x));
        hero.y = Math.max(0, Math.min(H - 24, hero.y));
        for (const c of coins.slice()) {
          if (hero.x < c.x + c.w && hero.x + 24 > c.x && hero.y < c.y + c.h && hero.y + 24 > c.y) {
            this.remove(c); coins.splice(coins.indexOf(c), 1); score++;
          }
        }
        title.text = (cfg.title || 'Mi juego') + ' · monedas ' + score;
      });
    } else {
      this.add({ type: 'rect', layer: -5, x: 0, y: 320, w: W, h: 40, color: '#2d6a4f' });
      const plats = [{ x: 120, y: 250, w: 120 }, { x: 300, y: 190, w: 120 }, { x: 470, y: 130, w: 120 }];
      plats.forEach(p => this.add({ type: 'rect', layer: -4, x: p.x, y: p.y, w: p.w, h: 10, color: '#8d6e63' }));
      const hero = this.add({ ...HERO, x: 30, y: 296 });
      let vy = 0;
      this.addSystem((dt, g) => {
        const sp = speed * dt;
        if (g.keys.ArrowLeft || g.keys.a) hero.x -= sp;
        if (g.keys.ArrowRight || g.keys.d) hero.x += sp;
        if (g.pointer.down) hero.x += Math.sign(g.pointer.x - hero.x - 12) * Math.min(sp, Math.abs(g.pointer.x - hero.x - 12));
        const prevBottom = hero.y + 24;
        vy += grav * dt;
        hero.y += vy * dt;
        let ground = hero.y + 24 >= 320;
        if (ground) hero.y = 296;
        for (const p of plats) {
          if (vy >= 0 && prevBottom <= p.y + 1 && hero.y + 24 >= p.y && hero.x + 24 > p.x && hero.x < p.x + p.w) {
            hero.y = p.y - 24; ground = true;
          }
        }
        if (ground) vy = 0;
        const jump = g.keys[' '] || g.keys.ArrowUp || g.keys.w || (g.pointer.tap && g.pointer.y < hero.y);
        if (jump && ground) vy = -Math.sqrt(2 * grav * 90);
        hero.x = Math.max(0, Math.min(W - 24, hero.x));
      });
    }
  }
}
if (typeof globalThis !== 'undefined') globalThis.Engine32DP = Engine32DP;
if (typeof module !== 'undefined' && module.exports) module.exports = Engine32DP;
