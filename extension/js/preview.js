// ForeverCaption - by revmpt
// Previa da legenda no painel. Pop in, wave warp e tremidinha sao desenhados aqui, parecidos com os do Premiere.
(function () {
  'use strict';
  const FC = window.FC, esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  const RING = []; for (let i = 0; i < 16; i++) RING.push([Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
  function put(el, text, s, W, fit) { // W = largura do quadro em pixels, fit = espaco para a palavra mais comprida
    const k = text + '|' + s.font; if (el._k !== k) { el._k = k; el.innerHTML = text.split(' ').map(function (w) { return '<b>' + Array.from(w).map(function (c) { return '<i>' + esc(c) + '</i>'; }).join('') + '</b>'; }).join(' '); el._i = Array.from(el.querySelectorAll('i')); el.style.fontFamily = FC.library.face(s.font); }
    const long = Math.max.apply(null, text.split(' ').map(function (w) { return w.length; })), st = [s.size, s.color, s.stroke, s.strokeC, s.shadow, W, long, fit].join(); if (el._s === st) return; el._s = st;
    el.style.fontSize = Math.min(3 + s.size * 0.105, fit / Math.max(long, 4)) * W / 100 + 'px'; el.style.color = s.color;
    const L = []; if (s.stroke) RING.forEach(function (r) { L.push((r[0] * s.stroke * 0.0011).toFixed(4) + 'em ' + (r[1] * s.stroke * 0.0011).toFixed(4) + 'em 0 ' + (s.strokeC || '#111')); });
    if (s.shadow) L.push('0 .05em .1em rgba(0,0,0,' + s.shadow / 110 + ')', '0 .02em .3em rgba(0,0,0,' + s.shadow / 190 + ')'); el.style.textShadow = L.join(',') || 'none';
  }
  const rnd = function (n) { const x = Math.sin(n * 127.1) * 43758.5; return (x - Math.floor(x)) * 2 - 1; };
  function move(el, s, t, g) { // t = segundos desde que entrou, g = relogio
    const B = el.children, k = s.lit ? Math.floor(t / 0.8) % B.length : -1; for (let i = 0; i < B.length; i++) B[i].style.color = i === k ? s.lit : '';
    const on = function (k) { return s.fx.find(function (f) { return f.k === k && f.on; }); }, p = on('pop'), w = on('wave'), m = on('trem'); let sc = 1;
    if (p) { const d = 0.1 + p.p[1] / 100 * 0.5, x = Math.min(t / d, 1), c = 1 + p.p[0] / 28; sc = Math.max(0, 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2)); }
    el.style.transform = 'scale(' + sc + ')';
    el._i.forEach(function (e, i) {
      let y = 0, x = 0, r = 0; if (w) y += Math.sin(g * w.p[2] / 8 + i * (1.3 - w.p[1] / 100)) * w.p[0] / 420;
      if (m) { const q = Math.floor(g * (3 + m.p[1] / 7)); x += rnd(q + i * 3.1) * m.p[0] / 1500; y += rnd(q * 1.7 + i) * m.p[0] / 1200; r = rnd(q * 2.3 + i) * m.p[0] / 14; }
      e.style.transform = 'translate(' + x + 'em,' + y + 'em) rotate(' + r + 'deg)';
    });
  }
  FC.preview = { put: put, move: move };
})();
