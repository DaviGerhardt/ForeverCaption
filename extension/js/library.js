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
  function templates() {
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

  // ---------- presets do Premiere (so os nomes, por enquanto) ----------
  function presets() {
    const L = [], base = path.join(docs, 'Adobe'); let D = []; try { D = fs.readdirSync(base); } catch (e) {}
    D.filter(function (d) { return /^Premiere Pro/i.test(d); }).forEach(function (d) { walk(path.join(base, d), 'effect presets and custom items.prfpset', 3, L); });
    const t = L.map(function (f) { try { return { f: f, t: fs.statSync(f).mtimeMs }; } catch (e) { return null; } }).filter(Boolean).sort(function (a, b) { return b.t - a.t; })[0];
    if (!t) return [];
    try {
      const xml = fs.readFileSync(t.f, 'utf8'), seen = {}, out = [], dec = function (s) { return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); }).replace(/&(amp;)+/g, '&'); };
      // item da arvore que aponta para um preset (<Data>), e nao para uma pasta
      const re = /\n\t<(\w+) ObjectID="\d+"[^>]*>([\s\S]*?)\n\t<\/\1>/g; let m;
      while ((m = re.exec(xml))) { if (!/TreeItem$/.test(m[1]) || m[1] === 'BinTreeItem') continue; const nm = /<Name>([^<]*)<\/Name>/.exec(m[2]); if (nm && /<Data ObjectRef=/.test(m[2])) { const n = dec(nm[1]); if (n && !seen[n]) { seen[n] = 1; out.push(n); } } }
      return out.sort(function (a, b) { return a.localeCompare(b, 'pt'); });
    } catch (e) { FC.log('presets', e.message); return []; }
  }

  // ---------- fontes instaladas ----------
  function reg(key) { return new Promise(function (ok) { let o = ''; try { const p = cp.spawn('reg.exe', ['query', key], { windowsHide: true }); p.stdout.on('data', function (d) { o += d.toString('latin1'); }); p.on('error', function () { ok(''); }); p.on('close', function () { ok(o); }); } catch (e) { ok(''); } }); }
  function parseFonts(txt) {
    const out = []; txt.split(/\r?\n/).forEach(function (l) { const m = /^\s{2,}(.+?)\s+REG_SZ\s+(.+)$/.exec(l); if (!m || !/\.(ttf|otf|ttc)\s*$/i.test(m[2])) return; m[1].replace(/\s*\((TrueType|OpenType|All res)\)\s*$/i, '').split(' & ').forEach(function (n) { n = n.trim(); if (n) out.push(n); }); }); return out;
  }
  async function fonts() {
    const K = '\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts', a = await Promise.all([reg('HKLM' + K), reg('HKCU' + K)]);
    const seen = {}; return parseFonts(a.join('\n')).filter(function (n) { const k = n.toLowerCase(); return seen[k] ? false : (seen[k] = true); }).sort(function (x, y) { return x.localeCompare(y, 'pt'); });
  }
  // liga o nome completo ("Montserrat Black") a fonte instalada, para a previa
  const made = {};
  function face(name) {
    if (made[name]) return made[name]; const id = 'fc' + Object.keys(made).length, q = String(name).replace(/["\\]/g, ''), st = document.createElement('style');
    st.textContent = '@font-face{font-family:"' + id + '";src:local("' + q + '"),local("' + q.replace(/\s+/g, '') + '")' + (/ /.test(q) ? ',local("' + q.replace(/ (?=[^ ]*$)/, '-').replace(/ /g, '') + '")' : '') + '}'; document.head.appendChild(st);
    return (made[name] = '"' + id + '","' + q + '","Segoe UI",sans-serif');
  }
  FC.library = { templates: templates, thumb: thumb, presets: presets, fonts: fonts, parseFonts: parseFonts, face: face, unzip: unzip };
})();
