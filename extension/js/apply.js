// ForeverCaption - by revmpt
// Poe as legendas na timeline com o template da pessoa.
(function () {
  'use strict';
  const FC = window.FC, M = window.FC_MOGRT, { fs, path } = FC.node, dir = path.join(FC.paths.temp, 'legendas');
  const call = async function (fn, a) { const r = await FC.host(fn, a); if (!r.ok) throw new Error(r.error); return r.value; };
  const old = async function (from, to) { return Number(await call('fc_capOld', [from, to])); }, remove = async function (from, to) { return Number(await call('fc_capRemove', [from, to])); };
  function clean() { try { fs.readdirSync(dir).forEach(function (f) { const p = path.join(dir, f); if (/^fc-\w+\.mogrt$/.test(f) && Date.now() - fs.statSync(p).mtimeMs > 7 * 864e5) fs.unlinkSync(p); }); } catch (e) {} }
  // o Premiere devolve o tamanho do bloco do texto no 1o caractere: vazio ou de outro tamanho = o texto novo nao entrou
  function verdict(seen, size) { return seen && seen.charCodeAt(0) === (size & 0xffff) ? 'sim' : 'nao'; }

  // o que ja esta igual na timeline fica: so sai e entra de novo o que mudou. was = o que foi posto da ultima vez (FC.project.put)
  // -> { has, keep, out: [linhas para tirar], list: [o que falta por] }
  const hash = FC.node.require('crypto'), keyOf = function (c) { let m = 0; try { m = fs.statSync(c.tpl).mtimeMs; } catch (e) {} return hash.createHash('md5').update(JSON.stringify([c.t, c.tpl, m, c.up, c.color, c.size, c.font, c.stroke, c.strokeC, c.lift, c.fx, c.lit, c.lit ? c.ks.map(function (x) { return x.a.toFixed(2); }) : 0])).digest('hex').slice(0, 12); };
  const title = function (c) { return 'FC · ' + c.t.replace(/\s+/g, ' ').slice(0, 60); };
  async function diff(list, was, from, to) {
    const r = await call('fc_capList', [from, to]), have = rows(r), near = function (x, y) { return Math.abs(x - y) < 0.03; };
    const left = have.slice(), todo = [], base = was ? was.base : -1;
    list.forEach(function (c) { const k = keyOf(c), o = was && was.L.find(function (x) { return x.k === k && x.l === c.l && near(x.a, c.a) && near(x.b, c.b); }), i = o ? left.findIndex(function (h) { return h.l === base + c.l && near(h.a, c.a) && near(h.b, c.b) && h.n === title(c); }) : -1; if (i >= 0) left.splice(i, 1); else todo.push(c); });
    return { has: have.length, keep: list.length - todo.length, out: left.map(function (h) { return h.row; }), list: todo };
  }
  const rows = function (r) { return r ? r.split('\n').map(function (x) { const v = x.split('\t'); return { row: v[0] + '\t' + v[1], l: +v[0], a: +v[1], b: +v[2], n: decodeURIComponent(v[3]) }; }) : []; };
  const picked = async function () { return rows(await call('fc_capSel')); }, repick = function (R) { return FC.host('fc_capPick', [R.map(function (x) { return x.row; }).join('\n')]); };
  const drop = async function (rows) { return rows.length ? Number(await call('fc_capDrop', [rows.join('\n')])) : 0; };
  const mark = function (list, base) { return { base: base, L: list.map(function (c) { return { a: +c.a.toFixed(3), b: +c.b.toFixed(3), l: c.l, k: keyOf(c) }; }) }; };
  let way = 0; // jeito que este Premiere aceitou
  // list = [{ a, b, t, l, up, tpl, color }]   l = faixa, up = quantas linhas acima na tela; -> { count, from, to }
  async function put(list, onProgress, halt, base0) { // base0 = completar legendas que ja estao la, nas mesmas faixas
    clean(); FC.mkdirp(dir); if (!list.length) return { count: 0 };
    const info = {}; list.forEach(function (c) { if (info[c.tpl]) return; if (!fs.existsSync(c.tpl)) throw new Error('não achei o template “' + path.basename(c.tpl) + '”'); try { info[c.tpl] = M.info(c.tpl); } catch (e) { throw new Error(path.basename(c.tpl, '.mogrt') + ': ' + e.message); } });
    const from = list[0].a, to = Math.max.apply(null, list.map(function (c) { return c.b; })), room = Math.max.apply(null, Object.keys(info).map(function (k) { return info[k].ae ? 30 : info[k].dur + 1; }).concat(12)), layers = Math.max.apply(null, list.map(function (c) { return c.l; })) + 1;
    const some = base0 !== undefined, where = (await call(some ? 'fc_capBase' : 'fc_capTracks', some ? [base0, layers] : [from - 0.05, to + room, layers])).split('\t'), base = Number(where[0]), tb = Number(where[1]); let n = 0;
    const frame = function (s) { return Math.round(s * 254016000000 / tb); }, ticks = function (c) { return Math.max(1, frame(c.b) - frame(c.a)) * tb; };
    const T = { t0: Date.now(), copy: 0, host: 0, in: 0, look: 0, imp: 0, rest: 0, calls: 0, max: 0 }, sum = function (v) { T.imp += +v[4]; T.rest += +v[5]; T.max = Math.max(T.max, +v[4]); }, nameOf = function (c) { return c.t.replace(/\s+/g, ' ').slice(0, 60); };
    const copy = function (c, i, w) { const t = Date.now(), f = copyIt(c, i, w); T.copy += Date.now() - t; return f; }, copyIt = function (c, i, w) { return info[c.tpl].ae ? c.tpl : M.make(c.tpl, c.t, 'FC · ' + nameOf(c), path.join(dir, 'fc-' + Date.now().toString(36) + i + 'v' + w + '.mogrt'), 0, w === 0, w === 0 ? ticks(c) : 0, look(c)); }, look = function (c) { return { color: c.color || '', up: (c.up === undefined ? c.l : c.up) * info[c.tpl].line * (c.size || 1) + (c.lift || 0), font: c.font || '', stroke: c.stroke, strokeC: c.strokeC || '', size: c.size || 1, fx: c.fx || null, lit: c.lit || '', ks: c.lit ? c.ks.map(function (x) { return { t: x.t, a: (Math.round(x.a * 254016000000 / tb) - frame(c.a)) * tb }; }) : null }; }, size = function (c) { return M.size(c.tpl, c.t, look(c)); };
    // com cuidado: confere o texto que entrou e, se o Premiere nao aceitar, tenta outro jeito. ways: 0 = sem a previa, 1 = copia completa
    async function careful(c) {
      const I = info[c.tpl], tries = I.ae || some ? [0] : [way, 1 - way]; let err = '';
      for (const w of tries) {
        const file = copy(c, n, w), once = function () { T.calls++; return FC.host('fc_capPut', [file, c.a, c.b, base + c.l, nameOf(c), I.ae ? c.t : '', some ? Math.max(0.01, frame(c.b) * tb / 254016000000 - frame(c.a) * tb / 254016000000 - 0.02) : room]); };
        let r = await once(); for (let k = 0; k < 2 && !r.ok && /ao cortar/.test(r.error); k++) { FC.log('legenda', String(n + 1), r.error); r = await once(); } // tenta outro jeito de cortar
        const v = r.ok ? r.value.split('\t') : null, seen = v ? decodeURIComponent(v[0]) : '', is = v ? (I.ae ? 'sim' : verdict(seen, size(c))) : ''; if (v) sum(v);
        FC.log('legenda', String(n + 1), 'jeito ' + w, r.ok ? 'texto ' + is + ', ' + v.slice(1, 4).map(function (x) { return (+x).toFixed(2); }).join(' / ') + ', importar ' + v[4] + ' ms, resto ' + v[5] + ' ms, ' + decodeURIComponent(v[6] || '') + ', lido ' + seen.length + ': ' + JSON.stringify(seen.slice(0, 160)) : r.error);
        if (v && is !== 'nao') { if (!I.ae) way = w; I.ok = (I.ok || 0) + 1; return; }
        if (v) await call('fc_capUndo', [base + c.l, c.a]); err = v ? 'o Premiere não trocou o texto do template' : r.error; if (/não está mais livre/.test(err)) break;
      }
      const e = new Error(err); e.count = n; throw e;
    }
    const step = function () { n++; if (onProgress) onProgress(n / list.length, n); };
    while (n < list.length) {
      if (halt) halt(n); if (some || (info[list[n].tpl].ok || 0) < 2) { await careful(list[n]); step(); continue; } // as duas primeiras de cada template
      const B = []; for (let i = n; i < list.length && B.length < 40 && (info[list[i].tpl].ok || 0) >= 2; i++) B.push(list[i]);
      const rows = B.map(function (c, i) { return [copy(c, n + i, way), c.a, c.b, base + c.l, nameOf(c), info[c.tpl].ae ? c.t : ''].map(function (x) { return encodeURIComponent(String(x)); }).join('\t'); }).join('\n');
      const th = Date.now(), r = await FC.host('fc_capMany', [rows, room, 4000]); T.calls++; T.host += Date.now() - th; if (!r.ok) { const e = new Error(r.error); e.count = n; throw e; }
      let bad = false, lost = []; const n0 = n, R = r.value.split('\n'), lap = R.shift().split(' '); T.in += +lap[0]; T.look += +lap[1]; R.forEach(function (l) { const v = l.split('\t'); const c = list[n]; if (bad) return; if (v[0] === '1' && (info[c.tpl].ae || verdict(decodeURIComponent(v[1]), size(c)) === 'sim')) { sum(v.slice(1)); step(); } else { bad = true; FC.log('legenda', String(n + 1), 'lote', v[0] === '1' ? 'texto nao entrou' : decodeURIComponent(v[1])); if (v[0] === '1') lost = B.slice(n - n0, R.length); } });
      for (const c of lost) await call('fc_capUndo', [base + c.l, c.a]);
      if (bad) { await careful(list[n]); step(); }
    }
    const all = Date.now() - T.t0; FC.log('tempo por legenda (ms)', 'total ' + Math.round(all / n), 'importar ' + Math.round(T.imp / n), 'pior ' + T.max, 'resto ' + Math.round(T.rest / n), 'chamadas ' + T.calls, 'copias ' + Math.round(T.copy / n), 'premiere ' + Math.round(T.host / n), 'dentro ' + Math.round(T.in / n), 'conferir ' + Math.round(T.look / n));
    FC.log('legendas na timeline', String(n), 'faixas V' + (base + 1) + (layers > 1 ? ' a V' + (base + layers) : ''), 'jeito ' + way); return { count: n, from: from, to: to, base: base };
  }
  Object.assign(FC.timeline, { ready: true, put: put, old: old, remove: remove, diff: diff, drop: drop, mark: mark, picked: picked, repick: repick, title: title, verdict: verdict });
})();
