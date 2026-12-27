// ForeverCaption - by revmpt
// Quem falou: separa as falas de uma faixa por voz. So contas, sem tela e sem Node.
(function (root) {
  'use strict';
  const V = {}, SAME = 0.33, KNOWN = 0.40;
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  const mean = (L, w) => { const m = new Array(L[0].length).fill(0); L.forEach((v, k) => { for (let i = 0; i < m.length; i++) m[i] += v[i] * (w ? w[k] : 1); }); const n = Math.sqrt(dot(m, m)) || 1; return m.map((x) => x / n); };
  V.dot = dot; V.mean = mean;

  // Uma fala pode ter duas pessoas grudadas. Corta nas pausas em partes de 1 segundo ou mais, para ouvir cada uma.
  // -> [[de, ate]] em palavras (ate nao entra)
  V.parts = function (f) {
    const w = f.ws, go = (i, j) => {
      if (w[j - 1].b - w[i].a < 2.2) return [[i, j]]; let at = -1, best = -1;
      for (let k = i + 1; k < j; k++) { if (w[k - 1].b - w[i].a < 1 || w[j - 1].b - w[k].a < 1) continue; const s = w[k].a - w[k - 1].b + (/[.!?…]$/.test(w[k - 1].t) ? 0.3 : /,$/.test(w[k - 1].t) ? 0.1 : 0); if (s > best) { best = s; at = k; } }
      return at < 0 ? [[i, j]] : go(i, at).concat(go(at, j));
    };
    return go(0, w.length);
  };

  // junta as partes que soam como a mesma pessoa. L = [{ v, d }] -> [[indices]]
  V.group = function (L, same) {
    const n = L.length, G = L.map((_, i) => [i]), S = L.map((x) => L.map((y) => dot(x.v, y.v))), W = (i) => Math.min(3, L[i].d);
    for (;;) {
      let b = same || SAME, p = null;
      for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) { let s = 0, w = 0; for (const x of G[i]) for (const y of G[j]) { const q = W(x) * W(y); s += S[x][y] * q; w += q; } s /= w; if (s > b) { b = s; p = [i, j]; } }
      if (!p) return G; G[p[0]] = G[p[0]].concat(G[p[1]]); G.splice(p[1], 1);
    }
  };

  // falas: as de UMA faixa. voice(f, k) -> assinatura da parte k (ou undefined). known: { pessoa: assinatura }
  // -> { falas: ja separadas, com w, wd = 1 quando ficou na duvida e v = assinatura; fresh: [assinatura de cada pessoa nova] }
  //    pessoa nova vem como '+0', '+1'...
  V.solve = function (falas, voice, known) {
    const U = []; falas.forEach((f) => V.parts(f).forEach((r, k) => { const v = voice(f, k); U.push({ f, r, v, d: f.ws[r[1] - 1].b - f.ws[r[0]].a, t: f.ws[r[0]].a }); }));
    const ear = U.filter((u) => u.v), long = ear.filter((u) => u.d >= 0.9), base = long.length ? long : ear, P = {}, fresh = [], ids = Object.keys(known); if (!ear.length) return { falas, fresh };
    ids.forEach((k) => { P[k] = known[k]; });
    // grupos de vozes: cada um e uma pessoa que ele ja conhece ou uma nova
    const used = {}, G = V.group(base).map((g) => ({ v: mean(g.map((i) => base[i].v), g.map((i) => Math.min(3, base[i].d))), d: g.reduce((s, i) => s + base[i].d, 0), n: g.length })).sort((a, b) => b.d - a.d);
    G.forEach((g) => {
      let k = '', s = KNOWN; ids.forEach((id) => { const x = dot(g.v, known[id]); if (x > s) { s = x; k = id; } });
      if (k) { used[k] = used[k] ? used[k].concat(g) : [g]; return; }
      // voz de um pedacinho so quase sempre e alguem ja ouvido rindo ou gritando: so vira pessoa se falar mais, ou se for bem diferente
      const near = Math.max(-1, ...Object.keys(P).map((id) => dot(g.v, P[id]))); if (Object.keys(P).length && (g.d < 2.5 || g.n < 2) && (g.d < 1.2 || near > 0.15)) return;
      P['+' + fresh.length] = g.v; fresh.push(g.v);
    });
    Object.keys(used).forEach((k) => { P[k] = mean([known[k], mean(used[k].map((g) => g.v), used[k].map((g) => g.d))]); }); // a voz de hoje ajuda a de sempre
    const names = Object.keys(P), score = (v) => names.map((k) => [dot(v, P[k]), k]).sort((a, b) => b[0] - a[0]);
    U.forEach((u) => { if (!u.v) return; const s = score(u.v); u.w = s[0][1]; u.s = s[0][0]; u.m = s[1] ? s[0][0] - s[1][0] : 1; });
    const out = [];
    falas.forEach((f) => {
      const L = U.filter((u) => u.f === f); if (!L.some((u) => u.w)) { out.push(f); return; }
      const vote = {}; L.forEach((u) => { if (u.w) vote[u.w] = (vote[u.w] || 0) + u.d * Math.max(0.05, u.m); }); const top = Object.keys(vote).sort((a, b) => vote[b] - vote[a])[0];
      L.forEach((u) => { if (!u.w || (u.w !== top && (u.m < 0.12 || u.s < 0.3))) { u.w = top; } }); // so corta a fala se a outra voz for clara
      let c = null; L.forEach((u) => { if (c && c.w === u.w) c.L.push(u); else { c = { w: u.w, L: [u] }; out.push(c); } });
    });
    let last = null;
    const res = out.map((c) => {
      if (!c.L) { return c; } const f = c.L[0].f, ws = f.ws.slice(c.L[0].r[0], c.L[c.L.length - 1].r[1]), g = Object.assign({}, f, { ws, a: ws[0].a, b: ws[ws.length - 1].b, w: c.w }); if (ws.length !== f.ws.length && c.L[0].r[0]) delete g.id;
      const E = c.L.filter((u) => u.v); g.v = mean(E.map((u) => u.v), E.map((u) => u.d)); const s = score(g.v), m = (s.find((x) => x[1] === c.w) || [0])[0] - (s.find((x) => x[1] !== c.w) || [-1])[0], d = g.b - g.a;
      if (names.length > 1 && (m < 0.08 || (d < 0.7 && m < 0.15))) { g.wd = 1; if (d < 0.7 && last && g.a - last.b < 0.6 && names.includes(last.w)) g.w = last.w; } // curtinha e na duvida: fica com quem estava falando
      last = g; return g;
    });
    return { falas: res, fresh };
  };
  root.FC_VOICES = V; if (typeof module !== 'undefined' && module.exports) module.exports = V;
})(typeof window !== 'undefined' ? window : globalThis);
