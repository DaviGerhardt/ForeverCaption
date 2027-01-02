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
  if (!c.styles) c.styles = { qgrito: FC.style('Grito', { size: 78, color: '#ff4d4d', stroke: 35, fx: [fx('pop', 1), fx('wave', 0), fx('trem', 1, [90, 85])] }), qdeboche: FC.style('Deboche', { color: '#ffe03d', size: 50, fx: [fx('pop', 0), fx('wave', 1), fx('trem', 0)] }) };
  let t = 0;
  FC.saveConfig = function (now) { clearTimeout(t); if (now === true) { t = 0; save(FC.paths.config, c); } else t = setTimeout(function () { FC.saveConfig(true); }, 300) || 1; };

  const COLORS = ['#ffffff', '#8fd8ff', '#ffe03d', '#8df0a8', '#ff9ad5', '#ffb27a'], TONS = ['#7c86d8', '#2fbf9a', '#f0a03c', '#5c9a55', '#ee7aa8', '#c79ae0']; // tom = cor do nome da pessoa na aba Falas
  Object.keys(c.styles).forEach(function (k) { const s = c.styles[k], i = ['Iris', 'Caribbean', 'Mango', 'Forest', 'Rose', 'Lavender'].indexOf(s.label); if (k[0] !== 'q' && !s.tom) s.tom = TONS[Math.max(0, i)]; delete s.label; }); // ate a 0.1.15 vinha da label do Premiere
  FC.track = function (id) { // primeira vez de uma faixa: nome e estilo de partida
    const n = Number(String(id).replace(/\D/g, '')) || 1;
    if (!c.tracks[id]) c.tracks[id] = { n: 'Faixa ' + n, on: 1, ask: 1 }; // ask: ninguem disse ainda de quem e
    if (!c.styles[id]) c.styles[id] = FC.style('', { color: COLORS[(n - 1) % 6], tom: TONS[(n - 1) % 6] });
    return c.tracks[id];
  };
  // Pessoa: a dona de uma faixa (A1, A2...), quem usa o plugin (EU) ou uma voz que ele separou (P...)
  FC.person = function (id, n) {
    if (id[0] === 'A') return FC.track(id);
    if (!c.folks[id]) { let k = 1; const has = function (x) { return Object.keys(c.folks).some(function (y) { return c.folks[y].n === x; }); }; while (has('Pessoa ' + k)) k++; c.folks[id] = n ? { n: n } : { n: id === 'EU' ? 'Eu' : 'Pessoa ' + k, auto: 1 }; }
    if (!c.styles[id]) { const u = {}; Object.keys(c.folks).concat(Object.keys(c.tracks)).forEach(function (y) { if (c.styles[y]) u[c.styles[y].color] = 1; }); let i = id === 'EU' ? 0 : COLORS.findIndex(function (x) { return !u[x]; }); if (i < 0) i = Object.keys(c.folks).length % 6; c.styles[id] = FC.style('', { color: COLORS[i], tom: TONS[i] }); }
    return c.folks[id];
  };
  // tamanho e efeitos: 1 = os do painel, 0 = os do template. Estilo rapido ja nasce com os dele
  FC.own = function (k) { const s = c.styles[k] || {}; return s.own === undefined ? (k[0] === 'q' && !s.tpl ? 1 : 0) : s.own; };
  FC.quick = function () { return Object.keys(c.styles).filter(function (k) { return k[0] === 'q'; }); };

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
    get put() { return data.put; }, set put(v) { data.put = v; FC.project.save(); }, // o que esta na timeline: { base, L: [{ a, b, l, k }] }
    open: function (p) { // '' = projeto ainda nao salvo no Premiere
      const f = path.join(FC.paths.projects, crypto.createHash('md5').update(String(p || 'sem projeto').toLowerCase()).digest('hex').slice(0, 16) + '.json');
      if (f === file) return false;
      FC.project.flush(); file = f; name = p ? String(p).split(/[\\/]/).pop() : ''; const d = load(f);
      data = { path: p || '', falas: Array.isArray(d.falas) ? d.falas.filter(function (x) { return x && Array.isArray(x.ws) && x.ws.length && x.w; }) : [], put: d.put && Array.isArray(d.put.L) ? d.put : null };
      return true;
    },
    save: function () { clearTimeout(pt); pt = setTimeout(FC.project.flush, 400) || 1; },
    flush: function () { if (!pt) return; clearTimeout(pt); pt = 0; if (!file) return; try { FC.mkdirp(FC.paths.projects); } catch (e) {} save(file, data); },
  };
  window.addEventListener('beforeunload', function () { if (t) FC.saveConfig(true); FC.project.flush(); });
})();
