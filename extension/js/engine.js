// ForeverCaption - by revmpt
// Motor: baixa o modelo uma vez, deixa o Whisper pronto na memoria e transcreve no proprio PC.
// Nenhum audio sai do computador.
(function () {
  'use strict';
  const FC = window.FC, T = window.FC_TEXT, S = window.FC_SOUND;
  const { fs, path, cp, http, https, proc, Buffer } = FC.node;
  const crypto = FC.node.require('crypto'), net = FC.node.require('net');

  const HUB = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/';
  const MODELS = {
    preciso: { file: 'ggml-large-v3-turbo-q5_0.bin', mb: 547, sha1: 'e050f7970618a659205450ad97eb95a18d69c9ee', heads: 'large.v3.turbo' },
    leve: { file: 'ggml-small-q5_1.bin', mb: 181, sha1: '6fe57ddcfdd1c6b07cdcc73aaf620810ce5fc771', heads: 'small' },
  };
  Object.keys(MODELS).forEach(function (k) { MODELS[k].url = HUB + MODELS[k].file; });
  const model = function () { return MODELS[FC.config.model] || MODELS.preciso; };
  const fileOf = function (m) { return path.join(FC.paths.models, m.file); };
  const has = function (m) { try { return fs.statSync(fileOf(m || model())).size > 1e5; } catch (e) { return false; } };

  // ---------- baixar o modelo: continua de onde parou, confere e so entao vale ----------
  let dl = null;
  function download(onProgress) {
    if (dl) { dl.on.push(onProgress); return dl.p; }
    const m = model(), file = fileOf(m), part = file + '.part', job = dl = { on: [onProgress], req: null, stop: false };
    const tell = function (a, b) { job.on.forEach(function (f) { if (f) f(a, b); }); };
    FC.mkdirp(FC.paths.models);
    job.p = new Promise(function (resolve, reject) {
      let etag = '';
      function go(link, left, first) {
        if (job.stop) { reject(new Error('cancelado')); return; }
        let have = 0; try { have = fs.statSync(part).size; } catch (e) {}
        const u = new URL(link), h = { 'User-Agent': 'ForeverCaption' }; if (have) h.Range = 'bytes=' + have + '-';
        const req = job.req = (u.protocol === 'http:' ? http : https).get({ protocol: u.protocol, hostname: u.hostname, port: u.port || undefined, path: u.pathname + u.search, headers: h }, function (res) {
          const x = /^"?([a-f0-9]{64})"?$/i.exec(res.headers['x-linked-etag'] || ''); if (x) etag = x[1].toLowerCase(); // SHA-256 informado pelo site
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && left > 0) { res.resume(); go(new URL(res.headers.location, link).toString(), left - 1); return; }
          if (res.statusCode === 416 && first) { res.resume(); try { fs.unlinkSync(part); } catch (e) {} go(link, left, false); return; }
          if (res.statusCode !== 200 && res.statusCode !== 206) { res.resume(); reject(new Error('o site respondeu ' + res.statusCode)); return; }
          if (res.statusCode === 200) have = 0;
          const total = have + (Number(res.headers['content-length']) || 0); let got = have, t = 0;
          const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
          res.on('data', function (c) { got += c.length; const n = Date.now(); if (n - t > 120) { t = n; tell(got, total); } });
          const die = function (e) { out.end(); reject(job.stop ? new Error('cancelado') : e); }; // o que ja veio fica guardado
          res.on('aborted', function () { die(new Error('a conexão caiu')); }); res.on('error', die);
          out.on('error', function (e) { req.destroy(); reject(e.code === 'ENOSPC' ? new Error('faltou espaço no disco') : e); });
          res.pipe(out); out.on('finish', function () { if (!job.stop && res.complete && got === total) { tell(total, total); resolve(etag); } });
        });
        req.on('error', function (e) { reject(job.stop ? new Error('cancelado') : /ENOTFOUND|EAI_AGAIN|ECONNREFUSED/.test(e.code) ? new Error('sem internet') : e); });
        req.setTimeout(45000, function () { req.destroy(new Error('a conexão caiu')); });
      }
      go(m.url, 6, true);
    }).then(function (etag) {
      return new Promise(function (resolve, reject) {
        const h = crypto.createHash(etag ? 'sha256' : 'sha1'), want = etag || m.sha1;
        if (!want) { resolve(); return; }
        fs.createReadStream(part, { highWaterMark: 4 << 20 }).on('data', function (c) { h.update(c); }).on('error', reject).on('end', function () {
          if (h.digest('hex') === want) resolve(); else { try { fs.unlinkSync(part); } catch (e) {} reject(new Error('o arquivo veio com defeito, tente de novo')); }
        });
      });
    }).then(function () { fs.renameSync(part, file); FC.log('modelo baixado', m.file); });
    const end = function () { if (dl === job) dl = null; }; job.p.then(end, end);
    return job.p;
  }
  function stopDownload() { if (dl) { dl.stop = true; if (dl.req) dl.req.destroy(); } }

  // ---------- ligar e desligar ----------
  let sv = null; // { p, port, key, ready:Promise, gpu, model }
  let idle = 0, cpuOnly = false, fails = 0, failAt = 0, old = null; // old = motor que ainda esta fechando
  const toCpu = function (why) { cpuOnly = true; fails++; failAt = Date.now(); FC.log('placa falhou, usando o processador', String(fails), why || ''); };
  const IDLE = 5 * 60 * 1000;
  const listeners = []; const emit = function () { listeners.forEach(function (f) { f(state()); }); };
  const state = function () { return { on: !!sv, ready: !!sv && !!sv.ok, gpu: sv ? sv.gpu : '', cpu: cpuOnly, has: has(), loading: !!dl }; };

  function binary() {
    if (proc.env.FC_MOTOR) return proc.env.FC_MOTOR; // so para testes
    const dir = path.join(FC.paths.extension, 'motor'), gpu = path.join(dir, 'forevercaption-motor.exe'), cpu = path.join(dir, 'forevercaption-motor-cpu.exe');
    const vk = fs.existsSync(path.join(proc.env.SystemRoot || 'C:\\Windows', 'System32', 'vulkan-1.dll'));
    return vk && !cpuOnly && fs.existsSync(gpu) ? gpu : cpu;
  }
  function freePort() { return new Promise(function (ok, no) { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', function () { const p = s.address().port; s.close(function () { ok(p); }); }); }); }

  async function boot() {
    const m = model(); if (!has(m)) throw new Error('falta baixar o transcritor');
    const bin = binary(); if (!fs.existsSync(bin)) throw new Error('o motor não está instalado, instale o ForeverCaption de novo');
    const key = crypto.randomBytes(12).toString('hex'), me = sv = { model: m.file, key: key, ok: false, gpu: '', port: 0, err: '' };
    me.ready = (async function () {
      if (old) await Promise.race([old, FC.sleep(4000)]); // o anterior ainda segura a memoria da placa
      me.port = await freePort(); if (sv !== me) throw new Error('cancelado');
      const cores = FC.node.os.cpus().length, th = Math.max(2, Math.min(8, Math.floor(cores / 2)));
      const a = ['-m', fileOf(m), '--host', '127.0.0.1', '--port', String(me.port), '--request-path', '/' + key, '-t', String(th), '-l', 'pt', '-nfa', '-dtw', proc.env.FC_HEADS || m.heads]; // dtw = a hora de cada palavra sai de onde o Whisper prestou atencao no som
      if (cpuOnly) a.push('-ng');
      const p = me.p = cp.spawn(bin, a, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'], cwd: path.dirname(bin) }); let tail = '';
      p.stdin.on('error', function () {});
      p.stderr.on('data', function (d) { tail = (tail + d).slice(-6000); let x; const re = /fc:gpu (\d+)\|(\w+)\|([^|\n]+)\|/g; const u = /fc:usa (-?\d+)/.exec(tail); if (u && !me.gpu) { while ((x = re.exec(tail))) if (x[1] === u[1]) { me.gpu = x[3].trim(); me.big = x[2] === 'dedicada'; } if (!me.gpu) me.gpu = 'processador'; } });
      p.on('error', function (e) { me.err = e.message; me.dead = true; }); p.on('exit', function (c) { me.dead = true; me.err = me.err || 'fechou (' + c + ')'; if (sv === me) { sv = null; if (me.ok) FC.log('motor fechou', String(c), tail.slice(-400)); emit(); } });
      const t0 = Date.now();
      for (;;) {
        if (me.dead && !me.off) { FC.log('motor nao abriu', me.err, tail.slice(-800)); throw new Error('o motor não abriu'); }
        if (sv !== me) { p.kill(); throw new Error('cancelado'); } // trocaram de modelo no meio: nao e defeito da placa
        if (Date.now() - t0 > 90000) { p.kill(); throw new Error('o motor demorou demais para abrir'); }
        const r = await get(me, '/health').catch(function () { return 0; }); if (r === 200) break;
        await FC.sleep(60);
      }
      try { await infer(me, new Float32Array(16000), '').p; } catch (e) { if (sv !== me) throw new Error('cancelado'); throw new Error('o motor não abriu'); } // aquece a placa: a primeira transcricao ja sai rapida
      me.ok = true; if (!me.gpu) me.gpu = 'processador'; FC.log('motor pronto em ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s', me.gpu, m.file); emit();
      return me;
    })();
    me.ready.catch(function (e) { me.err = e.message; if (sv === me) sv = null; try { if (me.p) me.p.kill(); } catch (x) {} emit(); });
    emit(); return me.ready;
  }
  function touch() { clearTimeout(idle); idle = setTimeout(function () { if (!busy) stop(); }, IDLE); }
  function stop() { clearTimeout(idle); const m = sv; sv = null; if (m) m.off = true; if (m && m.p && !m.dead) { const q = old = new Promise(function (ok) { m.p.once('exit', ok); }); q.then(function () { if (old === q) old = null; }); try { m.p.stdin.end(); m.p.kill(); } catch (e) {} } emit(); }
  // deixa pronto. Se a placa de video nao aguentar, tenta de novo so com o processador.
  async function warm() {
    touch(); if (cpuOnly && !busy && fails < 3 && Date.now() - failAt > 45000 && !(sv && !sv.ok)) { cpuOnly = false; if (sv) stop(); } // a falha pode ter sido passageira: tenta a placa de novo
    if (sv && sv.model === model().file) return sv.ready;
    if (sv) stop();
    try { return await boot(); } catch (e) { if (cpuOnly || e.message === 'cancelado' || !/motor não abriu|demorou/.test(e.message)) throw e; await FC.sleep(1200); if (sv) return sv.ready; try { return await boot(); } catch (e2) { if (e2.message === 'cancelado') throw e2; toCpu(e2.message); return boot(); } }
  }
  window.addEventListener('beforeunload', stop);

  function get(m, p) { return new Promise(function (ok, no) { const q = http.get({ host: '127.0.0.1', port: m.port, path: '/' + m.key + p, agent: false }, function (r) { r.resume(); ok(r.statusCode); }); q.on('error', no); q.setTimeout(3000, function () { q.destroy(new Error('sem resposta')); }); }); }

  // O Whisper sempre trabalha como se fossem 30 segundos (1500 quadros). Aqui ele olha so o tamanho do pedaco,
  // com folga: umas 4 vezes mais rapido, errando um pouco mais. So vale sem placa de video dedicada.
  const ctxOf = function (s) { const n = Math.ceil((s * 50 + 128) / 64) * 64; return n >= 1500 ? 0 : n; };

  // manda um pedaco de som; -> { p: Promise<json>, stop() }
  function infer(m, pcm, prompt) {
    let req = null, cut = false;
    const p = new Promise(function (ok, no) {
      const b = '----fc' + crypto.randomBytes(9).toString('hex'), L = [];
      const F = { response_format: 'verbose_json', language: 'pt', temperature: '0.0', temperature_inc: '0.2', suppress_nst: 'true', no_language_probabilities: 'true', token_timestamps: 'true' }; if (prompt) F.prompt = prompt;
      const cx = m.big ? 0 : ctxOf(pcm.length / S.RATE); if (cx) F.audio_ctx = String(cx);
      Object.keys(F).forEach(function (k) { L.push(Buffer.from('--' + b + '\r\nContent-Disposition: form-data; name="' + k + '"\r\n\r\n' + F[k] + '\r\n')); });
      const w = S.toWav(pcm); L.push(Buffer.from('--' + b + '\r\nContent-Disposition: form-data; name="file"; filename="a.wav"\r\nContent-Type: audio/wav\r\n\r\n'), Buffer.from(w.buffer, w.byteOffset, w.byteLength), Buffer.from('\r\n--' + b + '--\r\n'));
      const body = Buffer.concat(L);
      req = http.request({ host: '127.0.0.1', port: m.port, path: '/' + m.key + '/inference', method: 'POST', agent: false, headers: { 'Content-Type': 'multipart/form-data; boundary=' + b, 'Content-Length': body.length } }, function (r) {
        const c = []; r.on('data', function (d) { c.push(d); }); r.on('aborted', function () { no(new Error('o motor parou')); }); r.on('end', function () { try { if (r.statusCode !== 200) throw 0; ok(JSON.parse(Buffer.concat(c).toString('utf8'))); } catch (e) { no(new Error('o motor respondeu ' + r.statusCode)); } });
      });
      req.on('error', function (e) { no(cut ? new Error('cancelado') : new Error('o motor parou')); }); req.end(body);
    });
    return { p: p, stop: function () { cut = true; if (req) req.destroy(); } };
  }

  // pedacos do Whisper ("cl", "utch") -> palavras com tempo
  function toWords(j, t0) {
    const out = []; let first = true, prev = '';
    (j.segments || []).forEach(function (sg) {
      const ws = sg.words || [], ps = ws.reduce(function (a, w) { return a + w.probability; }, 0) / (ws.length || 1);
      if (T.isGhost(sg.text, sg.no_speech_prob || 0, ps)) return;
      // frase repetida ou inventada, espremida no fim do pedaco: ninguem fala mais de 9 palavras por segundo
      const n = String(sg.text).trim().split(/\s+/).length, rate = n / Math.max(0.01, sg.end - sg.start), same = T.plain(sg.text) === prev; prev = T.plain(sg.text);
      if (n >= 3 && (rate > 9 || (same && rate > 5))) return;
      ws.forEach(function (w) {
        const t = w.word; if (/^\s*$/.test(t) || /^\s*\[|^\s*♪/.test(t)) return;
        const l = out[out.length - 1];
        if (l && !first && !/^\s/.test(t)) { l.t += t; if (w.end > l.b - t0) l.b = t0 + w.end; if (/[\wÀ-ú]/.test(t)) { l._p += w.probability; l._n++; } }
        else out.push({ t: t.trim(), a: t0 + w.start, b: t0 + w.end, d: w.t_dtw > -1 ? t0 + w.t_dtw / 100 : undefined, _p: w.probability, _n: 1 });
        first = false;
      });
    });
    return S.hours(out.filter(function (w) { return /[\wÀ-ú]/.test(w.t); })).map(function (w) { return { t: w.t, a: w.a, b: Math.max(w.b, w.a + 0.04), p: +(w._p / w._n).toFixed(3) }; });
  }
  // o mesmo trecho repetido varias vezes seguidas e defeito do Whisper, nao fala
  function unloop(ws) {
    for (let n = 1; n <= 6; n++) for (let i = 0; i + n * 5 <= ws.length; i++) {
      const key = function (k) { return ws.slice(k, k + n).map(function (w) { return T.norm(w.t); }).join(' '); }, a = key(i); let r = 1;
      while (key(i + r * n) === a && i + (r + 1) * n <= ws.length) r++;
      if (r >= 5 && !(n === 1 && (a.length <= 3 || /^(k+|(ha)+|(ka)+|não|vai|go)$/.test(a)))) ws.splice(i + n * 2, n * (r - 2));
    }
    return ws;
  }

  // Uma frase corrida que ficou partida por um silencio: ouve cada lado sozinho para saber onde as palavras estao de verdade.
  // (um riso curto, silencio e a frase: o Whisper poe o comeco da frase em cima do riso)
  const close = function (a, b) { return a === b || (Math.min(a.length, b.length) > 2 && T.lev(a, b) <= Math.max(a.length, b.length) * 0.35); }; // "mano" e "man"
  async function mend(ws, m, hear) {
    const key = function (w) { return T.norm(w.t); }, alike = function (A, B) { let n = 0; A.forEach(function (w, i) { if (B[i] && close(key(w), key(B[i]))) n++; }); return n; };
    for (let i = 1, left = 5; i < ws.length && left > 0; i++) {
      const L = ws[i - 1], F = ws[i]; if (L.k === F.k || F.a - L.b < 0.55 || /[.!?…]["'”)]?$/.test(L.t)) continue; left--;
      const A = ws.filter(function (w) { return w.k === L.k; }), B = ws.filter(function (w) { return w.k === F.k; });
      const W2 = await hear(m[F.k]); let n = Math.min(A.length, W2.length - 1, 8);
      for (; n > 0; n--) if (alike(A.slice(-n), W2) >= Math.max(1, n * 0.6) && alike(B.slice(0, 3), W2.slice(n)) >= Math.min(B.length, 2)) break;
      if (n > 0) { A.slice(-n).concat(B).forEach(function (w, j) { const t = W2[j]; w.k = F.k; if (j < n || (t && key(t) === key(w))) { w.a = t.a; w.b = t.b; } }); order(ws); FC.log('frase partida', 'comeco devolvido', String(n)); continue; }
      const W1 = await hear(m[L.k]), x = W1.length - A.length; n = Math.min(B.length, x, 8); if (alike(A.slice(-3), W1.slice(Math.max(0, A.length - 3))) < Math.min(A.length, 2)) continue;
      for (; n > 0; n--) if (alike(B.slice(0, n), W1.slice(A.length)) >= Math.max(1, n * 0.6)) break;
      if (n > 0) { A.concat(B.slice(0, n)).forEach(function (w, j) { const t = W1[j]; w.k = L.k; w.a = t.a; w.b = t.b; }); order(ws); FC.log('frase partida', 'fim devolvido', String(n)); }
    }
    return ws;
  }
  // Frase curta e solta, sem certeza total: ouve de novo, sozinha e sem dica. Se sair outra coisa, ele nao entendeu: marca (w.x) em vez de fingir certeza.
  async function again(ws, m, hear) {
    let left = 6; for (let k = 0; k < m.length && left > 0; k++) {
      const L = ws.filter(function (w) { return w.k === k; }); if (!L.length || L.length > 6 || m[k].b - m[k].a > 2.8 || !L.some(function (w) { return w.p < 0.9; })) continue; left--; // ele erra ate com 84% de certeza (medido): o que vale e as duas vezes baterem
      const R = await hear(m[k], ''); let n = 0; L.forEach(function (w) { if (R.some(function (x) { return close(T.norm(x.t), T.norm(w.t)); })) n++; });
      if (n < L.length * 0.5) { L.forEach(function (w) { w.x = 1; }); FC.log('frase incerta', L.map(function (w) { return w.t; }).join(' '), '|', R.map(function (w) { return w.t; }).join(' ')); }
    }
    return ws;
  }
  const order = function (ws) { for (let i = 1; i < ws.length; i++) { if (ws[i].a < ws[i - 1].a) ws[i].a = ws[i - 1].a; if (ws[i - 1].b > ws[i].a) ws[i - 1].b = Math.max(ws[i - 1].a + 0.04, ws[i].a); if (ws[i].b < ws[i].a + 0.04) ws[i].b = ws[i].a + 0.04; } };

  // ---------- transcrever ----------
  // job = { tracks: [{ id, pcm (16 kHz mono), t0 }], from, to, glossary }
  //   t0 = segundo da timeline onde o pcm comeca; so vira legenda o que esta entre from e to.
  // onFalas(falas) chega aos poucos, em ordem; onProgress(0..1)
  let busy = null;
  function transcribe(job, onFalas, onProgress) {
    const me = busy = { stop: false, cur: null };
    const halt = function () { if (me.stop) throw new Error('cancelado'); };
    const p = (async function () {
      const t0 = Date.now(), prompt = T.prompt(job.glossary), Q = [], sound = {};
      job.tracks.forEach(function (tr) {
        const e = S.energy(tr.pcm), lv = S.levels(e); sound[tr.id] = { e: e, lv: lv };
        S.pieces(S.regions(e, lv), e).forEach(function (r) { const a = Math.max(0, r.a - 0.25), b = Math.min(tr.pcm.length / S.RATE, r.b + 0.3); if (tr.t0 + b > job.from && tr.t0 + a < job.to) Q.push({ tr: tr, a: a, b: b, r: r.r }); });
      });
      Q.sort(function (x, y) { return x.tr.t0 + x.a - y.tr.t0 - y.a; });
      const total = Q.reduce(function (s, q) { return s + q.b - q.a + 3; }, 0) || 1; let doneS = 0, all = [];
      let m = await warm(); halt();
      for (let i = 0; i < Q.length; i++) {
        const q = Q[i], snd = sound[q.tr.id], sq = S.squeeze(q.tr.pcm, q); let j;
        for (let tries = 0; ; tries++) {
          me.cur = infer(m, sq.x, prompt);
          try { j = await me.cur.p; break; } catch (e) { halt(); if (tries >= 1) throw e; FC.log('motor caiu no meio, abrindo de novo', e.message); if (tries === 0 && !cpuOnly && m.gpu !== 'processador') toCpu(e.message); stop(); m = await warm(); halt(); }
        }
        halt(); touch();
        const hear = async function (k, hint) { me.cur = infer(m, S.slice(q.tr.pcm, k.a, k.b), hint === undefined ? prompt : hint); const r = await me.cur.p; halt(); return unloop(toWords(r, k.a)); };
        let ws = S.unsqueeze(unloop(toWords(j, 0)), sq.m); try { ws = await again(await mend(ws, sq.m, hear), sq.m, hear); } catch (e) { halt(); FC.log('frase partida', e.message); }
        ws = S.snap(ws, snd.e, snd.lv.thr).map(function (w) { delete w.k; w.a = +(w.a + q.tr.t0).toFixed(3); w.b = +(w.b + q.tr.t0).toFixed(3); return w; });
        ws = ws.filter(function (w) { const c = (w.a + w.b) / 2; return c >= job.from && c <= job.to; });
        ws.forEach(function (w) { w.a = Math.max(w.a, job.from); w.b = Math.min(w.b, job.to); });
        ws = T.correct(ws, job.glossary);
        const fs2 = T.toFalas(ws, q.tr.id); fs2.forEach(function (f) { f.e = +(S.mean(snd.e, f.a - q.tr.t0, f.b - q.tr.t0) - snd.lv.hi).toFixed(1); });
        all = T.dedupe(all.concat(fs2)).sort(function (x, y) { return x.a - y.a; });
        doneS += q.b - q.a + 3; if (onProgress) onProgress(doneS / total); if (onFalas) onFalas(all.slice());
      }
      const sec = (Date.now() - t0) / 1000, dur = Q.reduce(function (s, q) { return s + q.b - q.a; }, 0);
      FC.log('transcreveu ' + dur.toFixed(1) + ' s de voz em ' + sec.toFixed(1) + ' s', m.gpu); return { falas: all, sec: sec, voice: dur };
    })();
    const end = function () { if (busy === me) busy = null; touch(); }; p.then(end, end);
    return { p: p, stop: function () { me.stop = true; if (me.cur) me.cur.stop(); } };
  }

  FC.engine = { MODELS: MODELS, model: model, has: has, download: download, stopDownload: stopDownload, warm: warm, stop: stop, touch: touch, state: state, transcribe: transcribe, on: function (f) { listeners.push(f); }, toWords: toWords, mend: mend, again: again, unloop: unloop, get busy() { return !!busy; } };
})();
