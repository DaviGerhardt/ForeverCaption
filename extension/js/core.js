// ForeverCaption - by revmpt
// Base: acesso ao Node do CEP, pastas, configuracoes, HTTP e ponte com o Premiere.
(function () {
  'use strict';
  const nreq = (window.cep_node && window.cep_node.require) || window.require;
  const fs = nreq('fs');
  const path = nreq('path');
  const os = nreq('os');
  const https = nreq('https');
  const http = nreq('http');
  const zlib = nreq('zlib');
  const cp = nreq('child_process');
  const proc = nreq('process');

  const FC = (window.FC = window.FC || {});
  FC.node = { Buffer: nreq('buffer').Buffer, fs, path, os, https, http, zlib, cp, proc, require: nreq };

  // ---------- conta-gotas ----------
  // O do navegador embutido existe mas nao abre nada dentro do Premiere. Este e um programinha nosso (release/gotas) que so vive durante a escolha.
  let gota = null; const gotaExe = function () { return path.join(extensionDir(), 'lib', 'conta-gotas.exe'); };
  FC.dropper = {
    has: function () { try { return fs.existsSync(gotaExe()); } catch (e) { return false; } },
    pick: function () {
      return gota || (gota = new Promise(function (ok, no) { let o = '', x = ''; const p = cp.spawn(gotaExe(), [], { stdio: ['ignore', 'pipe', 'pipe'] }); p.stdout.on('data', function (d) { o += d; }); p.stderr.on('data', function (d) { x += d; }); p.on('error', no); p.on('close', function (c) { if (c) no(new Error(x || 'o Windows não deixou')); else ok(o.trim()); }); }).finally(function () { gota = null; }));
    }
  };

  // ---------- pastas ----------
  const appData = proc.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const dataDir = path.join(appData, 'ForeverCaption');
  const localData = path.join(proc.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'ForeverCaption');
  FC.paths = {
    data: dataDir,
    config: path.join(dataDir, 'config.json'),
    glossary: path.join(dataDir, 'glossario.json'),
    projects: path.join(dataDir, 'projetos'),       // falas de cada projeto do Premiere
    log: path.join(dataDir, 'registro.txt'),
    models: path.join(localData, 'modelos'),        // modelos do Whisper (baixados uma vez)
    pid: path.join(localData, 'motor.json'),
    temp: path.join(os.tmpdir(), 'ForeverCaption'),
    extension: extensionDir(),
  };

  // Pasta de verdade do Windows (vale com OneDrive ou com Documentos em outro disco)
  function sysPath(kind) {
    try {
      let p = String(window.__adobe_cep__.getSystemPath(kind) || '');
      try { p = decodeURIComponent(p); } catch (e) {}
      p = p.replace(/^file:\/\//, '').replace(/\\/g, '/');
      if (/^\/[A-Za-z]:/.test(p)) p = p.slice(1);
      else if (p && !/^([A-Za-z]:|\/)/.test(p)) p = '//' + p; // pasta em rede
      return p ? path.normalize(p) : '';
    } catch (e) { return ''; }
  }

  FC.sysPath = sysPath;
  function extensionDir() {
    return sysPath('extension') || path.normalize(path.dirname(decodeURI(location.pathname)).replace(/^\/([A-Za-z]:)/, '$1'));
  }

  FC.mkdirp = function (dir) { fs.mkdirSync(dir, { recursive: true }); };
  FC.mkdirp(dataDir);

  FC.readJSON = function (file, fallback) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
  };
  FC.writeJSON = function (file, obj) {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
    fs.renameSync(tmp, file);
  };

  // ---------- versao ----------
  FC.version = (function () {
    try {
      const xml = fs.readFileSync(path.join(FC.paths.extension, 'CSXS', 'manifest.xml'), 'utf8');
      const m = xml.match(/ExtensionBundleVersion="([^"]+)"/);
      return m ? m[1] : '0.0.0';
    } catch (e) { return '0.0.0'; }
  })();

  // ---------- HTTP (Node, sem CORS) ----------
  // O URL do painel e o do navegador, nao o do Node: por isso montamos as opcoes na mao.
  function reqOpts(link, extra) {
    const u = new URL(link);
    return Object.assign({
      protocol: u.protocol, hostname: u.hostname, port: u.port || undefined,
      path: u.pathname + u.search,
    }, extra);
  }

  // opts: { headers, timeout, maxRedirects, onHeaders(res) } -> { status, headers, body(Buffer), url }
  FC.request = function (url, opts) {
    opts = opts || {};
    const max = opts.maxRedirects == null ? 5 : opts.maxRedirects;
    return new Promise(function (resolve, reject) {
      const u = new URL(url);
      const lib = u.protocol === 'http:' ? http : https;
      const req = lib.request(reqOpts(url, { method: opts.method || 'GET', headers: opts.headers || {} }), function (res) {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && max > 0) {
          res.resume();
          const next = new URL(res.headers.location, url).toString();
          resolve(FC.request(next, Object.assign({}, opts, { maxRedirects: max - 1 })));
          return;
        }
        if (opts.onHeaders) opts.onHeaders(res);
        let stream = res;
        const enc = (res.headers['content-encoding'] || '').toLowerCase();
        if (enc === 'gzip') stream = res.pipe(zlib.createGunzip());
        else if (enc === 'deflate') stream = res.pipe(zlib.createInflate());
        else if (enc === 'br' && zlib.createBrotliDecompress) stream = res.pipe(zlib.createBrotliDecompress());
        const chunks = [];
        stream.on('data', function (c) { chunks.push(c); });
        stream.on('end', function () {
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks), url: url });
        });
        stream.on('error', reject);
        res.on('error', reject);
        res.on('aborted', function () { reject(new Error('conexao interrompida')); });
      });
      req.on('error', reject);
      req.setTimeout(opts.timeout || 20000, function () { req.destroy(new Error('tempo esgotado')); });
      if (opts.body) req.write(opts.body);
      req.end();
    });
  };

  // Baixa para um arquivo (com .part e rename). onProgress(recebido, total)
  FC.download = function (url, file, onProgress, headers) {
    return new Promise(function (resolve, reject) {
      const part = file + '.part';
      function go(link, left) {
        const u = new URL(link);
        const lib = u.protocol === 'http:' ? http : https;
        const req = lib.get(reqOpts(link, { headers: headers || { 'User-Agent': 'ForeverCaption/' + FC.version } }), function (res) {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && left > 0) {
            res.resume();
            go(new URL(res.headers.location, link).toString(), left - 1);
            return;
          }
          if (res.statusCode !== 200) { res.resume(); reject(new Error('HTTP ' + res.statusCode)); return; }
          const total = Number(res.headers['content-length']) || 0;
          let got = 0, cut = false;
          res.on('aborted', function () { cut = true; out.destroy(); try { fs.unlinkSync(part); } catch (e) {} reject(new Error('conexao interrompida')); });
          const out = fs.createWriteStream(part);
          res.on('data', function (c) { got += c.length; if (onProgress) onProgress(got, total); });
          res.pipe(out);
          out.on('finish', function () {
            out.close(function () {
              if (cut) return;
              if (total && got !== total) { try { fs.unlinkSync(part); } catch (e) {} reject(new Error('download incompleto')); return; }
              try { fs.renameSync(part, file); resolve(file); } catch (e) { reject(e); }
            });
          });
          out.on('error', function (e) { try { fs.unlinkSync(part); } catch (x) {} reject(e); });
          res.on('error', reject);
        });
        req.on('error', reject);
        req.setTimeout(60000, function () { req.destroy(new Error('tempo esgotado')); });
      }
      go(url, 5);
    });
  };

  // ---------- ponte com o Premiere ----------
  // O Premiere so le o host.jsx quando carrega o plugin pela primeira vez; depois de uma
  // atualizacao ele continuaria com a versao antiga na memoria. Por isso o painel recarrega
  // o host.jsx sempre que abre, e todo pedido espera isso terminar.
  const hostReady = new Promise(function (resolve) {
    try {
      const jsx = path.join(FC.paths.extension, 'jsx', 'host.jsx').replace(/\\/g, '/');
      window.__adobe_cep__.evalScript('try{$.evalFile(new File(' + JSON.stringify(jsx) + '));"OK"}catch(e){"ERR|"+e}', function (r) {
        FC.hostLoad = String(r);
        resolve();
      });
      setTimeout(resolve, 5000);
    } catch (e) { FC.hostLoad = 'fora do Premiere'; resolve(); }
  });

  FC.host = async function (fn, args) {
    await hostReady;
    return hostCall(fn, args);
  };
  function hostCall(fn, args) {
    const call = fn + '(' + (args || []).map(function (a) { return JSON.stringify(String(a)); }).join(',') + ')';
    return new Promise(function (resolve) {
      try {
        window.__adobe_cep__.evalScript(call, function (r) {
          r = String(r == null ? '' : r);
          if (r.indexOf('OK|') === 0) resolve({ ok: true, value: r.slice(3) });
          else if (r.indexOf('ERR|') === 0) resolve({ ok: false, error: r.slice(4) });
          else resolve({ ok: false, error: r || 'sem resposta do Premiere' });
        });
      } catch (e) {
        resolve({ ok: false, error: 'Fora do Premiere' });
      }
    });
  }

  FC.openFolder = function (dir) {
    try { FC.mkdirp(dir); cp.spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).unref(); } catch (e) {}
  };
  // Abre o Explorador com o arquivo ja selecionado
  FC.showFile = function (file) {
    try { cp.spawn('explorer.exe', ['/select,"' + file + '"'], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref(); } catch (e) {}
  };
  FC.openUrl = function (url) {
    try { window.cep.util.openURLInDefaultBrowser(url); }
    catch (e) { try { cp.spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref(); } catch (x) {} }
  };

  // Registro de diagnostico: %APPDATA%\ForeverCaption\registro.txt (fica pequeno sozinho)
  FC.log = function () {
    try {
      const line = new Date().toISOString() + '  ' + Array.prototype.map.call(arguments, function (a) {
        return typeof a === 'string' ? a : JSON.stringify(a);
      }).join(' ') + '\r\n';
      try { if (fs.statSync(FC.paths.log).size > 300 * 1024) fs.renameSync(FC.paths.log, FC.paths.log + '.old'); } catch (e) {}
      fs.appendFileSync(FC.paths.log, line);
    } catch (e) {}
  };

  FC.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  // Teclado: enquanto um campo de texto do painel esta em foco, as teclas
  // ficam no painel (Enter, espaco, letras...) e nao chegam ao Premiere,
  // entao o video nao da play. Fora do campo, os atalhos voltam ao normal.
  (function () {
    const codes = [8, 13, 27, 32, 35, 36, 37, 38, 39, 40, 46];
    for (let c = 48; c <= 57; c++) codes.push(c);    // 0-9
    for (let c = 65; c <= 90; c++) codes.push(c);    // A-Z
    for (let c = 96; c <= 111; c++) codes.push(c);   // teclado numerico
    [186, 187, 188, 189, 190, 191, 192, 193, 194, 219, 220, 221, 222, 226].forEach(function (c) { codes.push(c); });
    const list = [];
    codes.forEach(function (c) { list.push({ keyCode: c }); list.push({ keyCode: c, shiftKey: true }); });
    [65, 67, 86, 88, 89, 90, 8, 46, 37, 39, 36, 35].forEach(function (c) {
      list.push({ keyCode: c, ctrlKey: true }); list.push({ keyCode: c, ctrlKey: true, shiftKey: true });
    });
    const TYPING = JSON.stringify(list);
    let cur = '[]';
    function isField(el) {
      return !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(button|checkbox|radio|range|submit)$/i.test(el.type)));
    }
    function sync() {
      const want = isField(document.activeElement) ? TYPING : '[]';
      if (want === cur) return;
      cur = want;
      try { window.__adobe_cep__.registerKeyEventsInterest(want); } catch (e) {}
    }
    FC.isField = isField;
    document.addEventListener('focusin', sync);
    document.addEventListener('focusout', function () { setTimeout(sync, 0); });
  })();
})();
