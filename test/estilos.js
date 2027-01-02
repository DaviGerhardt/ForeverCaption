// Configuracoes de versoes antigas: nada que a pessoa criou pode sumir quando os estilos prontos chegam
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), EXT = path.join(__dirname, '../extension');
let bad = 0; const ok = (c, n, x) => { if (!c) bad++; console.log((c ? '  ok  ' : 'FALHA ') + n + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); };
function load(cfg) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcst-')); if (cfg) fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(cfg));
  const FC = { node: { fs, path, os, require }, paths: { data: dir, extension: EXT, config: path.join(dir, 'config.json'), glossary: path.join(dir, 'glossario.json'), projects: path.join(dir, 'projetos') }, log: () => {}, mkdirp: (d) => fs.mkdirSync(d, { recursive: true }), readJSON: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, writeJSON: (f, v) => fs.writeFileSync(f, JSON.stringify(v)) };
  const w = { FC, setTimeout, clearTimeout, console, addEventListener: () => {} }; w.window = w; vm.runInNewContext(fs.readFileSync(path.join(EXT, 'js/store.js'), 'utf8'), w); return FC;
}
const kit = (F, k) => path.basename(F.tplOf(F.config.styles[k]));
let F = load(); ok(F.quick().join() === 'qviral,qviralalto,qviralgibi,qgrito,qdeboche', 'comeca com os cinco prontos', F.quick()); ok(F.quick().every((k) => fs.existsSync(F.tplOf(F.config.styles[k]))), 'todos tem o proprio template');
F = load({ tpl: 'C:/meu.mogrt', styles: { A1: { color: '#123456', tpl: 'C:/davi.mogrt' }, qgrito: { n: 'Grito', size: 99, color: '#00ff00', colOn: 1, fx: [] }, qx1: { n: 'Meu estilo', color: '#abcdef', fx: [] }, qx2: { n: 'Outro', tpl: 'C:/outro.mogrt', fx: [] } } });
const S = F.config.styles; ok(F.quick().length === 6 && !S.qdeboche, 'virais entram, o apagado nao volta', F.quick()); ok(S.qgrito.size === 99 && S.qgrito.color === '#00ff00' && kit(F, 'qgrito') === 'Viral.mogrt', 'Grito mexido continua como a pessoa deixou'); ok(S.qx1.n === 'Meu estilo' && S.qx1.color === '#abcdef' && F.tplOf(S.qx1) === 'C:/meu.mogrt' && F.own('qx1') === 1, 'estilo criado guarda o template e os efeitos que usava'); ok(F.tplOf(S.qx2) === 'C:/outro.mogrt' && S.A1.tpl === 'C:/davi.mogrt' && F.config.tpl === 'C:/meu.mogrt', 'templates da pessoa intactos');
delete S.qviral; F.saveConfig(); const again = JSON.parse(JSON.stringify(F.config)); F = load(again); ok(!F.config.styles.qviral && F.quick().length === 5, 'abrir de novo nao recria nem duplica');
console.log(bad ? bad + ' FALHAS' : 'TUDO OK'); process.exit(bad ? 1 : 0);
