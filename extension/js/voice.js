// ForeverCaption - by revmpt
// Vozes: baixa o modelo uma vez, ouve os pedacos em segundo plano e lembra como cada pessoa soa.
// As assinaturas ficam so neste PC, em vozes.json.
(function () {
  'use strict';
  const FC = window.FC, S = window.FC_SOUND, V = window.FC_VOICES, { fs, path } = FC.node, crypto = FC.node.require('crypto');
  const NAME = 'voz-campplus-lm.onnx', SHA = '0be5daa2973ccf935ff75016ac908e78a2b8bba6b0d92a4d51474a6f4e767704';
  const URL0 = 'https://huggingface.co/csukuangfj/speaker-embedding-models/resolve/7829dca2f727a909e19d85983779c16db91a8f98/wespeaker_en_voxceleb_CAM%2B%2B_LM.onnx';
  const file = path.join(FC.paths.models, NAME), store = path.join(FC.paths.data, 'vozes.json');
  let getting = null;
  function model() {
    if (fs.existsSync(file)) return Promise.resolve(); if (getting) return getting;
    FC.mkdirp(FC.paths.models); const tmp = file + '.novo';
    const p = getting = FC.download(URL0, tmp, null, { 'User-Agent': 'ForeverCaption' }).then(function () {
      if (crypto.createHash('sha256').update(fs.readFileSync(tmp)).digest('hex') !== SHA) { fs.unlinkSync(tmp); throw new Error('o arquivo das vozes veio com defeito'); }
      fs.renameSync(tmp, file);
    }, function (e) { throw new Error(/ENOTFOUND|EAI_AGAIN|ECONNREFUSED/.test(e.code) ? 'sem internet para baixar as vozes' : e.message); });
    const end = function () { getting = null; }; p.then(end, end); return p;
  }

  // dois ajudantes fora da tela; somem depois de 1 minuto parados
  let team = null, idle = 0, seq = 0; const wait = {};
  function open() {
    if (team) return team;
    const mk = function (f, type) { return URL.createObjectURL(new Blob([fs.readFileSync(path.join(FC.paths.extension, f))], { type: type })); };
    const code = mk('js/voice-worker.js', 'text/javascript'), js = mk('lib/ort.wasm.min.js', 'text/javascript'), wasm = mk('lib/ort-wasm.wasm', 'application/wasm'), n = FC.node.os.cpus().length > 4 ? 2 : 1;
    const me = team = { L: [], next: 0 };
    me.p = Promise.all(Array.from({ length: n }, function () { const w = new Worker(code); me.L.push(w); w.onmessage = function (e) { const q = wait[e.data.id]; delete wait[e.data.id]; if (q) { if (e.data.err) q.no(new Error(e.data.err)); else q.ok(e.data.v); } }; w.onerror = function (e) { Object.keys(wait).forEach(function (k) { if (wait[k].w === w) { wait[k].no(new Error(e.message || 'ajudante parou')); delete wait[k]; } }); }; return send(w, { js: js, wasm: wasm, model: new Uint8Array(fs.readFileSync(file)) }); }));
    me.p.catch(function () { close(); }); return me;
  }
  function send(w, d) { return new Promise(function (ok, no) { d.id = ++seq; wait[d.id] = { ok: ok, no: no, w: w }; w.postMessage(d); }); }
  function close() { if (team) team.L.forEach(function (w) { w.terminate(); }); team = null; Object.keys(wait).forEach(function (k) { wait[k].no(new Error('cancelado')); delete wait[k]; }); }
  async function embed(pcm) {
    clearTimeout(idle); await model(); const t = open(); await t.p; clearTimeout(idle);
    const v = await send(t.L[t.next++ % t.L.length], { pcm: new Float32Array(pcm) }); clearTimeout(idle); idle = setTimeout(function () { if (!Object.keys(wait).length) close(); }, 60000); return v;
  }

  // ---------- quem ele conhece ----------
  let book = null;
  const all = function () { if (book) return book; book = {}; const d = FC.readJSON(store, null); if (!d && fs.existsSync(store)) { try { fs.copyFileSync(store, store + '.' + Date.now() + '.guardado'); } catch (e) {} } Object.keys(d || {}).forEach(function (k) { if (Array.isArray(d[k])) book[k] = d[k].filter(function (v) { return Array.isArray(v) && v.length === 512; }); }); return book; };
  const save = function () { try { FC.writeJSON(store, book); } catch (e) { FC.log('guardar vozes', e.message); } };
  const print = function (id) { const L = all()[id]; return L && L.length ? V.mean(L) : null; };
  function learn(id, v) { const b = all(); (b[id] = b[id] || []).push(v.map(function (x) { return +x.toFixed(4); })); if (b[id].length > 8) b[id].shift(); save(); }
  function forget(id) { delete all()[id]; save(); }
  function merge(from, to) { const b = all(); b[to] = (b[to] || []).concat(b[from] || []).slice(-8); delete b[from]; save(); }

  // ---------- ouvir as falas de uma faixa ----------
  function ear(track) { // guarda o que ja ouviu, para ir adiantando enquanto o texto sai
    const have = {}, key = function (f, r) { return f.ws[r[0]].a.toFixed(2) + '-' + f.ws[r[1] - 1].b.toFixed(2); };
    const hear = function (f, r) { const k = key(f, r); return have[k] || (have[k] = embed(S.slice(track.pcm, f.ws[r[0]].a - track.t0 - 0.05, f.ws[r[1] - 1].b - track.t0 + 0.1)).then(function (v) { have[k].v = v; return v; })); };
    return {
      ahead: function (falas) { falas.forEach(function (f) { V.parts(f).forEach(function (r) { hear(f, r).catch(function () {}); }); }); },
      solve: async function (falas, known, halt) { for (const f of falas) for (const r of V.parts(f)) { await hear(f, r); if (halt) halt(); } return V.solve(falas, function (f, k) { const h = have[key(f, V.parts(f)[k])]; return h && h.v; }, known); },
      // a voz da faixa inteira, pelas falas mais compridas. null = pouca voz para saber
      whole: async function (falas, min) { const L = falas.filter(function (f) { return f.b - f.a >= 1.2; }).sort(function (a, b) { return b.b - b.a - a.b + a.a; }).slice(0, 6), v = []; for (const f of L) v.push(await hear(f, [0, f.ws.length])); return L.reduce(function (s, f) { return s + f.b - f.a; }, 0) < (min || 3) ? null : V.mean(v); },
    };
  }
  FC.voice = { ear: ear, print: print, learn: learn, forget: forget, merge: merge, model: model, close: close, like: V.dot, embed: embed };
  window.addEventListener('beforeunload', close);
})();
