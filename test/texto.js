// node test/texto.js : regras do texto e do audio, sem tela, sem Whisper
const T = require('../extension/js/text.js'), S = require('../extension/js/sound.js'), VAL = require('../extension/js/words.js');
let bad = 0; const ok = (c, t, x) => { if (!c) bad++; console.log((c ? '  ok  ' : 'FALHA ') + t + (x !== undefined ? '  [' + (typeof x === 'string' ? x : JSON.stringify(x)) + ']' : '')); };
const W = (s, a, d, p) => s.split(' ').map((t, i) => ({ t, a: a + i * (d || 0.3), b: a + i * (d || 0.3) + (d || 0.3) * 0.9, p: p == null ? 0.95 : p })), tx = (ws) => ws.map((w) => w.t).join(' ');
const G = T.glossary({ words: ['revmpt', 'Gerhardt'], pack: VAL, learned: {} });
// glossario
ok(tx(T.correct(W('Seige, o kill joy tá no heiven!', 0), G)) === 'Sage, o Killjoy tá no Haven!', 'corrige o que e certeza, com a pontuacao', tx(T.correct(W('Seige, o kill joy tá no heiven!', 0), G)));
let c = T.correct(W('gastou a útil nele', 0, 0.3, 0.6), G); ok(c[2].t === 'útil' && c[2].s === 'ult' && T.doubt(c[2]), 'palavra que existe: so sugere', c[2].s);
c = T.correct(W('isso é muito útil para mim', 0), G); ok(!c.some(T.doubt) && tx(c) === 'isso é muito útil para mim', 'Whisper com certeza: nao mexe em "útil"');
const normal = 'eu acho que ele foi para casa porque estava muito cansado de jogar com a gente ontem de noite e a mãe dele ligou'; c = T.correct(W(normal, 0), G); ok(tx(c) === normal && !c.some(T.doubt), 'portugues normal passa intacto');
c = T.correct(W('revimpt chegou', 0, 0.3, 0.5), G); ok(c[0].s === 'revmpt', 'parecido com palavra da pessoa: sugere', c[0].s);
ok(T.correct(W('gastou a útil', 0, 0.3, 0.6), T.glossary({ pack: VAL, learned: { 'útil': 'ult' } }))[2].t === 'ult', 'correcao aprendida entra sozinha quando ha duvida');
ok(T.prompt(G).length < 520 && /Sage/.test(T.prompt(G)) && /revmpt/.test(T.prompt(T.glossary({ words: Array.from({ length: 200 }, (_, i) => 'palavra' + i).concat('revmpt'), pack: VAL }))), 'dica do Whisper curta e com as palavras da pessoa', T.prompt(G).length);
ok(tx(T.correct(W('isso é muito crinje bro', 0), G)) === 'isso é muito cringe bro', 'ingles escrito de ouvido vira a palavra certa');
c = T.correct(W('literally muito random', 0, 0.3, 0.4), G); ok(!T.doubt(c[0]) && !T.doubt(c[2]), 'ingles conhecido nao vira duvida');
c = T.correct(W('aquele homem fez um molho', 0, 0.3, 0.8), G); ok(!c.some(T.doubt), 'palavra comum em portugues nao vira termo de jogo');
const vs = (s) => tx(T.correct(W(s, 0), G)); ok(vs('foi um v três, depois 1 vs 5!') === 'foi 1v3, depois 1v5!' && vs('ganhei um V3 e depois um V5.') === 'ganhei 1v3 e depois 1v5.' && vs('ganhei o 1vs2') === 'ganhei o 1v2', '1v1 ate 1v5', vs('foi um v três, depois 1 vs 5!')); ok(vs('um contra três, placar 2x1, um vê o outro') === 'um contra três, placar 2x1, um vê o outro', 'o que nao e 1v3 fica como foi dito');
ok(vs('six seven, omega lul, que rage bait') === '6-7, omegalul, que ragebait', 'memes: 6-7, omegalul, ragebait', vs('six seven, omega lul, que rage bait'));
ok(T.show('6-7!', { cas: 0 }) === '6-7' && T.show('1v3', { cas: 2 }) === '1V3', 'memes na legenda');
const cx = (s, g) => tx(T.correct(W(s, 0, 0.3, 0.9), g || G));
ok(cx('não tem resto não tem resto, mano') === 'não tem ress não tem ress, mano' && cx('não tenho resto!') === 'não tenho ress!', 'caso real: "não tem ress"');
ok(cx('não tem resto de comida, o resto do time foi') === 'não tem resto de comida, o resto do time foi', '"resto" de verdade fica');
ok(cx('resso o pai, usa o res e dá slou') === 'ressou o pai, usa o ress e dá slow', 'ress, ressou, slow'); ok(cx('ele rezou muito') === 'ele rezou muito', '"rezou" de verdade fica');
c = T.correct(W('usa o orbe de lentidam', 0, 0.3, 0.4), G); ok(c[4].s === 'lentidão', 'habilidade em portugues: sugere', c[4].s); c = T.correct(W('perdi o foco e a bateria', 0, 0.3, 0.9), G); ok(tx(c) === 'perdi o foco e a bateria' && !c.some(T.doubt), 'habilidade com nome comum nao mexe na frase');
c = T.correct(W('guarda para o round', 0, 0.3, 0.4), G); ok(!c.some((w) => w.s), 'palavra curta comum nao ganha sugestao boba'); 
ok(cx('vai logo 50 tira no peito') === 'vai logo 50 tiro no peito' && cx('ele tira no peito') === 'ele tira no peito', 'caso real: 50 tiro');
ok(cx('já tô só agachando e spamando') === 'já tô só agachando e spammando' && cx('vai logo 50 atira no peito') === 'vai logo 50 tiro no peito' && cx('boa parceiro trade aí') === 'boa parceiro tradei aí' && cx('beleza a movie é op') === 'beleza a mov é op' && cx('faz uma mult legal') === 'faz uma ult legal', '2o caso real: spammando, 50 tiro, tradei, mov, ult');
c = T.correct(W('acho que pirei', 0, 0.3, 0.9), G); ok(c[2].s === 'pinei' && c[2].t === 'pirei', '"pirei": so sugere "pinei"'); ok(cx('atira nele, fiz um trade bom, vi o movie ontem') === 'atira nele, fiz um trade bom, vi o movie ontem', 'fora do contexto nao mexe');
ok(cx('Vai logo, 50, atira no peito, morre') === 'Vai logo, 50 tiro no peito, morre' && cx('porra dessa Leão') === 'porra dessa Neon' && cx('3, 2, 1, atira no leão') === '3, 2, 1, atira no leão', '50 tiro com virgula, dessa Neon');
// muletas
const cl = (s) => tx(T.clean(W(s, 0))); ok(cl('É... foi, hum, estratégia.') === 'foi, estratégia.' && cl('eu eu acho que que sim') === 'eu acho que sim', 'tira muletas e gagueira', cl('É... foi, hum, estratégia.'));
ok(cl('é bom, calma, calma, não não não') === 'é bom, calma, calma, não não não', 'nao tira o que e enfase');
// letras
const o = { words: 3, cas: 0, punc: 0, cens: 0, mul: 0 }; ok(T.show('Você!', o) === 'você' && T.show('Você!', { cas: 2, punc: 1 }) === 'VOCÊ!' && T.show('Porra,', { cas: 1, punc: 1, cens: 1 }) === 'P****,' && T.show('pau', { cens: 1, cas: 1, punc: 1 }) === 'pau', 'letras, pontuacao e censura');
// falas e legendas
{ const G = T.glossary({ words: [], learned: {}, pack: require('../extension/js/words.js') }), C = (s, p) => T.correct(s.split(' ').map((x, i) => ({ t: x, a: i * 0.3, b: i * 0.3 + 0.28, p: p || 0.9 })), G), J = (s, p) => C(s, p).map((w) => w.t).join(' ');
  ok(J('nóis dois pegou a chora no mesmo time') === 'nóis dois pegou a Shorty no mesmo time' && J('ele chora muito') === 'ele chora muito', '"a chora" e Shorty, "ele chora" fica'); ok(J('poderia mas o pai pirou.') === 'poderia mas o pai pinou.' && J('ele pirou') === 'ele pinou' && J('ele pirou de vez') === 'ele pirou de vez', 'o pai pinou: troca sozinho; "pirou de vez" fica');
  { const F = { ws: [{ t: 'não', x: 1, p: 0.9 }, { t: 'sei', x: 1, p: 0.9 }] }; ok(T.lost(F) && T.doubt(F.ws[0]) && !T.lost({ ws: [F.ws[0], { t: 'a', p: 1 }] }), 'frase que ele nao entendeu fica marcada inteira'); }
  { const z = 'Não, tipo assim, beleza, a mov é OP, mas é bagulho único dela, né, cara?'.split(' ').map((x, i) => ({ t: x, a: i * 0.3, b: i * 0.3 + 0.28, p: 1 })), r = T.toFalas(z, 'A1'); ok(r.length === 1, 'nao sobra "cara?" sozinho', r.map(T.text).join(' | ')); }
  const sm = (n, g) => Array.from({ length: n }, (_, i) => ({ t: 'p' + i, a: i * 0.35 + (i > 3 ? g : 0), b: i * 0.35 + 0.3 + (i > 3 ? g : 0), p: 1 })); ok(T.toFalas(sm(8, 0.6), 'A1').length === 1 && T.toFalas(sm(8, 1.2), 'A1').length === 2, 'pausa curta no meio da frase nao parte a fala'); const lg = sm(21, 0); lg[9].t = 'cara,'; const R = T.toFalas(lg, 'A1'); ok(R.every((f) => f.ws.length > 3) && R.reduce((a, f) => a + f.ws.length, 0) === 21, 'fala comprida nao deixa palavra sozinha', R.map((f) => f.ws.length).join()); ok(T.split(R[0], 1)[0].ws.length === 1, 'dividir numa palavra escolhida'); }
