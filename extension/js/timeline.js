// ForeverCaption - by revmpt
// Ponte com a timeline. Le o som direto dos arquivos que estao nela; nada e exportado nem alterado.
//   scan()       -> { from, to, tracks: [{ id, name, clips }] }   rapido, sem abrir o som
//   capture(s)   -> { tracks: [{ id, pcm, t0 }], from, to }
//   por as legendas na timeline: apply.js
(function () {
  'use strict';
  const FC = window.FC, S = window.FC_SOUND, M = window.FC_MP4, { fs, path } = FC.node, R = S.RATE;
  const MAX = 3600, STEP = 120, base = function (f) { return path.basename(f); };

  function parse(v) {
    const L = v.split('\n'), h = L.shift().split('\t');
    return { mode: h[0], from: +h[1], to: +h[2], none: +h[3], clips: L.filter(Boolean).map(function (r) { const c = r.split('\t'); return { tr: +c[0], name: decodeURIComponent(c[1]), a: +c[2], b: +c[3], i: +c[4], o: +c[5], use: c[6] === '1', rev: c[7] === '1', file: decodeURIComponent(c[8]).replace(/^\\\\\?\\/, '') }; }) };
  }

  // De qual som do arquivo cada clipe e? O Premiere nao conta. Mas os sons do mesmo video entram juntos, em
  // faixas seguidas e na ordem do arquivo. Se algum foi apagado, vale o que os outros cortes mostram.
  // Sem nenhum corte completo para comparar, fica `guess` e o painel pergunta. saved(faixa, sons) = o que ja foi respondido
  // count(file) = quantos sons o arquivo tem
  function assign(clips, count, saved) {
    const G = {}, know = {}; clips.forEach(function (c) { c.n = count(c.file); const k = [c.file, c.a.toFixed(2), c.i.toFixed(2)].join('|'); (G[k] = G[k] || []).push(c); });
    const left = [];
    Object.keys(G).forEach(function (k) {
      const g = G[k].sort(function (x, y) { return x.tr - y.tr; }), n = g[0].n;
      if (n < 2) g.forEach(function (c) { c.st = 0; });
      else if (g.length % n === 0) g.forEach(function (c, i) { c.st = Math.floor(i / (g.length / n)); know[c.file + '|' + c.tr] = know[n + '|' + c.tr] = c.st; });
      else left.push(g);
    });
    left.forEach(function (g) { g.forEach(function (c) { const a = know[c.file + '|' + c.tr], b = know[c.n + '|' + c.tr]; const v = a !== undefined ? a : b !== undefined ? b : saved ? saved(c.tr, c.n) : undefined; c.guess = v === undefined; c.st = c.guess ? Math.min(c.tr, c.n) - 1 : v; }); });
    return clips;
  }

  function sounds(file) {
    if (!fs.existsSync(file)) throw new Error('não achei o arquivo “' + base(file) + '”');
    const m = M.open(file); if (m && !m.audio.length) throw new Error('“' + base(file) + '” não tem som'); return m;
  }
  // quais faixas entram se transcrever agora: so olha, sem abrir arquivo nenhum
  async function peek() { const r = await FC.host('fc_scan', []), T = {}; if (r.ok) parse(r.value).clips.forEach(function (c) { if (c.use) T['A' + c.tr] = 1; }); return Object.keys(T); }
  async function scan(only) { // only = [inicio, fim]: aquele trecho, sem olhar a selecao
    const r = await FC.host('fc_scan', only || []); if (!r.ok) throw new Error(r.error);
    const s = parse(r.value); if (s.to - s.from > MAX) throw new Error('o trecho tem mais de 1 hora, escolha um menor');
    if (!s.clips.some(function (c) { return c.use; })) throw new Error(s.none ? 'esse trecho é uma sequência dentro de outra, abra a de dentro para transcrever' : 'não tem som nesse trecho');
    assign(s.clips, function (f) { try { const m = sounds(f); return m ? m.audio.length : 1; } catch (e) { return 1; } }, function (tr, n) { const k = FC.config.tracks['A' + tr]; return k && k.snd ? k.snd[n] : undefined; });
    const T = {}; s.clips.forEach(function (c) { if (!c.use) return; const id = 'A' + c.tr; (T[id] = T[id] || { id: id, name: /^(audio|áudio|faixa)\s*\d*$/i.test(c.name.trim()) ? '' : c.name.trim(), clips: [] }).clips.push(c); });
    if (!only) FC.log('timeline', s.mode, (s.to - s.from).toFixed(1) + ' s', s.clips.map(function (c) { return 'A' + c.tr + (c.use ? '' : '(fora)') + '=som ' + (c.st + 1) + '/' + c.n + (c.guess ? '?' : ''); }).slice(0, 12).join(' '));
    return { from: s.from, to: s.to, none: s.none, tracks: Object.keys(T).map(function (k) { return T[k]; }).sort(function (a, b) { return a.id.slice(1) - b.id.slice(1); }) };
  }

  async function decode(ab) { // -> mono, 16 kHz
    const b = await new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, R, R).decodeAudioData(ab), n = b.numberOfChannels, x = new Float32Array(b.length);
    for (let c = 0; c < n; c++) { const d = b.getChannelData(c); for (let k = 0; k < d.length; k++) x[k] += d[k] / n; }
    return x;
  }
  let last = { key: '', pcm: null };
  async function whole(file) { // WAV, MP3 e afins: abre inteiro
    const st = fs.statSync(file), key = file + st.mtimeMs; if (last.key === key) return last.pcm;
    if (/\.(mkv|avi|mxf|webm)$/i.test(file)) throw new Error('ainda não leio ' + path.extname(file).slice(1).toUpperCase() + ' (“' + base(file) + '”), use MP4 ou MOV'); if (st.size > 700 * 1048576) throw new Error('“' + base(file) + '” é grande demais');
    const u = fs.readFileSync(file); let pcm;
    try { pcm = u[0] === 82 && u[1] === 73 && u[8] === 87 ? S.readWav(new Uint8Array(u.buffer, u.byteOffset, u.length)) : await decode(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)); } catch (e) { throw new Error('não consegui ler o som de “' + base(file) + '”'); }
    last = { key: key, pcm: pcm }; return pcm;
  }
  // som do arquivo entre a e b (segundos do arquivo)
  async function sound(file, st, a, b, halt) {
    const out = new Float32Array(Math.max(0, Math.round((b - a) * R))), m = sounds(file);
    if (!m) { const x = await whole(file), s = Math.round(a * R); out.set(x.subarray(Math.max(0, s), Math.max(0, Math.min(x.length, s + out.length))), Math.max(0, -s)); return out; }
    const t = m.audio[st]; if (!t.ok) throw new Error('não consegui ler o som de “' + base(file) + '” (formato ' + t.codec.trim() + ')');
    for (let p = a; p < b; p += STEP) {
      if (halt) halt(); const e = Math.min(b, p + STEP), r = t.pcm ? M.pcm(file, t, p, e) : M.read(file, t, p, e); if (!r) continue; let x;
      if (t.pcm) x = S.resample(r.x, r.sr); else try { x = await decode(r.data.buffer.slice(r.data.byteOffset, r.data.byteOffset + r.data.length)); } catch (err) { throw new Error('não consegui abrir o som de “' + base(file) + '”'); }
      const from = Math.round((p - a) * R), to = Math.min(out.length, Math.round((e - a) * R)), shift = Math.round((r.t - a) * R); // o pedaco lido comeca um pouco antes
      for (let k = from; k < to; k++) { const q = k - shift; if (q >= 0 && q < x.length) out[k] = x[q]; }
    }
    return out;
  }
  // um clipe da timeline, so a parte entre from e to, ja na velocidade dele
  async function clip(c, from, to, halt) {
    const a = Math.max(c.a, from), b = Math.min(c.b, to), sp0 = (c.o - c.i) / (c.b - c.a), sp = Math.abs(sp0 - 1) < 0.005 || !(sp0 > 0) ? 1 : sp0;
    const i = c.rev ? c.o - (b - c.a) * sp : c.i + (a - c.a) * sp, x = await sound(c.file, c.st, i, i + (b - a) * sp, halt); if (c.rev) x.reverse();
    if (sp === 1) return { a: a, x: x };
    const y = new Float32Array(Math.round((b - a) * R)); for (let k = 0; k < y.length; k++) { const q = k * sp, f = Math.floor(q); y[k] = (x[f] || 0) * (1 - q + f) + (x[f + 1] || 0) * (q - f); } return { a: a, x: y };
  }
  async function capture(s, halt) {
    const tracks = [];
    for (const t of s.tracks) {
      const pcm = new Float32Array(Math.round((s.to - s.from) * R));
      for (const c of t.clips) { const r = await clip(c, s.from, s.to, halt), o = Math.round((r.a - s.from) * R); for (let k = 0; k < r.x.length && o + k < pcm.length; k++) pcm[o + k] += r.x[k]; }
      tracks.push({ id: t.id, pcm: pcm, t0: s.from });
    }
    return { tracks: tracks, from: s.from, to: s.to };
  }

  // toca 4 segundos da parte mais falada, para saber de quem e a faixa
  let cx = null, node = null;
  function hush() { if (node) { try { node.onended = null; node.stop(); } catch (e) {} node = null; } }
  async function listen(s, id, done) {
    hush(); const t = s.tracks.find(function (x) { return x.id === id; }), end = Math.min(s.to, s.from + 120), x = (await capture({ from: s.from, to: end, tracks: [t] })).tracks[0].pcm;
    const e = S.energy(x), n = Math.min(400, e.length); let sum = 0, best = -1e9, at = 0; const lin = e.map(function (v) { return Math.max(v, -60); });
    for (let k = 0; k < lin.length; k++) { sum += lin[k]; if (k >= n) sum -= lin[k - n]; if (k >= n - 1 && sum > best) { best = sum; at = k - n + 1; } }
    const y = x.slice(at * R / 100, (at + n) * R / 100); if (!y.length) return done();
    await sing(y, done);
  }
  async function sing(y, done) {
    cx = cx || new (window.AudioContext || window.webkitAudioContext)(); const b = cx.createBuffer(1, y.length, R); b.copyToChannel(y, 0); if (cx.state === 'suspended') await cx.resume();
    node = cx.createBufferSource(); node.buffer = b; node.connect(cx.destination); node.onended = function () { node = null; done(); }; node.start();
  }
  // toca a fala (de a ate b da timeline) aqui no painel. id = faixa dela; sem saber qual e, toca todas
  let pl = null;
  function halt() { const p = pl; if (!p) return; pl = null; cancelAnimationFrame(p.t); hush(); p.done(); }
  async function play(a, b, id, done, onAt) {
    halt(); hush(); const p = pl = { t: 0, done: done };
    try {
      const s = await scan([a, b]); if (pl !== p) return; const T = s.tracks.filter(function (t) { return t.id === id; }), on = T.length ? T : s.tracks.filter(function (t) { const k = FC.config.tracks[t.id]; return !k || k.on; });
      const c = await capture({ from: a, to: b, tracks: on }); if (pl !== p) return; const y = new Float32Array(Math.round((b - a) * R)); let top = 0;
      c.tracks.forEach(function (t) { for (let k = 0; k < y.length; k++) y[k] += t.pcm[k] || 0; }); y.forEach(function (v) { top = Math.max(top, Math.abs(v)); }); if (top < 0.001) throw new Error('não tem som nesse trecho da timeline');
      const g = Math.min(4, 0.8 / top), n = Math.min(160, y.length); for (let k = 0; k < y.length; k++) y[k] *= g; for (let k = 0; k < n; k++) { y[k] *= k / n; y[y.length - 1 - k] *= k / n; } // fala baixinha sobe um pouco, e as pontas nao estalam
      await sing(y, halt); if (pl !== p) { hush(); return; } const t0 = cx.currentTime; (function tick() { if (pl !== p) return; if (onAt) onAt(a + cx.currentTime - t0); p.t = requestAnimationFrame(tick); })();
    } catch (e) { if (pl !== p) return; halt(); throw e; }
  }
  FC.timeline = { ready: false, play: play, halt: halt, scan: scan, capture: capture, listen: listen, hush: hush, assign: assign, parse: parse, seek: function (t) { return FC.host('fc_seek', [t]); } };
})();
