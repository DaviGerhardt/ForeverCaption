// ForeverCaption - by revmpt
// Roda separado da tela: transforma um pedaco de voz em 512 numeros (a "assinatura" da voz). Nada sai do PC.
(function (root) {
  'use strict';
  const N = 512, LEN = 400, HOP = 160, MEL = 80, mel = (f) => 1127 * Math.log(1 + f / 700);
  const ham = Float64Array.from({ length: LEN }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (LEN - 1)));
  const cos = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N)), sin = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / N));
  const bank = (() => { const lo = mel(20), d = (mel(8000) - lo) / (MEL + 1), B = []; for (let i = 0; i < MEL; i++) { const l = lo + i * d, c = l + d, r = c + d, L = []; for (let k = 0; k < N / 2; k++) { const m = mel((k * 16000) / N), w = Math.min((m - l) / d, (r - m) / d); if (w > 0) L.push([k, w]); } B.push(L); } return B; })();
  function fft(re, im) {
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
    for (let s = 2; s <= N; s <<= 1) { const h = s >> 1, q = N / s; for (let i = 0; i < N; i += s) for (let k = 0; k < h; k++) { const a = i + k, b = a + h, c = cos[k * q], d = sin[k * q], x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
  }
  function fbank(x) {
    if (x.length < 8000) { const y = new Float32Array(8000); for (let i = 0; i < 8000; i++) y[i] = x.length ? x[i % x.length] : 0; x = y; } // fala muito curta: repete
    const T = 1 + Math.floor((x.length - LEN) / HOP), out = new Float32Array(T * MEL), re = new Float64Array(N), im = new Float64Array(N), avg = new Float64Array(MEL);
    for (let t = 0; t < T; t++) {
      const o = t * HOP; let m = 0; for (let i = 0; i < LEN; i++) m += x[o + i]; m /= LEN; re.fill(0); im.fill(0);
      for (let i = LEN - 1; i >= 0; i--) { const v = (x[o + i] - m) * 32768, p = (x[o + Math.max(0, i - 1)] - m) * 32768; re[i] = (v - 0.97 * p) * ham[i]; }
      fft(re, im); for (let b = 0; b < MEL; b++) { let s = 0; const L = bank[b]; for (let k = 0; k < L.length; k++) { const q = L[k][0]; s += (re[q] * re[q] + im[q] * im[q]) * L[k][1]; } const v = Math.log(Math.max(s, 1.2e-7)); out[t * MEL + b] = v; avg[b] += v / T; }
    }
    for (let i = 0; i < out.length; i++) out[i] -= avg[i % MEL]; return { T, data: out };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { fbank }; return; }
  let S = null;
  root.onmessage = async function (e) {
    const d = e.data;
    try {
      if (d.js) { importScripts(d.js); ort.env.wasm.numThreads = 1; ort.env.wasm.simd = false; ort.env.wasm.wasmPaths = { 'ort-wasm.wasm': d.wasm }; S = await ort.InferenceSession.create(d.model, { executionProviders: ['wasm'] }); root.postMessage({ id: d.id }); return; }
      const f = fbank(d.pcm), r = await S.run({ [S.inputNames[0]]: new ort.Tensor('float32', f.data, [1, f.T, MEL]) }), v = r[S.outputNames[S.outputNames.length - 1]].data; let n = 0; for (let i = 0; i < v.length; i++) n += v[i] * v[i]; n = Math.sqrt(n) || 1;
      root.postMessage({ id: d.id, v: Array.from(v, (x) => +(x / n).toFixed(4)) });
    } catch (x) { root.postMessage({ id: d.id, err: String((x && x.message) || x) }); }
  };
})(typeof self !== 'undefined' ? self : globalThis);
