/* Pestaña GamesRise: subida a GitHub y compilación APK (SIMULADAS).
   Puntos de enganche reales: GitHub REST API (contents/commits) + GitHub Actions (Capacitor/Bubblewrap). */
(function () {
  const DP = globalThis.DP, $ = DP.$;

  DP.initGames = function () {
    let files = [], busy = false;
    const log = $('#gLog'), bar = $('#gBar');
    const line = (m, cls) => {
      const d = document.createElement('div');
      d.className = 'ln ' + (cls || 'info'); d.textContent = m;
      log.appendChild(d); log.scrollTop = log.scrollHeight;
    };
    const setBar = p => { bar.style.width = p + '%'; };
    const hex = n => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');

    $('#gFiles').onchange = e => {
      files = Array.from(e.target.files);
      $('#gList').textContent = files.length
        ? files.map(f => f.name + ' (' + Math.ceil(f.size / 1024) + ' KB)').join(' · ')
        : 'Sin archivos.';
    };

    $('#gPush').onclick = async () => {
      if (busy) return;
      if (!files.length) { DP.toast('Selecciona archivos primero'); return; }
      busy = true; log.innerHTML = ''; setBar(0);
      const repo = $('#gRepo').value.trim() || 'usuario/repo';
      line('[SIMULACIÓN] Conectando con github.com/' + repo + '…');
      await DP.sleep(500);
      for (let i = 0; i < files.length; i++) {
        line('↑ ' + files[i].name, 'ok');
        setBar(Math.round(((i + 1) / files.length) * 100));
        await DP.sleep(300 + Math.random() * 300);
      }
      line('commit ' + hex(7) + ' · push a main completado (simulado)', 'ok');
      $('#gBuild').disabled = false; busy = false;
    };

    $('#gBuild').onclick = async () => {
      if (busy) return;
      busy = true; $('#gBuild').disabled = true; setBar(0);
      const steps = [
        ['Disparando workflow build-apk.yml', 600], ['Instalando JDK 17 + Android SDK', 900],
        ['Empaquetando assets web (Capacitor)', 800], ['gradle assembleRelease', 1400],
        ['Firmando APK (debug keystore)', 600]
      ];
      for (let i = 0; i < steps.length; i++) {
        line('⚙ ' + steps[i][0] + '…');
        await DP.sleep(steps[i][1]);
        setBar(Math.round(((i + 1) / steps.length) * 100));
      }
      line('✔ app-release.apk generado (SIMULADO · 0 bytes reales)', 'ok');
      busy = false;
    };
  };
})();
