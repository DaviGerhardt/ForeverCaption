// ForeverCaption - by revmpt
// Contas com o audio (sem tela): ler WAV, achar onde tem voz e montar os pedacos para o Whisper.
(function (root) {
  'use strict';
  const S = { RATE: 16000 };
  const R = S.RATE, HOP = 160; // 0,01 segundo

  // WAV 16 bits ou float, qualquer taxa -> mono 16 kHz
  S.readWav = function (buf) {
    const d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), id = (o) => String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
    if (id(0) !== 'RIFF' || id(8) !== 'WAVE') throw new Error('não é um WAV');
    let o = 12, f = null;
    while (o + 8 <= buf.length) {
      const k = id(o); let n = d.getUint32(o + 4, true); if (k === 'data' && (n === 0xffffffff || o + 8 + n > buf.length)) n = buf.length - o - 8;
      if (k === 'fmt ') { f = { t: d.getUint16(o + 8, true), ch: d.getUint16(o + 10, true), sr: d.getUint32(o + 12, true), bits: d.getUint16(o + 22, true) }; if (f.t === 0xfffe) f.t = d.getUint16(o + 32, true); }
      if (k === 'data') {
        if (!f) break;
        const bs = f.bits / 8, fr = Math.floor(n / bs / f.ch), out = new Float32Array(fr);
        const get = f.t === 3 && f.bits === 32 ? (p) => d.getFloat32(p, true) : f.bits === 16 ? (p) => d.getInt16(p, true) / 32768 : f.bits === 24 ? (p) => ((d.getUint8(p) | (d.getUint8(p + 1) << 8) | (d.getInt8(p + 2) << 16)) / 8388608) : f.bits === 32 ? (p) => d.getInt32(p, true) / 2147483648 : null;
        if (!get) throw new Error('formato de WAV não suportado');
        for (let i = 0; i < fr; i++) { let s = 0; for (let c = 0; c < f.ch; c++) s += get(o + 8 + (i * f.ch + c) * bs); out[i] = s / f.ch; }
        return S.resample(out, f.sr);
      }
      o += 8 + n + (n & 1);
    }
    throw new Error('WAV sem som');
  };
  S.resample = function (x, sr) { // media por janela ao descer a taxa: evita chiado
    if (sr === R) return x;
    const k = sr / R, n = Math.floor(x.length / k), y = new Float32Array(n);
    if (k <= 1) { for (let i = 0; i < n; i++) { const p = i * k, j = Math.floor(p), t = p - j; y[i] = x[j] * (1 - t) + (x[j + 1] || 0) * t; } return y; }
    for (let i = 0; i < n; i++) { const c = (i + 0.5) * k, a = Math.max(0, Math.ceil(c - k)), b = Math.min(x.length - 1, Math.floor(c + k)); let s = 0, w = 0; for (let j = a; j <= b; j++) { const g = 1 - Math.abs(j - c) / (k + 1); s += x[j] * g; w += g; } y[i] = w ? s / w : 0; }
    return y;
  };
  S.toWav = function (x) { // Float32 -> WAV 16 bits
    const u = new Uint8Array(44 + x.length * 2), d = new DataView(u.buffer), str = (o, s) => { for (let i = 0; i < 4; i++) u[o + i] = s.charCodeAt(i); };
    str(0, 'RIFF'); d.setUint32(4, 36 + x.length * 2, true); str(8, 'WAVE'); str(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, R, true); d.setUint32(28, R * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); str(36, 'data'); d.setUint32(40, x.length * 2, true);
    for (let i = 0; i < x.length; i++) { const v = Math.max(-1, Math.min(1, x[i])); d.setInt16(44 + i * 2, Math.round(v * 32767), true); }
    return u;
  };

  // energia em dB a cada 0,01 segundo (janela de 0,03), com um corte simples do grave
  S.energy = function (x) {
    const n = Math.floor(x.length / HOP), e = new Float32Array(n), h = new Float32Array(x.length); let p = 0, q = 0;
    for (let i = 0; i < x.length; i++) { q = 0.97 * (q + x[i] - p); p = x[i]; h[i] = q; }
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, (i - 1) * HOP); j < Math.min(h.length, (i + 2) * HOP); j++) { s += h[j] * h[j]; c++; } e[i] = 10 * Math.log10(s / (c || 1) + 1e-10); }
    return e;
  };
  const pct = (e, q) => { const s = Float32Array.from(e).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : -100; };
  S.levels = function (e) { const lo = pct(e, 0.1), hi = pct(e, 0.95); return { lo, hi, thr: Math.max(-62, Math.min(hi - 22, Math.max(lo + 7, hi - 38))) }; };

  // Trechos com voz [{a,b}] em segundos. Na duvida, fica: quem decide se e fala e o Whisper.
  S.regions = function (e, lv) {
    lv = lv || S.levels(e); if (lv.hi < -58) return []; // faixa muda
    const out = []; let s = -1, quiet = 0;
    for (let i = 0; i <= e.length; i++) {
      const on = i < e.length && e[i] > lv.thr;
      if (on) { if (s < 0) s = i; quiet = 0; } else if (s >= 0 && (++quiet > 35 || i === e.length)) { const b = i - quiet + 1; if (b - s >= 7) out.push({ a: s / 100, b: b / 100 }); s = -1; quiet = 0; }
    }
    return out;
  };
  // Junta trechos vizinhos em pedacos de ate `max` segundos; um trecho comprido e cortado no ponto mais baixo.
  S.pieces = function (reg, e, max) {
    max = max || 27; const cut = [];
    reg.forEach((r) => { let a = r.a; while (r.b - a > max) { let bi = 0, bv = 1e9; for (let i = Math.floor((a + max * 0.6) * 100); i < (a + max) * 100; i++) if (e[i] < bv) { bv = e[i]; bi = i; } cut.push({ a, b: bi / 100 }); a = bi / 100; } cut.push({ a, b: r.b }); });
    const out = [];
    cut.forEach((r) => { const l = out[out.length - 1]; if (l && r.b - l.a <= max && r.a - l.b < 4) { l.b = r.b; l.r.push(r); } else out.push({ a: r.a, b: r.b, r: [r] }); }); // r = os trechos com voz dentro do pedaco
    return out;
  };
  // Tira o silencio comprido do meio do pedaco. O Whisper espalha as palavras pelo silencio e erra a hora delas.
  // -> { x: som, m: [{ o: onde comeca no som novo, a, b: onde era }] }
  S.squeeze = function (x, p) {
    const end = x.length / R, m = []; let o = 0;
    p.r.forEach((r, i) => { const a = Math.max(0, r.a - 0.25), b = Math.min(end, r.b + 0.3), l = m[m.length - 1]; if (l && a - l.b < 0.15) l.b = b; else m.push({ o: 0, a, b }); });
    m.forEach((k) => { k.o = o; o += k.b - k.a; }); const y = new Float32Array(Math.ceil(o * R) + 1);
    m.forEach((k) => { const s = x.subarray(Math.round(k.a * R), Math.min(x.length, Math.round(k.b * R))); y.set(s.subarray(0, y.length - Math.round(k.o * R)), Math.round(k.o * R)); });
    return { x: y, m };
  };
  // hora no som novo -> hora de verdade. Cada palavra fica inteira no trecho onde ela mais esta (w.k).
  S.unsqueeze = function (ws, m) {
    ws.forEach((w) => { let k = 0, bv = -1; m.forEach((q, i) => { const v = Math.min(w.b, q.o + q.b - q.a) - Math.max(w.a, q.o); if (v > bv) { bv = v; k = i; } }); const q = m[k], d = q.a - q.o; w.k = k; w.a = Math.max(q.a, Math.min(q.b - 0.04, w.a + d)); w.b = Math.max(w.a + 0.04, Math.min(q.b, w.b + d)); });
    return ws;
  };
  S.slice = (x, a, b) => x.subarray(Math.max(0, Math.round(a * R)), Math.min(x.length, Math.round(b * R)));
  S.mean = function (e, a, b) { let s = 0, n = 0; for (let i = Math.max(0, Math.floor(a * 100)); i < Math.min(e.length, Math.ceil(b * 100)); i++) { s += Math.pow(10, e[i] / 10); n++; } return n ? 10 * Math.log10(s / n + 1e-10) : -100; };

  // Hora de cada palavra. O Whisper da duas: a comum (a), que adianta ate 1 segundo e sem padrao, e a do dtw (d), que
  // atrasa sempre um pouco, mais nas palavras compridas. Medido contra um alinhador de fala: descontado o atraso, sobra uns 0,05 segundo.
  S.late = (t) => Math.min(0.17, 0.045 + 0.016 * String(t).replace(/[^\wÀ-ú]/g, '').length);
  S.hours = function (ws) {
    if (!ws.length || ws.some((w) => w.d === undefined || !isFinite(w.d))) return ws; // modelo sem dtw: fica a hora comum
    ws.forEach((w, i) => { w.a = Math.max(i ? ws[i - 1].a + 0.04 : 0, w.d - S.late(w.t)); });
    ws.forEach((w, i) => { const n = ws[i + 1], len = 0.14 + 0.065 * w.t.length; w.b = n && n.a - w.a < len + 0.25 ? n.a : w.a + len; });
    return ws;
  };

  // Encosta a palavra na voz: se depois de um silencio o som sobe perto do inicio marcado, comeca ali;
  // se a voz acabou antes do fim marcado, termina ali.
  S.snap = function (ws, e, thr) {
    const at = (t) => e[Math.max(0, Math.min(e.length - 1, Math.round(t * 100)))];
    ws.forEach((w, i) => {
      const pb = i ? ws[i - 1].b : -1, nx = i + 1 < ws.length ? ws[i + 1].a : 1e9;
      if (at(w.a) < thr) { let t = w.a; while (t < Math.min(w.b - 0.04, w.a + 0.6) && at(t) < thr) t += 0.01; if (at(t) >= thr) w.a = Math.max(w.a, t - 0.02); }
      else if (w.a - pb > 0.12) { let t = w.a; while (t > Math.max(pb + 0.02, w.a - 0.25) && at(t) >= thr) t -= 0.01; if (at(t) < thr) w.a = t; }
      if (at(w.b) < thr) { let t = w.b; while (t > w.a + 0.08 && at(t) < thr) t -= 0.01; w.b = Math.min(w.b, t + 0.04); }
      else if (nx - w.b > 0.12) { let t = w.b; while (t < Math.min(nx - 0.02, w.b + 0.35) && at(t) >= thr) t += 0.01; w.b = t; }
      if (w.b < w.a + 0.05) w.b = w.a + 0.05;
    });
    return ws;
  };

  root.FC_SOUND = S; if (typeof module !== 'undefined' && module.exports) module.exports = S; // no Premiere os dois existem
})(typeof window !== 'undefined' ? window : globalThis);
