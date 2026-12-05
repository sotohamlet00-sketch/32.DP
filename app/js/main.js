/* Utilidades compartidas de la UI de 32.DP Studio */
(function () {
  const DP = globalThis.DP = globalThis.DP || {};
  DP.$ = (s, r = document) => r.querySelector(s);
  DP.esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  DP.sleep = ms => new Promise(r => setTimeout(r, ms));
  DP.hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
  DP.download = (name, text, type = 'text/plain') => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  DP.toast = msg => {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(DP._tt); DP._tt = setTimeout(() => { t.style.display = 'none'; }, 2200);
  };
  DP.showTab = name => {
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + name));
  };
  // Estado "Testlering superado" (ligado al hash del código del motor)
  DP.testState = () => { try { return JSON.parse(localStorage.getItem('dp32.test') || 'null'); } catch (_) { return null; } };
  DP.setTestState = s => {
    try { s ? localStorage.setItem('dp32.test', JSON.stringify(s)) : localStorage.removeItem('dp32.test'); } catch (_) { /* sin storage */ }
    document.dispatchEvent(new Event('dp:teststate'));
  };
})();
