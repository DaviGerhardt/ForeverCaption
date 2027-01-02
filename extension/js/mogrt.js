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
    for (let i = 0; i < n; i++) { const p = field(go(list + 4 + i * 4), 0); if (p) { const s = go(p), z = u(s); if (s + 4 + z > b.length) throw new Error('texto do template em formato desconhecido'); out.push({ r: go(list + 4 + i * 4), p, t: b.toString('utf8', s + 4, s + 4 + z) }); } }
    out.slot = v; return out;
  }
  M.read = (b) => open(b).map((x) => x.t).join('\n');
  M.swap = function (b, text) {
    const L = open(b); if (!L.length) throw new Error('o template não tem texto'); let out = Buffer.from(b);
    L.forEach((x, i) => { const t = Buffer.from(i ? '' : text, 'utf8'), s = Buffer.alloc(4 + ((t.length + 4) & ~3)); s.writeUInt32LE(t.length, 0); t.copy(s, 4); if (out.length % 4) out = Buffer.concat([out, Buffer.alloc(4 - (out.length % 4))]); out.writeUInt32LE(out.length - x.p, x.p); out = Buffer.concat([out, s]); });
    out.writeUInt32LE(b.readUInt32LE(0) + out.length - b.length, 0); return out;
  };

  // Aparencia: { color: '#rrggbb', stroke: grossura do contorno, font: nome interno da fonte }. So muda o que vier.
  // Como no texto, tudo que e novo vai para o fim do bloco: cada estilo ganha uma tabela de campos maior, apontando para la.
  M.paint = function (b, look) {
    const L = open(b); if (!L.length) return b; let out = Buffer.from(b); const add = (x) => { while (out.length % 4) out = Buffer.concat([out, Buffer.alloc(1)]); const at = out.length; out = Buffer.concat([out, x]); return at; };
    const rgb = (slot, c) => { const v = Buffer.alloc(12), t = Buffer.alloc(8); [10, 8, 4, 5, 6].forEach((k, i) => v.writeUInt16LE(k, i * 2)); add(v); t.writeInt32LE(12, 0); c.forEach((k, i) => { t[4 + i] = k; }); const at = add(t); out.writeUInt32LE(at - slot, slot); };
    const has = (t, i) => { const v = t - b.readInt32LE(t); return 4 + i * 2 + 2 <= b.readUInt16LE(v) && b.readUInt16LE(v + 4 + i * 2) > 0; }, done = {};
    L.forEach((x) => {
      const run = x.r, v0 = run - b.readInt32LE(run), o = b.readUInt16LE(v0) >= 8 ? b.readUInt16LE(v0 + 6) : 0; if (!o) return; const t = run + o + b.readUInt32LE(run + o); if (done[t]) return; done[t] = 1; // campo 1 = estilo
      const W = {}; const of = (c) => (p) => rgb(p, [1, 3, 5].map((i) => parseInt(c.substr(i, 2), 16))); if (look.color) W[2] = of(look.color); if (look.strokeC) W[4] = of(look.strokeC); // campos do estilo: 2 = cor, 4 = cor do contorno, 5 = tem contorno, 6 = grossura
      if (look.stroke !== undefined) { W[5] = (p) => { out[p] = look.stroke > 0 ? 1 : 0; }; W[6] = (p) => out.writeFloatLE(look.stroke, p); if (!look.strokeC && !has(t, 4)) W[4] = (p) => rgb(p, [0, 0, 0]); }
      const I = Object.keys(W).map(Number); if (!I.length) return; const v = t - b.readInt32LE(t), n = b.readUInt16LE(v), size = Math.max(n, 6 + Math.max.apply(null, I) * 2); if (v < 0 || v + n > b.length) return;
      const nv = Buffer.alloc(size); b.copy(nv, 0, v, v + n); nv.writeUInt16LE(size, 0); const vt = add(nv); I.forEach((k) => { const at = add(Buffer.alloc(4)); if (at - t > 65535) return; out.writeUInt16LE(at - t, vt + 4 + k * 2); W[k](at); }); out.writeInt32LE(t - vt, t);
    });
    if (look.shadow) { // sombra: campos do documento. 10 = cor, 11 = ligada, 12 a 16 = opacidade, angulo, distancia, tamanho, desfoque
      const H = look.shadow, r = goOf(b, 12), t = goOf(b, fieldOf(b, r, 0)), v = t - b.readInt32LE(t), n = b.readUInt16LE(v), size = Math.max(n, 6 + 16 * 2), W = { 11: (p) => { out[p] = H.op > 0 ? 1 : 0; } }; [H.op, H.ang, H.dist, H.size || 0, H.blur].forEach((x, i) => { W[12 + i] = (p) => out.writeFloatLE(x, p); }); W[10] = (p) => rgb(p, [0, 0, 0]);
      const nv = Buffer.alloc(size); b.copy(nv, 0, v, v + n); nv.writeUInt16LE(size, 0); const vt = add(nv); Object.keys(W).map(Number).forEach((k) => { const at = add(Buffer.alloc(4)); if (at - t > 65535) return; out.writeUInt16LE(at - t, vt + 4 + k * 2); W[k](at); }); out.writeInt32LE(t - vt, t);
    }
    if (look.font) { const f = fontAt(b); if (f) { const n = Buffer.from(look.font, 'utf8'), z = Buffer.alloc(5 + n.length); z.writeUInt32LE(n.length, 0); n.copy(z, 4); const at = add(z); out.writeUInt32LE(at - f, f); } }
    while (out.length % 4) out = Buffer.concat([out, Buffer.alloc(1)]); out.writeUInt32LE(b.readUInt32LE(0) + out.length - b.length, 0); return out;
  };
  M.tint = (b, hex) => M.paint(b, { color: hex });
  const fieldOf = (b, t, i) => { const q = t - b.readInt32LE(t), o = 4 + i * 2 + 2 > b.readUInt16LE(q) ? 0 : b.readUInt16LE(q + 4 + i * 2); return o ? t + o : 0; }, goOf = (b, p) => p + b.readUInt32LE(p);
  const fontAt = function (b) { try { const d = fieldOf(b, goOf(b, 12), 0), v = d && fieldOf(b, goOf(b, d), 1), l = v && goOf(b, v); return l && b.readUInt32LE(l) ? l + 4 : 0; } catch (e) { return 0; } }; // documento, campo 1 = lista de fontes
  M.font = (b) => { try { const f = fontAt(b), s = f && goOf(b, f); return s ? b.toString('utf8', s + 4, s + 4 + b.readUInt32LE(s)) : ''; } catch (e) { return ''; } };
  M.stroke = (b) => { try { const x = open(b)[0], s = fieldOf(b, x.r, 1), t = s && goOf(b, s), on = t && fieldOf(b, t, 5), w = t && fieldOf(b, t, 6); return on && b[on] && w ? b.readFloatLE(w) : 0; } catch (e) { return 0; } };
  // Palavra acendendo: P = pedacos do texto [{ t, on }]; os acesos saem na cor `hex`, o resto como estava.
  // Os ponteiros deste formato so andam para a frente. Entao: o bloco, os trechos novos e, depois deles, duas copias do bloco, so para
  // emprestar o estilo (uma normal, outra com a cor acesa). Uma copia inteira vale sozinha porque os ponteiros sao relativos.
  M.light = function (b, P, hex) {
    const L = open(b), pad = (x, n) => Buffer.concat([x, Buffer.alloc((n - x.length % n) % n)]), A = [pad(b, 8)]; let at = A[0].length; const add = (x) => { const o = at; A.push(x); at += x.length; return o; };
    const q = L[0].r - b.readInt32LE(L[0].r), so = b.readUInt16LE(q) >= 8 ? b.readUInt16LE(q + 6) : 0; if (!so) throw new Error('texto do template em formato desconhecido'); const style = L[0].r + so + b.readUInt32LE(L[0].r + so); // campo 1 = estilo
    const vec = add(Buffer.alloc(4 + P.length * 4 + (P.length % 2 ? 0 : 4))), R = P.map((x) => { const t = Buffer.from(x.t, 'utf8'), n = Buffer.alloc(4); n.writeUInt32LE(t.length, 0); return { x, run: add(Buffer.concat([Buffer.from([8, 0, 12, 0, 4, 0, 8, 0]), Buffer.alloc(16)])) + 8, s: add(pad(Buffer.concat([n, t, Buffer.alloc(1)]), 8)) }; });
    const plain = add(pad(b, 8)) + style, lit = add(pad(M.tint(b, hex), 8)) + style, out = Buffer.concat(A), put = (p, to) => out.writeUInt32LE(to - p, p);
    out.writeUInt32LE(P.length, vec); put(L.slot, vec); R.forEach((r, i) => { put(vec + 4 + i * 4, r.run); out.writeInt32LE(8, r.run); put(r.run + 4, r.s); put(r.run + 8, r.x.on ? lit : plain); });
    out.writeUInt32LE(b.readUInt32LE(0) + out.length - b.length, 0); return out;
  };
  // tamanho da letra: `k` vezes o do template, pela Escala do texto (o tamanho escrito no bloco o Premiere ignora)
  M.scale = function (xml, k) {
    const ids = {}; (xml.match(/<VideoFilterComponent [\s\S]*?<\/VideoFilterComponent>/g) || []).filter((c) => c.includes('<MatchName>AE.ADBE Text<')).forEach((c) => (c.match(/ObjectRef="\d+"/g) || []).forEach((r) => { ids[r.slice(11, -1)] = 1; }));
    return xml.replace(/<VideoComponentParam ObjectID="(\d+)"[\s\S]*?<\/VideoComponentParam>/g, (p, id) => (!ids[id] || !/<ParameterID>4</.test(p) ? p : p.replace(/\s*<CurrentValue>[^<]*<\/CurrentValue>/, '').replace(/((?:<StartKeyframe>|<Keyframes>|;)-?\d+,)(-?[\d.]+)/g, (q, a, v) => a + Math.min(4000, Math.round(+v * k * 100) / 100).toString().replace(/^(\d+)$/, '$1.'))));
  };
  // tamanho da letra do template: campo 1 do estilo; sem ele o Premiere usa 100
  const sizeOf = function (b) { try { const x = open(b)[0], q = fieldOf(b, x.r, 1), t = q && goOf(b, q), p = t && fieldOf(b, t, 1), z = p ? b.readFloatLE(p) : 100; return z >= 4 && z <= 2000 ? z : 100; } catch (e) { return 100; } };
  M.shadow = function (b) { try { const t = goOf(b, fieldOf(b, goOf(b, 12), 0)), f = (i, d) => { const p = fieldOf(b, t, i); return p ? b.readFloatLE(p) : d; }, e = fieldOf(b, t, 11); if (!e || b[e] !== 1) return null; return { op: f(12, 75), ang: f(13, 135), dist: f(14, 7), size: f(15, 0), blur: f(16, 40) }; } catch (e) { return null; } };

  // ---------- efeitos ----------
  // Os tres do painel, com os efeitos do proprio Premiere. Se o template ja tem o efeito, usa o dele (posicao e ordem ficam); senao, poe um.
  const PC = { f: ['VideoComponentParam', 'fe47129e-6c94-4fc0-95d5-c056a517aaf3', 10], i: ['VideoComponentParam', '6e02e8bb-2569-46b2-8ab1-4ab11c43e9c8', 10], b: ['VideoComponentParam', 'cc12343e-f113-4d3b-ae05-b287db77d461', 10], p: ['PointComponentParam', 'ca81d347-309b-44d2-acc7-1c572efb973c', 4] }, START = '-91445760000000000';
  const FXS = { // tipo, id, nome, valor, de, ate, outros
    pop: ['AE.ADBE Geometry2', 'Transform', [['p', 1, 'Anchor Point', '0.5:0.5'], ['p', 2, 'Position', '0.5:0.5'], ['b', 11, '', 'true'], ['f', 3, 'Scale Height', '100.', -30000, 30000], ['f', 4, 'Scale Width', '100.', -30000, 30000], ['f', 5, 'Skew', '0.', -70, 70], ['f', 6, 'Skew Axis', '0.', -32768, 32767, 3], ['f', 7, 'Rotation', '0.', -32768, 32767, 3], ['f', 8, 'Opacity', '100.', 0, 100], ['b', 9, '', 'false'], ['f', 10, 'Shutter Angle', '0.', 0, 360], ['i', 12, 'Sampling', '0', 0, 1]]],
    wave: ['AE.ADBE Wave Warp', 'Wave Warp', [['i', 1, 'Wave Type', '0', 0, 8], ['f', 2, 'Wave Height', '3.', -32000, 32000], ['f', 3, 'Wave Width', '482.', 1, 32000], ['f', 4, 'Direction', '90.', -32768, 32767, 3], ['f', 5, 'Wave Speed', '1.', -100, 100], ['i', 6, 'Pinning', '0', 0, 10], ['f', 7, 'Phase', '0.', -32768, 32767, 3], ['i', 8, 'Antialiasing (Best Quality)', '0', 0, 2]]],
    trem: ['AE.ADBE Turbulent Displace', 'Turbulent Displace', [['i', 1, 'Displacement', '0', 0, 10], ['f', 2, 'Amount', '15.', -10000, 10000], ['f', 3, 'Size', '10.', 2, 1000], ['p', 4, 'Offset (Turbulence)', '0.5:0.5'], ['f', 5, 'Complexity', '1.', 1, 10], ['f', 6, 'Evolution', '0.', -32768, 32767, 3], ['b', 7, 'Evolution Options', 'false', 0, 'false', 11], ['b', 8, ' ', 'false'], ['i', 9, 'Cycle (in Revolutions)', '1', 1, 88, 1], ['i', 10, 'Random Seed', '0', 0, 100000, 1], ['b', 11, 'Random Seed', 'false', 0, 'false', 12], ['b', 12 + 1, ' ', 'false'], ['i', 12, 'Pinning', '2', 0, 16], ['i', 14, 'Antialiasing for Best Quality', '0', 0, 1]]],
  };
  const COMP = /<VideoFilterComponent ObjectID="(\d+)"[\s\S]*?<\/VideoFilterComponent>/g, matchOf = (c) => (/<MatchName>([^<]*)</.exec(c) || [])[1];
  // fx = [{ k, on, p: [0 a 100] }], len = ticks da legenda
  M.effects = function (xml, fx, len, mid, em) {
    const C = xml.match(COMP) || [], home = (xml.match(/<VideoComponentChain ObjectID=[\s\S]*?<\/VideoComponentChain>/g) || []).find((h) => { const I = (h.match(/<Component Index="\d+" ObjectRef="\d+"/g) || []).map((x) => x.split('"')[3]); return C.some((c) => I.indexOf(/"(\d+)"/.exec(c)[1]) >= 0 && matchOf(c) === 'AE.ADBE Text'); }); if (!home) return xml;
    const refs = home.match(/<Component Index="\d+" ObjectRef="\d+"/g).map((x) => x.split('"')[3]), kids = refs.map((id) => C.find((c) => /"(\d+)"/.exec(c)[1] === id)).map((c) => c || ''), first = Math.max(0, kids.findIndex((c) => /ADBE (Text|Shape|Capsule|Image)$/.test(matchOf(c) || '')));
    const it = xml.match(/<InPoint>(\d{12,})<\/InPoint>/), t0 = it ? +it[1] : 914457600000000, param = (id) => new RegExp('<(\\w+ComponentParam) ObjectID="' + id + '"[\\s\\S]*?</\\1>').exec(xml)[0], fresh = [], added = []; let top = 0, pin = 0; (xml.match(/ObjectID="\d+"/g) || []).forEach((x) => { top = Math.max(top, +x.slice(10, -1)); }); (home.match(/ID>\d+</g) || []).concat(kids.join('').match(/ID>\d+</g) || []).forEach((x) => { pin = Math.max(pin, +x.slice(3, -1)); });
    const text = kids.find((c) => matchOf(c) === 'AE.ADBE Text'), pos = (c) => { let y = 0.5; (c.match(/<Param Index="\d+" ObjectRef="\d+"/g) || []).some((r) => { const p = param(r.split('"')[3]), m = /<Name>(Position|Posi\S*)<\/Name>[\s\S]*?<StartKeyframe>-?\d+,[-\d.]+:([-\d.]+),/i.exec(p); if (m) y = +m[2]; return !!m; }); return y; };
    const born1 = (k) => { // efeito novo, com os valores de fabrica
      const D = FXS[k], ids = D[2].map(() => ++top), me = ++top, y = k === 'pop' ? pos(text) - 0.03 : 0.5;
      D[2].forEach((d, i) => { const c = PC[d[0]], v = k === 'pop' && i < 2 ? '0.5:' + y : d[3]; fresh.push('<' + c[0] + ' ObjectID="' + ids[i] + '" ClassID="' + c[1] + '" Version="' + c[2] + '">' + (d[0] === 'p' ? '<IsLocked>false</IsLocked><DiscontinuousInterpolate>false</DiscontinuousInterpolate>' : d[0] === 'i' && d[6] !== 1 ? '<DiscontinuousInterpolate>true</DiscontinuousInterpolate>' : '') + (d[6] ? '<ParameterControlType>' + d[6] + '</ParameterControlType>' : '') + '<ParameterID>' + d[1] + '</ParameterID>' + (d[2] ? '<Name>' + d[2] + '</Name>' : '') + '<StartKeyframe>' + START + ',' + v + (d[0] === 'p' ? ',0,0,0,0,0,0,5,4,0,0,0,0' : ',0,0,0,0,0,0') + '</StartKeyframe>' + (d[5] === undefined ? '' : (d[0] === 'b' ? '' : '<LowerBound>' + d[4] + '</LowerBound>') + '<UpperBound>' + d[5] + '</UpperBound>') + '</' + c[0] + '>'); });
      fresh.push('<VideoFilterComponent ObjectID="' + me + '" ClassID="d10da199-beea-4dd1-b941-ed3a78766d50" Version="9"><Component Version="7"><Params Version="1">' + ids.map((x, i) => '<Param Index="' + i + '" ObjectRef="' + x + '"/>').join('') + '</Params><Bypass>false</Bypass><DisplayName>' + D[1] + '</DisplayName><Intrinsic>false</Intrinsic><ArchivedType>0</ArchivedType><ID>' + (++pin) + '</ID></Component><MatchName>' + D[0] + '</MatchName><VideoFilterType>2</VideoFilterType></VideoFilterComponent>');
      added.push(me); return { ids, at: (n) => ids[D[2].findIndex((d) => d[1] === n)] };
    };
    const num = (v) => (Math.round(v * 1e4) / 1e4) + (Number.isInteger(Math.round(v * 1e4) / 1e4) ? '.' : ''), edits = {};
    const set = (id, v, K) => { edits[id] = [v, K]; }, write = (p, v, K) => { p = p.replace(/\s*<IsTimeVarying>[^<]*<\/IsTimeVarying>/g, '').replace(/\s*<Keyframes>[^<]*<\/Keyframes>/g, '').replace(/\s*<CurrentValue>[^<]*<\/CurrentValue>/g, '').replace(/(<StartKeyframe>-?\d+,)[^,]*/, '$1' + v); return K ? p.replace('<ParameterID>', '<IsTimeVarying>true</IsTimeVarying><ParameterID>').replace('</StartKeyframe>', '</StartKeyframe><Keyframes>' + K.map((x) => Math.round(t0 + x[0]) + ',' + x[1] + ',0,0,0,0.16666666666666666,0,0.16666666666666666;').join('') + '</Keyframes>') : p; };
    let off = [], on = [];
    Object.keys(FXS).forEach((k) => {
      const f = fx.find((x) => x.k === k && x.on), had = kids.filter((c) => matchOf(c) === FXS[k][0]), mine = k === 'pop' ? had.filter((c) => (c.match(/ObjectRef="\d+"/g) || []).some((r) => { const p = param(r.slice(11, -1)); return /<ParameterID>[34]</.test(p) && /<Keyframes>/.test(p); })) : had;
      const id = (c) => /"(\d+)"/.exec(c)[1];
      if (!f) { mine.forEach((c) => { if (k !== 'pop') { off.push(id(c)); return; } c.match(/ObjectRef="\d+"/g).forEach((r) => { const p = param(r.slice(11, -1)); if (/<ParameterID>[34]</.test(p) && /<Keyframes>/.test(p)) set(r.slice(11, -1), '100.', null); }); }); return; } // o Transform fica: pode ser ele que poe a legenda na altura certa
      mine.slice(1).forEach((c) => off.push(id(c))); const c = mine[0]; if (c) on.push(id(c)); const n = c ? { at: (q) => c.match(/ObjectRef="\d+"/g).map((r) => r.slice(11, -1)).find((r) => new RegExp('<ParameterID>' + q + '<').test(param(r))) } : born1(k), P = f.p;
      if (k === 'pop') { const d = Math.min(0.1 + P[1] / 100 * 0.5, len / TICKS * 0.8), g = 1 + P[0] / 28, K = []; for (let i = 0; i <= 6; i++) { const x = (i + 0.9) / 6.9, y = 1 + (g + 1) * Math.pow(x - 1, 3) + g * Math.pow(x - 1, 2); K.push([(x - 0.9 / 6.9) * d * TICKS, num(Math.max(1, y * 100))]); } set(n.at(3), '100.', K); set(n.at(11), 'true', null); if (mid) [1, 2].forEach((q) => set(n.at(q), '0.5:' + num(mid).replace(/\.$/, ''), null)); } // cresce a partir do meio da legenda
      if (k === 'wave') { const e = em || 100; set(n.at(2), num(P[0] / 420 * e), null); set(n.at(3), num(2 * Math.PI / (1.3 - P[1] / 100) * 0.6 * e), null); /* a mesma onda da previa: altura e distancia entre letras */ set(n.at(5), num(P[2] / 50), null); }
      if (k === 'trem') { set(n.at(2), num(P[0] * 0.375), null); set(n.at(6), '0.', [[0, '0.'], [60 * TICKS, num(60 * (20 + P[1] * 5))]]); set(n.at(10), '0', [[0, '0'], [60 * TICKS, String(Math.round(60 * (1 + P[1] / 8)))]]); }
    });
    const apply = (x) => x.replace(/<(\w+ComponentParam) ObjectID="(\d+)"[\s\S]*?<\/\1>/g, (p, t, id) => (edits[id] ? write(p, edits[id][0], edits[id][1]) : p));
    const list = refs.slice(0, first).concat(added.map(String), refs.slice(first)), home2 = home.replace(/<Components[\s\S]*?<\/Components>/, '<Components Version="1">' + list.map((x, i) => '<Component Index="' + i + '" ObjectRef="' + x + '"/>').join('') + '</Components>');
    xml = apply(xml.replace(home, () => home2)).replace(COMP, (c, id) => (off.indexOf(id) >= 0 ? c.replace(/<Bypass>[^<]*</, '<Bypass>true<') : on.indexOf(id) >= 0 ? c.replace(/<Bypass>[^<]*</, '<Bypass>false<') : c));
    return fresh.length ? xml.replace(/<\/PremiereData>\s*$/, () => apply(fresh.join('\n')) + '\n</PremiereData>\n') : xml;
  };
  M.color = function (b, k) { // -> #rrggbb do primeiro texto. Sem cor escrita = branco
    const x = open(b)[0]; if (!x) return ''; const f = (t, i) => { const v = t - b.readInt32LE(t), o = 4 + i * 2 + 2 > b.readUInt16LE(v) ? 0 : b.readUInt16LE(v + 4 + i * 2); return o ? t + o : 0; }, s = f(x.r, 1), st = s && s + b.readUInt32LE(s), c = st && f(st, k || 2), t = c && c + b.readUInt32LE(c);
    return '#' + [0, 1, 2].map((i) => { const p = t && f(t, i); return (p ? b[p] : k ? 0 : 255).toString(16).padStart(2, '0'); }).join('');
  };
  // Sobe a legenda `up` da altura da tela, para nao cobrir quem fala ao mesmo tempo. Com posicao geral no grafico, mexe so nela;
  // sem (o Premiere so grava quando a pessoa ja mexeu), sobe o texto e as formas, um por um.
  M.lift = function (xml, up) {
    const C = up ? xml.match(/<VideoFilterComponent [\s\S]*?<\/VideoFilterComponent>/g) || [] : [], g = C.filter((c) => c.includes('<MatchName>AE.ADBE Graphic Group<')), L = g.length ? g : C.filter((c) => /<MatchName>AE\.ADBE (Text|Shape|Capsule|Image)\b/.test(c)), ids = {};
    L.forEach((c) => (c.match(/<Param Index="\d+" ObjectRef="\d+"/g) || []).forEach((r) => { ids[r.split('"')[3]] = 1; }));
    let left = L.length; return xml.replace(/<PointComponentParam ObjectID="(\d+)"[\s\S]*?<\/PointComponentParam>/g, (p, id) => (!ids[id] || !/<Name>(Position|Posi\S*)<\/Name>/i.test(p) || left-- <= 0 ? p : p.replace(/(-?\d+,-?[\d.]+:)(-?[\d.]+)(?=,)/g, (q, a, y) => a + (+y - up))));
  };
  // altura de uma linha de texto, em parte da tela (0.1 = 10%): tamanho da fonte x escala do grafico
  // como o template se mexe e onde a legenda fica, para a previa: { em: letra em pixels, y: linha de base (0 a 1), pop: [[segundos, vezes]], wave: { h, w, v }, trem: { a, z } }
  const motion = function (v) {
    const C = (v.xml.match(COMP) || []).filter((c) => !/<Bypass>true</.test(c)), P = (c, n) => { let out = null; (c.match(/<Param Index="\d+" ObjectRef="\d+"/g) || []).some((r) => { const id = r.split('"')[3], m = new RegExp('<(\\w+ComponentParam) ObjectID="' + id + '"[\\s\\S]*?</\\1>').exec(v.xml); if (m && m[0].includes('<ParameterID>' + n + '<')) out = m[0]; return !!out; }); return out || ''; };
    const val = (p, d) => { const m = /<StartKeyframe>-?\d+,([^,]+),/.exec(p), k = m && m[1].split(':').map(Number); return k && k.every(isFinite) ? k : d; }, keys = (p) => { const m = /<Keyframes>([^<]*)</.exec(p); return m ? m[1].split(';').filter(Boolean).map((x) => x.split(',').slice(0, 2).map(Number)) : []; };
    const one = (n) => C.find((c) => matchOf(c) === n), T = one('AE.ADBE Text') || '', G = one('AE.ADBE Graphic Group'), out = { em: sizeOf(v.blob) * (val(P(T, 4), [100])[0] / 100), y: val(P(T, 3), [0.5, 0.5])[1], pop: null, wave: null, trem: null };
    const ip = /<InPoint>(\d{12,})<\/InPoint>/.exec(v.xml), t0 = ip ? +ip[1] : 914457600000000; if (G) { const k = lineOf(v) * frame(v)[1] / 1.25 / sizeOf(v.blob); out.em *= k > 0.2 && k < 9 ? k : 1; const g = val(P(G, 1), null) || val(P(G, 3), null); if (g && g.length === 2 && g[1] > 0 && g[1] < 1) out.y += g[1] - 0.5; }
    C.filter((c) => matchOf(c) === FXS.pop[0]).forEach((c) => { const k = keys(P(c, 3)), pos = val(P(c, 2), [0.5, 0.5]), an = val(P(c, 1), [0.5, 0.5]); out.y += pos[1] - an[1]; if (k.length > 1) { const end = k[k.length - 1][1] || 100; out.pop = k.map((x) => [(x[0] - t0) / TICKS, x[1] / end]); out.em *= end / 100; } else out.em *= val(P(c, 3), [100])[0] / 100; });
    const w = one(FXS.wave[0]), m = one(FXS.trem[0]); if (w) out.wave = { h: val(P(w, 2), [0])[0], w: val(P(w, 3), [482])[0], v: val(P(w, 5), [1])[0] }; if (m) out.trem = { a: val(P(m, 2), [0])[0], z: val(P(m, 3), [10])[0] }; return out;
  };
  const frame = function (v) { const m = /<VideoTrackGroup [\s\S]*?<FrameRect>0,0,(\d+),(\d+)</.exec(v.xml); return m ? [+m[1], +m[2]] : [1920, 1080]; };
  const lineOf = function (v) {
    let scale = 100; const size = sizeOf(v.blob);
    const end = v.xml.indexOf('<MatchName>AE.ADBE Graphic Group</MatchName>'), id = end > 0 && /<Param Index="1" ObjectRef="(\d+)"\/>/.exec(v.xml.slice(v.xml.lastIndexOf('<VideoFilterComponent ', end), end)), k = id && new RegExp('<VideoComponentParam ObjectID="' + id[1] + '"[\\s\\S]*?<StartKeyframe>-?\\d+,([\\d.]+),').exec(v.xml); if (k && +k[1] > 5 && +k[1] < 1000) scale = +k[1];
    const h = /<VideoTrackGroup [\s\S]*?<FrameRect>0,0,\d+,(\d+)</.exec(v.xml); return Math.min(0.3, Math.max(0.05, size * scale / 100 * 1.25 / (h ? +h[1] : 1080)));
  };

  const RE = /(<ArbVideoComponentParam [^>]*>(?:(?!<\/ArbVideoComponentParam>)[\s\S])*?<Name>Source Text<\/Name>(?:(?!<\/ArbVideoComponentParam>)[\s\S])*?<StartKeyframeValue Encoding="base64")( BinaryHash="[^"]*")?>([^<]*)</;
  const guid = () => { const h = crypto.randomBytes(16).toString('hex'); return [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), 'a' + h.slice(17, 20), h.slice(20)].join('-'); };
  const parts = function (file) { // abre uma vez e guarda
    const st = fs.statSync(file), key = file + st.mtimeMs + st.size, had = parts.m[file]; if (had && had.key === key) return had.v;
    const Z = M.unzip(fs.readFileSync(file)), g = Z.find((x) => /\.prgraphic$/i.test(x.name)), def = Z.find((x) => x.name === 'definition.json'); let v = { ae: true };
    if (g) { const Y = M.unzip(g.data), p = Y.find((x) => /\.prproj$/i.test(x.name)); if (!p) throw new Error('o template está com defeito'); const gz = p.data[0] === 31 && p.data[1] === 139, xml = (gz ? zlib.gunzipSync(p.data) : p.data).toString('utf8'), m = RE.exec(xml); if (!m) throw new Error('o template não tem um texto para trocar'); const e = /<VideoClipTrackItem [\s\S]*?<End>(\d+)<\/End>/.exec(xml); v = { Z, g, Y, p, gz, xml, def: def && def.data.toString('utf8'), blob: Buffer.from(m[3].replace(/\s/g, ''), 'base64'), dur: e ? +e[1] / TICKS : 0 }; v.text = M.read(v.blob); }
    parts.m[file] = { key, v }; return v;
  }; parts.m = {};
  // -> { ae: true } (feito no After Effects: o texto muda pelo proprio Premiere) ou { text, dur }
  M.info = function (file) { const v = parts(file); return v.ae ? { ae: true, dur: 0 } : { ae: false, text: v.text, dur: v.dur, line: lineOf(v), color: M.color(v.blob), font: M.font(v.blob), stroke: M.stroke(v.blob), strokeC: M.color(v.blob, 4), w: frame(v)[0], h: frame(v)[1], shadow: M.shadow(v.blob), go: motion(v) }; };

  // tamanho que o Premiere guarda junto do texto: e o que ele devolve ao ler o clipe, serve para conferir
  // look = { color: '#rrggbb' ou '' (a do template), up: quanto sobe, size: vezes o tamanho do template, fx: efeitos do painel (sem = os do template),
  //          font: nome interno, stroke: grossura do contorno, lit: cor da palavra que esta sendo dita, ks: [{ t: palavra, a: instante em ticks, desde o comeco da legenda }] }
  const block = (v, text, look) => { const b = M.swap(v.blob, text); return look && (look.color || look.font || look.strokeC || look.stroke !== undefined || look.shadow) ? M.paint(b, look) : b; };
  // -> [{ a, b }] um bloco por palavra, todos do mesmo tamanho; sem palavra acendendo, um so
  // W = [{ t, a }] palavras deste texto; end = quando a ultima apaga (sem = nunca); soft = antes da primeira o texto fica apagado
  const blocks = function (v, text, look, W, end, soft) {
    const b = block(v, text, look); W = look && look.lit && (W || look.ks) || []; if (!W.length) return [{ a: 0, b }];
    const all = W.map((x) => x.t).join(' '), L = W.map((w, i) => { const pre = W.slice(0, i).map((x) => x.t + ' ').join(''), post = all.slice(pre.length + w.t.length); return { a: i || soft ? w.a : 0, b: M.light(b, [{ t: pre }, { t: w.t, on: 1 }, { t: post }].filter((x) => x.t), look.lit) }; });
    if (soft && W[0].a > 0) L.unshift({ a: 0, b: b }); if (end !== undefined) L.push({ a: end, b: b }); const n = Math.max.apply(null, L.map((x) => x.b.length));
    L.forEach((x) => { const o = Buffer.alloc(n); x.b.copy(o); o.writeUInt32LE(x.b.readUInt32LE(0) + n - x.b.length, 0); x.b = o; }); return L;
  };
  const first = (v, text, look) => { const p = look && look.parts && look.parts[0]; return p ? blocks(v, p.t, look, p.ks, p.end, true) : blocks(v, text, look); };
  M.size = function (file, text, look) { return first(parts(file), text, look)[0].b.readUInt32LE(0); };
  // tamanhos possiveis na leitura de volta: o Premiere pode devolver qualquer uma das camadas
  M.sizes = function (file, text, look) { const v = parts(file); return look && look.parts ? look.parts.map((p) => blocks(v, p.t, look, p.ks, p.end, true)[0].b.readUInt32LE(0)) : [M.size(file, text, look)]; };
  const mark = (b) => { const len = (b.length + 12).toString(16).padStart(8, '0'), h = crypto.createHash('md5').update(b).digest('hex').slice(0, 24) + len; return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-'); };
  const SRC = /<ArbVideoComponentParam [^>]*>(?:(?!<\/ArbVideoComponentParam>)[\s\S])*?<Name>Source Text<\/Name>[\s\S]*?<\/ArbVideoComponentParam>/, begin = (xml) => { const m = /<InPoint>(\d{12,})<\/InPoint>/.exec(xml); return m ? +m[1] : 914457600000000; };
  // poe os blocos S no parametro do texto
  const pour = (m, S, t0, how) => { m = m.replace(/(<StartKeyframeValue Encoding="base64")( BinaryHash="[^"]*")?>([^<]*)</, (q, a, old, val) => a + (how === 1 ? '' : ' BinaryHash="' + mark(S[0].b) + '"') + '>' + S[0].b.toString('base64') + (/\s*$/.exec(val)[0] || '') + '<'); return S.length < 2 ? m : m.replace(/\s*<IsTimeVarying>[^<]*<\/IsTimeVarying>|\s*<Keyframes>[^<]*<\/Keyframes>/g, '').replace('<ParameterControlType>', '<IsTimeVarying>true</IsTimeVarying><ParameterControlType>').replace('<StartKeyframeValue', () => '<Keyframes>' + S.map((x) => (t0 + x.a) + ',' + x.b.toString('base64') + ';').join('') + '</Keyframes><StartKeyframeValue'); };
  // Legenda em camadas: cada pedaco (letra, palavra ou linha) vira um texto do mesmo grafico, com lugar e movimento proprios.
  // parts = [{ t, x, y: 0 a 1, ks, end, K: [{ a: ticks, x, y, r, s, hold }] }], scale = vezes o tamanho do template. O ultimo pedaco fica por cima, como na previa
  M.layers = function (xml, v, look, how) {
    const t0 = begin(xml), C = (xml.match(COMP) || []).find((c) => matchOf(c) === 'AE.ADBE Text'), cid = /"(\d+)"/.exec(C)[1], ids = C.match(/<Param Index="\d+" ObjectRef="\d+"/g).map((r) => r.split('"')[3]), P = ids.map((id) => new RegExp('<(\\w+ComponentParam) ObjectID="' + id + '"[\\s\\S]*?</\\1>').exec(xml)[0]);
    let top = 0, pin = 0; (xml.match(/ObjectID="\d+"/g) || []).forEach((x) => { top = Math.max(top, +x.slice(10, -1)); }); (xml.match(/<ID>\d+<\/ID>/g) || []).forEach((x) => { const n = +x.slice(4, -5); if (n < 1e6) pin = Math.max(pin, n); });
    const num = (n) => { const q = String(Math.round(n * 1e6) / 1e6); return q.includes('.') ? q : q + '.'; }, pt = (p) => num(p.x).replace(/\.$/, '') + ':' + num(p.y).replace(/\.$/, ''), ease = '0,0,0.16666666666666666,0,0.16666666666666666';
    const fix = (p, start, K) => { p = p.replace(/\s*<IsTimeVarying>[^<]*<\/IsTimeVarying>|\s*<Keyframes>[^<]*<\/Keyframes>|\s*<CurrentValue>[^<]*<\/CurrentValue>/g, '').replace(/(<StartKeyframe>-?\d+,)[^,]*/, (q, a) => a + start); return K.length < 2 ? p : p.replace('<ParameterID>', '<IsTimeVarying>true</IsTimeVarying><ParameterID>').replace('</StartKeyframe>', () => '</StartKeyframe><Keyframes>' + K.join('') + '</Keyframes>'); };
    const uniq = (K, get) => K.filter((k, i) => !i || i === K.length - 1 || get(k) !== get(K[i - 1]) || get(k) !== get(K[i + 1])), base = +(/<StartKeyframe>-?\d+,([\d.]+)/.exec(P.find((p) => p.includes('<ParameterID>4<'))) || [0, 100])[1];
    const born = look.parts.map((u, j) => {
      const S = blocks(v, u.t, look, u.ks, u.end, true), K = u.K || [], mode = (k) => (k.hold ? 4 : 0), at = (k) => t0 + k.a, lay = (f) => uniq(K, f).map((k) => at(k) + ',' + f(k) + ',' + mode(k) + ',' + ease);
      const me = j ? ++top : cid, mine = P.map((p, i) => {
        const id = j ? ++top : ids[i], n = +(/<ParameterID>(\d+)</.exec(p) || [])[1], k0 = K[0] || { x: u.x, y: u.y, r: 0, s: 1 }; let q = p;
        if (SRC.test(p)) q = pour(p, S, t0, how); else if (n === 3) q = fix(p, pt(k0), lay(pt).map((x) => x + ',0,0,0,0,0,0;')); else if (n === 4 && (look.size !== 1 || K.length)) { const f = (k) => num(Math.min(4000, base * look.size * k.s)); q = fix(p, f(k0), K.some((k) => k.s !== 1) ? lay(f).map((x) => x + ';') : []); } else if (n === 7) { const f = (k) => num(k.r); q = fix(p, f(k0), K.some((k) => k.r) ? lay(f).map((x) => x + ';') : []); }
        return { id, x: q.replace(/ObjectID="\d+"/, 'ObjectID="' + id + '"') };
      });
      return { me, mine, c: j ? C.replace(/ObjectID="\d+"/, 'ObjectID="' + me + '"').replace(/(<Param Index="(\d+)" ObjectRef=")\d+/g, (q, a, i) => a + mine[+i].id).replace(/<ID>\d+<\/ID>/, '<ID>' + (++pin) + '</ID>') : C };
    });
    ids.forEach((id, i) => { xml = xml.replace(P[i], () => born[0].mine[i].x); });
    xml = xml.replace(new RegExp('<Component Index="\\d+" ObjectRef="' + cid + '"/>'), () => born.slice().reverse().map((b) => '<Component Index="0" ObjectRef="' + b.me + '"/>').join('')).replace(/<VideoComponentChain ObjectID=[\s\S]*?<\/VideoComponentChain>/g, (h) => { let i = 0; return h.replace(/<Component Index="\d+"/g, () => '<Component Index="' + i++ + '"'); });
    return xml.replace(/<\/PremiereData>\s*$/, () => born.slice(1).map((b) => b.mine.map((m) => m.x).join('\n') + '\n' + b.c).join('\n') + '\n</PremiereData>\n');
  };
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
  M.make = function (file, text, name, out, how, light, ticks, look) {
    const v = parts(file), cut = !!(look && look.parts && look.parts.length); let xml = v.xml;
    if (cut) xml = M.layers(xml, v, look, how); else { const S = blocks(v, text, look); xml = xml.replace(SRC, (m) => pour(m, S, begin(xml), how)); if (look && look.size && look.size !== 1) xml = M.scale(xml, look.size); }
    if (look && look.fx) xml = M.effects(xml, look.fx, ticks || v.dur * TICKS, look.mid, look.em);
    if (look && look.up && !cut) xml = M.lift(xml, look.up);
    if (ticks) xml = born(xml, name, ticks);
    // cada legenda e um item proprio no projeto: identidades novas, senao o Premiere pode reaproveitar a primeira
    // o definition.json aponta para a sequencia pelo mesmo codigo: se os dois nao baterem, o Premiere responde que pos o clipe e nao poe nada
    let def = v.def; const seen = {}; (xml.match(/ObjectUID="[^"]+"/g) || []).forEach((x) => { seen[x.slice(11, -1)] = guid(); }); Object.keys(seen).forEach((k) => { xml = xml.split(k).join(seen[k]); if (def) def = def.split(k).join(seen[k]); });
    const inner = M.zip(v.Y.map((x) => (x === v.p ? { name: x.name, data: v.gz ? zlib.gzipSync(Buffer.from(xml, 'utf8')) : Buffer.from(xml, 'utf8') } : x)));
    if (def) try { const j = JSON.parse(def); j.capsuleID = guid(); if (ticks && xml.includes('<End>' + ticks + '</End>')) Object.keys(j.sourceInfoLocalized || {}).forEach((k) => { const s = j.sourceInfoLocalized[k], g = gcd(ticks, TICKS); if (s.duration) s.duration = { scale: TICKS / g, value: ticks / g }; }); j.capsuleName = name; ((j.capsuleNameLocalized || {}).strDB || []).forEach((x) => { x.str = name; }); const c = (j.clientControls || []).find((x) => x.type === 6 && x.value && x.value.strDB); if (c) c.value.strDB.forEach((x) => { x.str = text; }); def = JSON.stringify(j); } catch (e) {}
    fs.writeFileSync(out, M.zip(v.Z.filter((x) => !light || !/^thumb\.mp4$/i.test(x.name)).map((x) => (x === v.g ? { name: x.name, data: inner } : x.name === 'definition.json' && def ? { name: x.name, data: Buffer.from(def, 'utf8') } : x)))); return out;
  };
  M.file = parts; root.FC_MOGRT = M; if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
