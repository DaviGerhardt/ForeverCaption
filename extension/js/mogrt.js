// ForeverCaption - by revmpt
// Troca o texto de um template .mogrt feito no Premiere. O original so e LIDO: sai uma copia nova, com o mesmo visual.
//   .mogrt = zip > project.prgraphic (zip) > .prproj (gzip) > "Source Text" (base64 de um FlatBuffer)
(function (root) {
  'use strict';
  const nreq = (root.cep_node && root.cep_node.require) || root.require || require, fs = nreq('fs'), zlib = nreq('zlib'), crypto = nreq('crypto'), Buffer = nreq('buffer').Buffer;
  const M = {}, TICKS = 254016000000;

  // ---------- zip ----------
  const TAB = new Int32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n; });
  const crc = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  M.unzip = function (b) {
    let i = b.length - 22; while (i >= 0 && b.readUInt32LE(i) !== 0x06054b50) i--; if (i < 0) throw new Error('o template está com defeito');
    const n = b.readUInt16LE(i + 10), out = []; let o = b.readUInt32LE(i + 16);
    for (let k = 0; k < n; k++) { const m = b.readUInt16LE(o + 10), cs = b.readUInt32LE(o + 20), nl = b.readUInt16LE(o + 28), at = b.readUInt32LE(o + 42), s = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), d = b.slice(s, s + cs); out.push({ name: b.toString('utf8', o + 46, o + 46 + nl), data: m === 8 ? zlib.inflateRawSync(d) : Buffer.from(d) }); o += 46 + nl + b.readUInt16LE(o + 30) + b.readUInt16LE(o + 32); }
    return out;
  };
  M.zip = function (L) {
    const A = [], C = []; let at = 0;
    L.forEach((f) => {
      const nm = Buffer.from(f.name, 'utf8'), z = zlib.deflateRawSync(f.data), h = Buffer.alloc(30), c = Buffer.alloc(46), v = [20, 0x800, 8, 0, 0x5b9b];
      h.writeUInt32LE(0x04034b50, 0); v.forEach((x, i) => h.writeUInt16LE(x, 4 + i * 2)); h.writeUInt32LE(crc(f.data), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(f.data.length, 22); h.writeUInt16LE(nm.length, 26);
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 28); c.writeUInt32LE(at, 42); A.push(h, nm, z); C.push(c, nm); at += 30 + nm.length + z.length;
    });
    const cd = Buffer.concat(C), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(L.length, 8); e.writeUInt16LE(L.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat(A.concat(cd, e));
  };

  // ---------- o bloco do texto ----------
  // 4 bytes de tamanho, 4 zeros, 44 33 22 11, e um FlatBuffer: raiz > documento > lista de textos > texto.
  // O texto novo vai para o FIM e so o ponteiro muda: fonte, cor, contorno e sombra nao sao tocados.
  function open(b) {
    const u = (p) => { if (p < 0 || p + 4 > b.length) throw new Error('texto do template em formato desconhecido'); return b.readUInt32LE(p); };
    if (b.length < 40 || u(8) !== 0x11223344) throw new Error('texto do template em formato desconhecido');
    const field = (t, i) => { const v = t - b.readInt32LE(t); if (v < 0 || v + 4 > b.length || 4 + i * 2 + 2 > b.readUInt16LE(v)) return 0; const o = b.readUInt16LE(v + 4 + i * 2); return o ? t + o : 0; }, go = (p) => p + u(p);
    const r = go(12), d = field(r, 0), v = d && field(go(d), 0); if (!v) throw new Error('texto do template em formato desconhecido');
    const list = go(v), n = u(list), out = []; if (n > 200) throw new Error('texto do template em formato desconhecido');
    for (let i = 0; i < n; i++) { const p = field(go(list + 4 + i * 4), 0); if (p) { const s = go(p), z = u(s); if (s + 4 + z > b.length) throw new Error('texto do template em formato desconhecido'); out.push({ p, t: b.toString('utf8', s + 4, s + 4 + z) }); } }
    return out;
  }
  M.read = (b) => open(b).map((x) => x.t).join('\n');
  M.swap = function (b, text) {
    const L = open(b); if (!L.length) throw new Error('o template não tem texto'); let out = Buffer.from(b);
    L.forEach((x, i) => { const t = Buffer.from(i ? '' : text, 'utf8'), s = Buffer.alloc(4 + ((t.length + 4) & ~3)); s.writeUInt32LE(t.length, 0); t.copy(s, 4); if (out.length % 4) out = Buffer.concat([out, Buffer.alloc(4 - (out.length % 4))]); out.writeUInt32LE(out.length - x.p, x.p); out = Buffer.concat([out, s]); });
    out.writeUInt32LE(b.readUInt32LE(0) + out.length - b.length, 0); return out;
  };

  const RE = /(<ArbVideoComponentParam [^>]*>(?:(?!<\/ArbVideoComponentParam>)[\s\S])*?<Name>Source Text<\/Name>(?:(?!<\/ArbVideoComponentParam>)[\s\S])*?<StartKeyframeValue Encoding="base64")( BinaryHash="[^"]*")?>([^<]*)</;
  const guid = () => { const h = crypto.randomBytes(16).toString('hex'); return [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), 'a' + h.slice(17, 20), h.slice(20)].join('-'); };
  const parts = function (file) { // abre uma vez e guarda
    const st = fs.statSync(file), key = file + st.mtimeMs + st.size; if (parts.key === key) return parts.v;
    const Z = M.unzip(fs.readFileSync(file)), g = Z.find((x) => /\.prgraphic$/i.test(x.name)), def = Z.find((x) => x.name === 'definition.json'); let v = { ae: true };
    if (g) { const Y = M.unzip(g.data), p = Y.find((x) => /\.prproj$/i.test(x.name)); if (!p) throw new Error('o template está com defeito'); const gz = p.data[0] === 31 && p.data[1] === 139, xml = (gz ? zlib.gunzipSync(p.data) : p.data).toString('utf8'), m = RE.exec(xml); if (!m) throw new Error('o template não tem um texto para trocar'); const e = /<VideoClipTrackItem [\s\S]*?<End>(\d+)<\/End>/.exec(xml); v = { Z, g, Y, p, gz, xml, def: def && def.data.toString('utf8'), blob: Buffer.from(m[3].replace(/\s/g, ''), 'base64'), dur: e ? +e[1] / TICKS : 0 }; v.text = M.read(v.blob); }
    parts.key = key; return (parts.v = v);
  };
  // -> { ae: true } (feito no After Effects: o texto muda pelo proprio Premiere) ou { text, dur }
  M.info = function (file) { const v = parts(file); return v.ae ? { ae: true, dur: 0 } : { ae: false, text: v.text, dur: v.dur }; };

  // tamanho que o Premiere guarda junto do texto: e o que ele devolve ao ler o clipe, serve para conferir
  M.size = function (file, text) { return M.swap(parts(file).blob, text).readUInt32LE(0); };
  // how: 0 = marca nova no bloco do texto. O fim da marca e o tamanho do bloco e o Premiere confere: errado, recusa a copia.
  // 1 = sem marca: o Premiere aceita, mas joga fora texto e fonte. So os testes usam.
  // light = sem o video de previa, que so pesa na importacao
  // ticks = duracao. O clipe ja nasce com o nome e o tamanho certos: cada mudanca feita depois custa caro no Premiere
  const xe = (t) => t.replace(/[\x00-\x1f]/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const born = function (xml, name, ticks) {
    const el = (tag) => new RegExp('<' + tag + ' ObjectU?ID=(?:(?!</' + tag + '>)[\\s\\S])*</' + tag + '>', 'g'), sc = (xml.match(el('SubClip')) || []), nm = sc.length === 1 && /<Name>([^<]*)<\/Name>/.exec(sc[0]);
    if (nm) ['SubClip', 'MasterClip'].forEach((t) => { xml = xml.replace(el(t), (x) => x.split(nm[0]).join('<Name>' + xe(name) + '</Name>')); });
    const it = xml.match(el('VideoClipTrackItem')) || [], old = it.length === 1 && /<End>(\d+)<\/End>/.exec(it[0]); if (!old || /<Start>/.test(it[0]) || !(ticks > 0)) return xml;
    return xml.split('<End>' + old[1] + '</End>').join('<End>' + ticks + '</End>').split('<OriginalDuration>' + old[1] + '<').join('<OriginalDuration>' + ticks + '<').replace(/<InPoint>(\d+)<\/InPoint>(\s*)<OutPoint>(\d+)<\/OutPoint>/g, (x, a, sp, b) => (b - a === +old[1] ? '<InPoint>' + a + '</InPoint>' + sp + '<OutPoint>' + (+a + ticks) + '</OutPoint>' : x));
  };
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  M.make = function (file, text, name, out, how, light, ticks) {
    const v = parts(file), b = M.swap(v.blob, text), len = (b.length + 12).toString(16).padStart(8, '0'), h = crypto.createHash('md5').update(b).digest('hex').slice(0, 24) + len, id = [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
    let xml = v.xml.replace(RE, (m, a, old, val) => a + (how === 1 ? '' : ' BinaryHash="' + id + '"') + '>' + b.toString('base64') + (/\s*$/.exec(val)[0] || '') + '<');
    if (ticks) xml = born(xml, name, ticks);
    // cada legenda e um item proprio no projeto: identidades novas, senao o Premiere pode reaproveitar a primeira
    // o definition.json aponta para a sequencia pelo mesmo codigo: se os dois nao baterem, o Premiere responde que pos o clipe e nao poe nada
    let def = v.def; const seen = {}; (xml.match(/ObjectUID="[^"]+"/g) || []).forEach((x) => { seen[x.slice(11, -1)] = guid(); }); Object.keys(seen).forEach((k) => { xml = xml.split(k).join(seen[k]); if (def) def = def.split(k).join(seen[k]); });
    const inner = M.zip(v.Y.map((x) => (x === v.p ? { name: x.name, data: v.gz ? zlib.gzipSync(Buffer.from(xml, 'utf8')) : Buffer.from(xml, 'utf8') } : x)));
    if (def) try { const j = JSON.parse(def); j.capsuleID = guid(); if (ticks && xml.includes('<End>' + ticks + '</End>')) Object.keys(j.sourceInfoLocalized || {}).forEach((k) => { const s = j.sourceInfoLocalized[k], g = gcd(ticks, TICKS); if (s.duration) s.duration = { scale: TICKS / g, value: ticks / g }; }); j.capsuleName = name; ((j.capsuleNameLocalized || {}).strDB || []).forEach((x) => { x.str = name; }); const c = (j.clientControls || []).find((x) => x.type === 6 && x.value && x.value.strDB); if (c) c.value.strDB.forEach((x) => { x.str = text; }); def = JSON.stringify(j); } catch (e) {}
    fs.writeFileSync(out, M.zip(v.Z.filter((x) => !light || !/^thumb\.mp4$/i.test(x.name)).map((x) => (x === v.g ? { name: x.name, data: inner } : x.name === 'definition.json' && def ? { name: x.name, data: Buffer.from(def, 'utf8') } : x)))); return out;
  };
  // varias legendas num template so: uma importacao em vez de uma por legenda. A 1a e a do proprio template; as outras sao clones completos.
  // caps = [{ text, name, at, ticks }], at = distancia do comeco da 1a (0). -> false se o template nao tem o formato esperado
  M.many = function (file, caps, out) {
    const v = parts(file), mark = (t) => { const b = M.swap(v.blob, t), h = crypto.createHash('md5').update(b).digest('hex').slice(0, 24) + (b.length + 12).toString(16).padStart(8, '0'); return ' BinaryHash="' + [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-') + '">' + b.toString('base64') + '\n\t\t'; };
    const O = {}, re = /\n\t<(\w+) Object(?:ID|UID)="([^"]+)"[\s\S]*?\n\t<\/\1>/g; let m, top = 0; while ((m = re.exec(v.xml))) { O[m[2]] = { tag: m[1], x: m[0] }; if (/^\d+$/.test(m[2])) top = Math.max(top, +m[2]); }
    const roots = Object.keys(O).filter((k) => O[k].tag === 'VideoClipTrackItem'), item = /<TrackItem Index="0" ObjectRef="(\d+)"\/>/.exec(v.xml); if (roots.length !== 1 || !item || item[1] !== roots[0]) return false;
    const own = []; (function walk(k) { if (own.includes(k) || !O[k]) return; own.push(k); (O[k].x.match(/Object(?:U?Ref)="[^"]+"/g) || []).forEach((r) => walk(r.split('"')[1])); })(roots[0]);
    const body = own.map((k) => O[k].x).join(''), one = (c, i) => {
      const ids = {}; own.forEach((k) => { ids[k] = /^\d+$/.test(k) ? String(++top) : guid(); });
      let x = i ? body.replace(/(Object(?:ID|UID|Ref|URef)=")([^"]+)"/g, (q, a, k) => a + (ids[k] || k) + '"').replace(/<ClipID>[^<]*/g, () => '<ClipID>' + guid()) : body;
      x = born(x, c.name, c.ticks).replace(RE, (q, a, old, val) => a + mark(c.text) + '<'); if (i) x = x.replace(/(<TrackItem Version="\d+">\s*)(<End>)\d+/, (q, a, e) => a + '<Start>' + c.at + '</Start>\n\t\t\t\t' + e + (c.at + c.ticks)); return { x, id: i ? ids[roots[0]] : roots[0] };
    }, A = caps.map(one), end = caps[caps.length - 1].at + caps[caps.length - 1].ticks, old = /<End>(\d+)/.exec(O[roots[0]].x)[1];
    let xml = v.xml, def = v.def; own.forEach((k) => { xml = xml.replace(O[k].x, () => ''); });
    xml = xml.split('<OriginalDuration>' + old + '<').join('<OriginalDuration>' + end + '<').replace(item[0], A.map((a, i) => '<TrackItem Index="' + i + '" ObjectRef="' + a.id + '"/>').join('\n\t\t\t\t\t')).replace('\n</PremiereData>', () => A.map((a) => a.x).join('') + '\n</PremiereData>');
    const seen = {}; (v.xml.match(/ObjectUID="[^"]+"/g) || []).forEach((x) => { seen[x.slice(11, -1)] = guid(); }); Object.keys(seen).forEach((k) => { xml = xml.split(k).join(seen[k]); if (def) def = def.split(k).join(seen[k]); });
    if (def) { const j = JSON.parse(def); j.capsuleID = guid(); j.capsuleName = 'ForeverCaption'; Object.keys(j.sourceInfoLocalized || {}).forEach((k) => { const g = gcd(end, TICKS); j.sourceInfoLocalized[k].duration = { scale: TICKS / g, value: end / g }; }); def = JSON.stringify(j); }
    const inner = M.zip(v.Y.map((x) => (x === v.p ? { name: x.name, data: v.gz ? zlib.gzipSync(Buffer.from(xml, 'utf8')) : Buffer.from(xml, 'utf8') } : x)));
    fs.writeFileSync(out, M.zip(v.Z.filter((x) => !/^thumb\.mp4$/i.test(x.name)).map((x) => (x === v.g ? { name: x.name, data: inner } : x.name === 'definition.json' && def ? { name: x.name, data: Buffer.from(def, 'utf8') } : x)))); return true;
  };
  M.file = parts; root.FC_MOGRT = M; if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
