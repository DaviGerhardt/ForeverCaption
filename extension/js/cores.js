// ForeverCaption - by revmpt
// Seletor de cor do painel, no jeito do Premiere: quadrado (branco para a cor, preto para o claro), barra de matiz e codigo #.
(function () {
  'use strict';
  const two = function (n) { return Math.round(n).toString(16).padStart(2, '0'); };
  // texto digitado ou colado -> '#rrggbb', ou '' se ainda nao e uma cor. Curto (#fa0) so quando pedir, senao atrapalha quem esta digitando
  function hex(t, short) { const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(t).trim()); if (!m || m[1].length === 3 && !short) return ''; const v = m[1].toLowerCase(); return '#' + (v.length === 3 ? v.replace(/./g, '$&$&') : v); }
  function toHsv(c) {
    const r = [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16) / 255; }), M = Math.max.apply(null, r), d = M - Math.min.apply(null, r);
    let h = !d ? 0 : M === r[0] ? (r[1] - r[2]) / d % 6 : M === r[1] ? (r[2] - r[0]) / d + 2 : (r[0] - r[1]) / d + 4; if (h < 0) h += 6; return { h: h * 60, s: M ? d / M : 0, v: M };
  }
  function toHex(q) { const f = function (n) { const k = (n + q.h / 60) % 6; return two(255 * (q.v - q.v * q.s * Math.max(0, Math.min(k, 4 - k, 1)))); }; return '#' + f(5) + f(3) + f(1); }

  // o = { now, last: [cores], x: icone de fechar, drop: conta-gotas -> cor ou '' se desistiu, pick(cor), done() }
  function open(box, o) {
    box.innerHTML = '<div class="menu cp"><div class="cpa"><div class="sv" tabindex="0" role="slider" aria-label="Intensidade e brilho"><i></i></div><div class="hu" tabindex="0" role="slider" aria-label="Matiz"><i></i></div></div><div class="cph"><u></u><label>#<input class="hx" maxlength="9" spellcheck="false" autocomplete="off" aria-label="Código da cor"></label>' +
      (o.drop ? '<button type="button" class="ic dr" title="Pegar uma cor da tela" aria-label="Pegar uma cor da tela"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 22 1-1h3l9-9M3 21v-3l9-9m3-3 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/></svg></button>' : '') +
      '<button type="button" class="ic cx" title="Fechar" aria-label="Fechar as cores">' + o.x + '</button></div>' + (o.last.length ? '<div class="cpl"><span>Últimas</span><div class="sws">' + o.last.map(function (c) { return '<button type="button" data-hex="' + c + '" title="' + c.toUpperCase() + '" style="background:' + c + '" aria-label="Cor ' + c + '"></button>'; }).join('') + '</div></div>' : '') + '</div>';
    const m = box.firstChild, $ = function (s) { return m.querySelector(s); }, sv = $('.sv'), hu = $('.hu'), hx = $('.hx'), q = toHsv(o.now);
    const paint = function (typing) {
      const c = toHex(q); sv.style.setProperty('--hue', 'hsl(' + q.h + ',100%,50%)'); sv.firstChild.style.cssText = 'left:' + q.s * 100 + '%;top:' + q.v * 100 + '%;background:' + c; hu.firstChild.style.top = q.h / 3.6 + '%'; $('.cph u').style.background = c;
      if (!typing) { hx.value = c.slice(1).toUpperCase(); } hx.parentNode.classList.remove('bad'); m.querySelectorAll('[data-hex]').forEach(function (b) { b.classList.toggle('on', b.dataset.hex === c); }); return c;
    };
    const go = function (typing) { o.pick(paint(typing)); }, load = function (c, typing) { const n = toHsv(c); if (n.v) { if (n.s) q.h = n.h; q.s = n.s; } q.v = n.v; go(typing); };
    const drag = function (el, f) { el.addEventListener('pointerdown', function (e) {
      if (e.button) return; e.preventDefault(); el.focus({ preventScroll: true }); const r = el.getBoundingClientRect(), lim = function (n) { return Math.max(0, Math.min(1, n)); };
      const mv = function (v) { f(lim((v.clientX - r.left) / r.width), lim((v.clientY - r.top) / r.height)); go(); }, end = function () { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); };
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* segue sem */ } window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end); mv(e);
    }); };
    drag(sv, function (x, y) { q.s = x; q.v = y; }); drag(hu, function (x, y) { q.h = Math.min(359.9, y * 360); });
    m.addEventListener('keydown', function (e) {
      if (e.target === hx) { if (e.key === 'Enter') { e.preventDefault(); const c = hex(hx.value, true); if (c) { load(c); o.done(); } else hx.parentNode.classList.add('bad'); } return; }
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], one = function (n) { return Math.max(0, Math.min(1, n)); }; if (!d || e.target !== sv && e.target !== hu) return; e.preventDefault();
      if (e.target === sv) { q.s = one(q.s + d[0] / 50); q.v = one(q.v + d[1] / 50); } else q.h = Math.max(0, Math.min(359.9, q.h + (d[0] + d[1]) * 3)); go();
    });
    hx.addEventListener('input', function (e) { if (/[#\s]/.test(hx.value)) hx.value = hx.value.replace(/[#\s]/g, ''); const c = hex(hx.value, e.inputType === 'insertFromPaste'); hx.parentNode.classList.remove('bad'); if (c) load(c, true); });
    hx.addEventListener('blur', function () { if (m.isConnected && !m.classList.contains('shutm')) paint(); });
    m.addEventListener('click', function (e) { const b = e.target.closest('button'); if (!b) return; if (b.dataset.hex) load(b.dataset.hex); else if (b.classList.contains('cx')) o.done(); else if (b.classList.contains('dr')) { if (b.disabled) return; b.disabled = true; o.drop().then(function (t) { b.disabled = false; const c = hex(t); if (!m.isConnected || m.classList.contains('shutm')) return; if (c) load(c); hx.focus({ preventScroll: true }); }); } });
    paint(); hx.focus({ preventScroll: true }); hx.select(); m.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  const api = { hex: hex, toHsv: toHsv, toHex: toHex, open: open }; if (typeof module !== 'undefined' && module.exports) module.exports = api; if (typeof window !== 'undefined') window.FC_CORES = api;
})();
