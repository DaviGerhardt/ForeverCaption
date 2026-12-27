// node test/motor.js : liga, transcreve, cancela e desliga o motor de verdade (FC_MOTOR=...) e testa o download
// com um site de mentira. FC_MODELO = modelo pequeno qualquer; sem ele usa o de teste do whisper.cpp.
process.env.FC_HEADS = process.env.FC_HEADS || 'tiny'; // o modelo de teste nao e o de verdade
if (process.env.FC_MOTOR) process.env.FC_MOTOR = require('path').resolve(process.env.FC_MOTOR);
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), FC = require('./node.js')(), E = FC.engine;
let bad = 0; const ok = (c, t, x) => { if (!c) bad++; console.log((c ? '  ok  ' : 'FALHA ') + t + (x !== undefined ? '  [' + x + ']' : '')); }, err = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
(async () => {
  // download: cai no meio, continua, confere
  const blob = crypto.randomBytes(3e6), sha = crypto.createHash('sha256').update(blob).digest('hex'); let drop = true, ranges = [], tag = sha;
  const srv = http.createServer((q, r) => {
    if (q.url === '/m') { r.writeHead(302, { location: '/real', 'x-linked-etag': '"' + tag + '"' }); return r.end(); }
    const from = q.headers.range ? +/(\d+)/.exec(q.headers.range)[1] : 0; ranges.push(from); if (from >= blob.length) { r.writeHead(416); return r.end(); }
    r.writeHead(from ? 206 : 200, { 'content-length': blob.length - from }); if (drop) { r.write(blob.slice(from, 1.2e6)); setTimeout(() => r.destroy(), 150); } else r.end(blob.slice(from));
  }); await new Promise((r) => srv.listen(0, r)); const M = E.MODELS.preciso, keep = Object.assign({}, M); M.url = 'http://127.0.0.1:' + srv.address().port + '/m'; const file = path.join(FC.paths.models, M.file);
  ok(/conexão caiu/.test(await err(E.download())) && !E.has() && fs.statSync(file + '.part').size === 1.2e6, 'internet cai: guarda o que ja veio'); drop = false;
  ok(await err(E.download()) === '' && ranges[1] === 1.2e6 && E.has() && fs.readFileSync(file).equals(blob), 'continua de onde parou e confere'); fs.unlinkSync(file);
  tag = 'a'.repeat(64); ok(/defeito/.test(await err(E.download())) && !E.has() && !fs.existsSync(file + '.part'), 'arquivo com defeito nao entra'); tag = sha;
  let p; drop = true; p = err(E.download()); await FC.sleep(60); E.stopDownload(); ok(await p === 'cancelado', 'cancelar o download'); srv.close(); Object.assign(M, keep); try { fs.unlinkSync(file + '.part'); } catch (e) {}
  // motor
  if (!process.env.FC_MOTOR && process.platform !== 'win32') { console.log('sem FC_MOTOR: pulei o motor'); process.exit(bad ? 1 : 0); }
  ok(/falta baixar/.test(await err(E.warm())), 'sem modelo: avisa');
  fs.copyFileSync(process.env.FC_MODELO, file); let t = Date.now(); const m = await E.warm(); ok(E.state().ready, 'motor pronto', ((Date.now() - t) / 1000).toFixed(2) + ' s, ' + m.gpu); ok((await E.warm()) === m, 'segunda vez: ja estava pronto');
  const pcm = new Float32Array(16000 * 60); for (let i = 0; i < pcm.length; i++) pcm[i] = (Math.floor(i / 48000) % 2 ? 0 : 0.2 * Math.sin(i * 0.1) * Math.sin(i * 0.001)) + (Math.random() - 0.5) * 1e-3;
  const job = { tracks: [{ id: 'A1', pcm, t0: 10 }], from: 12, to: 70, glossary: FC.gloss.get() }; let n = 0; const r = await E.transcribe(job, () => {}, (x) => { n = x; }).p; ok(Math.abs(n - 1) < 1e-6 && Array.isArray(r.falas) && r.falas.every((f) => f.a >= 12 && f.b <= 70), 'transcreve so dentro do trecho', r.sec.toFixed(1) + ' s');
  const j = E.transcribe(job, () => {}, () => {}); setTimeout(j.stop, 60); t = Date.now(); ok(await err(j.p) === 'cancelado' && Date.now() - t < 1500 && E.state().ready, 'cancela na hora e o motor continua pronto', Date.now() - t + ' ms');
  m.p.kill('SIGKILL'); await FC.sleep(150); ok(!E.state().on, 'motor morreu: o painel percebe'); ok(await err(E.transcribe(job, () => {}, () => {}).p) === '', 'e abre de novo sozinho');
  const j2 = E.transcribe(job, () => {}, () => {}); (await E.warm()).p.kill('SIGKILL'); ok(await err(j2.p) === '', 'morreu no meio: abre de novo e termina');
  { const cpu0 = E.state().cpu, L = []; for (let i = 0; i < 4; i++) { E.stop(); L.push(err(E.warm())); await FC.sleep(i * 70); } const R = await Promise.all(L), z = await E.warm(); ok(z.ok && R[3] === '' && R.every((x) => !x || x === 'cancelado') && E.state().cpu === cpu0, 'trocar de modelo varias vezes seguidas: abre certo, sem culpar a placa', R.join('|')); }
  const pid = (await E.warm()).p.pid; E.stop(); await FC.sleep(300); let alive = true; try { process.kill(pid, 0); } catch (e) { alive = false; } ok(!alive && !E.state().on, 'desliga e libera a memoria');
  // o Premiere fecha de repente: o motor sai sozinho quando a entrada acaba
  const c = require('child_process').spawn(process.execPath, ['-e', 'const F=require(' + JSON.stringify(path.join(__dirname, 'node.js')) + ')(' + JSON.stringify(FC.HOME) + ');F.engine.warm().then(m=>{console.log(m.p.pid);setTimeout(()=>process.kill(process.pid,"SIGKILL"),50)})'], { env: process.env }); let o = ''; c.stdout.on('data', (d) => { o += d; }); await new Promise((r2) => c.on('exit', r2)); await FC.sleep(500); alive = true; try { process.kill(+o, 0); alive = !(process.platform === 'linux' && /\) Z /.test(fs.readFileSync('/proc/' + (+o) + '/stat', 'utf8'))); } catch (e) { alive = false; } ok(+o > 0 && !alive, 'Premiere fechou de repente: o motor nao fica sobrando');
  fs.rmSync(FC.HOME, { recursive: true, force: true }); console.log(bad ? bad + ' FALHAS' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('PAROU:', e); try { console.error(fs.readFileSync(FC.paths.log, 'utf8').slice(-1500)); } catch (x) {} process.exit(2); });
