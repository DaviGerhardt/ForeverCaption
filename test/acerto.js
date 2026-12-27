// node test/acerto.js <a1.wav> <a2.wav> ... : transcreve de verdade e mostra o resultado. FC_MODELOS=<pasta dos modelos> FC_MOTOR=<motor>
// REF=<json [[faixa, inicio, fim, texto]]> compara com o que foi dito. MODELO=preciso|leve
const fs = require('fs'), path = require('path'), FC = require('./node.js')(), E = FC.engine, S = window.FC_SOUND, T = window.FC_TEXT;
FC.config.model = process.env.MODELO || 'preciso'; FC.paths.models = process.env.FC_MODELOS; if (process.env.SEM_PACOTE) window.FC_WORDS = null;
(async () => {
  const tracks = process.argv.slice(2).map((f, i) => ({ id: 'A' + (i + 1), pcm: S.readWav(fs.readFileSync(f)), t0: 0 })), end = Math.max(...tracks.map((t) => t.pcm.length / 16000));
  let t = Date.now(); const m = await E.warm(); console.log('pronto em ' + ((Date.now() - t) / 1000).toFixed(1) + ' s (' + m.gpu + ')'); if (process.env.CHEIO) m.big = true; let first = 0; t = Date.now(); // CHEIO=1: como numa placa dedicada
  const r = await E.transcribe({ tracks, from: 0, to: end, glossary: FC.gloss.get() }, () => { first = first || Date.now() - t; }, () => {}).p;
  console.log(r.voice.toFixed(1) + ' s de voz em ' + r.sec.toFixed(1) + ' s; primeira fala em ' + (first / 1000).toFixed(1) + ' s');
  r.falas.forEach((f) => console.log(f.w, f.a.toFixed(2), '-', f.b.toFixed(2), f.ws.map((w) => (T.doubt(w) ? '[' + w.t + (w.s ? '>' + w.s : '') + ']' : w.t)).join(' ')));
  if (process.env.REF) { // palavras erradas
    const ref = JSON.parse(fs.readFileSync(process.env.REF)); let N = 0, D = 0, off = [];
    [0, 1].forEach((k) => { const A = ref.filter((x) => x[0] === k).map((x) => x[3]).join(' ').split(/\s+/).map(T.plain).filter(Boolean), B = r.falas.filter((f) => f.w === 'A' + (k + 1)).map(T.text).join(' ').split(/\s+/).map(T.plain).filter(Boolean); let p = B.map((_, j) => j + 1); p.unshift(0); A.forEach((a, i) => { const n = [i + 1]; B.forEach((b, j) => n.push(Math.min(p[j + 1] + 1, n[j] + 1, p[j] + (a === b ? 0 : 1)))); p = n; }); N += A.length; D += p[B.length];
      ref.filter((x) => x[0] === k).forEach((x) => { const W = r.falas.filter((f) => f.w === 'A' + (k + 1)).flatMap((f) => f.ws).filter((w) => w.b > x[1] - 0.3 && w.a < x[2] + 0.3); if (W.length) off.push([W[0].a - x[1], W[W.length - 1].b - x[2]]); }); });
    const mx = (i) => off.map((o) => Math.abs(o[i])).sort((a, b) => a - b); console.log('erros: ' + D + ' de ' + N + ' palavras; comeco da fala: media ' + (mx(0).reduce((a, b) => a + b, 0) / off.length).toFixed(2) + ' s, pior ' + mx(0).pop().toFixed(2) + ' s; fim: media ' + (mx(1).reduce((a, b) => a + b, 0) / off.length).toFixed(2) + ' s');
  }
  E.stop(); process.exit(0);
})().catch((e) => { console.error('PAROU:', e.message, fs.existsSync(FC.paths.log) ? fs.readFileSync(FC.paths.log, 'utf8').slice(-900) : ''); process.exit(1); });
