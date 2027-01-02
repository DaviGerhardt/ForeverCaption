// ForeverCaption - by revmpt
// Texto das legendas, sem tela e sem Node: palavras -> falas -> legendas com tempo e camada.
//   palavra = { t, a, b, p, s? }        texto, inicio, fim (segundos), certeza 0..1, sugestao
//   fala    = { id, w, a, b, ws, q }    w = faixa de quem fala, q = estilo pronto ('' = o que estiver aceso, '-' = nenhum)
(function (root) {
  'use strict';
  const T = {};
  const END = /[.,!?;:…]+$/, START = /^["'“”¿¡(\[-]+/;
  const bare = (w) => String(w).replace(START, '').replace(/["'“”)\].,!?;:…-]+$/, '');
  const norm = (w) => bare(w).toLowerCase();
  const plain = (w) => norm(w).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  T.bare = bare; T.norm = norm; T.plain = plain;

  // ---------- glossario ----------
  function lev(a, b) {
    if (a === b) return 0;
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const n = [i];
      for (let j = 1; j <= b.length; j++) n[j] = Math.min(p[j] + 1, n[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = n;
    }
    return p[b.length];
  }
  // jeito que se fala: aproxima ingles e portugues (smoke ~ esmouque, peek ~ pique)
  const sound = (w) => plain(w).replace(/[^a-z]/g, '').replace(/^e?s(?=[ptkcmnl])/, 's').replace(/ph/g, 'f').replace(/ck|qu(?=[ei])|c(?=[aourtl]|$)|k/g, 'c').replace(/sh|ch/g, 'x').replace(/th/g, 't').replace(/ou/g, 'o').replace(/ee|ea/g, 'i').replace(/oo/g, 'u').replace(/y/g, 'i').replace(/w/g, 'u').replace(/z/g, 's').replace(/(.)\1+/g, '$1').replace(/e$/, '').replace(/i$/, '');

  // opts: { words:[termos da pessoa], pack: pacote ou null, learned:{errado: certo} }
  T.glossary = function (opts) {
    const pack = opts.pack || { terms: [], talk: '', sure: {}, maybe: {} };
    const mine = (opts.words || []).map(String).filter(Boolean), all = mine.concat(pack.terms);
    const exact = {}, bySound = [], phrases = [], sure = Object.assign({}, pack.sure), maybe = Object.assign({}, pack.maybe), learned = opts.learned || {};
    const seen = {};
    all.forEach((t) => { const k = norm(t); if (seen[k]) return; seen[k] = 1; exact[k] = t; if (t.length >= 4 && !/\s/.test(t)) bySound.push([sound(t), t]); });
    all.forEach((t) => { const p = t.split(' '); if (p.length > 1 && t.length >= 8) phrases.push([sound(t), p]); });
    (pack.known || []).forEach((t) => { if (!exact[norm(t)]) exact[norm(t)] = t; });
    return { exact, bySound, phrases, sure, maybe, learned, mine, context: pack.context || [], talk: pack.talk || '' };
  };

  // Dica para o Whisper. Ele so usa os ultimos ~224 pedacos de palavra, entao cabe pouco:
  // primeiro as frases do pacote, por ultimo (o que mais pesa) as palavras da pessoa.
  T.prompt = function (g, max) {
    max = max || 520;
    const keep = [], seen = {}, talk = g.talk || ''; let n = talk.length;
    for (const w of g.mine.slice().reverse()) {
      const k = norm(w); if (seen[k] || n + w.length + 2 > max) continue;
      seen[k] = 1; keep.unshift(w); n += w.length + 2;
    }
    return (talk + (keep.length ? ' ' + keep.join(', ') + '.' : '')).trim();
  };

  const wear = (from, to) => { // mantem a pontuacao de fora: "seige," -> "Sage,"
    const a = (START.exec(from) || [''])[0], z = from.slice(a.length + bare(from).length);
    return a + to + z;
  };
  T.wear = wear;

  // "um v tres", "1 vs 3", "1vs3" -> 1v3. "um contra tres" e "2x1" ficam como foram ditos.
  const NUM = { um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, one: 1, two: 2, three: 3, four: 4, five: 5, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 };
  T.lev = lev;
  T.versus = function (ws) {
    const out = [];
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i], v = ws[i + 1], z = ws[i + 2], one = /^([1-5])(?:v|vs)\.?([1-5])$/i.exec(bare(w.t));
      if (one) { out.push(Object.assign({}, w, { t: wear(w.t, one[1] + 'v' + one[2]) })); continue; }
      const half = v && /^vs?\.?([1-5])$/i.exec(bare(v.t)); // "um V3"
      if (half && NUM[plain(w.t)] && !/[,;!?…]$/.test(w.t) && v.a - w.b < 0.8) { out.push({ t: NUM[plain(w.t)] + 'v' + half[1] + v.t.slice(bare(v.t).length), a: w.a, b: v.b, p: Math.max(0.8, w.p, v.p) }); i++; continue; }
      if (z && NUM[plain(w.t)] && NUM[plain(z.t)] && /^(v|vs|ve|versus)$/.test(plain(v.t)) && !/[,;!?…]$/.test(w.t) && !/[,;!?…]$/.test(v.t) && z.a - w.b < 1.2) { out.push({ t: NUM[plain(w.t)] + 'v' + NUM[plain(z.t)] + z.t.slice(bare(z.t).length), a: w.a, b: z.b, p: Math.max(0.8, w.p, z.p) }); i += 2; continue; }
      out.push(w);
    }
    return out;
  };

  // Corrige o que e certeza e marca (w.s) o que e duvida. LOW = certeza baixa do Whisper.
  const LOW = 0.45, MID = 0.7;
  T.LOW = LOW;
  T.correct = function (ws, g) {
    ws = T.versus(ws); const out = [];
    for (let i = 0; i < ws.length; i++) {
      const w = Object.assign({}, ws[i]), nx = ws[i + 1];
      delete w.s;
      if (nx && !END.test(w.t) && nx.a - w.b < 0.35) { // termos de duas palavras: "kill joy" -> Killjoy
        const two = norm(w.t) + ' ' + norm(nx.t), to = g.sure[two];
        if (to) { out.push({ t: wear(w.t, to) + nx.t.slice((START.exec(nx.t) || [''])[0].length + bare(nx.t).length), a: w.a, b: nx.b, p: Math.max(0.8, Math.min(w.p, nx.p)) }); i++; continue; }
      }
      const k = norm(w.t);
      if (g.learned[k]) { if (w.p < MID) { w.t = wear(w.t, g.learned[k]); w.p = Math.max(w.p, 0.8); } else if (w.p < 0.92) w.s = g.learned[k]; }
      else if (g.exact[k]) { const to = g.exact[k]; if (/[A-Z]/.test(to)) w.t = wear(w.t, to); w.p = Math.max(w.p, LOW + 0.01); }
      else if (g.sure[k]) { w.t = wear(w.t, g.sure[k]); w.p = Math.max(w.p, 0.8); }
      else if (g.maybe[k] && w.p < 0.65) w.s = g.maybe[k];
      else if (w.p < 0.6 && k.length >= 3 && k !== 'queria') { // parecido com um termo do glossario, so quando o Whisper ja estava em duvida
        const s = sound(w.t); let best = null, bd = 9;
        if (s.length >= 3) for (const [bs, t] of g.bySound) { const n = Math.max(s.length, bs.length), d = lev(s, bs) / n; if (n < 5 && d) continue; if (d < bd) { bd = d; best = t; } }
        if (best && bd <= 0.21) w.s = best;
      }
      out.push(w);
    }
    for (let i = 0; i < out.length; i++) for (const c of g.context) { // "nao tem resto", "50 atira no peito", "a movie dela"
      const w = out[i], pv = out[i - 1], nx = out[i + 1]; if (norm(w.t) !== c.word || w.s || g.learned[c.word]) continue;
      if (c.before && !(pv && c.before.test(norm(pv.t)) && (c.comma || !END.test(pv.t)))) continue;
      if (c.not && nx && !END.test(w.t) && nx.a - w.b < 0.4 && c.not.test(norm(nx.t))) continue; // "pirou de vez", "pirou na batatinha"
      if (c.after && !(nx && c.after.test(norm(nx.t)) && !END.test(w.t))) continue;
      if (c.end && nx && !END.test(w.t) && nx.a - w.b <= 0.35 && norm(nx.t) !== 'não') continue;
      if (c.ask) w.s = c.to; else { if (c.comma) pv.t = pv.t.replace(/,$/, ''); w.t = wear(w.t, c.to); w.p = Math.max(w.p, 0.8); }
    }
    for (const [ps, p] of g.phrases) for (let i = 0; i + p.length <= out.length; i++) { // "orbe de lentidao": sugere a palavra que saiu parecida
      const L = out.slice(i, i + p.length); if (!L.some((w) => w.p < 0.6 && !w.s)) continue;
      const s = sound(L.map((w) => bare(w.t)).join(' ')); if (Math.abs(s.length - ps.length) > 2 || lev(s, ps) / ps.length > 0.2) continue;
      L.forEach((w, k) => { if (w.p < 0.6 && !w.s && plain(w.t) !== plain(p[k]) && plain(p[k]).length > 3) w.s = p[k]; });
    }
    return out;
  };
  T.lost = (f) => f.ws.every((w) => w.x && !w.ok); // a fala inteira ficou incerta
  T.doubt = (w) => !!w && !w.ok && (!!w.s || !!w.x || (w.p < LOW && bare(w.t).length > 1));

  // ---------- muletas, palavrao e letras ----------
  const FILL = /^(é+|e{2,}|ã+|ãh+|ahn+|ah+n|hum+|hm+|uhum|é+h+|eh+)$/i;
  T.isFiller = function (ws, i) {
    const w = ws[i], k = norm(w.t);
    if (!k) return false;
    if (/^(hum+|hm+|ãh+|ahn+|ã+|ee+|eh+)$/i.test(k)) return true;
    if (/^é+$/i.test(k)) return /(…|\.\.\.|,)$/.test(w.t) && (i === 0 || /[.,!?…]$/.test(ws[i - 1].t) || w.a - ws[i - 1].b > 0.25); // "é..." sim, "é bom" nao
    return FILL.test(k);
  };
  // repeticao gaguejada ("eu eu fui", "que que"): tira a primeira. Enfase com virgula ("calma, calma") fica.
  T.isStutter = function (ws, i) {
    const n = ws[i + 1]; if (!n || END.test(ws[i].t)) return false;
    const k = norm(ws[i].t);
    return k === norm(n.t) && k.length <= 4 && n.a - ws[i].b < 0.4 && !/^(não|sim|vai|bora|muito|kk+|ha+|ah+|lol)$/i.test(k);
  };
  T.clean = (ws) => ws.filter((w, i) => !T.isFiller(ws, i) && !T.isStutter(ws, i));

  const BAD = ['porra', 'caralho', 'caralhos', 'merda', 'cacete', 'buceta', 'puta', 'putas', 'puto', 'putos', 'puta que pariu', 'foda', 'foder', 'fodeu', 'fodido', 'fodida', 'foda-se', 'fodase', 'cu', 'cuzão', 'cuzao', 'arrombado', 'arrombada', 'pau', 'pica', 'piroca', 'desgraça', 'desgraçado', 'desgraçada', 'viado', 'corno', 'corna', 'otário', 'otario', 'bosta', 'krl', 'pqp', 'fdp', 'vsf', 'vtnc', 'fuck', 'fucking', 'shit', 'bitch'];
  const MILD = { pau: 1, foda: 0, viado: 0 }; // "pau" quase sempre e so pau
  const isBad = {}; BAD.forEach((b) => { if (!MILD[b]) isBad[b] = 1; });
  T.isBad = (w) => !!isBad[norm(w)];

  // o = { cas: 0 minusculo | 1 como falado | 2 MAIUSCULO, punc, cens, acc: 1 = sem acentos }
  T.show = function (t, o) {
    if (o.cens && T.isBad(t)) { const b = bare(t); t = wear(t, b[0] + '*'.repeat(b.length - 1)); }
    if (!o.punc) t = t.replace(/^["'“”(\[¿¡-]+/, '').replace(/["'“”)\].,!;:…-]+$/, '').replace(/[.,!?;:…]+$/, '');
    if (o.acc) t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');
    return o.cas === 0 ? t.toLowerCase() : o.cas === 2 ? t.toUpperCase() : t;
  };

  // ---------- palavras -> falas ----------
  // corta na pausa, na troca de assunto e quando a fala fica comprida demais
  T.toFalas = function (ws, track, o) {
    o = Object.assign({ gap: 0.55, long: 0.9, soft: 0.18, max: 6.5, words: 14 }, o); const out = []; let c = [];
    const end = (t) => /[.!?…]["'”)]?$/.test(t), push = () => { if (c.length) out.push({ w: track, a: c[0].a, b: c[c.length - 1].b, ws: c, q: '' }); c = []; };
    // comprida demais: corta na virgula ou na maior folga da segunda metade, e o resto segue junto (nada de sobrar "cara?" sozinho)
    const trim = () => { let at = 0, best = -1; for (let i = Math.max(2, Math.floor(c.length * 0.4)); i < c.length; i++) { const s = c[i].a - c[i - 1].b + (/,$/.test(c[i - 1].t) ? 0.3 : 0) + i / c.length * 0.12 - (c.length - i < 3 ? 0.15 : 0); if (s > best) { best = s; at = i; } } const rest = at ? c.slice(at) : []; if (at) c = c.slice(0, at); push(); c = rest; };
    ws.forEach((w, i) => {
      const l = c[c.length - 1], tail = end(w.t) || (ws[i + 1] && end(ws[i + 1].t)); // faltam 1 ou 2 palavras para a frase acabar
      if (l) {
        const gap = w.a - l.b, stop = end(l.t);
        if (gap >= (stop || /,$/.test(l.t) ? o.gap : o.long) || (stop && gap >= o.soft) || (stop && c.length >= 6)) push(); // no meio da frase a pausa precisa ser maior
        else if (c.length >= o.words && !(tail && c.length < o.words + 4 && w.b - c[0].a <= o.max) && (/,$/.test(l.t) || gap > 0.08)) push(); else if (w.b - c[0].a > o.max || c.length >= o.words + 6) trim();
      }
      c.push(w);
    });
    push(); return out;
  };
  // estilo rapido: vale o da palavra (a 0.1.17 punha numa legenda so), depois o da fala e, sem nenhum, o que esta aceso. '-' = nenhum
  T.q = (f, w, now, has) => { let q = w.q === undefined ? f.q || '' : w.q || '-'; if (q && q !== '-' && has && !has(q)) q = ''; return q === '-' ? '' : q || now || ''; }; // estilo apagado: a fala segue o aceso
  T.text = (f) => f.ws.map((w) => w.t).join(' ');

  // A pessoa reescreveu a fala: quem continuou igual fica com o tempo certo,
  // o resto divide o espaco que sobrou de acordo com o tamanho da palavra.
  T.retime = function (f, text) {
    const nw = String(text).trim().split(/\s+/).filter(Boolean), old = f.ws; if (!nw.length) return [];
    const as = (w, o) => { if (o && o.q !== undefined) w.q = o.q; return w; }; // palavra nova segue o estilo da que estava ali
    if (nw.length === old.length) return nw.map((t, i) => (t === old[i].t ? old[i] : as({ t, a: old[i].a, b: old[i].b, p: 1, ok: 1 }, old[i])));
    const n = nw.length, m = old.length, L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = norm(nw[i]) === norm(old[j].t) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = new Array(n); let i = 0, j = 0;
    while (i < n && j < m) { if (norm(nw[i]) === norm(old[j].t)) { out[i] = Object.assign({}, old[j], { t: nw[i] }); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
    for (let k = 0; k < n;) {
      if (out[k]) { k++; continue; }
      let e = k; while (e < n && !out[e]) e++;
      let a = k ? out[k - 1].b : f.a, b = e < n ? out[e].a : f.b;
      if (b - a < 0.06 * (e - k)) { // sem espaco: aperta a palavra vizinha
        if (k) { const p = out[k - 1], cut = (p.b - p.a) / 2; a = p.b = p.a + cut; } else if (e < n) { const p = out[e], cut = (p.b - p.a) / 2; b = p.a = p.a + cut; }
        if (b <= a) b = a + 0.06 * (e - k);
      }
      let tot = 0, t = a; for (let x = k; x < e; x++) tot += nw[x].length + 1;
      for (let x = k; x < e; x++) { const d = (b - a) * (nw[x].length + 1) / tot; out[x] = as({ t: nw[x], a: t, b: t + d, p: 1, ok: 1 }, out[x - 1] || out[e] || old[0]); t += d; }
      k = e;
    }
    return out;
  };
  const span = (f) => { f.a = f.ws[0].a; f.b = f.ws[f.ws.length - 1].b; return f; };
  T.edit = (f, text) => { const ws = T.retime(f, text); if (ws.length) f.ws = ws; return f; };
  T.split = function (f, k) { // antes da palavra k, ou na maior pausa perto do meio
    const n = f.ws.length; if (n < 2) return [f]; if (k > 0 && k < n) return [span(Object.assign({}, f, { ws: f.ws.slice(0, k) })), span(Object.assign({}, f, { ws: f.ws.slice(k) }))];
    let at = Math.ceil(n / 2), best = -1;
    for (let i = 1; i < n; i++) { const gap = f.ws[i].a - f.ws[i - 1].b + (/[.,!?…]$/.test(f.ws[i - 1].t) ? 0.25 : 0), mid = 1 - Math.abs(i - n / 2) / n; const s = gap * 2 + mid * 0.6; if (s > best) { best = s; at = i; } }
    return [span(Object.assign({}, f, { ws: f.ws.slice(0, at) })), span(Object.assign({}, f, { ws: f.ws.slice(at) }))];
  };
  T.join = (f, g) => span(Object.assign({}, f, { ws: f.ws.concat((g.q || '') === (f.q || '') ? g.ws : g.ws.map((w) => Object.assign({}, w, { q: w.q === undefined ? g.q || undefined : w.q }))).sort((x, y) => x.a - y.a) }));

  // ---------- falas -> legendas ----------
  // o = { words: 1..5 ou 6 (frase), cas, punc, cens, mul }. Cada legenda: { a, b, t, w, q, f, l } (l = camada)
  T.captions = function (falas, o) {
    const out = [];
    falas.forEach((f) => {
      const ws = o.mul ? T.clean(f.ws) : f.ws; let c = [];
      const push = () => { if (!c.length) return; const up = o.look && o.look(T.q(f, c[0], o.q, o.has)), O = up === undefined ? o : Object.assign({}, o, { cas: up }), k = c.map((w) => ({ t: T.show(w.t, O), a: w.a })).filter((x) => x.t), t = k.map((x) => x.t).join(' '); if (t) out.push({ a: c[0].a, b: c[c.length - 1].b, t, ks: k, w: f.w, q: T.q(f, c[0], o.q, o.has), f: f.id, ws: c }); c = []; };
      ws.forEach((w) => {
        const l = c[c.length - 1];
        if (l && (T.q(f, l, o.q, o.has) !== T.q(f, w, o.q, o.has) || c.length >= (o.words > 5 ? 99 : Math.max(1, o.words)) || (o.words <= 5 && (w.a - l.b > 0.32 || (/[.!?…]$/.test(l.t) && w.a - l.b > 0.05))))) push();
        c.push(w);
      });
      push();
    });
    out.sort((x, y) => x.a - y.a || x.b - y.b);
    // na mesma pessoa a legenda fica ate a proxima (sem piscar) ou some um pouco depois da voz
    const last = {};
    out.forEach((c) => { const p = last[c.w]; if (p) { if (c.a < p.b || c.a - p.b < 0.3) p.b = c.a; else p.b = Math.min(p.b + 0.18, c.a - 0.05); } last[c.w] = c; });
    Object.keys(last).forEach((k) => { last[k].b += 0.18; });
    const live = out.filter((c) => c.b - c.a > 0.03);
    // Duas pessoas ao mesmo tempo: cada uma fica na sua linha ate parar de falar, em vez de a legenda pular de altura no meio da frase.
    const run = {}, runs = [], end = []; live.forEach((c) => { let r = run[c.w]; if (!r || c.a - r.b > 0.6) { r = run[c.w] = { a: c.a, b: c.b, L: [] }; runs.push(r); } r.b = Math.max(r.b, c.b); r.L.push(c); });
    runs.forEach((r) => { let l = 0; while (end[l] > r.a + 0.005) l++; end[l] = r.b; r.L.forEach((c) => { c.l = l; }); });
    return live;
  };

  // O Discord vazou no microfone: a mesma frase aparece em duas faixas ao mesmo tempo.
  // Fica a da faixa onde ela esta mais alta (f.e = energia comparada ao normal da propria faixa).
  T.dedupe = function (falas) {
    const drop = {};
    const bag = (f) => f.ws.map((w) => plain(w.t)).filter((x) => x.length > 1);
    falas.forEach((f, i) => falas.forEach((g, j) => {
      if (j <= i || f.w === g.w || drop[i] || drop[j]) return;
      const ov = Math.min(f.b, g.b) - Math.max(f.a, g.a); if (ov < Math.min(f.b - f.a, g.b - g.a) * 0.5) return;
      const A = bag(f), B = bag(g), S = A.length <= B.length ? A : B, L = new Set(S === A ? B : A);
      if (S.length < 2) return;
      const same = S.filter((x) => L.has(x)).length / S.length;
      if (same >= 0.7) drop[(f.e || 0) >= (g.e || 0) ? j : i] = 1;
    }));
    return falas.filter((_, i) => !drop[i]);
  };

  // Frases que o Whisper inventa no silencio
  const GHOST = /^(legendas? (pela|por|da|e)|amara\.org|obrigad[oa]( por assistir)?$|inscreva-se|se inscreva|tchau$|transcri[cç][aã]o (e|por)|e a[ií]?$|m[uú]sica$|\[.*\]$|\(.*\)$|♪)/i;
  T.isGhost = (text, noSpeech, p) => { const t = String(text).trim().replace(/[.!…]+$/, ''); return !t || /amara\.org|legendas pela comunidade/i.test(t) || (GHOST.test(t) && (noSpeech > 0.35 || p < 0.55)); };

  root.FC_TEXT = T; if (typeof module !== 'undefined' && module.exports) module.exports = T; // no Premiere os dois existem
})(typeof window !== 'undefined' ? window : globalThis);