let ws = W('Calma, calma, tem um só.', 0.5).concat(W('Agora vai.', 3)); let f = T.toFalas(ws, 'A1'); ok(f.length === 2 && f[0].ws.length === 5, 'corta a fala na pausa', f.length);
f.forEach((x, i) => { x.id = i; }); let k = T.captions(f, o); ok(k.map((x) => x.t).join('|') === 'calma calma tem|um só|agora vai', 'ate 3 palavras, cortando na pausa', k.map((x) => x.t).join('|'));
ok(k[0].b === k[1].a && k[1].b < k[2].a, 'sem piscar entre legendas, some na pausa'); ok(T.captions(f, Object.assign({}, o, { words: 6 })).length === 2, 'frase inteira');
const two = [{ id: 1, w: 'A1', a: 0, b: 1.5, ws: W('olha lá mano', 0, 0.5) }, { id: 2, w: 'A2', a: 0.8, b: 1.6, ws: W('aaah não', 0.8, 0.4) }, { id: 3, w: 'A1', a: 3, b: 3.5, ws: W('foi', 3, 0.5) }]; k = T.captions(two, o); ok(k.map((x) => x.l).join('') === '010', 'dois ao mesmo tempo: camadas diferentes', k.map((x) => x.l).join(''));
{ const Q = T.captions([{ id: 1, w: 'A1', a: 0, b: 4, ws: W('um dois tres quatro cinco seis sete oito', 0, 0.5) }, { id: 2, w: 'A2', a: 1, b: 2.4, ws: W('eu falo junto', 1, 0.45) }], o); ok(Q.filter((c) => c.w === 'A1').every((c) => c.l === 0) && Q.filter((c) => c.w === 'A2').every((c) => c.l === 1), 'quem fala junto fica na sua linha ate parar'); }
let over = 0; k.forEach((a, i) => k.forEach((b, j) => { if (j > i && a.l === b.l && a.b > b.a + 0.006 && b.b > a.a) over++; })); ok(!over, 'nenhuma legenda por cima da outra na mesma camada');
// editar
const e = { a: 0, b: 2, ws: W('mano tu gastou a útil nele', 0) }; let r = T.retime(e, 'mano tu gastou a ult nele'); ok(r[4].t === 'ult' && r[4].a === e.ws[4].a && r[5] === e.ws[5], 'trocar palavra mantem o tempo');
r = T.retime(e, 'mano, tu já gastou a ult toda nele'); ok(r.length === 8 && r[7].a === e.ws[5].a && r.every((w, i) => w.b > w.a && (!i || w.a >= r[i - 1].b - 1e-6)), 'acrescentar palavras: tempos em ordem', r.map((w) => w.a.toFixed(2)).join(' '));
const sp = T.split(e); ok(sp.length === 2 && tx(sp[0].ws) + ' ' + tx(sp[1].ws) === tx(e.ws) && tx(T.join(sp[0], sp[1]).ws) === tx(e.ws), 'dividir e juntar nao perde nada');
// vazamento
const L = [{ w: 'A1', a: 1, b: 2, e: -20, ws: W('ele está atrás de você', 1, 0.2) }, { w: 'A2', a: 1.02, b: 2.02, e: -3, ws: W('ele tá atrás de você', 1.02, 0.2) }, { w: 'A1', a: 1.1, b: 2, e: 0, ws: W('calma aí', 1.1) }]; r = T.dedupe(L); ok(r.length === 2 && r[0].w === 'A2' && tx(r[1].ws) === 'calma aí', 'Discord vazando no microfone: fica uma so');
ok(T.isGhost('Legendas pela comunidade Amara.org', 0, 1) && T.isGhost('Obrigado.', 0.8, 0.4) && !T.isGhost('Obrigado.', 0.01, 0.95), 'frases inventadas no silencio saem, fala de verdade fica');
// audio
const sr = 16000, x = new Float32Array(sr * 40); const rnd = (() => { let s = 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1; })(); for (let i = 0; i < x.length; i++) x[i] = rnd() * 0.0008; const voz = (a, b, g) => { for (let i = a * sr; i < b * sr; i++) x[i | 0] += Math.sin(i * 0.12) * g * (0.6 + 0.4 * Math.sin(i * 0.002)); }; voz(1, 2.5, 0.2); voz(3.2, 4, 0.02); voz(20, 38, 0.2);
const en = S.energy(x), lv = S.levels(en), reg = S.regions(en, lv), pc = S.pieces(reg, en); ok(reg.length === 3 && Math.abs(reg[0].a - 1) < 0.05 && Math.abs(reg[0].b - 2.5) < 0.08, 'acha a voz, tambem a baixinha', reg.map((q) => q.a + '-' + q.b).join(' ')); ok(pc.length === 2, 'junta em pedacos', pc.map((q) => q.a + '-' + q.b).join(' '));
ok(!S.regions(S.energy(new Float32Array(sr * 3))).length, 'faixa muda: nada para transcrever');
{ const x2 = new Float32Array(16000 * 10); x2.fill(0.1, 16000, 16000 * 1.4); x2.fill(0.1, 16000 * 5, 16000 * 7); const q = S.squeeze(x2, { r: [{ a: 1, b: 1.4 }, { a: 5, b: 7 }] }), w = S.unsqueeze([{ a: 0.3, b: 0.6 }, { a: 1.2, b: 1.5 }, { a: 0.9, b: 1.6 }], q.m); ok(Math.abs(q.x.length / 16000 - 3.5) < 0.01 && Math.abs(w[0].a - 1.05) < 0.01 && Math.abs(w[1].a - 5) < 0.01 && w[2].k === 1 && w[2].a >= 4.74, 'silencio comprido sai do som e a hora das palavras volta certa'); }
const long = S.pieces([{ a: 0, b: 70 }], new Float32Array(7000), 27); ok(long.every((q) => q.b - q.a <= 27.01) && long[0].a === 0 && long[long.length - 1].b === 70, 'fala sem pausa: corta em pedacos', long.length);
const back = S.readWav(S.toWav(x)); ok(back.length === x.length && Math.abs(back[sr * 1.5 | 0] - x[sr * 1.5 | 0]) < 1e-3, 'WAV vai e volta');
{ const H = S.hours([{ t: 'é', a: 0, b: 1, d: 1.06 }, { t: 'impossível', a: 0.1, b: 1, d: 1.36 }, { t: 'cara', a: 0.2, b: 1, d: 3.1 }]), O = S.hours([{ t: 'a', a: 0.5, b: 1 }]); ok(Math.abs(H[0].a - 1) < 0.01 && Math.abs(H[1].a - 1.19) < 0.01 && H[0].b === H[1].a && H[1].b < 2.2 && O[0].a === 0.5, 'hora da palavra vem do dtw, sem o atraso; sem dtw fica a comum'); }
const sn = S.snap([{ a: 0.8, b: 2.9 }], en, lv.thr)[0]; ok(Math.abs(sn.a - 1) < 0.06 && Math.abs(sn.b - 2.5) < 0.1, 'legenda encosta na voz', [sn.a, sn.b]);
console.log(bad ? bad + ' FALHAS' : 'TUDO OK'); process.exit(bad ? 1 : 0);
