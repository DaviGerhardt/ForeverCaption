// ForeverCaption - by revmpt
// Le (so le!) o que a pessoa ja tem no PC: templates .mogrt, presets do Premiere e fontes.
(function () {
  'use strict';
  const FC = window.FC, { fs, path, zlib, cp, proc, Buffer } = FC.node;
  const crypto = FC.node.require('crypto');
  const appData = proc.env.APPDATA || '', docs = FC.sysPath('myDocuments') || path.join(FC.node.os.homedir(), 'Documents');

  function walk(dir, ext, depth, out) {
    let L; try { L = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
    L.forEach(function (d) { const f = path.join(dir, d.name); if (d.isDirectory()) { if (depth) walk(f, ext, depth - 1, out); } else if (d.name.toLowerCase().slice(-ext.length) === ext) out.push(f); });
    return out;
  }

  // ---------- templates ----------
  // os que vem com o plugin (fontes de uso livre) abrem a mesma lista
  const OURS = path.join(FC.paths.extension, 'modelos'), KIT = { Viral: ['Montserrat Black', 'Montserrat-Black'], 'Viral alto': ['Anton', 'Anton-Regular'], 'Viral gibi': ['Bangers', 'Bangers-Regular'] };
  const kit = function (file) { return path.dirname(file || '') === OURS && KIT[path.basename(file, '.mogrt')] || null; };
  function templates() {
    const mine = Object.keys(KIT).map(function (n) { return { file: path.join(OURS, n + '.mogrt'), name: n, t: 0, kit: 1 }; }).filter(function (x) { return fs.existsSync(x.file); });
    return mine.concat(yours());
  }
  // fonte que falta: instala so para este usuario do Windows, sem pedir administrador -> true se instalou agora
  async function need(file) {
    const k = kit(file); if (!k || !proc.env.LOCALAPPDATA) return false; const have = await fonts(); if (have.some(function (n) { return n.toLowerCase() === k[0].toLowerCase() || n.toLowerCase() === k[0].toLowerCase() + ' regular'; })) return false;
    const dir = path.join(proc.env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts'), to = path.join(dir, k[1] + '.ttf'); FC.mkdirp(dir); if (!fs.existsSync(to)) fs.copyFileSync(path.join(OURS, k[1] + '.ttf'), to);
    await new Promise(function (ok, no) { const p = cp.spawn('reg.exe', ['add', 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts', '/v', k[0] + ' (TrueType)', '/t', 'REG_SZ', '/d', to, '/f'], { windowsHide: true }); p.on('error', no); p.on('close', function (c) { if (c) no(new Error('o Windows não deixou instalar a fonte')); else ok(); }); }); FC.log('fonte instalada', k[0]); return true;
  }
  function yours() {
    return walk(path.join(appData, 'Adobe', 'Common', 'Motion Graphics Templates'), '.mogrt', 5, [])
      .map(function (f) { let t = 0; try { t = fs.statSync(f).mtimeMs; } catch (e) {} return { file: f, name: path.basename(f).slice(0, -6), t: t }; }).sort(function (a, b) { return b.t - a.t || a.name.localeCompare(b.name, 'pt'); }); // os mais novos primeiro: os da pessoa ficam acima dos que vieram com o Premiere
  }
  // .mogrt e um zip: tira um arquivo de dentro dele, sem mexer no original
  function unzip(file, want) {
    const fd = fs.openSync(file, 'r');
    try {
      const size = fs.fstatSync(fd).size, rd = function (o, n) { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, o); return b; };
      const tn = Math.min(size, 65557), tail = rd(size - tn, tn); let i = tn - 22; while (i >= 0 && tail.readUInt32LE(i) !== 0x06054b50) i--; if (i < 0) return null;
      const n = tail.readUInt16LE(i + 10), cd = rd(tail.readUInt32LE(i + 16), tail.readUInt32LE(i + 12)); let o = 0;
      for (let k = 0; k < n; k++) {
        const m = cd.readUInt16LE(o + 10), cs = cd.readUInt32LE(o + 20), nl = cd.readUInt16LE(o + 28), xl = cd.readUInt16LE(o + 30), cl = cd.readUInt16LE(o + 32), at = cd.readUInt32LE(o + 42), nm = cd.slice(o + 46, o + 46 + nl).toString('utf8');
        if (want.test(nm)) { const lh = rd(at, 30), b = rd(at + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28), cs); return { name: nm, data: m === 8 ? zlib.inflateRawSync(b) : b }; }
        o += 46 + nl + xl + cl;
      }
      return null;
    } finally { fs.closeSync(fd); }
  }
  // a previa que o proprio Premiere guardou no template -> endereco para o painel, ou ''
  function thumb(file) {
    try {
      const st = fs.statSync(file), dir = path.join(FC.paths.temp, 'previas'), id = crypto.createHash('md5').update(file + st.mtimeMs + st.size).digest('hex').slice(0, 16);
      FC.mkdirp(dir); const have = fs.readdirSync(dir).find(function (f) { return f.indexOf(id) === 0; }); let out = have && path.join(dir, have);
      if (!out) { const z = unzip(file, /^thumb\.mp4$/i) || unzip(file, /^thumb\.(png|jpe?g)$/i); if (!z || !z.data.length) return ''; out = path.join(dir, id + path.extname(z.name).toLowerCase()); fs.writeFileSync(out, z.data); }
      return 'file:///' + encodeURI(out.replace(/\\/g, '/').replace(/^\//, ''));
    } catch (e) { FC.log('previa do template', path.basename(file), e.message); return ''; }
  }

  // ---------- fontes instaladas ----------
  function reg(key) { return new Promise(function (ok) { let o = ''; try { const p = cp.spawn('reg.exe', ['query', key], { windowsHide: true }); p.stdout.on('data', function (d) { o += d.toString('latin1'); }); p.on('error', function () { ok(''); }); p.on('close', function () { ok(o); }); } catch (e) { ok(''); } }); }
  function parseFonts(txt) {
    const out = []; txt.split(/\r?\n/).forEach(function (l) { const m = /^\s{2,}(.+?)\s+REG_SZ\s+(.+)$/.exec(l); if (!m || !/\.(ttf|otf|ttc)\s*$/i.test(m[2])) return; m[1].replace(/\s*\((TrueType|OpenType|All res)\)\s*$/i, '').split(' & ').forEach(function (n, i) { n = n.trim(); if (n) { out.push(n); if (!files[n]) files[n] = [m[2].trim(), i]; } }); }); return out;
  }
  // nome interno da fonte (o que o Premiere usa), lido do proprio arquivo
  function inner(file, nth) {
    const fd = fs.openSync(file, 'r'), rd = function (o, n) { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, o); return b; };
    try {
      let at = 0; const h = rd(0, 12); if (h.toString('latin1', 0, 4) === 'ttcf') at = rd(12 + 4 * Math.min(nth, h.readUInt32BE(8) - 1), 4).readUInt32BE(0);
      const n = rd(at + 4, 2).readUInt16BE(0), T = rd(at + 12, n * 16); for (let i = 0; i < n; i++) if (T.toString('latin1', i * 16, i * 16 + 4) === 'name') {
        const N = rd(T.readUInt32BE(i * 16 + 8), T.readUInt32BE(i * 16 + 12)), so = N.readUInt16BE(4); let alt = ''; for (let k = 0; k < N.readUInt16BE(2); k++) { const r = 6 + k * 12, len = N.readUInt16BE(r + 8), o = so + N.readUInt16BE(r + 10); if (N.readUInt16BE(r + 6) !== 6) continue; const raw = N.slice(o, o + len); if (N.readUInt16BE(r) === 1) alt = raw.toString('latin1'); else return Buffer.from(raw).swap16().toString('utf16le'); } return alt;
      } return '';
    } finally { fs.closeSync(fd); }
  }
  const files = {}; // nome que aparece -> [arquivo, posicao]
  async function psName(name) {
    if (!files[name]) await fonts(); const f = files[name]; if (!f) return ''; if (f[2]) return f[2];
    try { const p = [f[0], path.join(proc.env.WINDIR || 'C:\\Windows', 'Fonts', f[0])].find(function (x) { return path.isAbsolute(x) && fs.existsSync(x); }); f[2] = p ? inner(p, f[1]) : ''; } catch (e) { FC.log('fonte', name, e.message); } return f[2] || '';
  }
  async function fonts() {
    const K = '\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts', a = await Promise.all([reg('HKLM' + K), reg('HKCU' + K)]);
    const seen = {}; return parseFonts(a.join('\n')).filter(function (n) { const k = n.toLowerCase(); return seen[k] ? false : (seen[k] = true); }).sort(function (x, y) { return x.localeCompare(y, 'pt'); });
  }
  // liga o nome completo ("Montserrat Black") a fonte instalada, para a previa
  const made = {};
  function face(name) {
    if (made[name]) return made[name]; const id = 'fc' + Object.keys(made).length, q = String(name).replace(/["\\]/g, ''), st = document.createElement('style');
    const mine = Object.keys(KIT).find(function (n) { return KIT[n].indexOf(q) >= 0; });
    st.textContent = '@font-face{font-family:"' + id + '";src:' + (mine ? 'url("modelos/' + KIT[mine][1] + '.ttf"),' : '') + 'local("' + q + '"),local("' + q.replace(/\s+/g, '') + '")' + (/ /.test(q) ? ',local("' + q.replace(/ (?=[^ ]*$)/, '-').replace(/ /g, '') + '")' : '') + '}'; document.head.appendChild(st);
    return (made[name] = '"' + id + '","' + q + '","Segoe UI",sans-serif');
  }
  FC.library = { templates: templates, thumb: thumb, kit: kit, need: need, psName: psName, inner: inner, fonts: fonts, parseFonts: parseFonts, face: face, unzip: unzip };
})();
