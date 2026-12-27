// ForeverCaption - by revmpt
// Poe as legendas na timeline com o template da pessoa.
(function () {
  'use strict';
  const FC = window.FC, M = window.FC_MOGRT, { fs, path } = FC.node, dir = path.join(FC.paths.temp, 'legendas');
  const LABELS = { Violet: 0, Iris: 1, Caribbean: 2, Lavender: 3, Cerulean: 4, Forest: 5, Rose: 6, Mango: 7, Purple: 8, Blue: 9, Teal: 10, Magenta: 11, Tan: 12, Green: 13, Brown: 14, Yellow: 15 };
  const call = async function (fn, a) { const r = await FC.host(fn, a); if (!r.ok) throw new Error(r.error); return r.value; };
  const old = async function (from, to) { return Number(await call('fc_capOld', [from, to])); }, remove = async function (from, to) { return Number(await call('fc_capRemove', [from, to])); };
  function clean() { try { fs.readdirSync(dir).forEach(function (f) { const p = path.join(dir, f); if (/^fc-\w+\.mogrt$/.test(f) && Date.now() - fs.statSync(p).mtimeMs > 7 * 864e5) fs.unlinkSync(p); }); } catch (e) {} }
  // o que o Premiere leu do clipe: 'sim' = texto novo, 'nao' = ficou o do template, '?' = nao deu para saber
  function verdict(seen, text, orig) { const has = function (t) { return t && seen.indexOf(t) >= 0; }; return has(text) ? 'sim' : text !== orig && has(orig) ? 'nao' : '?'; }

  let how = 0; // jeito que este Premiere aceitou
  // list = [{ a, b, t, l, tpl, label }]; -> { count, from, to }
  async function put(list, onProgress, halt) {
    clean(); FC.mkdirp(dir); if (!list.length) return { count: 0 };
    const info = {}; list.forEach(function (c) { if (info[c.tpl]) return; if (!fs.existsSync(c.tpl)) throw new Error('não achei o template “' + path.basename(c.tpl) + '”'); try { info[c.tpl] = M.info(c.tpl); } catch (e) { throw new Error(path.basename(c.tpl, '.mogrt') + ': ' + e.message); } });
    const from = list[0].a, to = Math.max.apply(null, list.map(function (c) { return c.b; })), room = Math.max.apply(null, Object.keys(info).map(function (k) { return info[k].ae ? 30 : info[k].dur + 1; }).concat(12)), layers = Math.max.apply(null, list.map(function (c) { return c.l; })) + 1;
    const base = Number(await call('fc_capTracks', [from - 0.05, to + room, layers])); let n = 0;
    for (const c of list) {
      if (halt) halt(n); const I = info[c.tpl], name = c.t.replace(/\s+/g, ' ').slice(0, 60), tries = I.ae ? [0] : [how, 1 - how]; let done = false, err = '';
      for (const h of tries) {
        const f = I.ae ? c.tpl : M.make(c.tpl, c.t, 'FC · ' + name, path.join(dir, 'fc-' + Date.now().toString(36) + n + 'v' + h + '.mogrt'), h);
        const r = await FC.host('fc_capPut', [f, c.a, c.b, base + c.l, name, LABELS[c.label] === undefined ? 1 : LABELS[c.label], I.ae ? c.t : '', room]);
        const v = r.ok ? r.value.split('\t') : null, seen = v ? decodeURIComponent(v[0]) : '', is = v ? (I.ae ? 'sim' : verdict(seen, c.t, I.text)) : '';
        if (n < 3 || !v || is === 'nao') FC.log('legenda', String(n + 1), 'jeito ' + h, r.ok ? 'texto ' + is + ', ' + v.slice(1).map(function (x) { return (+x).toFixed(2); }).join(' / ') + ', lido ' + seen.length + ': ' + JSON.stringify(seen.slice(0, 160)) : r.error);
        if (v && is !== 'nao') { done = true; how = h; break; }
        if (v) await call('fc_capUndo', [base + c.l, c.a]); err = v ? 'o Premiere não trocou o texto do template' : r.error; if (/não está mais livre/.test(err)) break;
      }
      if (!done) { const e = new Error(err); e.count = n; throw e; }
      n++; if (onProgress) onProgress(n / list.length, n);
    }
    FC.log('legendas na timeline', String(n), 'faixas V' + (base + 1) + (layers > 1 ? ' a V' + (base + layers) : ''), 'jeito ' + how); return { count: n, from: from, to: to };
  }
  Object.assign(FC.timeline, { ready: true, put: put, old: old, remove: remove, verdict: verdict });
})();
