// ForeverCaption - by revmpt
// O desenho da legenda em numeros: onde cada pedaco fica e como se mexe a cada instante.
// A previa e a copia que vai para o Premiere usam SO estas contas. Mudou aqui, mudou igual nos dois.
(function (root) {
  'use strict';
  const S = { LH: 1.08, MID: 0.36 }; // altura da linha e meio da letra, em tamanhos de letra
  const rnd = function (n) { const x = Math.sin(n * 127.1) * 43758.5; return (x - Math.floor(x)) * 2 - 1; };
  const on = S.on = function (fx, k) { return (fx || []).find(function (f) { return f.k === k && f.on; }); };
  // tamanho da letra dos estilos prontos, em pixels de um quadro de 1920
  S.em = function (size) { return (3 + size * 0.105) * 19.2; };
  // largura livre: em pe, a legenda fica fora dos botoes do TikTok
  S.room = function (w, h) { return w * (h > w ? 0.72 : 0.92); };
  // letra = cada letra se mexe sozinha; palavra = cada palavra da um pulo; linha = a frase inteira
  S.grain = function (s) { return on(s.fx, 'trem') || on(s.fx, 'wave') ? 'letra' : s.hop ? 'palavra' : 'linha'; };

  // W = palavras, wide(texto) = largura em tamanhos de letra, em = tamanho pedido, room = pixels livres -> { em, lines: [[indice da palavra]] }
  // Nao coube: quebra em duas linhas parelhas; ainda nao coube: encolhe
  S.fit = function (W, wide, em, room, wrap) {
    const w = function (L) { return wide(L.map(function (i) { return W[i]; }).join(' ')); }, all = W.map(function (_, i) { return i; }), one = w(all) * em; if (one <= room || !wrap) return { em: em, lines: [all] };
    let best = [all], big = one; for (let i = 1; i < W.length; i++) { const a = all.slice(0, i), b = all.slice(i), m = Math.max(w(a), w(b)) * em; if (m < big) { big = m; best = [a, b]; } }
    if (best.length > 1 && one * 0.88 <= room) { best = [all]; big = one; } // falta pouco: melhor encolher um nadinha do que quebrar
    return { em: Math.min(em, em * room / big), lines: best };
  };
  // -> [{ t, w: palavra, i: numero da letra, x: centro em pixels a partir do meio, y: linha de base a partir da ultima linha }]
  S.units = function (W, lines, wide, em, grain) {
    const out = [], first = []; let n = 0; W.forEach(function (w) { first.push(n); n += Array.from(w).length; }); const gap = wide(' ');
    lines.forEach(function (L, l) {
      const y = -(lines.length - 1 - l) * S.LH * em, C = L.map(function (i) { return Array.from(W[i]).map(wide); }), len = C.map(function (c) { return c.reduce(function (a, b) { return a + b; }, 0); }), text = L.map(function (i) { return W[i]; });
      if (grain === 'linha') { out.push({ t: text.join(' '), w: L[0], i: first[L[0]], x: 0, y: y, L: L }); return; }
      if (grain === 'palavra') text.forEach(function (t, k) { len[k] = wide(t); });
      let x = -(len.reduce(function (a, b) { return a + b; }, 0) + gap * (L.length - 1)) / 2;
      L.forEach(function (i, k) { if (grain === 'palavra') out.push({ t: text[k], w: i, i: first[i], x: (x + len[k] / 2) * em, y: y }); else { let q = x; Array.from(W[i]).forEach(function (c, j) { out.push({ t: c, w: i, i: first[i] + j, x: (q + C[k][j] / 2) * em, y: y }); q += C[k][j]; }); } x += len[k] + gap; });
    });
    return out;
  };

  // ---------- movimento ----------
  S.pop = function (f, t, len) { const d = Math.min(0.1 + f.p[1] / 100 * 0.5, len ? len * 0.8 : 9), g = 1 + f.p[0] / 28, x = Math.min(1, (0.9 + t / d * 6) / 6.9); return Math.max(0.01, 1 + (g + 1) * Math.pow(x - 1, 3) + g * Math.pow(x - 1, 2)); };
  S.beat = function (f) { return 3 + f.p[1] / 7; }; // pulos da tremidinha por segundo
  // letra i no instante t -> x e y em tamanhos de letra, r em graus
  S.shake = function (fx, i, t) {
    let y = 0, x = 0, r = 0; const w = on(fx, 'wave'), m = on(fx, 'trem');
    if (w) y += Math.sin(t * w.p[2] / 8 + i * (1.3 - w.p[1] / 100)) * w.p[0] / 420;
    if (m) { const q = Math.floor(t * S.beat(m) + 1e-6); x += rnd(q + i * 3.1) * m.p[0] / 1500; y += rnd(q * 1.7 + i) * m.p[0] / 1200; r = rnd(q * 2.3 + i) * m.p[0] / 14; }
    return { x: x, y: y, r: r };
  };
  // pulo da palavra na hora em que ela e dita: entra maior e assenta
  S.HOP = 0.09; S.hop = function (k, t) { return t < 0 || t >= S.HOP ? 1 : 1 + k / 100 * (1 - t / S.HOP); };

  // A mesma coisa em marcas de tempo, para o Premiere. u = pedaco, a = quando a palavra dele e dita, len = segundos da legenda, step = um quadro
  // -> [{ a: segundos, x, y: pixels somados ao lugar, r, s, hold: fica parado ate a proxima }]
  S.keys = function (s, u, em, a, len, step) {
    const K = [], put = function (t, m, k, hold) { const q = m.r * Math.PI / 180, c = S.MID * em; /* gira e cresce pelo meio da letra; o Premiere usa a linha de base */ K.push({ a: t, x: m.x * em - c * k * Math.sin(q), y: m.y * em - c + c * k * Math.cos(q), r: m.r, s: k, hold: hold ? 1 : 0 }); };
    const grain = S.grain(s), still = { x: 0, y: 0, r: 0 }; if (grain === 'linha') return K;
    if (grain === 'palavra') { const k = 1 + s.hop / 100; if (a > step) put(0, still, 1, true); put(a, still, k); put(a + S.HOP, still, 1); return K; }
    const m = on(s.fx, 'trem'), w = on(s.fx, 'wave');
    if (m && !w) { const b = S.beat(m), n = Math.ceil(len * b); for (let q = 0; q <= n; q++) put(Math.ceil(q / b / step - 1e-6) * step, S.shake(s.fx, u.i, (q + 0.01) / b), 1, true); return K; }
    const d = m ? step : Math.max(step, Math.round(0.05 / step) * step); for (let t = 0; t <= len + d; t += d) put(t, S.shake(s.fx, u.i, t), 1, !!m); return K;
  };

  // ---------- sombra ----------
  // { op: 0 a 100, ang: graus, dist, size, blur } nas unidades do Premiere, para letra de 100 px. Como ele desenha: deslocamento = dist, desfoque = 0,0966 px por unidade, aumento = 0,489 px por unidade
  S.shade = function (h, color) { // -> text-shadow em tamanhos de letra
    if (!h || !(h.op > 0)) return []; const q = h.ang * Math.PI / 180, x = Math.sin(q) * h.dist / 100, y = -Math.cos(q) * h.dist / 100, b = h.blur * 0.0966 * 2 / 100, g = (h.size || 0) * 0.489 / 100, al = 1 - Math.pow(1 - Math.min(100, h.op) / 100, 1 / 2.4);
    const e = function (v) { return v.toFixed(4) + 'em '; }, rgb = [1, 3, 5].map(function (i) { return parseInt((color || '#000000').substr(i, 2), 16); }).join(',');
    if (g < 0.005) return [e(x) + e(y) + e(b) + 'rgba(' + rgb + ',' + al.toFixed(3) + ')']; const a1 = 1 - Math.pow(1 - Math.min(0.99, al), 1 / 4), L = [];
    for (let i = 0; i < 8; i++) L.push(e(x + Math.cos(i * Math.PI / 4) * g) + e(y + Math.sin(i * Math.PI / 4) * g) + e(b) + 'rgba(' + rgb + ',' + a1.toFixed(3) + ')'); return L;
  };
  root.FC_SCENE = S; if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
