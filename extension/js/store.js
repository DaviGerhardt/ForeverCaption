// ForeverCaption - by revmpt
// O que fica guardado: ajustes, estilos, glossario e as falas de cada projeto.
(function () {
  'use strict';
  const FC = window.FC, { fs, path } = FC.node, crypto = FC.node.require('crypto');
  const obj = function (v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  const save = function (file, v) { try { FC.writeJSON(file, v); return true; } catch (e) { FC.log('guardar', path.basename(file), e.message); return false; } };
  // arquivo estragado nunca e sobrescrito: fica guardado ao lado antes de comecar de novo
  const load = function (file) {
    if (!fs.existsSync(file)) return {};
    try { return obj(JSON.parse(fs.readFileSync(file, 'utf8'))); }
    catch (e) { try { fs.copyFileSync(file, file + '.' + Date.now() + '.guardado'); } catch (x) {} FC.log('arquivo com defeito', path.basename(file)); return {}; }
  };

  // ---------- ajustes e estilos ----------
  const fx = function (k, on, p) { return { k: k, on: on ? 1 : 0, p: p || (FC.FX[k] || { p: [] }).p.map(function (x) { return x[1]; }) }; };
  FC.FX = { pop: { n: 'Pop in', p: [['Força', 55], ['Duração', 35]] }, wave: { n: 'Wave warp', p: [['Altura', 35], ['Largura', 45], ['Velocidade', 50]] }, trem: { n: 'Tremidinha', p: [['Força', 40], ['Velocidade', 55]] } };
  FC.newFx = fx;
  FC.style = function (n, o) { return Object.assign({ n: n, tpl: '', font: 'Segoe UI Bold', size: 46, color: '#ffffff', stroke: 0, shadow: 60, y: 20, lit: '', fx: [fx('pop', 1), fx('wave', 0), fx('trem', 0)] }, o); };
  const defaults = {
    model: 'preciso', keep: 1, direct: 1, words: 3, cas: 0, punc: 0, mul: 0, cens: 0, acc: 0, vert: 0,
    tracks: {},   // { A1: { n: nome, on: 1 } }
    tpl: '',      // template padrao
    quick: '',    // estilo rapido aceso
    folks: {},    // { EU: a pessoa que usa, P...: outras vozes } { n: nome, auto: 1 = nome que ele deu }
    styles: null, // { A1: estilo da pessoa, q...: estilo rapido }
  };
  const c = FC.config = Object.assign({}, defaults, load(FC.paths.config));
  c.tracks = obj(c.tracks);
  if (!c.tl) c.tracks = {}; // nomes da versao de teste, que eram de arquivos e nao de faixas
  if (c.tl !== 3) { Object.keys(c.tracks).forEach(function (k) { c.tracks[k].ask = 1; }); c.tl = 3; } // antes nao existia "Sou eu" nem "Varias pessoas": pergunta uma vez, com os nomes ja preenchidos
  if (!c.ap) { c.direct = 0; c.ap = 1; } // legenda na timeline e nova: a pessoa liga o "Aplicar direto" depois de ver funcionando
  if (c.model !== 'leve') c.model = 'preciso'; // o "Maximo" saiu: errava mais e era mais lento
  c.folks = obj(c.folks);
  // Estilos prontos. Cada um e completo: usa o template do plugin (kit) e nunca se mistura com o template da pessoa
  // Os virais seguem os estilos de legenda mais copiados em videos curtos: contorno 10 a 15, sombra 85% a 135 graus, tudo em maiusculas, palavra falada em cor.
  // stroke = 0,3 px por ponto em letra de 100 px; sh = sombra; cas 2 = maiusculas; hop = pulo da palavra falada, em %
  const READY = {
    qviral: ['Viral', { kit: 'Viral', own: 0, lit: '#ffe03d', stroke: 42, sh: 'forte', cas: 2 }], // Hormozi: Montserrat Black
    qviralalto: ['Viral alto', { kit: 'Viral alto', own: 0, lit: '#3dff5a', stroke: 36, sh: 'forte', cas: 2 }], // a versao com Anton, destaque verde
    qviralgibi: ['Viral gibi', { kit: 'Viral gibi', own: 0, lit: '#ffe03d', stroke: 34, sh: 'forte', cas: 2, hop: 18 }], // MrBeast: letra de gibi, a palavra entra em 118% e assenta em 0,09 segundo
    qgrito: ['Grito', { kit: 'Viral', size: 78, color: '#ff4d4d', colOn: 1, stroke: 13, fx: [['pop', 1], ['wave', 0], ['trem', 1, [90, 85]]] }],
    qdeboche: ['Deboche', { kit: 'Viral', size: 50, color: '#ffe03d', colOn: 1, stroke: 15, fx: [['pop', 0], ['wave', 1], ['trem', 0]] }],
  };
  FC.SHADE = { leve: { op: 85, ang: 180, dist: 5, size: 0, blur: 52 }, forte: { op: 85, ang: 135, dist: 5, size: 24, blur: 45 } };
  FC.ready = function (k) { const r = READY[k]; if (!r) return null; const o = Object.assign({}, r[1]); if (o.fx) o.fx = o.fx.map(function (x) { return fx(x[0], x[1], x[2] && x[2].slice()); }); return FC.style(r[0], o); };
  if (!c.styles) c.styles = {};
  const before = Object.keys(c.styles); // os que ja existiam antes desta versao
  if (!c.pr) { // os virais ficavam escondidos na lista de templates, e o Grito entrava por cima do template da pessoa
    const old = Object.keys(c.styles).length;
    Object.keys(READY).forEach(function (k) { const s = c.styles[k]; if (!s) { if (!old || READY[k][1].own === 0) c.styles[k] = FC.ready(k); } else if (!s.tpl) s.kit = READY[k][1].kit; });
    Object.keys(c.styles).forEach(function (k) { const s = c.styles[k]; if (k[0] === 'q' && !s.tpl && !s.kit) { if (c.tpl) { s.tpl = c.tpl; if (s.own === undefined) s.own = 1; } else s.kit = 'Viral'; } }); c.pr = 1;
  }
  if (c.pr < 2) { // a previa mostrava o contorno quase 3 vezes mais fino que o Premiere: o numero muda para os dois ficarem como a previa era. Viral sem mexer vira o novo
    before.forEach(function (k) {
      const s = c.styles[k]; if (k[0] !== 'q' || s.tpl) return; const plain = READY[k] && READY[k][1].own === 0 && !s.own && s.size === 46 && !s.stroke && !s.strokeOn && !s.strokeC && !s.fontOn && !s.colOn && s.y === 20 && s.lit === '#ffe03d';
      if (plain) { c.styles[k] = FC.ready(k); return; } s.stroke = s.stroke || s.strokeOn ? Math.round((s.stroke || 0) * 0.367) : 15; s.strokeOn = 1;
      if (READY[k]) ['sh', 'cas', 'hop'].forEach(function (x) { const v = READY[k][1][x]; if (v !== undefined) s[x] = v; });
    }); c.pr = 2;
  }
  FC.tplOf = function (s) { return s.tpl || (s.kit ? path.join(FC.paths.extension, 'modelos', s.kit + '.mogrt') : ''); };
  let t = 0;
  FC.saveConfig = function (now) { clearTimeout(t); if (now === true) { t = 0; save(FC.paths.config, c); } else t = setTimeout(function () { FC.saveConfig(true); }, 300) || 1; };

  const COLORS = ['#ffffff', '#8fd8ff', '#ffe03d', '#8df0a8', '#ff9ad5', '#ffb27a'], TONS = ['#7c86d8', '#2fbf9a', '#f0a03c', '#5c9a55', '#ee7aa8', '#c79ae0']; // tom = cor do nome da pessoa na aba Falas
  Object.keys(c.styles).forEach(function (k) { const s = c.styles[k], i = ['Iris', 'Caribbean', 'Mango', 'Forest', 'Rose', 'Lavender'].indexOf(s.label); if (k[0] !== 'q' && !s.tom) s.tom = TONS[Math.max(0, i)]; delete s.label; }); // ate a 0.1.15 vinha da label do Premiere
  FC.track = function (id) { // primeira vez de uma faixa: nome e estilo de partida
    const n = Number(String(id).replace(/\D/g, '')) || 1;
    if (!c.tracks[id]) c.tracks[id] = { n: 'Faixa ' + n, on: 1, ask: 1 }; // ask: ninguem disse ainda de quem e
    if (!c.styles[id]) { // primeira pessoa de todas: nasce com o que foi escolhido antes de transcrever
      const first = c.styles.EU && Object.keys(c.styles).every(function (k) { return k[0] === 'q' || k === 'EU'; });
      c.styles[id] = first ? JSON.parse(JSON.stringify(c.styles.EU)) : FC.style('', { color: COLORS[(n - 1) % 6] }); c.styles[id].tom = TONS[(n - 1) % 6];
    }
    return c.tracks[id];
  };
  // Pessoa: a dona de uma faixa (A1, A2...), quem usa o plugin (EU) ou uma voz que ele separou (P...)
  FC.person = function (id, n) {
    if (id[0] === 'A') return FC.track(id);
    if (!c.folks[id]) { let k = 1; const has = function (x) { return Object.keys(c.folks).some(function (y) { return c.folks[y].n === x && !c.folks[y].off; }); }; while (has('Pessoa ' + k)) k++; c.folks[id] = n ? { n: n } : { n: id === 'EU' ? 'Eu' : 'Pessoa ' + k, auto: 1 }; }
    if (!c.styles[id]) { const u = {}; Object.keys(c.folks).concat(Object.keys(c.tracks)).forEach(function (y) { if (c.styles[y]) u[c.styles[y].color] = 1; }); let i = id === 'EU' ? 0 : COLORS.findIndex(function (x) { return !u[x]; }); if (i < 0) i = Object.keys(c.folks).length % 6; c.styles[id] = FC.style('', { color: COLORS[i], tom: TONS[i] }); }
    return c.folks[id];
  };
  // tamanho e efeitos: 1 = os do painel, 0 = os do template. Estilo rapido ja nasce com os dele
  FC.own = function (k) { const s = c.styles[k] || {}; return s.own === undefined ? (k[0] === 'q' && !s.tpl ? 1 : 0) : s.own; };
  const ORDER = Object.keys(READY), at = function (k) { const i = ORDER.indexOf(k); return i < 0 ? 99 : i; };
  FC.quick = function () { return Object.keys(c.styles).filter(function (k) { return k[0] === 'q'; }).sort(function (a, b) { return at(a) - at(b); }); };

  // ---------- glossario ----------
  const g = load(FC.paths.glossary); g.words = Array.isArray(g.words) ? g.words.filter(function (w) { return typeof w === 'string'; }) : []; g.learned = obj(g.learned);
  let made = null;
  FC.gloss = {
    words: g.words, learned: g.learned,
    add: function (w) { w = String(w).trim().slice(0, 40); if (!w || g.words.some(function (x) { return x.toLowerCase() === w.toLowerCase(); })) return false; g.words.push(w); made = null; save(FC.paths.glossary, g); return true; },
    remove: function (i) { const w = g.words.splice(i, 1)[0]; Object.keys(g.learned).forEach(function (k) { if (g.learned[k] === w) delete g.learned[k]; }); made = null; save(FC.paths.glossary, g); return w; },
    learn: function (from, to) { const k = window.FC_TEXT.norm(from); if (k) g.learned[k] = to; made = null; FC.gloss.add(to); save(FC.paths.glossary, g); },
    get: function () { return made || (made = window.FC_TEXT.glossary({ words: g.words, learned: g.learned, pack: window.FC_WORDS })); },
  };

  // ---------- falas do projeto ----------
  let file = '', name = '', data = { falas: [] }, pt = 0;
  FC.project = {
    get falas() { return data.falas; }, set falas(v) { data.falas = v; FC.project.save(); },
    get name() { return name; },
    get range() { return data.range; }, set range(v) { data.range = v; FC.project.save(); }, // trecho transcrito [de, ate]: aplicar de novo limpa ate as falas apagadas nas pontas
    hold: false, // transcrevendo: o arquivo so muda quando acabar. Fechar no meio nao perde as falas antigas
    get put() { return data.put; }, set put(v) { data.put = v; FC.project.save(); }, // o que esta na timeline: { base, L: [{ a, b, l, k }] }
    open: function (p) { // '' = projeto ainda nao salvo no Premiere
      const f = path.join(FC.paths.projects, crypto.createHash('md5').update(String(p || 'sem projeto').toLowerCase()).digest('hex').slice(0, 16) + '.json');
      if (f === file) return false;
      FC.project.flush(); file = f; name = p ? String(p).split(/[\\/]/).pop() : ''; const d = load(f);
      data = { path: p || '', falas: Array.isArray(d.falas) ? d.falas.filter(function (x) { return x && Array.isArray(x.ws) && x.ws.length && x.w; }) : [], put: d.put && Array.isArray(d.put.L) ? d.put : null, range: Array.isArray(d.range) ? d.range : null };
      return true;
    },
    save: function () { if (FC.project.hold) return; clearTimeout(pt); pt = setTimeout(FC.project.flush, 400) || 1; },
    flush: function () { if (!pt) return; clearTimeout(pt); pt = 0; if (!file) return; try { FC.mkdirp(FC.paths.projects); } catch (e) {} save(file, data); },
  };
  window.addEventListener('beforeunload', function () { if (t) FC.saveConfig(true); FC.project.flush(); });
})();
