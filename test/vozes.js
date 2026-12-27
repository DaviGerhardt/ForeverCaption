// Separa vozes de verdade dentro do painel, com o modelo real.
// ELECTRON=<caminho> VOZ=<modelo .onnx> SOM=<pasta com eu.wav, eu2.wav e discord2.wav> xvfb-run node test/vozes.js
const { _electron } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os'), ROOT = path.join(__dirname, '../extension'), H = fs.mkdtempSync(path.join(os.tmpdir(), 'fcvz-')), F = (n) => path.join(H, n); let bad = 0; const ok = (c, t, x) => { if (!c) bad++; console.log((c ? '  ok  ' : 'FALHA ') + t + (x !== undefined ? '  [' + x + ']' : '')); };
fs.mkdirSync(F('ForeverCaption/modelos'), { recursive: true }); fs.copyFileSync(process.env.VOZ, F('ForeverCaption/modelos/voz-campplus-lm.onnx'));
fs.writeFileSync(F('main.js'), `const { app, BrowserWindow } = require('electron'); app.commandLine.appendSwitch('no-sandbox'); app.whenReady().then(() => { const w = new BrowserWindow({ width: 372, height: 760, webPreferences: { nodeIntegration: true, contextIsolation: false, preload: ${JSON.stringify(F('pre.js'))} } }); w.loadFile(${JSON.stringify(path.join(ROOT, 'index.html'))}); });`);
fs.writeFileSync(F('pre.js'), `process.env.APPDATA = process.env.LOCALAPPDATA = ${JSON.stringify(H)}; window.__adobe_cep__ = { getSystemPath: (k) => 'file://' + (k === 'extension' ? ${JSON.stringify(ROOT)} : ${JSON.stringify(H)}), evalScript: (c, cb) => setTimeout(() => cb('OK|'), 1), registerKeyEventsInterest() {} };`);
(async () => {
  const app = await _electron.launch({ executablePath: process.env.ELECTRON, args: ['--no-sandbox', F('main.js')] }), p = await app.firstWindow(); await p.waitForSelector('.go');
  const r = await p.evaluate(async (D) => {
    const S = FC_SOUND, T = FC_TEXT, rd = (n) => S.readWav(new Uint8Array(require('fs').readFileSync(D + '/' + n))), A = rd('eu2.wav'), B = rd('discord2.wav'), e1 = rd('eu.wav'), mix = A.map((v, i) => v + B[i]), out = {};
    const falas = (x) => { const e = S.energy(x), lv = S.levels(e), ws = []; S.regions(e, lv).forEach((q) => { const n = Math.max(1, Math.round((q.b - q.a) / 0.3)); for (let i = 0; i < n; i++) ws.push({ t: 'a', a: q.a + (q.b - q.a) * i / n, b: q.a + (q.b - q.a) * (i + 1) / n, p: 1 }); }); return T.toFalas(ws, 'A2'); };
    const mine = await FC.voice.ear({ pcm: e1, t0: 0 }).whole(falas(e1), 1); FC.voice.learn('EU', mine);
    let worst = 0, last = performance.now(); const id = setInterval(() => { const n = performance.now(); worst = Math.max(worst, n - last - 16); last = n; }, 16);
    const ear = FC.voice.ear({ pcm: mix, t0: 0 }), L = falas(mix), t = performance.now(); ear.ahead(L); const q = await ear.solve(L, { EU: FC.voice.print('EU') }); out.sec = (performance.now() - t) / 1000; clearInterval(id); out.worst = worst / 1000;
    const ea = S.energy(A), eb = S.energy(B), la = S.levels(ea).hi, lb = S.levels(eb).hi; let good = 0, n = 0; q.falas.forEach((f) => f.ws.forEach((w) => { const d = S.mean(ea, w.a, w.b) - la - S.mean(eb, w.a, w.b) + lb; if (Math.abs(d) < 10) return; n++; if ((d > 0) === (f.w === 'EU')) good++; })); out.good = good; out.n = n; out.fresh = q.fresh.length;
    out.same = FC.voice.like(mine, await FC.voice.ear({ pcm: A, t0: 0 }).whole(falas(A))); out.other = FC.voice.like(mine, await FC.voice.ear({ pcm: B, t0: 0 }).whole(falas(B))); return out;
  }, path.resolve(process.env.SOM));
  ok(r.fresh === 1 && r.good / r.n > 0.93, 'duas pessoas na mesma faixa, com a voz aprendida em outro video', r.good + ' de ' + r.n + ' palavras'); ok(r.sec < 40, 'tempo', r.sec.toFixed(1) + ' s'); ok(r.worst < 0.35, 'a tela nao trava', 'maior parada ' + r.worst.toFixed(2) + ' s'); ok(r.same > 0.45 && r.other < 0.42, 'reconhece a mesma pessoa em outro video', 'ela ' + r.same.toFixed(2) + ', outra ' + r.other.toFixed(2));
  await app.close(); fs.rmSync(H, { recursive: true, force: true }); console.log(bad ? bad + ' FALHAS' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('PAROU:', e.message.slice(0, 900)); process.exit(2); });
