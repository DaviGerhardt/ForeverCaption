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
  FC.style = function (n, o) { return Object.assign({ n: n, tpl: '', font: 'Segoe UI Bold', size: 46, color: '#ffffff', stroke: 0, shadow: 60, y: 20, label: 'Iris', fx: [fx('pop', 1), fx('wave', 0), fx('trem', 0)] }, o); };
  const defaults = {
    model: 'preciso', keep: 1, direct: 1, words: 3, cas: 0, punc: 0, mul: 0, cens: 0, vert: 0,
    tracks: {},   // { A1: { n: nome, on: 1 } }
    styles: null, // { A1: estilo da pessoa, q...: estilo rapido }
  };
  const c = FC.config = Object.assign({}, defaults, load(FC.paths.config));
  c.tracks = obj(c.tracks);
  if (!c.tl) c.tracks = {}; // nomes da versao de teste, que eram de arquivos e nao de faixas
  if (c.tl !== 2) { Object.keys(c.tracks).forEach(function (k) { if (/^Faixa \d+$/.test(c.tracks[k].n)) c.tracks[k].ask = 1; }); c.tl = 2; } // a 0.1.4 criava faixas sozinha: pergunta de novo
  if (!c.styles) c.styles = { qgrito: FC.style('Grito', { size: 78, color: '#ff4d4d', stroke: 35, label: 'Rose', fx: [fx('pop', 1), fx('wave', 0), fx('trem', 1, [90, 85])] }), qdeboche: FC.style('Deboche', { color: '#ffe03d', size: 50, label: 'Yellow', fx: [fx('pop', 0), fx('wave', 1), fx('trem', 0)] }) };
  let t = 0;
  FC.saveConfig = function (now) { clearTimeout(t); if (now === true) { t = 0; save(FC.paths.config, c); } else t = setTimeout(function () { FC.saveConfig(true); }, 300) || 1; };

  const COLORS = ['#ffffff', '#8fd8ff', '#ffe03d', '#8df0a8', '#ff9ad5', '#ffb27a'], LABELS = ['Iris', 'Caribbean', 'Mango', 'Forest', 'Rose', 'Lavender'];
  FC.track = function (id) { // primeira vez de uma faixa: nome e estilo de partida
    const n = Number(String(id).replace(/\D/g, '')) || 1;
    if (!c.tracks[id]) c.tracks[id] = { n: 'Faixa ' + n, on: 1, ask: 1 }; // ask: ninguem disse ainda de quem e
    if (!c.styles[id]) c.styles[id] = FC.style('', { color: COLORS[(n - 1) % 6], label: LABELS[(n - 1) % 6] });
    return c.tracks[id];
  };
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
    open: function (p) { // '' = projeto ainda nao salvo no Premiere
      const f = path.join(FC.paths.projects, crypto.createHash('md5').update(String(p || 'sem projeto').toLowerCase()).digest('hex').slice(0, 16) + '.json');
      if (f === file) return false;
      FC.project.flush(); file = f; name = p ? String(p).split(/[\\/]/).pop() : ''; const d = load(f);
      data = { path: p || '', falas: Array.isArray(d.falas) ? d.falas.filter(function (x) { return x && Array.isArray(x.ws) && x.ws.length && x.w; }) : [] };
      return true;
    },
    save: function () { clearTimeout(pt); pt = setTimeout(FC.project.flush, 400) || 1; },
    flush: function () { if (!pt) return; clearTimeout(pt); pt = 0; if (!file) return; try { FC.mkdirp(FC.paths.projects); } catch (e) {} save(file, data); },
  };
  window.addEventListener('beforeunload', function () { if (t) FC.saveConfig(true); FC.project.flush(); });
})();
