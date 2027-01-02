// ForeverCaption - by revmpt
// Previa da legenda no painel. Lugares, quebra de linha, contorno, sombra e movimento vem de scene.js, a mesma conta que vai para o Premiere.
(function () {
  'use strict';
  const FC = window.FC, S = window.FC_SCENE, esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  let pen = null, size = {}; const ctx = function () { return pen || (pen = document.createElement('canvas').getContext('2d')); };
  document.fonts.addEventListener('loadingdone', function () { size = {}; });
  // largura de um texto na fonte, em tamanhos de letra. So mede de novo quando uma fonte nova carrega
  function ruler(font) {
    const css = '100px ' + FC.library.face(font), had = size[font] || (size[font] = { w: {} }); if (!had.load) { had.load = 1; document.fonts.load(css).catch(function () {}); }
    const f = function (t) { if (had.w[t] === undefined) { ctx().font = css; had.w[t] = ctx().measureText(t).width / 100; } return had.w[t]; }; f.low = function () { if (had.low === undefined) { ctx().font = css; const m = ctx().measureText('Ág'), a = m.fontBoundingBoxAscent / 100, d = m.fontBoundingBoxDescent / 100; had.low = (S.LH - a - d) / 2 + d; } return had.low; }; return f;
  }
  // s = { font, color, strokeC, line: contorno em tamanhos de letra, shade: [sombras], grain }, k = pixels do painel por pixel do quadro
  function put(el, W, F, s, k) {
    const key = [W.join(' '), F.lines.join('|'), s.font, s.grain].join('~');
    if (el._k !== key) {
      el._k = key; el._s = ''; el.innerHTML = F.lines.map(function (L) { return L.map(function (i) { return '<b>' + (s.grain === 'letra' ? Array.from(W[i]) : [W[i]]).map(function (c) { return '<i>' + esc(c) + '</i>'; }).join('') + '</b>'; }).join(' '); }).join(' <br>');
      el._i = Array.from(el.querySelectorAll('i')); el._b = Array.from(el.querySelectorAll('b')); el.style.fontFamily = FC.library.face(s.font);
    }
    const st = [(F.em * k).toFixed(2), s.color, s.line, s.strokeC, s.shade].join(); if (el._s === st) return; el._s = st; el.style.fontSize = F.em * k + 'px'; el.style.color = s.color;
    const L = [], n = s.line > 0.06 ? 24 : 16; if (s.line > 0) for (let r = s.line; r > 0.005; r -= 0.05) for (let i = 0; i < n; i++) L.push((Math.cos(i * 2 * Math.PI / n) * r).toFixed(4) + 'em ' + (Math.sin(i * 2 * Math.PI / n) * r).toFixed(4) + 'em 0 ' + s.strokeC); el.style.textShadow = L.concat(s.shade).join(',') || 'none';
  }
  // t = segundos desde que entrou; s.fx = efeitos exatos; s.go = movimento lido do template da pessoa (aproximado)
  function move(el, s, t, F) {
    const B = el._b || [], n = Math.floor(t / 0.8) % (B.length || 1); let sc = 1; B.forEach(function (b, i) { b.style.color = s.lit && i === n ? s.lit : ''; });
    const p = S.on(s.fx, 'pop'), G = s.go || {}; if (p) sc = S.pop(p, t); else if (G.pop) { const K = G.pop; let i = 0; while (i < K.length - 1 && K[i + 1][0] <= t) i++; const a = K[i], b = K[i + 1]; if (t <= K[0][0]) sc = K[0][1]; else if (!b) sc = a[1]; else { const x = (t - a[0]) / (b[0] - a[0]); sc = a[1] + (b[1] - a[1]) * (1 - Math.pow(1 - x, 3)); } }
    el.style.transform = 'scale(' + sc + ')';
    el._i.forEach(function (e, i) {
      let m = S.shake(s.fx, i, t), k = 1; if (s.grain === 'palavra' && s.hop) k = S.hop(s.hop, t - i * 0.8);
      if (G.wave) m.y += Math.sin((i * 0.6 * F.em / Math.max(20, G.wave.w) - t * G.wave.v) * 2 * Math.PI) * G.wave.h / F.em;
      if (G.trem) { const q = t * 9 + i * 1.7, h = G.trem.a * 0.1 / F.em; m.x += Math.sin(q * 1.3) * h; m.y += Math.cos(q + Math.sin(q * 0.7)) * h; m.r += Math.sin(q * 1.1) * G.trem.a * 0.06; }
      e.style.transform = 'translate(' + m.x + 'em,' + m.y + 'em) rotate(' + m.r + 'deg) scale(' + k + ')';
    });
  }
  FC.preview = { put: put, move: move, ruler: ruler };
})();
