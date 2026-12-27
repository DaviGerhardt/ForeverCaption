// ForeverCaption - by revmpt
// Le um trecho de som direto do MP4/MOV, escolhendo QUAL som do arquivo (o OBS grava varios no mesmo video).
// So le os pedacos que interessam: um video de muitos GB nao pesa. O arquivo nunca e alterado.
(function (root) {
  'use strict';
  const M = {}, nreq = (root.cep_node && root.cep_node.require) || root.require || require, fs = nreq('fs');
  const u32 = (b, p) => b.readUInt32BE(p), u64 = (b, p) => b.readUInt32BE(p) * 4294967296 + b.readUInt32BE(p + 4);

  // caixas dentro de um pedaco ja lido: chama fn(tipo, inicio do conteudo, fim)
  function boxes(b, p, end, fn) {
    while (p + 8 <= end) {
      let n = u32(b, p), h = 8; if (n === 1) { n = u64(b, p + 8); h = 16; } else if (n === 0) n = end - p;
      if (n < h || p + n > end) return; fn(b.toString('latin1', p + 4, p + 8), p + h, p + n); p += n;
    }
  }
  function at(fd, pos, n) { const b = Buffer.alloc(n); let g = 0; while (g < n) { const r = fs.readSync(fd, b, g, n - g, pos + g); if (!r) throw new Error('arquivo incompleto'); g += r; } return b; }

  function config(b, a, z) { // "esds": como o AAC foi gravado
    let p = a + 4; const len = () => { let n = 0, c; do { c = b[p++]; n = n * 128 + (c & 127); } while (c & 128); return n; };
    while (p < z) {
      const tag = b[p++], n = len();
      if (tag === 3) { const f = b[p + 2]; p += 3 + (f & 128 ? 2 : 0) + (f & 64 ? 1 + b[p + 3] : 0) + (f & 32 ? 2 : 0); }
      else if (tag === 4) p += 13;
      else if (tag === 5) { const type = b[p] >> 3, fi = ((b[p] & 7) << 1) | (b[p + 1] >> 7), ch = (b[p + 1] >> 3) & 15; return fi < 13 && type < 31 ? { type, fi, ch } : null; }
      else p += n;
    }
    return null;
  }

  function track(b, a, z) {
    const t = { id: 0, kind: '', scale: 0, codec: '', cfg: null, off: 0, skip: 0, wait: 0, pcm: null, stts: [], stsc: [], sizes: null, chunks: null };
    const walk = (p, e) => boxes(b, p, e, (k, s, f) => {
      const v = b[s];
      if (k === 'mdia' || k === 'minf' || k === 'stbl' || k === 'edts') walk(s, f);
      else if (k === 'tkhd') t.id = u32(b, s + (v ? 20 : 12));
      else if (k === 'mdhd') t.scale = u32(b, s + (v ? 20 : 12));
      else if (k === 'hdlr') { if (!t.kind) t.kind = b.toString('latin1', s + 8, s + 12); }
      else if (k === 'elst') { const n = u32(b, s + 4); let q = s + 8; for (let i = 0; i < n; i++) { const d = v ? u64(b, q) : u32(b, q), m = v ? (u32(b, q + 8) === 0xffffffff ? -1 : u64(b, q + 8)) : b.readInt32BE(q + 4); q += v ? 20 : 12; if (m < 0) t.wait += d; else { t.skip = m; break; } } }
      else if (k === 'stsd') {
        const q = s + 8; t.codec = b.toString('latin1', q + 4, q + 8);
        if (PCM[t.codec]) { // som sem compressao (cameras, MOV): canais, bits e ordem dos bytes
          const ver = b.readUInt16BE(q + 16); let ch = b.readUInt16BE(q + 24), bits = b.readUInt16BE(q + 26), sr = b.readUInt16BE(q + 32), le = t.codec === 'sowt', fl = t.codec === 'fl32' || t.codec === 'fl64';
          if (/^in|^fl/.test(t.codec)) { bits = +t.codec.slice(2); const e = b.indexOf('enda', q, 'latin1'); le = e > 0 && e < f && b.readUInt16BE(e + 4) === 1; }
          if (ver === 2) { sr = b.readDoubleBE(q + 40); ch = u32(b, q + 48); bits = u32(b, q + 56); const g = u32(b, q + 60); fl = !!(g & 1); le = !(g & 2); }
          if (/^[if]pcm$/.test(t.codec)) { const e = b.indexOf('pcmC', q, 'latin1'); if (e > 0 && e < f) { le = b[e + 8] === 1; bits = b[e + 9]; } fl = t.codec === 'fpcm'; }
          t.pcm = { ch, bits, sr, le, fl, size: ch * bits / 8 };
        }
        const i = b.indexOf('esds', q, 'latin1'); if (t.codec === 'mp4a' && i > 0 && i < f) t.cfg = config(b, i + 4, f);
      }
      else if (k === 'stts') { const n = u32(b, s + 4); for (let i = 0; i < n; i++) t.stts.push([u32(b, s + 8 + i * 8), u32(b, s + 12 + i * 8)]); }
      else if (k === 'stsc') { const n = u32(b, s + 4); for (let i = 0; i < n; i++) t.stsc.push([u32(b, s + 8 + i * 12), u32(b, s + 12 + i * 12)]); }
      else if (k === 'stsz') { const c = u32(b, s + 4), n = u32(b, s + 8); if (t.pcm) { t.total = n; return; } t.sizes = new Uint32Array(n); if (c) t.sizes.fill(c); else for (let i = 0; i < n; i++) t.sizes[i] = u32(b, s + 12 + i * 4); }
      else if (k === 'stco') { const n = u32(b, s + 4); t.chunks = new Float64Array(n); for (let i = 0; i < n; i++) t.chunks[i] = u32(b, s + 8 + i * 4); }
      else if (k === 'co64') { const n = u32(b, s + 4); t.chunks = new Float64Array(n); for (let i = 0; i < n; i++) t.chunks[i] = u64(b, s + 8 + i * 8); }
    });
    walk(a, z); return t;
  }
  const PCM = { sowt: 1, twos: 1, in24: 1, in32: 1, fl32: 1, fl64: 1, lpcm: 1, ipcm: 1, fpcm: 1 };
  function table(t) { // lugar e tempo de cada quadro de som
    if (t.pcm) { const L = [], C = t.chunks || []; for (let c = 0, k = 0, x = 0; c < C.length; c++) { while (k + 1 < t.stsc.length && t.stsc[k + 1][0] <= c + 1) k++; const n = t.stsc[k][1]; L.push([C[c], x, n]); x += n; } t.L = L; t.sizes = new Uint32Array(0); t.stts = t.stsc = t.chunks = null; return; }
    const n = t.sizes ? t.sizes.length : 0, pos = new Float64Array(n), time = new Float64Array(n);
    for (let i = 0, k = 0, x = 0; k < t.stts.length; k++) for (let j = 0; j < t.stts[k][0] && i < n; j++) { time[i++] = x; x += t.stts[k][1]; }
    let i = 0; for (let c = 0, k = 0; c < (t.chunks ? t.chunks.length : 0) && i < n; c++) { while (k + 1 < t.stsc.length && t.stsc[k + 1][0] <= c + 1) k++; let p = t.chunks[c]; for (let j = 0; j < t.stsc[k][1] && i < n; j++) { pos[i] = p; p += t.sizes[i++]; } }
    t.pos = pos; t.time = time; t.stts = t.stsc = t.chunks = null;
  }

  // gravacao em pedacos (o "MP4 fragmentado" do OBS)
  function fragment(b, start, T, defs) {
    boxes(b, 0, b.length, (k, s, f) => {
      if (k !== 'traf') return; let t = null, d = [0, 0], base = start, run = null, x = -1;
      boxes(b, s, f, (k2, p, e) => {
        const fl = u32(b, p) & 0xffffff;
        if (k2 === 'tfhd') { const id = u32(b, p + 4); t = T.find((y) => y.id === id); d = (defs[id] || [0, 0]).slice(); let q = p + 8; if (fl & 1) { base = u64(b, q); q += 8; } if (fl & 2) q += 4; if (fl & 8) { d[0] = u32(b, q); q += 4; } if (fl & 16) d[1] = u32(b, q); }
        else if (k2 === 'tfdt') x = b[p] ? u64(b, p + 4) : u32(b, p + 4);
        else if (k2 === 'trun' && t) {
          const n = u32(b, p + 4); let q = p + 8, o = run === null ? base : run; if (fl & 1) { o = base + b.readInt32BE(q); q += 4; } if (fl & 4) q += 4; if (x < 0) x = t.end || 0;
          for (let i = 0; i < n; i++) { let dur = d[0], z = d[1]; if (fl & 256) { dur = u32(b, q); q += 4; } if (fl & 512) { z = u32(b, q); q += 4; } if (fl & 1024) q += 4; if (fl & 2048) q += 4; t.F.push([o, z, x]); o += z; x += dur; }
          run = o; t.end = x;
        }
      });
    });
  }

  const seen = {};
  // -> { audio: [{ codec, ok, scale, pos, sizes, time }] } na ordem em que os sons estao no arquivo; null = nao e MP4/MOV
  M.open = function (file) {
    const st = fs.statSync(file), key = file + '|' + st.size + '|' + st.mtimeMs; if (seen[key]) return seen[key];
    const fd = fs.openSync(file, 'r');
    try {
      let p = 0, moov = null, first = true; const frag = [];
      while (p + 8 <= st.size) {
        const h = at(fd, p, Math.min(16, st.size - p)), k = h.toString('latin1', 4, 8); let n = u32(h, 0), hd = 8; if (n === 1) { n = u64(h, 8); hd = 16; } else if (n === 0) n = st.size - p;
        if (first && !/^(ftyp|wide|moov|mdat|free|skip|pnot)$/.test(k)) return null; first = false;
        if (n < hd) break; if (k === 'moov') moov = at(fd, p + hd, n - hd); else if (k === 'moof') frag.push([p, hd, n]); p += n;
      }
      if (!moov) throw new Error('o vídeo não terminou de ser gravado');
      const T = [], defs = {}; let ms = 1000;
      boxes(moov, 0, moov.length, (k, s, f) => { if (k === 'mvhd') ms = u32(moov, s + (moov[s] ? 20 : 12)); else if (k === 'trak') T.push(track(moov, s, f)); else if (k === 'mvex') boxes(moov, s, f, (k2, a) => { if (k2 === 'trex') defs[u32(moov, a + 4)] = [u32(moov, a + 12), u32(moov, a + 16)]; }); });
      const A = T.filter((t) => t.kind === 'soun'); A.forEach((t) => { table(t); t.F = []; });
      T.forEach((t) => { t.F = t.F || []; }); frag.forEach((x) => fragment(at(fd, x[0] + x[1], x[2] - x[1]), x[0], T, defs));
      A.forEach((t) => { if (t.F.length && !t.sizes.length && !t.pcm) { t.pos = Float64Array.from(t.F, (x) => x[0]); t.sizes = Uint32Array.from(t.F, (x) => x[1]); t.time = Float64Array.from(t.F, (x) => x[2]); } t.F = null; t.ok = t.pcm ? t.L.length > 0 && t.pcm.size > 0 && t.pcm.sr > 0 : t.codec === 'mp4a' && !!t.cfg && t.sizes.length > 0; t.off = t.wait / ms - t.skip / t.scale; });
      return (seen[key] = { file: file, audio: A });
    } finally { fs.closeSync(fd); }
  };

  // Som sem compressao do trecho a..b, ja em mono. -> { x: Float32Array, sr, t }
  M.pcm = function (file, t, a, b) {
    const c = t.pcm, A = Math.max(0, Math.floor((a - t.off) * c.sr)), Z = Math.max(A, Math.ceil((b - t.off) * c.sr)), x = new Float32Array(Z - A), w = c.bits / 8, e = c.le ? 'LE' : 'BE', fd = fs.openSync(file, 'r');
    const get = c.fl ? (r, p) => (w === 8 ? r['readDouble' + e](p) : r['readFloat' + e](p)) : w === 1 ? (r, p) => r.readInt8(p) / 128 : (r, p) => r['readInt' + e](p, w) / Math.pow(2, c.bits - 1);
    try { for (const [pos, x0, n] of t.L) { const f = Math.max(A, x0), g = Math.min(Z, x0 + n); if (g <= f) continue; const r = at(fd, pos + (f - x0) * c.size, (g - f) * c.size); for (let k = 0; k < g - f; k++) { let v = 0; for (let h = 0; h < c.ch; h++) v += get(r, k * c.size + h * w); x[f - A + k] = v / c.ch; } } } finally { fs.closeSync(fd); }
    return { x, sr: c.sr, t: A / c.sr + t.off };
  };

  // Som do trecho a..b (segundos do arquivo) em AAC solto. -> { data, t } t = segundo onde ele comeca
  M.read = function (file, t, a, b) {
    const n = t.sizes.length, X = (s) => (s - t.off) * t.scale; let i = 0, j = n, lo = 0;
    while (i < j) { const m = (i + j) >> 1; if (t.time[m] <= X(a)) i = m + 1; else j = m; } lo = Math.max(0, i - 3); // 2 quadros antes: o AAC precisa deles para acertar o comeco
    let hi = lo; while (hi < n && t.time[hi] < X(b)) hi++; if (hi <= lo) return null;
    const c = t.cfg, prof = Math.min(3, (c.type === 5 || c.type === 29 ? 2 : c.type) - 1), out = [], fd = fs.openSync(file, 'r');
    try {
      for (let k = lo; k < hi;) { // quadros vizinhos saem numa leitura so
        let e = k + 1; while (e < hi && t.pos[e] === t.pos[e - 1] + t.sizes[e - 1]) e++;
        const raw = at(fd, t.pos[k], t.pos[e - 1] + t.sizes[e - 1] - t.pos[k]); let p = 0;
        for (; k < e; k++) { const z = t.sizes[k], L = z + 7; out.push(Buffer.from([0xff, 0xf1, (prof << 6) | (c.fi << 2) | (c.ch >> 2), ((c.ch & 3) << 6) | (L >> 11), (L >> 3) & 255, ((L & 7) << 5) | 31, 0xfc]), raw.slice(p, p + z)); p += z; }
      }
    } finally { fs.closeSync(fd); }
    return { data: Buffer.concat(out), t: t.time[lo] / t.scale + t.off };
  };
  const Buffer = nreq('buffer').Buffer;
  root.FC_MP4 = M; if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
