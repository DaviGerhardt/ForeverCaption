// ForeverCaption - by revmpt
// A tela: Transcrever, Falas, Estilo, Ajustes e atualizacao.
(function () {
  'use strict';
  const FC = window.FC, T = window.FC_TEXT, E = FC.engine, C = FC.config, P = FC.project, FX = FC.FX, G = FC.gloss, S = window.FC_SCENE;
  const $ = function (i) { return document.getElementById(i); }, body = $('body'), over = $('over');
  const esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  const U = { now: [], tab: 0, sel: '', sty: C.quick || '', job: null, pct: 0, last: null, dl: null, err: '', open: -1, tpls: null, fonts: null };
  const why = function (e) { return String(e && e.message || e).replace(/\.$/, ''); };
  const sec = function (n) { return (n < 10 ? n.toFixed(1) : String(Math.round(n))).replace('.', ','); };
  const tc = function (t) { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(1).replace('.', ',').padStart(4, '0'); };
  // estilo rapido aceso na aba Estilo: as legendas ja entram na timeline com ele
  const active = function () { return C.styles[C.quick] ? C.quick : ''; };
  const hasQ = function (k) { return !!C.styles[k]; };
  const opts = function () { return { words: C.words, cas: C.cas, punc: C.punc, cens: C.cens, mul: C.mul, acc: C.acc, q: active(), has: hasQ, look: function (q) { return (C.styles[q] || {}).cas; } }; };
  const tracks = function () { return Object.keys(C.tracks).filter(function (k) { return C.tracks[k].ask !== 1; }).sort(function (a, b) { return a.slice(1) - b.slice(1); }); };
  const who = function (id) { return FC.person(id); };
  // on da faixa: 0 ignorar, 1 uma pessoa, 2 quem usa o plugin, 3 varias pessoas
  // So quem importa agora: quem esta nas falas, as faixas do trecho marcado e as pessoas que ele conhece. Faixa usada um dia nao conta
  const people = function () {
    const on = {}, A = tracks(), some = P.falas.length; P.falas.forEach(function (f) { on[f.w] = 1; }); U.now.forEach(function (id) { if (C.tracks[id] && C.tracks[id].on === 1) on[id] = 1; });
    const L = (C.folks.EU && (on.EU || A.some(function (id) { return C.tracks[id].on > 1; })) ? ['EU'] : []).concat(A.filter(function (id) { return on[id] || (!some && C.tracks[id].on === 1 && !plainName(id)); }), Object.keys(C.folks).filter(function (k) { return k !== 'EU' && (on[k] || !C.folks[k].off); }));
    return L.length ? L : A.filter(function (id) { return C.tracks[id].on; }).slice(0, 1);
  };
  const plainName = function (id) { return id[0] === 'A' && /^Faixa \d+$/.test(who(id).n); };
  // uma faixa so, sem nome: "Faixa 3" nao diz nada a ninguem
  const solo = function (id) { return plainName(id) && (P.falas.length ? !P.falas.some(function (f) { return f.w !== id && f.w[0] === 'A'; }) : U.now.length < 2); };
  const call = function (id) { return solo(id) ? 'Falante' : who(id).n; }, lone = function (id) { return solo(id) && !P.falas.some(function (f) { return f.w !== id; }); };
  let fid = 0; const newId = function () { return Date.now().toString(36) + (fid++).toString(36); };

  // ---------- pecas ----------
  const sw = function (a, on, b, s) { return '<button class="sw" data-a="' + a + '" aria-pressed="' + !!on + '"><span><b>' + b + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</span><i></i></button>'; };
  const seg = function (k, L) { // L = [[valor, nome]]
    return '<div class="seg" style="--n:' + L.length + ';--i:' + Math.max(0, L.findIndex(function (x) { return x[0] === C[k]; })) + '">' + L.map(function (x) { return '<button data-a="seg:' + k + ':' + x[0] + '" class="' + (C[k] === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>'; };
  const sl = function (d, n, v) { return '<label class="sl"><span>' + n + '</span><input type="range" min="0" max="100" value="' + v + '" style="--v:' + v + '%" data-s="' + d + '" aria-label="' + n + '"><output>' + v + '</output></label>'; };

  // ---------- Transcrever ----------
  const goBtn = function () {
    if (U.job) return '<button class="go busy" data-a="cancel"><span class="fill" style="transform:scaleX(' + U.pct + ')"></span><span class="spin"></span><span id="gon">' + goText() + '</span><span style="font-weight:500;font-size:14px">Cancelar</span></button>';
    return '<button class="go" data-a="run"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"><path d="M4 10v4M8 6v12M12 9v6M16 4v16M20 10v4"/></svg><span>Transcrever</span></button>';
  };
  function goText() { const n = P.falas.length; return !U.job || U.job.wait ? 'Preparando' : U.job.voz ? 'Separando vozes' : !n ? 'Ouvindo' : n + (n === 1 ? ' fala' : ' falas'); }
  function getCard() {
    if (U.dl) return '<div class="get" id="get"><b>Baixando o transcritor</b><div class="bar"><i style="transform:scaleX(' + U.dl.f + ')"></i></div><div class="r"><p style="flex:1" id="getm">' + U.dl.t + '</p><button class="btn" data-a="nodl">Parar</button></div></div>';
    if (E.has()) return '';
    return '<div class="get" id="get"><b>Falta baixar o transcritor</b><p>Uma vez só, ' + E.model().mb + ' MB. Depois funciona no seu PC, sem internet.</p>' + (U.err ? '<p class="bad">' + esc(U.err) + '</p>' : '') + '<button class="btn p" data-a="dl">Baixar</button></div>';
  }
  // so quando o trecho tem 2 faixas ou mais. Com uma so, nao ha o que escolher
  function nowBox() { const L = tracks().filter(function (id) { return U.now.indexOf(id) >= 0; }); return U.now.length > 1 && L.length ? '<h2>Quem fala em cada faixa</h2>' + L.map(function (id) { return trk(id); }).join('') : ''; }
  let peekAt = 0;
  async function peek() {
    if (U.tab || U.job || looking || !FC.timeline.ready || Date.now() - peekAt < 800) return; peekAt = Date.now(); let L; try { L = await FC.timeline.peek(); } catch (e) { return; }
    const b = $('now'); if (!b || L.join() === U.now.join() || b.contains(document.activeElement) || lst) return; U.now = L; glide(function () { b.innerHTML = nowBox(); });
  }
  const voices = function () { return !!FC.voice.print('EU') || Object.keys(C.folks).some(function (k) { return !!FC.voice.print(k); }); };
  function v0() {
    const d = U.last;
    return getCard() + '<div>' + goBtn() + (d || U.job ? '' : '<p class="note">Selecione um clipe ou marque I e O na timeline.</p>') + (FC.timeline.ready ? '<div style="margin-top:8px">' + sw('flip:direct', C.direct, 'Aplicar direto', 'A legenda já entra na timeline com ' + (active() ? '“' + esc(C.styles[active()].n) + '”' : 'o seu template')) + '</div>' : '') + '</div>' +
      (d && !U.job ? '<div class="done"><span>' + d.n + (d.n === 1 ? ' fala' : ' falas') + ' em ' + sec(d.sec) + ' segundos</span>' + (d.n ? '<button class="btn" data-a="tab:1">Revisar</button>' : '') + '</div>' : '') +
      '<div id="now">' + nowBox() + '</div>' +
      '<div><h2>Palavras por vez</h2>' + seg('words', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, 'Frase']]) + '</div><div><h2>Letras</h2>' + seg('cas', [[0, 'minúsculo'], [1, 'Como falado'], [2, 'MAIÚSCULO']]) + '</div>';
  }

  // ---------- Falas ----------
  const PLAY = '<svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><path d="M3 1.500v11l9-5.500z"/></svg>', STOP = '<svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><rect x="2" y="2" width="10" height="10" rx="2"/></svg>';
  const shown = function (f) { return C.mul ? T.clean(f.ws) : f.ws; };
  const line = function (f) { const o = opts(); return shown(f).map(function (w) { const t = T.show(w.t, o); return !t ? '' : '<span class="w' + (T.doubt(w) ? ' dv' : '') + '" data-at="' + w.a.toFixed(2) + '">' + esc(t) + '</span>'; }).filter(Boolean).join(' ') || '<span style="color:var(--faint)">só muletas</span>'; };
  // estilos rapidos usados na fala: pode ser um na fala toda, ou so numa legenda dela
  const qs = function (f) { const S = []; f.ws.forEach(function (w) { let q = T.q(f, w, active(), hasQ); if (!C.styles[q]) q = ''; if (S.indexOf(q) < 0) S.push(q); }); return S; };
  const headOf = function (f) { const q = qs(f).filter(function (k) { return k && k !== active(); }).map(function (k) { return C.styles[k].n; }).join(', '); return '<div>' + (lone(f.w) ? '' : '<b style="color:' + C.styles[f.w].tom + '">' + esc(call(f.w)) + (f.wd ? ' ?' : '') + '</b>') + tc(f.a) + (q ? '<s>' + esc(q) + '</s>' : '') + '</div><p>' + line(f) + '</p>'; };
  const PLAIN = function () { return { cas: C.cas, punc: C.punc, cens: 0 }; }, shownText = function (f) { return f.ws.map(function (w) { return T.show(w.t, PLAIN()) || w.t; }).join(' '); };
  const opt = function (v, t, on) { return '<option value="' + v + '"' + (on ? ' selected' : '') + '>' + esc(t) + '</option>'; };
  const DOTS = '<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><circle cx="3.500" cy="9" r="1.700"/><circle cx="9" cy="9" r="1.700"/><circle cx="14.500" cy="9" r="1.700"/></svg>';
  // aberta: o texto, quem falou, o estilo e o "..." com o resto
  function inside(f) {
    const k = f.ws.findIndex(T.doubt), w = f.ws[k], b = w && T.show(T.bare(w.t), PLAIN()), pp = people().concat(people().indexOf(f.w) < 0 ? [f.w] : []), fk = C.folks[f.w], new1 = f.w[0] === 'P' && fk && fk.auto;
    return '<textarea data-t="' + f.id + '" rows="1" aria-label="Texto da fala" spellcheck="false">' + esc(shownText(f)) + '</textarea>' +
      (T.lost(f) ? '<div class="ask"><span>Não entendi bem. Ouça e confira.</span><button class="btn p" data-a="play:' + f.id + '">Ouvir</button><button class="btn" data-a="okf:' + f.id + '">Está certo</button></div>' : w ? '<div class="ask"><span>' + (w.s ? '“' + esc(b) + '” ou “' + esc(w.s) + '”?' : '“' + esc(b) + '” está certo?') + '</span>' + (w.s ? '<button class="btn" data-a="okw:' + f.id + ':' + k + '">' + esc(b) + '</button><button class="btn p" data-a="fix:' + f.id + ':' + k + '">' + esc(w.s) + '</button>' : '<button class="btn" data-a="okw:' + f.id + ':' + k + '">Sim</button>') + '</div>' : '') +
      '<div class="two"><label><span>' + (f.wd ? 'Quem falou? Confira' : 'Quem falou') + '</span><select data-who="' + f.id + '" class="' + (f.wd ? 'warn' : '') + '">' + pp.map(function (id) { return opt(id, call(id), f.w === id); }).join('') + opt('+', 'Outra pessoa') + '</select></label>' + (U.job ? '' : '<button class="ic" data-a="more:' + f.id + '" title="Mais opções" aria-label="Mais opções">' + DOTS + '</button>') + '</div><div class="qs" role="group" aria-label="Estilo da fala">' + marks().map(function (q) { const S = qs(f), on = S.length === 1 && S[0] === q; return '<button class="chip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-a="q:' + f.id + ':' + q + '">' + dot(q) + esc(C.styles[q].n) + '</button>'; }).join('') + '</div>' +
      (new1 ? '<input class="name" data-n="' + f.w + '" value="" maxlength="24" aria-label="Nome de quem falou" placeholder="Nome dessa pessoa">' : '');
  }
  const grow = function (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  const fill = function (e, f) { const q = e.querySelector('.qs'), x = q ? q.scrollLeft : 0; e.querySelector('.fi').innerHTML = inside(f); if (x && e.querySelector('.qs')) e.querySelector('.qs').scrollLeft = x; grow(e.querySelector('textarea')); };
  function v1() {
    if (!P.falas.length) return '<div class="empty"><p>' + (U.job ? 'As falas vão aparecendo aqui.' : 'As falas aparecem aqui depois de transcrever.') + '</p>' + (U.job ? '' : '<button class="btn p" data-a="tab:0">Ir para Transcrever</button>') + '</div>';
    return '<p class="note" id="dbt" hidden><span class="dvx">Sublinhado</span>: não ouvi bem. Clique na frase para conferir.</p><div id="list"></div>';
  }
  // atualiza a lista sem redesenhar o que ja esta la (a fala aberta continua aberta)
  function list(fresh) {
    const box = $('list'); if (!box) return; const have = {}; Array.from(box.children).forEach(function (e) { have[e.dataset.f] = e; });
    let at = null, n = 0;
    P.falas.forEach(function (f) {
      let e = have[f.id]; delete have[f.id];
      if (!e) { e = document.createElement('div'); e.className = 'f'; e.dataset.f = f.id; e.innerHTML = '<button class="ic pl" data-a="play:' + f.id + '" title="Ouvir" aria-label="Ouvir esta fala">' + PLAY + '</button><button class="fh" data-a="sel:' + f.id + '" aria-expanded="false"></button><div class="fb"><div class="fi"></div></div>'; if (fresh) e.style.animationDelay = Math.min(n++ * 0.03, 0.3) + 's'; else e.style.animation = 'none'; }
      const h = headOf(f), hd = e.querySelector('.fh'); if (hd._h !== h) { hd._h = h; hd.innerHTML = h; }
      if (at ? at.nextSibling !== e : box.firstChild !== e) box.insertBefore(e, at ? at.nextSibling : box.firstChild); at = e;
      if (f.id === U.sel && !e.classList.contains('on')) { e.classList.add('on'); hd.setAttribute('aria-expanded', true); e.querySelector('.fb').style.height = 'auto'; fill(e, f); }
    });
    Object.keys(have).forEach(function (k) { have[k].remove(); });
    playing(); $('dbt').hidden = !P.falas.some(function (f) { return f.ws.some(T.doubt); });
  }
  const node = function (id) { return document.querySelector('.f[data-f="' + id + '"]'); };
  function slide(e, on) { // abre e fecha com a altura de verdade
    const b = e.querySelector('.fb'); if (!b) return; b.style.height = b.offsetHeight + 'px'; e.classList.toggle('on', on); void b.offsetHeight; b.style.height = on ? b.firstElementChild.offsetHeight + 'px' : '0px';
    clearTimeout(b._t); b._t = setTimeout(function () { if (on) b.style.height = 'auto'; }, 350);
  }
  function refresh(id) { const e = node(id), f = byId(id); if (e && f && e.classList.contains('on')) { e.querySelector('.fb').style.height = 'auto'; fill(e, f); } list(); }
  function lit(id, t) { const e = node(id); if (!e) return; const L = Array.from(e.querySelectorAll('.w')); let k = -1; L.forEach(function (x, i) { if (t >= 0 && +x.dataset.at <= t + 0.04) k = i; }); L.forEach(function (x, i) { x.classList.toggle('now', i === k); }); } // acende a palavra que esta sendo dita
  function playing() { document.querySelectorAll('.pl').forEach(function (b) { const on = b.dataset.a === 'play:' + U.play; if (b.classList.contains('on') === on) return; b.classList.toggle('on', on); b.closest('.f').classList.toggle('tk', on); b.innerHTML = on ? STOP : PLAY; b.title = on ? 'Parar' : 'Ouvir'; }); }
  const byId = function (id) { return P.falas.find(function (f) { return f.id === id; }); };
  // guarda a lista antes de mexer: "Desfazer" no aviso
  let back = null; const snap = function () { back = { file: P.name, falas: JSON.parse(JSON.stringify(P.falas)) }; };
  function undo() { if (!back || back.file !== P.name || U.job) return; const b = back; back = null; if (b.more) b.more(); P.falas = b.falas; U.sel = ''; draw(); }

  // ---------- Estilo ----------
  const TEXT = { qgrito: 'Aaaaaah!', qdeboche: 'Foi estratégia.' };
  const styles = function () { const L = people(); L.forEach(who); return L; };
  function cur() { if (!C.styles[U.sty] || (U.sty[0] !== 'q' && styles().indexOf(U.sty) < 0)) U.sty = styles()[0] || ''; if (!U.sty) { who('EU'); U.sty = 'EU'; } return C.styles[U.sty]; }
  const marks = function () { const L = FC.quick(), loud = function (k) { return !!C.styles[k].colOn; }; return L.filter(loud).concat(L.filter(function (k) { return !loud(k); })); }; // na fala, os de destaque primeiro
  const dot = function (k) { const s = C.styles[k]; return k[0] === 'q' && !s.colOn ? '' : '<u style="background:' + s.color + '"></u>'; };
  const chip = function (k) { const s = C.styles[k]; return '<button class="chip ' + (U.sty === k ? 'on' : '') + '" data-a="sty:' + k + '">' + dot(k) + esc(k[0] === 'q' ? s.n : call(k)) + '</button>'; };
  // "Voltar ao original" so aparece quando a pessoa mexeu no pronto
  const edited = function () { const r = FC.ready(U.sty), sum = function (s) { return JSON.stringify(Object.keys(s).filter(function (k) { return s[k] !== undefined && s[k] !== ''; }).sort().map(function (k) { return [k, k === 'fx' ? s.fx.filter(function (f) { return f.on; }) : s[k]]; })); }; return !!r && sum(r) !== sum(Object.assign({}, r, C.styles[U.sty])); };
  function origin() { const b = $('origb'), e = b && edited(); if (b && b.hidden === e) glide(function () { b.hidden = !e; }); }
  document.addEventListener('wheel', function (e) { const q = e.target.closest && e.target.closest('.qs'); if (q && q.scrollWidth > q.clientWidth && !e.deltaX) { const x = q.scrollLeft; q.scrollLeft += e.deltaY; if (q.scrollLeft !== x) e.preventDefault(); } }, { passive: false });
  ['click', 'input', 'change'].forEach(function (t) { document.addEventListener(t, function () { if (U.tab === 2) setTimeout(origin, 0); }); });
  const qnote = function () { return active() ? 'Clique de novo para tirar.' : 'Clique em um para ver na prévia. Aceso, ele vale no lugar do seu template.'; };
  const far = function (s) { const t = tplFor(s); return !!t && !FC.library.kit(t); }; // nos prontos a previa e a mesma conta do Premiere
  const nameOf = function (L, f) { const t = L.find(function (x) { return x.file === f; }); return t && t.name; };
  const tplName = function (s, L) { return active() ? 'Escolher Graphic Template' : s.tpl ? nameOf(L, s.tpl) || 'Não encontrado' : nameOf(L, C.tpl) ? nameOf(L, C.tpl) + ' (de todos)' : 'Escolher template'; };
  const tplHint = function (L) { if (active()) return 'Você está usando “<span class="qnm">' + esc(C.styles[active()].n) + '</span>”. Escolha um template para usar o seu no lugar.'; const n = L.filter(function (t) { return !t.kit; }).length; return n ? 'Achei ' + n + (n === 1 ? ' Graphic Template' : ' Graphic Templates') + ' no seu Premiere. Salvou outro? Ele aparece aqui sozinho.' : 'Os Graphic Templates que você salvar no Premiere aparecem aqui sozinhos.'; };
  const findTpl = function (L) { return function (q) { return L.filter(function (t) { return !t.kit && T.plain(t.name).indexOf(q) >= 0; }).slice(0, 60).map(function (t) { return { n: t.name, file: t.file }; }); }; };
  function v2() {
    const s = cur(), L = U.tpls || (U.tpls = FC.library.templates()), P1 = styles();
    return '<div class="pvw"><div class="pvi"><div class="pv ' + (C.vert ? 'v' : '') + '"><div class="box" id="pvb">' + (C.vert ? '<div class="safe" title="Aqui ficam os botões do TikTok. É só um aviso, não aparece no vídeo."></div>' : '') + '<div class="cap" id="pvc"></div></div><div class="nt" id="pvn"' + (far(s) ? '' : ' hidden') + '>Prévia aproximada</div><div class="rt"><button data-a="vert:0" class="' + (C.vert ? '' : 'on') + '">16:9</button><button data-a="vert:1" class="' + (C.vert ? 'on' : '') + '">9:16</button></div></div></div></div>' +
      '<div><h2>Estilos prontos</h2><div class="r">' + FC.quick().map(chip).join('') + '<button class="chip" data-a="newq">+ Novo</button></div><p class="note" id="qnote">' + qnote() + '</p>' + (U.sty[0] !== 'q' ? '' : FC.ready(U.sty) ? '<button class="btn" id="origb" data-a="orig" style="margin-top:10px"' + (edited() ? '' : ' hidden') + '>Voltar ao original</button>' : '<div class="r" style="flex-wrap:nowrap;margin-top:10px"><input class="name" id="qn" value="' + esc(s.n) + '" maxlength="24" aria-label="Nome do estilo"><button class="btn" data-a="delq">Apagar</button></div>') + '</div>' +
      (P1.length ? '<div><h2>Estilo de cada pessoa</h2><div class="r">' + P1.map(chip).join('') + '</div></div>' : '') +
      '<div><h2>Template</h2><p class="note hint">' + tplHint(L) + '</p><button class="pick" id="tplb" data-a="tpls" data-m="tplm">' + esc(tplName(s, L)) + '</button><div id="tplm"></div><div id="tplv"></div>' + '<button class="btn" data-a="help:tpl" style="width:100%;margin-top:10px">Como usar meus templates</button></div>' +
      '<div><h2>Texto</h2><div class="ln"><span>Fonte</span><button class="pick" id="fontb" data-a="fonts" data-m="fontm">' + esc(fontName(s)) + '</button></div><div id="fontm"></div><div class="ln"><span>Cor</span>' + sws('col') + '</div><div id="colm"></div>' +
      sl('size', 'Tamanho', s.size) + sl('stroke', 'Contorno', strokeOf(s, tplFor(s))) + '<div class="ln"><span>Cor do contorno</span>' + sws('str') + '</div><div id="strm"></div>' + sl('y', 'Altura', s.y) + '</div>' +
      '<div><h2>Palavra acendendo</h2><div class="ln"><span>Cor</span>' + sws('lit') + '</div><div id="litm"></div></div>' +
      '<div><h2>Efeitos</h2>' + ownSeg() + '<p class="note" id="ownn"' + (FC.own(U.sty) ? ' hidden' : '') + '>A legenda se mexe como o template foi feito.</p><div id="fxs" style="margin-top:10px"' + (FC.own(U.sty) ? '' : ' hidden') + '>' + fxs(s) + '</div></div>';
  }
  // A previa fica presa no topo e encolhe junto com a rolagem. O espaco dela na pagina nao muda: so a parte visivel, entao nada pula.
  const FULL = 190; function pin() { const w = body.querySelector('.pvw'); if (!w) return; const y = w.parentNode.scrollTop, low = C.vert ? 140 : 104, h = Math.max(low, FULL - y); w.style.setProperty('--h', h + 'px'); w.classList.toggle('mini', h < FULL - 30); }
  body.addEventListener('scroll', pin, true);
  // As tres cores da legenda: texto, contorno e palavra acendendo. Vazio = a do template (na palavra acendendo, desligada)
  const isCol = function (s) { return s.colOn === undefined ? s.color !== '#ffffff' : !!s.colOn; };
  const COR = {
    col: { off: 'A do template', L: ['#ffffff', '#ffe03d', '#8fd8ff', '#ff4d4d', '#8df0a8', '#ff9ad5'], keys: ['color', 'colOn'], get: function (s) { return isCol(s) ? s.color : ''; }, now: function (s) { return eff(s).color; }, set: function (s, c) { if (c) s.color = c; s.colOn = c ? 1 : 0; } },
    str: { off: 'A do template', L: ['#000000', '#ffffff'], keys: ['strokeC', 'stroke', 'strokeOn'], get: function (s) { return s.strokeC || ''; }, now: function (s) { return eff(s).strokeC; }, set: function (s, c) { s.strokeC = c; if (c && !strokeOf(s, tplFor(s))) { s.stroke = 30; s.strokeOn = 1; } } }, // sem grossura a cor nao apareceria
    lit: { off: '', L: ['#ffe03d', '#8df0a8', '#8fd8ff', '#ff4d4d', '#ff9ad5'], keys: ['lit'], get: function (s) { return s.lit || ''; }, now: function (s) { return s.lit || '#ffe03d'; }, set: function (s, c) { s.lit = c; } }
  };
  const near = function (o) { return (C.cores || []).filter(function (x) { return o.L.indexOf(x) < 0; }).slice(0, 4); }; // ultimas usadas, na mesma fileira
  const sws = function (k) {
    const o = COR[k], c = o.get(cur()), N = near(o), my = c && o.L.concat(N).indexOf(c) < 0, no = '<button data-a="cor:' + k + ':" class="' + (o.off ? 'tx' : 'no') + (c ? '' : ' on') + '"' + (o.off ? '>' + o.off : ' title="Desligada" aria-label="Sem palavra acendendo">×') + '</button>';
    return '<div class="sws" data-k="' + k + '">' + (o.off ? '' : no) + o.L.concat(N).map(function (x, i) { const u = i >= o.L.length; return '<button data-a="cor:' + k + ':' + x + '" class="' + (u ? 'rc ' : '') + (c === x ? 'on' : '') + '" style="background:' + x + '"' + (u ? ' title="Usada há pouco: ' + x.toUpperCase() + '"' : '') + ' aria-label="Cor ' + x + '"></button>'; }).join('') + '<button data-a="roda:' + k + '" data-m="' + k + 'm" class="wh' + (my ? ' on' : '') + '"' + (my ? ' style="--c:' + c + '"' : '') + ' title="Outra cor" aria-label="Outra cor"></button>' + (o.off ? no : '') + '</div>';
  };
  function paintCor(k) {
    const o = COR[k], s = cur(), c = o.get(s), r = body.querySelector('.sws[data-k="' + k + '"]'); if (!r) return; const w = r.querySelector('.wh'), my = !!c && o.L.concat(near(o)).indexOf(c) < 0;
    r.querySelectorAll('[data-a^="cor:"]').forEach(function (b) { b.classList.toggle('on', b.dataset.a === 'cor:' + k + ':' + c); }); w.classList.toggle('on', my); if (my) w.style.setProperty('--c', c); else w.style.removeProperty('--c');
    if (k === 'str') { const e = body.querySelector('[data-s=stroke]'), v = strokeOf(s, tplFor(s)); e.value = v; e.style.setProperty('--v', v + '%'); e.nextElementSibling.textContent = v; } if (k === 'col') { const u = body.querySelector('.chip.on u'); if (u) u.style.background = s.color; }
  }
  function recents(c) { ['col', 'str', 'lit'].forEach(function (k) { const r = body.querySelector('.sws[data-k="' + k + '"]'); if (!r) return; const d = document.createElement('div'); d.innerHTML = sws(k); const n = d.firstChild, b = n.querySelector('[data-a="cor:' + k + ':' + c + '"].rc'); if (b) b.classList.add('new'); r.replaceWith(n); }); }
  // seletor aberto: fechar guarda a cor nas ultimas usadas, Esc volta para a de antes
  let wheel = null; function wheelEnd(back) {
    const w = wheel; wheel = null; if (!w) return; const o = COR[w.k], c = o.get(w.s);
    if (back) { o.keys.forEach(function (x) { if (w.was[x] === undefined) delete w.s[x]; else w.s[x] = w.was[x]; }); if (w.s === cur()) paintCor(w.k); } else if (c && c !== w.c && o.L.indexOf(c) < 0) C.cores = [c].concat((C.cores || []).filter(function (x) { return x !== c; })).slice(0, 6), recents(c); FC.saveConfig();
  }
  const ownSeg = function () { const o = FC.own(U.sty); return '<div class="seg" id="ownb" style="--n:2;--i:' + (o ? 1 : 0) + '">' + ['Do template', 'Do painel'].map(function (n, i) { return '<button data-a="own:' + i + '" class="' + (o === i ? 'on' : '') + '">' + n + '</button>'; }).join('') + '</div>'; };
  // o que o template ja traz: a previa e os controles partem dele. Contorno: 100 no controle = 30 de grossura
  const seen = {}; const infoOf = function (f) { if (!f) return {}; if (!seen[f]) { try { seen[f] = window.FC_MOGRT.info(f); } catch (e) { seen[f] = {}; } } return seen[f]; }, tplFor = function (s) { return FC.tplOf(s) || C.tpl; };
  const fontName = function (s) { return s.fontOn ? s.font : 'A do template'; }, strokeOf = function (s, t) { return s.strokeOn || s.stroke ? s.stroke : Math.min(100, Math.round((infoOf(t).stroke || 0) / 0.3)); };
  const kitOf = function (t) { return !!FC.library.kit(t); }, POP = { k: 'pop', on: 1, p: [40, 30] };
  const eff = function (s) { // o estilo como ele sai de verdade: o que a pessoa escolheu por cima do que o template tem
    const t = tplFor(s), I = infoOf(t), G = I.go || {}, kit = kitOf(t), mine = !!FC.own(U.sty), fx = mine ? s.fx : kit ? [POP] : [], stroke = strokeOf(s, t), base = G.em || 100, e = Object.assign({}, s, { font: s.fontOn ? s.font : I.font || s.font, color: isCol(s) ? s.color : I.color || '#ffffff', strokeC: s.strokeC || I.strokeC || '#000000' });
    e.kit = kit; e.em = kit ? S.em(s.size) : base * s.size / 46; e.stroke = stroke; e.line = (s.strokeOn || s.stroke ? s.stroke * 0.3 : I.stroke || 0) / 100; e.y = (G.y === undefined ? 0.78 : G.y) - (s.y - 20) * 0.008;
    e.fx = kit ? fx : fx.filter(function (f) { return f.k !== 'trem'; }); const m = mine && !kit && S.on(fx, 'trem'); e.go = kit || !t ? null : mine ? (m ? { trem: { a: m.p[0] * 0.375 } } : null) : G; if (!t) e.fx = mine ? s.fx : [POP];
    e.hop = kit ? s.hop || 0 : 0; e.grain = e.go && (e.go.wave || e.go.trem) ? 'letra' : S.grain(e); e.shade = S.shade(kit ? FC.SHADE[s.sh || 'leve'] : I.shadow === undefined ? FC.SHADE.leve : I.shadow, '#000000'); return e;
  };
  function own(v) { const s = cur(); if (FC.own(U.sty) === v) return; s.own = v; FC.saveConfig(); const g = $('ownb'); if (!g) return; g.style.setProperty('--i', v); Array.from(g.children).forEach(function (b, i) { b.classList.toggle('on', i === v); }); glide(function () { $('ownn').hidden = !!v; $('fxs').hidden = !v; }); if (v) $('fxs').animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 280 }); }
  const GRIP = '<svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor"><circle cx="2" cy="3" r="1.400"/><circle cx="8" cy="3" r="1.400"/><circle cx="2" cy="8" r="1.400"/><circle cx="8" cy="8" r="1.400"/><circle cx="2" cy="13" r="1.400"/><circle cx="8" cy="13" r="1.400"/></svg>', X = '<svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l8 8M11 3l-8 8"/></svg>';
  // os efeitos do plugin ficam sempre na lista (a chave liga e desliga); so preset adicionado pela pessoa pode sair dela
  const whole = function (s) { s.fx = s.fx.filter(function (f) { return FX[f.k]; }); Object.keys(FX).forEach(function (k) { if (!s.fx.some(function (f) { return f.k === k; })) s.fx.push(FC.newFx(k, 0)); }); return s; };
  const fxs = function (s) { return whole(s).fx.map(function (f, i) { const d = FX[f.k], on = U.open === i, n = esc(d ? d.n : f.k); return '<div class="fx ' + (on ? 'on ' : '') + (f.on ? '' : 'off') + '"><div class="fxh"><button class="grip" data-g="' + i + '" title="Arraste para mudar a ordem" aria-label="Mudar a posição de ' + n + '">' + GRIP + '</button>' + ('<button class="fxn" data-a="fxo:' + i + '" aria-expanded="' + on + '"><span>' + n + '</span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 2l4 4-4 4"/></svg></button>') + '<button class="sw" data-a="fxt:' + i + '" aria-pressed="' + !!f.on + '" aria-label="Ligar ' + n + '"><i></i></button></div>' + (d ? '<div class="fb" style="height:' + (on ? 'auto' : '0') + '"><div class="fi">' + d.p.map(function (x, j) { return sl('fx:' + i + ':' + j, x[0], f.p[j]); }).join('') + '</div></div>' : '') + '</div>'; }).join(''); };
  function paintFx(quiet) { $('fxs').innerHTML = fxs(cur()); if (quiet) $('fxs').querySelectorAll('.fx').forEach(function (e) { e.style.animation = 'none'; }); $('pvn').hidden = !far(cur()); }
  let tplT = 0; function tplView() { const b = $('tplv'), s = cur(); if (!b) return; clearTimeout(tplT); const T0 = tplFor(s); if (!T0) { b.innerHTML = ''; b._h = ''; return; } const same = !!infoOf(T0).font; tplT = setTimeout(function () { const u = same ? '' : FC.library.thumb(T0); /* a previa de cima ja mostra este template; so o do After Effects, que nao da para ler, mostra o video dele */ if ($('tplv') !== b) return; const h = (!u ? '' : /\.mp4$/.test(u) ? '<video class="tplv" src="' + esc(u) + '" autoplay loop muted></video>' : '<img class="tplv" alt="" src="' + esc(u) + '">') + '<p class="tplnote">' + 'O que você não mudar aqui fica como está no template. O arquivo original nunca é alterado.</p>'; if (b._h !== h) glide(function () { b._h = h; b.innerHTML = h; }); }, 60); }
  // listas com busca (preset, template, fonte): fecham no X, no Esc, clicando fora ou de novo no botao
  const MENUS = ['tplm', 'fontm', 'colm', 'strm', 'litm'], opened = function (id) { const m = $(id); return m && m.querySelector('.menu:not(.shutm)'); };
  function closeMenus(focus) {
    let n = 0; wheelEnd(); MENUS.forEach(function (id) { const e = opened(id); if (!e) return; n++; const back = focus && e.contains(document.activeElement) && document.querySelector('[data-m="' + id + '"]'); e.style.height = e.offsetHeight + 'px'; void e.offsetHeight; e.classList.add('shutm'); e.style.height = '0px'; setTimeout(function () { e.remove(); }, 220); if (back) back.focus({ preventScroll: true }); }); return n;
  }
  document.addEventListener('mousedown', function (e) { if (!e.target.closest('.menu') && !e.target.closest('[data-m]')) closeMenus(); });
  function menu(box, hint, find, a) { box.innerHTML = '<div class="menu"><input placeholder="' + hint + '" aria-label="' + hint + '" spellcheck="false">' + (box.id === 'tls' ? '' : '<button type="button" class="ic mx" data-a="nomenu" title="Fechar" aria-label="Fechar a lista">' + X + '</button>') + '<div class="ls"></div></div>'; const i = box.querySelector('input'), l = box.querySelector('.ls'); const go = function () { const L = find(T.plain(i.value)); l.innerHTML = ''; L.forEach(function (x) { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = esc(x.n) + (x.s ? '<small>' + x.s + '</small>' : ''); if (x.face) b.style.fontFamily = x.face; b.addEventListener('click', function () { a(x); }); l.appendChild(b); }); if (!L.length) l.innerHTML = '<span style="padding:10px 12px;color:var(--muted)">Nada encontrado</span>'; }; i.addEventListener('input', go); go(); i.focus(); return go; }

  // ---------- desenho ----------
  function draw(cls) {
    const o = body.querySelector('.view'), y = o && !cls ? o.scrollTop : 0;
    const ft0 = !!body.querySelector('.foot');
    body.innerHTML = '<div class="view ' + (cls || '') + '" data-tab="' + U.tab + '">' + [v0, v1, v2][U.tab]() + '</div><div id="ft">' + foot() + '</div>';
    const ft1 = body.querySelector('.foot'); if (ft1 && !ft0) ft1.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
    if (!cls) body.querySelectorAll('.fx,.done,.get').forEach(function (e) { e.style.animation = 'none'; });
    if (U.tab === 1) list(!!cls); if (U.tab === 2) tplView(); if (y) body.querySelector('.view').scrollTop = y; pin();
  }
  // o que mudou de lugar desliza ate la, em vez de pular
  function glide(fn) {
    const top = function () { return Array.from(body.querySelector('.view').children).map(function (e) { return e.offsetHeight ? e.getBoundingClientRect().top : null; }); }, was = top(); Array.from(body.querySelector('.view').children).forEach(function (e) { if (e._g) { e._g.cancel(); e._g = null; } }); fn(); const now = top();
    Array.from(body.querySelector('.view').children).forEach(function (e, i) { const d = was[i] - now[i]; if (was[i] === null || now[i] === null || !d || e.classList.contains('pvw')) return; e._g = e.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' }); });
  }
  let born = 0;
  function restyle() { // troca de estilo sem refazer a tela: a previa funde e os botoes acendem aos poucos
    const v = body.querySelector('.view'), t = document.createElement('div'), c = $('pvc'), g = c.cloneNode(true), on = {}; t.innerHTML = v2(); if (t.children.length !== v.children.length) { draw(); return; }
    v.querySelectorAll('.chip').forEach(function (b) { on[b.dataset.a] = b.classList.contains('on'); }); const foc = document.activeElement && document.activeElement.dataset.a, tv = $('tplv').innerHTML, seg = $('ownb').style.getPropertyValue('--i');
    const B = Array.from(t.querySelectorAll('.chip')), to = B.map(function (b) { return b.classList.contains('on'); }), o = t.querySelector('#ownb'), i1 = o.style.getPropertyValue('--i');
    B.forEach(function (b) { b.classList.toggle('on', !!on[b.dataset.a]); }); o.style.setProperty('--i', seg); t.querySelectorAll('.fx').forEach(function (e) { e.style.animation = 'none'; }); t.querySelector('#tplv').innerHTML = tv;
    glide(function () { Array.from(t.children).forEach(function (n, i) { if (i) v.children[i].replaceWith(n); }); });
    B.forEach(function (b, i) { b.classList.toggle('on', to[i]); }); o.style.setProperty('--i', i1); $('pvn').hidden = !far(cur());
    if (foc) { const f = v.querySelector('[data-a="' + foc + '"]'); if (f) f.focus({ preventScroll: true }); }
    g.removeAttribute('id'); c.parentNode.appendChild(g); g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 }).onfinish = function () { g.remove(); }; c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 }); born = performance.now();
    $('ft').innerHTML = foot(); tplView(); pin();
  }
  function foot() { return U.put ? '<div class="foot"><button class="btn" data-a="noput" id="putb">' + putText() + '</button></div>' : U.job && U.job.voz && U.tab ? '<div class="foot"><button class="btn" data-a="cancel">Separando as vozes · Cancelar</button></div>' : FC.timeline.ready && !U.job && P.falas.length && U.tab ? '<div class="foot"><button class="btn p" data-a="apply">' + (active() ? 'Aplicar com “' + esc(C.styles[active()].n) + '”' : 'Aplicar na timeline') + '</button></div>' : ''; }
  function putText() { return U.put.n ? 'Aplicando ' + U.put.n + ' de ' + U.put.of + ' · Cancelar' : 'Preparando as legendas'; }
  function go(i) { if (i === U.tab) return; const d = i > U.tab ? 'vl' : 'vr'; U.tab = i; U.open = -1; $('tabs').style.setProperty('--i', i); Array.from($('tabs').children).forEach(function (b, j) { b.classList.toggle('on', i === j); }); draw(d); }
  let tt = 0; function toast(m, act, fn) { const s = $('toast').firstChild; s.textContent = m; if (act) { const b = document.createElement('button'); b.textContent = act; b.addEventListener('click', function () { $('toast').classList.remove('on'); fn(); }); s.appendChild(b); } $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { $('toast').classList.remove('on'); }, act ? 6000 : 2400); }
  (function tick(now) { // previa ao vivo
    const e = $('pvc'), b = $('pvb');
    if (e && !document.hidden) { // quadro de verdade (1920 ou 1080 de largura) reduzido ao tamanho da caixa
      const s = eff(cur()), I = infoOf(tplFor(s)), V = C.vert, k = b.clientWidth / (V ? 1080 : I.w || 1920), H = b.clientHeight, t = Math.max(0, now - born) / 1000 % 2.4, o = Object.assign(opts(), { punc: C.punc || /!/.test(TEXT[U.sty] || '') }); if (s.cas !== undefined && s.kit) o.cas = s.cas;
      const W = T.show(TEXT[U.sty] || 'Tem um só.', o).split(' '), R = FC.preview.ruler(s.font), F = S.fit(W, R, s.em, V ? S.room(1080, 1920) : S.room(I.w || 1920, 0), s.kit), y = V ? 0.5 + (s.y - 0.5) * 1080 / 1920 : s.y;
      FC.preview.put(e, W, F, s, k); e.style.bottom = (1 - y) * H - R.low() * F.em * k + 'px'; FC.preview.move(e, s, t, F);
    }
    requestAnimationFrame(tick);
  })(0);

  // ---------- transcritor (modelo) ----------
  async function getModel() {
    if (U.dl) return; U.err = ''; U.dl = { f: 0, t: 'Começando' }; redrawGet();
    try {
      await E.download(function (a, b) { U.dl.f = b ? a / b : 0; U.dl.t = Math.round(a / 1048576) + ' de ' + Math.round(b / 1048576) + ' MB'; document.querySelectorAll('#get').forEach(function (g) { const i = g.querySelector('.bar i'), m = g.querySelector('#getm'); if (i) i.style.transform = 'scaleX(' + U.dl.f + ')'; if (m) m.textContent = a === b && b ? 'Conferindo' : U.dl.t; }); });
      U.dl = null; toast('Transcritor pronto'); preheat();
    } catch (e) { U.dl = null; if (why(e) !== 'cancelado') { U.err = 'Não deu para baixar: ' + why(e) + '.'; FC.log('baixar modelo', why(e)); } }
    redrawGet();
  }
  function redrawGet() { if (over.querySelector('.sheet')) cfg(true); if (U.tab === 0) draw(); }
  function preheat() { if (C.keep && E.has() && !U.dl && !updating) E.warm().catch(function (e) { FC.log('preparar', why(e)); }); }
  E.on(function () { const m = $('mot'); if (m) m.textContent = motor(); });
  function motor() { const s = E.state(); return s.ready ? 'Pronto, usando ' + (s.gpu === 'processador' ? 'o processador' : s.gpu) + '.' : s.on ? 'Preparando' : s.has ? 'Em descanso. Liga sozinho quando precisar.' : 'Falta baixar.'; }

  // ---------- transcrever ----------
  function run() {
    if (U.job) return; if (U.put) { toast('Espere as legendas entrarem na timeline'); return; } if (!E.has()) { getModel(); toast('Baixando o transcritor primeiro'); return; }
    if (P.falas.length) { ask('Trocar as falas de agora?', 'As falas que estão na lista saem e entram as novas.', 'Trocar', look); return; }
    look();
  }
  // ve o que esta na timeline; faixa nova: pergunta de quem e, uma vez so
  let shot = null, looking = false;
  async function look() {
    if (looking) return; looking = true; preheat();
    try {
      const s = await FC.timeline.scan(); shot = s; U.now = s.tracks.map(function (t) { return t.id; });
      s.tracks.forEach(function (t) { const k = FC.track(t.id); if (k.ask && t.name && /^Faixa \d+$/.test(k.n)) k.n = t.name; }); FC.saveConfig();
      const one = s.tracks.length === 1, guess = s.tracks.some(function (t) { return t.clips.some(function (c) { return c.guess; }); });
      if (one) { const k = C.tracks[s.tracks[0].id]; if (k.ask) k.ask = 2; } // uma faixa so: nao pergunta de quem e. Se um dia vier junto com outra, ai pergunta
      if (guess || (!one && s.tracks.some(function (t) { return C.tracks[t.id].ask; }))) names(one); else start(s);
    } catch (e) { FC.log('timeline', why(e)); notice('Não deu para transcrever', big(why(e)) + '.'); } finally { looking = false; }
  }
  const big = function (m) { return m.charAt(0).toUpperCase() + m.slice(1); };
  function names(one) { // one: a faixa e uma so e a duvida e apenas qual som do video tocar
    yes = null; if (one) { const t = shot.tracks[0]; over.innerHTML = '<div class="dlg"><div role="dialog" aria-modal="true" class="who"><b>Qual é o som dessa faixa?</b><p>O vídeo tem vários sons e não deu para saber qual é este. Só desta vez.</p><div class="trk ear solo"><em>' + t.id + '</em><span>' + (plainName(t.id) ? '' : esc(who(t.id).n)) + '</span><button class="ic" data-a="ear:' + t.id + '" title="Ouvir um pedaço" aria-label="Ouvir a faixa ' + t.id + '">' + PLAY + '</button></div>' + which(t) + '<div class="r"><button class="btn p" data-a="named">Transcrever</button><button class="btn" data-a="close">Agora não</button></div></div></div>'; return; }
    over.innerHTML = '<div class="dlg"><div role="dialog" aria-modal="true" class="who"><b>Quem fala em cada faixa?</b><p>Só desta vez. Marque a sua como “Sou eu” e ele aprende a sua voz. A do jogo fica em “Ignorar”.</p>' + shot.tracks.map(function (t) { return trk(t.id, true) + which(t); }).join('') + '<div class="r"><button class="btn p" data-a="named">Transcrever</button><button class="btn" data-a="close">Agora não</button></div></div></div>';
  }
  // o video tem varios sons e nao da para saber qual esta nesta faixa: a pessoa ouve e escolhe
  function which(t) { const g = t.clips.find(function (c) { return c.guess; }); if (!g) return ''; let o = ''; for (let i = 0; i < g.n; i++) o += '<option value="' + i + '"' + (i === g.st ? ' selected' : '') + '>Som ' + (i + 1) + ' do vídeo</option>'; return '<label class="snd"><span>Ouça e escolha o som certo</span><select data-w="' + t.id + '" aria-label="Som da faixa ' + t.id + '">' + o + '</select></label>'; }
  function trk(id, ear) { const t = who(id); return '<div class="trk ' + (t.on ? '' : 'off') + (ear ? ' ear' : '') + '"><em>' + id + '</em><input data-n="' + id + '" value="' + esc(t.n) + '" maxlength="24" aria-label="Nome da faixa ' + id + '">' + (ear ? '<button class="ic" data-a="ear:' + id + '" title="Ouvir um pedaço" aria-label="Ouvir a faixa ' + id + '">' + PLAY + '</button>' : '') + '<select data-o="' + id + '" aria-label="Uso da faixa ' + id + '">' + [[2, 'Sou eu'], [1, 'Uma pessoa'], [3, 'Várias pessoas'], [0, 'Ignorar']].map(function (o) { return '<option value="' + o[0] + '"' + (t.on === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>'; }
  async function start(plan) {
    P.flush(); P.hold = true; const old = P.falas, me = U.job = { stop: false, h: null, wait: true }; U.pct = 0; U.last = null; U.sel = ''; P.falas = []; draw(); const t0 = Date.now();
    try {
      const halt = function () { if (me.stop) throw new Error('cancelado'); }, one = plan.tracks.length === 1, kind = function (id) { return C.tracks[id].on || (one ? 1 : 0); }, on = plan.tracks.filter(function (t) { return kind(t.id); }); // escolheu so ela: vale mesmo estando em Ignorar
      if (!on.length) throw new Error('todas as faixas desse trecho estão em Ignorar');
      const cap = await FC.timeline.capture({ from: plan.from, to: plan.to, tracks: on }, halt), use = cap.tracks; halt();
      const mine = use.find(function (t) { return kind(t.id) === 2; }), ears = {}, many = use.filter(function (t) { return kind(t.id) === 3; });
      if (mine) who('EU').n = C.tracks[mine.id].n; use.forEach(function (t) { ears[t.id] = FC.voice.ear(t); });
      const mark = function (F) { F.forEach(function (f) { if (!f.id) f.id = newId(); if (!f.tr) { f.tr = f.w; if (kind(f.tr) === 2) f.w = 'EU'; if (kind(f.tr) === 3) ears[f.tr].ahead([f]); } }); };
      if (U.tab === 0) draw();
      me.h = E.transcribe({ tracks: use, from: cap.from, to: cap.to, glossary: G.get() }, function (F) { me.wait = false; mark(F); const none = !P.falas.length; P.falas = F; if (U.tab === 1) { if (none) draw(); else list(true); } }, function (x) { U.pct = x; me.wait = false; prog(); });
      const r = await me.h.p; mark(r.falas); let F = r.falas;
      if (many.length && F.some(function (f) { return kind(f.tr) === 3; })) { me.voz = true; prog(); try { F = await split(F, many, ears, !mine, halt); } catch (e) { halt(); FC.log('vozes', why(e)); notice('Não deu para separar as vozes', big(why(e)) + '. O texto saiu normal, e você pode trocar quem falou na aba Falas.'); } }
      const by = {}; F.forEach(function (f) { (by[f.tr] = by[f.tr] || []).push(f); f.c = f.tr; delete f.tr; }); r.falas = F; P.hold = false; P.range = [plan.from, plan.to]; P.falas = F; P.flush(); if (mine) known(mine.id, by, ears);
      U.last = { n: r.falas.length, sec: (Date.now() - t0) / 1000 }; U.job = null; if (plan.none) notice('Uma parte ficou de fora', 'Nesse trecho tem uma sequência dentro de outra, e eu ainda não ouço a de dentro. Abra ela e transcreva lá.'); if (!r.falas.length) toast('Não achei fala nesse som'); else { if (U.tab === 0) go(1); if (C.direct && FC.timeline.ready) setTimeout(function () { if (!over.innerHTML) apply(); }, 450); }
    } catch (e) {
      U.job = null; P.hold = false; P.falas = old; const m = why(e); if (m === 'cancelado') toast('Transcrição cancelada'); else { FC.log('transcrever', m); notice('Não deu para transcrever', big(m) + '.'); }
    }
    draw();
  }
  // ---------- vozes ----------
  let heard = {}; // assinatura de cada fala, para aprender quando a pessoa corrige
  async function split(F, many, ears, me, halt) {
    const used = {}; F.forEach(function (f) { used[f.w] = 1; }); heard = {};
    const stale = Object.keys(C.folks).filter(function (k) { return C.folks[k].auto && k !== 'EU' && !used[k]; }); // vozes sem nome de outro trecho: nao contam aqui
    for (const t of many) {
      const K = {}; Object.keys(C.folks).forEach(function (k) { const v = (k !== 'EU' || me) && stale.indexOf(k) < 0 && FC.voice.print(k); if (v) K[k] = v; });
      const L = F.filter(function (f) { return f.tr === t.id && !f.wm; }), r = await until(ears[t.id].solve(L, K, halt), halt); halt();
      const ids = r.fresh.map(function (v) { const k = 'P' + newId(); who(k); FC.voice.learn(k, v); return k; });
      r.falas.forEach(function (f) { if (f.w[0] === '+') f.w = ids[+f.w.slice(1)]; if (!f.id) f.id = newId(); if (f.v) heard[f.id] = f.v; delete f.v; });
      F = F.filter(function (f) { return L.indexOf(f) < 0; }).concat(r.falas).sort(function (a, b) { return a.a - b.a; });
      FC.log('vozes', t.id, 'novas ' + ids.length, 'conhecidas ' + Object.keys(K).length, 'duvidas ' + r.falas.filter(function (f) { return f.wd; }).length + '/' + r.falas.length);
    }
    stale.forEach(function (k) { FC.voice.forget(k); C.folks[k].off = 1; }); FC.saveConfig(); return F; // nome e estilo ficam: falas de outro projeto usam
  }
  // cancelar vale na hora, mesmo no meio de um download
  function until(p, halt) { return new Promise(function (ok, no) { const t = setInterval(function () { try { halt(); } catch (e) { clearInterval(t); no(e); } }, 100); p.then(function (v) { clearInterval(t); ok(v); }, function (e) { clearInterval(t); no(e); }); }); }
  const asked = {}; // faixas em que a pessoa preferiu trocar so a fala
  function alone(id) { const k = 'P' + newId(); who(k); A.who(id, k); FC.saveConfig(); const i = node(id) && node(id).querySelector('input.name'); if (i) { i.focus(); i.select(); } }
  // separa as vozes de uma faixa ja transcrita: ouve so o som de novo, o texto fica
  async function apart(c) {
    if (U.job) return; const of = function (f) { return f.c || f.w; }, mine = P.falas.filter(function (f) { return of(f) === c; }); if (!mine.length) return;
    snap(); const old = back, t0 = C.tracks[c], was = [t0.on, t0.ask], before = Object.keys(C.folks), me = U.job = { stop: false, h: null, wait: false, voz: true }, halt = function () { if (me.stop) throw new Error('cancelado'); };
    const revert = old.more = function () { t0.on = was[0]; if (was[1]) t0.ask = was[1]; Object.keys(C.folks).forEach(function (k) { if (before.indexOf(k) < 0) drop(k); }); FC.saveConfig(); };
    P.flush(); P.hold = true; U.sel = ''; draw(); let bad = '', n = 0;
    try {
      const s = await FC.timeline.scan([Math.max(0, mine[0].a - 1), Math.max.apply(null, mine.map(function (f) { return f.b; })) + 1]), t = s.tracks.filter(function (x) { return x.id === c; }); if (!t.length) throw new Error('não achei mais o som dessa faixa na timeline'); halt();
      const cap = await FC.timeline.capture({ from: s.from, to: s.to, tracks: t }, halt), ears = {}; ears[c] = FC.voice.ear(cap.tracks[0]); halt();
      P.falas.forEach(function (f) { f.tr = of(f); }); const F = await split(P.falas, cap.tracks, ears, !P.falas.some(function (f) { return f.w === 'EU' && f.tr !== c; }), halt); F.forEach(function (f) { f.c = f.tr; delete f.tr; });
      const time = {}; F.forEach(function (f) { if (f.c === c) time[f.w] = (time[f.w] || 0) + f.b - f.a; }); const W = Object.keys(time).sort(function (a, b) { return time[b] - time[a]; }); n = W.length;
      if (n > 1) { // quem mais fala herda o nome e o estilo que a faixa tinha
        const k = W[0]; if (before.indexOf(k) < 0) { C.styles[k] = JSON.parse(JSON.stringify(C.styles[c])); if (!plainName(c)) C.folks[k] = { n: t0.n }; }
        t0.on = 3; delete t0.ask; FC.saveConfig(); P.falas = F;
      }
    } catch (e) { bad = why(e); }
    if (bad || n < 2) { revert(); back = null; P.falas = old.falas; }
    U.job = null; P.hold = false; P.save(); draw(); if (!bad) { if (n > 1) toast(n + ' vozes separadas', 'Desfazer', undo); else toast('Só ouvi uma voz nessa faixa. Nada mudou'); } else if (bad === 'cancelado') toast('Separação cancelada'); else { FC.log('separar vozes', bad); notice('Não deu para separar as vozes', big(bad) + '. Nada mudou nas falas.'); }
  }
  function drop(k) { delete C.folks[k]; delete C.styles[k]; FC.voice.forget(k); }
  // a faixa "Sou eu" ensina a voz da pessoa. Se de repente nao parece a voz dela, avisa: as faixas podem ter trocado
  async function known(id, by, ears) {
    try {
      const v = by[id] && await ears[id].whole(by[id]); if (!v) return; const old = FC.voice.print('EU'), s = old ? FC.voice.like(v, old) : 1; FC.log('voz de quem usa', s.toFixed(2));
      // medido com voz real: a mesma pessoa em outro video da uns 0,7; outra pessoa da mesma conversa chega a 0,4
      let rival = 0; if (old && s < 0.6) for (const k of Object.keys(by)) if (k !== id) { const o = await ears[k].whole(by[k]); if (o) rival = Math.max(rival, FC.voice.like(o, old)); }
      if (s >= 0.55 && s > rival) { FC.voice.learn('EU', v); return; } if (s >= 0.42 && s > rival - 0.05) return;
      yes = null; ask('Essa faixa é mesmo a sua?', 'A voz da ' + id + ' não parece a sua. Pode ser que as faixas desse vídeo estejam em outra ordem.', 'Conferir as faixas', function () { if (shot) names(); });
    } catch (e) { FC.log('voz de quem usa', why(e)); }
  }
  function together(a, b) { P.falas.forEach(function (f) { if (f.w === a) f.w = b; }); FC.voice.merge(a, b); delete C.folks[b].off; delete C.folks[a]; delete C.styles[a]; if (U.sty === a) U.sty = b; FC.saveConfig(); P.save(); draw(); if (over.querySelector('.sheet')) cfg(true); toast('Juntei as duas em “' + who(b).n + '”'); }
  function prog() { const f = body.querySelector('.go .fill'); if (f) { f.style.transform = 'scaleX(' + U.pct + ')'; $('gon').textContent = goText(); } }

  // ---------- por na timeline ----------
  // ou o estilo pronto inteiro, ou o template da pessoa: nunca um em cima do outro
  const tplOf = function (w, k, ok) { if (C.styles[k]) return FC.tplOf(C.styles[k]); const t = (C.styles[w] || {}).tpl || C.tpl || ''; return !ok[t] && active() ? FC.tplOf({ kit: 'Viral' }) : t; }; // fala tirada do pronto por quem nao tem template: Viral simples
  // nos prontos, tudo sai da mesma conta da previa: quebra de linha, tamanho, e cada letra ou palavra com o seu movimento
  async function fit(list) {
    const L = list.filter(function (c) { return c.kit; }); if (!L.length) return; const F = await FC.timeline.frame(), ready = {};
    for (const c of L) {
      const I = infoOf(c.tpl), name = c.face || I.font; if (!ready[name]) { try { await document.fonts.load('100px ' + FC.library.face(name)); } catch (e) {} ready[name] = 1; }
      const R = FC.preview.ruler(name), W = c.ks.map(function (k) { return k.t; }), f = S.fit(W, R, S.em(c.pt), Math.min(I.w * 0.92, S.room(F[0], F[1])), true); c.em = f.em; c.rows = f.lines.length; c.grain = S.grain(c); c.size = f.em / I.go.em; c.one = Math.min(f.em, Math.min(I.w * 0.92, S.room(F[0], F[1])) / R(c.t)) / I.go.em; /* plano B: numa linha so */
      if (c.grain !== 'linha' || c.rows > 1) c.parts = S.units(W, f.lines, R, f.em, c.grain);
    }
    list.forEach(function (c) { c.row = c.up; });
    L.forEach(function (c) { // fala ao mesmo tempo que outra: sobe o que a de baixo ocupar
      const I = infoOf(c.tpl); let h = 0; for (let l = 0; l < c.row; l++) h += list.reduce(function (m, o) { return o.row === l && o.a < c.b && o.b > c.a ? Math.max(m, (o.em || c.em) * (o.rows || 1) * 1.15) : m; }, c.em * 1.15);
      c.y = I.go.y - c.lift - h / I.h; c.mid = c.y - (S.MID + (c.rows - 1) * S.LH / 2) * c.em / I.h; c.lift += h / I.h; c.up = 0;
    });
  }
  async function build(ok) { // as legendas, com tudo o que cada uma precisa
    const PS = {}; for (const k of Object.keys(C.styles)) { const s = C.styles[k]; if (s.fontOn && !PS[s.font]) PS[s.font] = await FC.library.psName(s.font); }
    const list = T.captions(P.falas, opts()).map(function (c) { const k = C.styles[c.q] ? c.q : c.w, s = C.styles[k]; return { a: c.a, b: c.b, t: c.t, l: c.l, up: c.l, w: c.w, ws: c.ws, tpl: tplOf(c.w, c.q, ok), face: s.fontOn ? s.font : '', color: isCol(s) ? s.color : '', ks: c.ks, lit: s.lit || '', size: s.size / 46, kit: FC.library.kit(tplOf(c.w, c.q, ok)) ? 1 : 0, pt: s.size, hop: FC.library.kit(tplOf(c.w, c.q, ok)) ? s.hop || 0 : 0, shadow: FC.library.kit(tplOf(c.w, c.q, ok)) ? FC.SHADE[s.sh || 'leve'] : null, lift: (s.y - 20) * 0.008, font: s.fontOn ? PS[s.font] : '', stroke: s.strokeOn || s.stroke ? s.stroke * 0.3 : undefined, strokeC: s.strokeC || '', fx: FC.own(k) ? s.fx.filter(function (x) { return FX[x.k]; }).map(function (x) { return { k: x.k, on: x.on, p: x.p }; }) : FC.library.kit(tplOf(c.w, c.q, ok)) ? [POP] : null }; });
    const W = []; list.forEach(function (c) { if (W.indexOf(c.w) < 0) W.push(c.w); }); if (W.length < 6) list.forEach(function (c) { c.l = W.indexOf(c.w); }); // uma faixa para cada pessoa: da para selecionar e pintar todas dela de uma vez
    await fit(list); return list;
  }
  const have = function () { const L = U.tpls = FC.library.templates(), ok = {}; L.forEach(function (t) { ok[t.file] = 1; }); return ok; };
  async function apply() {
    if (U.put || U.job || !P.falas.length) return; const ok = have(), L = U.tpls;
    if (!L.length) { A.help('tpl'); return; }
    const miss = {}, kits = {}; let lost = ''; P.falas.forEach(function (f) { who(f.w); f.ws.forEach(function (w) { const q = T.q(f, w, active(), hasQ), t = tplOf(f.w, q, ok), s = C.styles[q]; if (!ok[t]) { if (s) lost = s.n; else miss[f.w] = 1; } else if (FC.library.kit(t) && !(s || C.styles[f.w]).fontOn) kits[t] = 1; }); });
    if (lost) { notice('O estilo “' + lost + '” ficou sem template', 'O arquivo dele saiu da pasta do Premiere. Escolha outro estilo na aba Estilo.'); return; }
    if (Object.keys(miss).length) { choose(L, Object.keys(miss)); return; }
    for (const t of Object.keys(kits)) if (!await hasFont(t)) { const n = FC.library.kit(t)[0]; ask('Instalar a fonte ' + n + '?', 'O estilo usa ela. É de uso livre e entra só no seu usuário do Windows. Se a legenda sair com outra fonte, feche e abra o Premiere uma vez.', 'Instalar e aplicar', async function () { try { await FC.library.need(t); U.fonts = null; fontOk[t] = 1; } catch (e) { FC.log('fonte', why(e)); notice('Não deu para instalar a fonte', big(why(e)) + '.'); return; } apply(); }); return; }
    const list = await build(ok); if (!list.length) { toast('Não tem texto para aplicar'); return; }
    const Z = P.range || [1e9, 0], from = Math.min(Z[0], list[0].a), to = list.reduce(function (m, c) { return Math.max(m, c.b); }, Z[1]);
    try {
      const D = await FC.timeline.diff(list, P.put, from, to), n = D.has, m = Math.max(D.list.length, D.out.length);
      if (n && !m) { toast('Já está tudo igual na timeline'); return; }
      if (D.keep && D.list.length <= list.length / 2) { ask(m === 1 ? 'Atualizar 1 legenda?' : 'Atualizar ' + m + ' legendas?', 'As outras ' + D.keep + ' já estão iguais na timeline e ficam como estão.', 'Atualizar', function () { place(list, from, to, true, D); }); return; }
      if (n) ask('Trocar as legendas desse trecho?', (n === 1 ? 'Já tem 1 legenda' : 'Já tem ' + n + ' legendas') + ' do ForeverCaption aqui. Só elas saem; o resto da timeline não muda.', 'Trocar', function () { place(list, from, to, true); }); else place(list, from, to, false); }
    catch (e) { notice('Não deu para aplicar', big(why(e)) + '.'); }
  }
  async function place(list, from, to, swap, D) { // D = so o que mudou
    if (U.put) return; const me = U.put = { n: 0, of: D ? D.list.length : list.length, stop: false }, t0 = Date.now(); $('ft').innerHTML = foot();
    try {
      const base = D ? P.put.base : undefined; P.put = null; if (D) await FC.timeline.drop(D.out); else if (swap) await FC.timeline.remove(from, to);
      const r = D && !D.list.length ? { count: 0, base: base } : await FC.timeline.put(D ? D.list : list, function (x, n) { me.n = n; const b = $('putb'); if (b) b.textContent = putText(); }, function (n) { if (me.stop) { const e = new Error('cancelado'); e.count = n; throw e; } }, base);
      P.put = FC.timeline.mark(list, r.base);
      if (r.flat) notice('Entrou, mas sem o movimento da prévia', 'Este Premiere não aceitou a legenda letra por letra, então ela foi inteira, com os efeitos dele. Me mande o registro em Ajustes para eu corrigir.'); else toast(r.count + (r.count === 1 ? ' legenda' : ' legendas') + ' em ' + sec((Date.now() - t0) / 1000) + ' segundos', D ? undefined : 'Tirar', function () { off(from, to); });
    } catch (e) {
      const n = e.count || 0; if (why(e) === 'cancelado') { if (n) toast('Parou com ' + n + ' na timeline', 'Tirar', function () { off(from, to); }); else toast('Cancelado'); }
      else { FC.log('aplicar', why(e)); notice('Não deu para aplicar', big(why(e)) + '.' + (n ? ' ' + n + ' já entraram na timeline.' : ' Nada mudou na sua timeline.')); }
    }
    U.put = null; $('ft').innerHTML = foot();
  }
  async function off(from, to) { try { const n = await FC.timeline.remove(from, to); toast(n + (n === 1 ? ' legenda tirada' : ' legendas tiradas')); } catch (e) { notice('Não deu para tirar', big(why(e)) + '.'); } }
  function choose(L, ids) {
    yes = null; over.innerHTML = '<div class="dlg"><div role="dialog" aria-modal="true" class="who"><b>Qual estilo usar?</b><p>Primeiro os prontos, depois os Graphic Templates do seu Premiere. Dá para trocar quando quiser na aba Estilo.</p><div id="tls"></div><button class="btn" data-a="close" style="margin-top:12px">Agora não</button></div></div>'; over.querySelector('.who').insertAdjacentHTML('beforeend', '<button class="btn" data-a="help:tpl" style="margin-top:8px">Como usar meus templates</button>'); const own = findTpl(L); menu($('tls'), 'Buscar', function (q) { return FC.quick().filter(function (k) { return T.plain(C.styles[k].n).indexOf(q) >= 0; }).map(function (k) { return { n: C.styles[k].n, kit: k, s: 'pronto' }; }).concat(own(q)); }, useTpl); choose.ids = ids; choose.L = L;
  }

  const fontOk = {}; async function hasFont(t) { if (fontOk[t]) return true; const k = FC.library.kit(t)[0].toLowerCase(), F = await FC.library.fonts(); return (fontOk[t] = F.some(function (n) { return n.toLowerCase().replace(/ regular$/, '') === k; })); }
  function useTpl(x) { // pronto = acende o estilo; do Premiere = template de todo mundo
    if (x.kit) C.quick = U.sty = x.kit; else { C.tpl = x.file; choose.ids.forEach(function (k) { const s = C.styles[k]; if (s.tpl && !choose.L.some(function (t) { return t.file === s.tpl; })) s.tpl = ''; }); }
    FC.saveConfig(); A.close(); if (U.tab === 2) draw(); apply();
  }

  // some com animacao: a janela de verdade sai na hora (nada fica travado) e uma copia sem clique faz a saida
  function vanish(box) {
    const e = box.firstElementChild; if (!e) return; const v = e.querySelector('.view'), y = v ? v.scrollTop : 0, w = document.createElement('div'); w.className = 'bye'; w.setAttribute('aria-hidden', 'true');
    w.appendChild(e); box.innerHTML = ''; w.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); }); w.querySelectorAll('[style*="animation"]').forEach(function (x) { x.style.animation = ''; }); e.style.animation = ''; document.body.appendChild(w); if (v) v.scrollTop = y; setTimeout(function () { w.remove(); }, 340);
  }

  // ---------- janelas ----------
  let yes = null;
  function ask(t, p, b, fn) { yes = fn; over.innerHTML = '<div class="dlg"><div role="dialog" aria-modal="true"><b>' + esc(t) + '</b><p>' + esc(p) + '</p><div class="r"><button class="btn p" data-a="yes">' + b + '</button><button class="btn" data-a="close">Deixar como está</button></div></div></div>'; over.querySelector('button').focus(); }
  function notice(t, p) { over.innerHTML = '<div class="dlg"><div role="dialog" aria-modal="true"><b>' + esc(t) + '</b><p>' + esc(p) + '</p><button class="btn p" data-a="close">Entendi</button></div></div>'; over.querySelector('button').focus(); }
  // passo a passo, com as palavras que aparecem no Premiere
  const HELP = {
    tpl: ['Usar os seus Graphic Templates', 'O ForeverCaption acha sozinho os templates salvos no Premiere e troca só o texto. Fonte, cor, posição, efeitos e animação vêm do template. O original nunca é alterado.', [
      ['Escreva um texto na timeline', 'No Premiere, use a ferramenta de texto (tecla T) e digite uma palavra qualquer.'],
      ['Deixe do seu jeito', 'Fonte, cor, contorno, posição. Quer animação? Coloque os efeitos nesse mesmo clipe. Deixe um texto só e centralizado.'],
      ['Salve como Graphic Template', 'Clique no clipe com o botão direito e escolha Export As Motion Graphics Template (exportar como modelo de gráficos). No destino, deixe Local Templates Folder (pasta local de modelos). É por essa pasta que o plugin reconhece.'],
      ['Escolha aqui', 'Volte para a aba Estilo e abra Template. Ele já está na lista.']], '<strong>Já tem templates prontos?</strong> Os que estão nessa pasta já aparecem na lista. Baixou um .mogrt? Instale pelo painel de gráficos do Premiere. Se um não aparecer, ele foi salvo em outro lugar, como uma Library: exporte de novo para a pasta local.'],
    uso: ['Como usar', '', [
      ['Escolha o trecho', 'Selecione o clipe ou marque I e O na timeline.'],
      ['Transcreva', 'Com mais de uma faixa, na primeira vez diga quem fala em cada uma. A do jogo fica em “Ignorar”.'],
      ['Confira as falas', 'Clique numa frase para corrigir. O sublinhado mostra onde ele ficou em dúvida.'],
      ['Escolha o estilo', 'Template, cor, palavra acendendo e efeitos, para cada pessoa. Ou clique em um estilo pronto, como Viral ou Grito, antes de aplicar.'],
      ['Aplique na timeline', 'Mudou algo depois? Aplique de novo: só entra o que mudou.']], 'Tudo o que você escolhe fica salvo para a próxima vez.'],
  };
  function help(k) { const h = HELP[k]; yes = null; over.innerHTML = '<div class="dlg"><div role="dialog" aria-modal="true" class="who help"><b>' + h[0] + '</b>' + (h[1] ? '<p>' + h[1] + '</p>' : '') + '<ol>' + h[2].map(function (x) { return '<li><strong>' + x[0] + '</strong><span>' + x[1] + '</span></li>'; }).join('') + '</ol><p>' + h[3] + '</p><button class="btn p" data-a="close">Entendi</button></div></div>'; over.querySelector('button').focus({ preventScroll: true }); }
  let updMsg = '';
  function cfg(quiet) {
    const y = quiet && over.querySelector('.view') ? over.querySelector('.view').scrollTop : 0;
    over.innerHTML = '<div class="sheet"><header><h2>Ajustes</h2><button class="ic" data-a="close" aria-label="Fechar"><svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4l10 10M14 4L4 14"/></svg></button></header><div class="view">' +
      '<div><h2>Transcrição no seu PC</h2>' + seg('model', [['preciso', 'Preciso'], ['leve', 'Leve']]) + '<p class="note">' + (C.model === 'leve' ? 'Para PC fraco. Erra mais nas gírias.' : 'O que mais acerta. Recomendado.') + ' <span id="mot">' + esc(motor()) + '</span></p>' + (getCard() ? '<div style="margin-top:10px">' + getCard() + '</div>' : '') + '<div style="height:8px"></div>' + sw('keep', C.keep, 'Deixar pronto ao abrir', 'Sai da memória depois de 5 minutos parado') + '</div>' +
      '<div><h2>Texto</h2>' + sw('flip:mul', C.mul, 'Tirar muletas', '“é...”, “hum” e repetições') + sw('flip:punc', C.punc, 'Mostrar pontuação') + sw('flip:acc', C.acc, 'Tirar acentos', '“você não” vira “voce nao”') + sw('flip:cens', C.cens, 'Censurar palavrão', 'c******') + '</div>' +
      '<div><h2>Glossário</h2>' + '<p class="note" style="margin:0 2px 10px">Gírias, inglês e termos de jogo ele já conhece. Aqui entram os seus: apelidos, nomes e piadas internas.</p><div class="r" style="margin:0 0 10px">' + G.words.map(function (g, i) { return '<button class="chip" data-a="gd:' + i + '" aria-label="Tirar ' + esc(g) + '">' + esc(g) + ' ×</button>'; }).join('') + '</div><form id="gf" class="r" style="flex-wrap:nowrap"><input id="gi" class="name" style="font-weight:400" maxlength="40" placeholder="Nova palavra ou gíria" aria-label="Nova palavra" autocomplete="off" spellcheck="false"><button class="btn">Guardar</button></form></div>' +
      '<div class="about"><svg width="34" height="34" aria-hidden="true"><use href="#logo"/></svg><div><b>ForeverCaption</b><small>by revmpt · versão ' + esc(FC.version) + '</small></div></div><div style="margin-top:-8px"><button class="btn" data-a="help:uso" style="width:100%;margin-bottom:8px">Como usar</button><button class="btn" data-a="upd" style="width:100%">Procurar atualizações</button><p class="note" id="updm" role="status">' + esc(updMsg) + '</p>' + (voices() ? '<button class="btn" data-a="bye" style="width:100%;margin-top:8px">Esquecer vozes</button>' : '') + '<button class="btn" data-a="copylog" style="width:100%;margin-top:8px">Copiar registro de erros</button></div></div></div>';
    if (quiet) { over.firstChild.style.animation = 'none'; over.querySelectorAll('.get').forEach(function (e) { e.style.animation = 'none'; }); over.querySelector('.view').scrollTop = y; }
  }

  // ---------- acoes ----------
  const press = function (k, b) { C[k] = C[k] ? 0 : 1; b.setAttribute('aria-pressed', !!C[k]); FC.saveConfig(); };
  const A = {
    tab: function (i) { go(+i); }, cfg: function () { if (over.querySelector('.sheet')) A.close(); else { updMsg = ''; cfg(); } }, close: function () { FC.timeline.hush(); const s = !!over.querySelector('.sheet'); vanish(over); yes = null; if (s) draw(); }, yes: function () { const f = yes; vanish(over); yes = null; f(); },
    help: function (k) { help(k); }, apply: apply, noput: function () { if (U.put) U.put.stop = true; },
    run: run, named: function () { FC.timeline.hush(); shot.tracks.forEach(function (t) { const k = C.tracks[t.id]; if (shot.tracks.length > 1) delete k.ask; t.clips.forEach(function (c) { if (c.guess) (k.snd = k.snd || {})[c.n] = c.st; }); }); FC.saveConfig(); vanish(over); start(shot); },
    ear: function (id, b) { const was = b.dataset.on; over.querySelectorAll('[data-a^=ear]').forEach(function (x) { delete x.dataset.on; x.innerHTML = PLAY; }); FC.timeline.hush(); if (was) return; b.dataset.on = 1; b.innerHTML = STOP; const off = function () { delete b.dataset.on; b.innerHTML = PLAY; }; FC.timeline.listen(shot, id, off).catch(function (e) { off(); toast(big(why(e))); }); },
    cancel: function () { if (U.job) { U.job.stop = true; if (U.job.h) U.job.h.stop(); } }, dl: getModel, nodl: E.stopDownload, upd: function () { check(true); },
    flip: function (k, b) { press(k, b); if (k !== 'direct') draw(); }, // a lista por baixo dos Ajustes ja muda
    keep: function (b) { press('keep', b); if (C.keep) preheat(); },
    seg: function (k, v, b) { const x = k === 'model' ? v : +v; if (C[k] === x) return; if (k === 'model' && (U.dl || U.job)) { toast(U.dl ? 'Espere o download terminar' : 'Espere a transcrição terminar'); return; } C[k] = x; FC.saveConfig(); const g = b.parentNode; g.style.setProperty('--i', Array.from(g.children).indexOf(b)); Array.from(g.children).forEach(function (y) { y.classList.toggle('on', y === b); }); if (k === 'model') { U.err = ''; E.stop(); preheat(); setTimeout(function () { if (over.querySelector('.sheet')) cfg(true); }, 420); } },
    play: function (id) { // de novo no mesmo = parar
      const f = byId(id), on = U.play === id; FC.timeline.halt(); if (on || !f) return; U.play = id; playing();
      FC.timeline.seek(f.a); FC.timeline.play(Math.max(0, f.a - 0.1), f.b + 0.18, f.c || (f.w[0] === 'A' ? f.w : ''), function () { if (U.play === id) { U.play = ''; playing(); lit(id, -1); } }, function (t) { lit(id, t); }).catch(function (e) { FC.log('tocar', why(e)); toast(big(why(e))); });
    },
    sel: function (id) {
      const p = U.sel && node(U.sel), f = byId(id), e = node(id); if (p) { slide(p, false); p.querySelector('.fh').setAttribute('aria-expanded', false); }
      if (U.sel === id) { U.sel = ''; return; } U.sel = id; FC.timeline.halt(); FC.timeline.seek(f.a); e.classList.add('on'); fill(e, f); slide(e, true); e.querySelector('.fh').setAttribute('aria-expanded', true); setTimeout(function () { if (e.isConnected) e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 360);
    },
    more: function (id, b) {
      const i = P.falas.findIndex(function (f) { return f.id === id; }), t = node(id).querySelector('textarea'), k = caret.id === id ? caret.k : 0, mid = k > 0 && k < P.falas[i].ws.length, M = [];
      if (P.falas[i].ws.length > 1) M.push([mid ? 'Dividir antes de “' + T.show(P.falas[i].ws[k].t, PLAIN()) + '”' : 'Dividir em duas', function () { A.split(id, mid ? k : 0); }]);
      if (P.falas[i + 1]) M.push(['Juntar com a de baixo', function () { A.join(id); }]); M.push(['Apagar esta fala', function () { A.del(id); }]);
      pop(b, M.map(function (m) { return m[0]; }), -1, function (n) { M[n][1](); }); if (t) t.blur();
    },
    q: function (id, k) { const f = byId(id), S = qs(f), on = S.length === 1 && S[0] === k; f.q = on ? (active() ? '-' : '') : k === active() ? '' : k; f.ws.forEach(function (w) { delete w.q; }); P.save(); refresh(id); }, // '-' = sem estilo rapido, mesmo com um aceso
    fix: function (id, k) { const f = byId(id), w = f.ws[k], to = w.s, was = T.bare(w.t); w.t = T.wear(w.t, to); w.ok = 1; delete w.s; G.learn(was, to); P.save(); refresh(id); toast('Vou lembrar de “' + to + '”'); },
    okf: function (id) { byId(id).ws.forEach(function (w) { w.ok = 1; delete w.s; }); P.save(); refresh(id); },
    okw: function (id, k) { const w = byId(id).ws[k]; w.ok = 1; delete w.s; P.save(); refresh(id); },
    who: function (id, w) { const f = byId(id), was = f.w; if (was === w && !f.wd) return; f.w = w; f.wm = 1; delete f.wd; if (C.folks[w]) delete C.folks[w].off; if (heard[id] && w[0] !== 'A' && f.b - f.a >= 0.8) FC.voice.learn(w, heard[id]); P.save(); refresh(id); },
    newp: function (id) {
      const f = byId(id), c = f.c || (f.w[0] === 'A' ? f.w : ''), t = C.tracks[c]; refresh(id); if (U.job || !t || t.on === 3 || asked[c]) { if (!U.job) alone(id); return; }
      yes = null; over.innerHTML = '<div class="dlg"><div role="dialog" aria-modal="true"><b>Separar as vozes dessa faixa?</b><p>Se tem mais de uma pessoa falando nela, ele reconhece cada uma pela voz. Da próxima vez já separa sozinho.</p><div class="r"><button class="btn p" data-a="parts:' + c + '">Separar</button><button class="btn" data-a="one:' + id + ':' + c + '">Só nesta fala</button></div></div></div>'; over.querySelector('button').focus();
    },
    bye: function () { if (U.job) { toast('Espere a transcrição terminar'); return; } ask('Esquecer as vozes?', 'Ele deixa de reconhecer quem já ouviu, você também, e aprende de novo nos próximos vídeos. As falas prontas não mudam.', 'Esquecer', function () {
      heard = {}; FC.voice.forget('EU'); Object.keys(C.folks).forEach(function (k) { FC.voice.forget(k); if (k !== 'EU') C.folks[k].off = 1; }); // nome e estilo ficam guardados: falas de outro projeto podem usar
      FC.saveConfig(); draw(); cfg(true); toast('Vozes esquecidas'); }); },
    parts: function (c) { vanish(over); yes = null; apart(c); }, one: function (id, c) { asked[c] = 1; vanish(over); yes = null; alone(id); },
    split: function (id, at) { const i = P.falas.findIndex(function (f) { return f.id === id; }), r = T.split(P.falas[i], +at || 0); if (r.length < 2) { toast('Só tem uma palavra'); return; } snap(); r[1].id = newId(); P.falas.splice(i, 1, r[0], r[1]); P.save(); refresh(id); toast('Fala dividida', 'Desfazer', undo); },
    join: function (id) { const i = P.falas.findIndex(function (f) { return f.id === id; }); if (!P.falas[i + 1]) return; snap(); P.falas.splice(i, 2, T.join(P.falas[i], P.falas[i + 1])); P.save(); refresh(id); toast('Falas juntas', 'Desfazer', undo); },
    del: function (id) { snap(); const e = node(id); P.falas = P.falas.filter(function (f) { return f.id !== id; }); U.sel = ''; e.classList.add('gone'); setTimeout(function () { if (P.falas.length) list(); else draw(); }, 200); toast('Fala tirada', 'Desfazer', undo); },
    vert: function (v) { C.vert = +v; FC.saveConfig(); draw(); }, sty: function (k) { const off = k[0] === 'q' && active() === k; C.quick = k[0] === 'q' && !off ? k : ''; if (k[0] !== 'q') U.man = k; U.sty = off ? U.man || '' : k; U.open = -1; FC.saveConfig(); restyle(); },
    newq: function () { const k = 'q' + newId(); let n = FC.quick().length + 1; const has = function (x) { return FC.quick().some(function (q) { return C.styles[q].n === x; }); }; while (has('Estilo ' + n)) n++; const from = cur(), s = C.styles[k] = JSON.parse(JSON.stringify(from)); s.n = 'Estilo ' + n; s.own = FC.own(U.sty); delete s.tom; if (!FC.tplOf(s)) { if (C.tpl) s.tpl = C.tpl; else s.kit = 'Viral'; } /* nasce igual ao que esta na previa */ U.sty = C.quick = k; FC.saveConfig(); draw(); const i = $('qn'); i.focus(); i.select(); },
    orig: function () { const k = U.sty, s = C.styles[k]; C.styles[k] = FC.ready(k); FC.saveConfig(); restyle(); toast('“' + C.styles[k].n + '” voltou ao original', 'Desfazer', function () { C.styles[k] = s; FC.saveConfig(); if (U.tab === 2) draw(); }); },
    delq: function () { const k = U.sty, s = C.styles[k]; delete C.styles[k]; U.sty = C.quick = ''; FC.saveConfig(); draw(); toast('Estilo “' + s.n + '” apagado', 'Desfazer', function () { C.styles[k] = s; U.sty = C.quick = k; FC.saveConfig(); draw(); }); },
    fxo: function (i) { i = +i; const L = document.querySelectorAll('.fx'), was = U.open; if (was >= 0 && L[was]) { slide(L[was], false); L[was].querySelector('button').setAttribute('aria-expanded', false); } U.open = was === i ? -1 : i; if (U.open >= 0) { slide(L[i], true); L[i].querySelector('button').setAttribute('aria-expanded', true); } },
    fxt: function (i, b) { const f = cur().fx[i]; f.on = f.on ? 0 : 1; b.setAttribute('aria-pressed', !!f.on); b.closest('.fx').classList.toggle('off', !f.on); $('pvn').hidden = !far(cur()); FC.saveConfig(); },
    own: function (v) { own(+v); },
    copylog: function () { let t = ''; try { t = FC.node.fs.readFileSync(FC.paths.log, 'utf8').slice(-12000); } catch (e) {} if (!t) { toast('Ainda não tem registro'); return; } const x = document.createElement('textarea'); x.value = t; x.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(x); x.select(); const ok = document.execCommand('copy'); x.remove(); toast(ok ? 'Registro copiado. É só colar na conversa' : 'Não deu para copiar'); },
    nomenu: function () { closeMenus(true); },
    tpls: function () {
      const m = $('tplm'), s = cur(), L = U.tpls = FC.library.templates(); const was = opened('tplm'); closeMenus(); if (was) return; const all = nameOf(L, C.tpl), find = findTpl(L);
      menu(m, 'Buscar template', function (q) { return (!q && !active() && s.tpl && all ? [{ n: 'Usar o de todos (' + all + ')', file: '' }] : []).concat(find(q)); }, function (x) { closeMenus(true); C.quick = ''; if (U.sty[0] === 'q') U.sty = U.man || ''; const p = cur(); if (x.file && !nameOf(L, C.tpl)) { C.tpl = x.file; p.tpl = ''; } else p.tpl = x.file; FC.saveConfig(); if (U.tab === 2) draw(); });
    },
    fonts: function () { const m = $('fontm'), was = opened('fontm'); closeMenus(); if (was) return; const s = cur(); let L = U.fonts || []; const go = menu(m, 'Buscar fonte', function (q) { return (!q && s.fontOn ? ['A do template'] : []).concat(L.filter(function (n) { return T.plain(n).indexOf(q) >= 0; })).slice(0, 40).map(function (n) { return { n: n, face: FC.library.face(n) }; }); }, function (x) { s.fontOn = x.n === 'A do template' ? 0 : 1; if (s.fontOn) s.font = x.n; FC.saveConfig(); closeMenus(true); $('fontb').textContent = x.n; }); if (!U.fonts) FC.library.fonts().then(function (F) { if (F.length) { U.fonts = L = F; if (opened('fontm')) go(); } }); },
    cor: function (k, c) { COR[k].set(cur(), typeof c === 'string' ? c : ''); FC.saveConfig(); paintCor(k); },
    roda: function (k) { const id = k + 'm', was = opened(id); closeMenus(); if (was) return; const s = cur(), o = COR[k], b = {}; o.keys.forEach(function (x) { b[x] = s[x]; }); wheel = { k: k, s: s, was: b, c: o.get(s) }; window.FC_CORES.open($(id), { now: o.now(s), last: C.cores || [], x: X, drop: FC.dropper.has() ? function () { return FC.dropper.pick().catch(function (e) { FC.log('conta-gotas', why(e)); toast('O conta-gotas não abriu: ' + why(e)); return ''; }); } : null, pick: function (c) { o.set(s, c); FC.saveConfig(); paintCor(k); }, done: function () { closeMenus(true); } }); },
    gd: function (i) { const w = G.remove(+i); cfg(true); toast('“' + w + '” saiu', 'Desfazer', function () { G.add(w); if (over.querySelector('.sheet')) cfg(true); }); },
  };
  document.addEventListener('click', function (e) { const b = e.target.closest('[data-a]'); if (!b) return; const r = b.dataset.a.split(':'), f = A[r.shift()]; f.apply(null, r.concat(b)); });
  // onde esta o cursor, em palavras: Enter divide ali, e o "..." oferece o mesmo
  let caret = { id: '', k: 0 }; const mark = function (t) { caret = { id: t.dataset.t, k: t.value.slice(0, t.selectionStart).trim().split(/\s+/).filter(Boolean).length }; };
  ['keyup', 'mouseup'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.target.dataset && e.target.dataset.t) mark(e.target); }); });
  document.addEventListener('keydown', function (e) { const t = e.target; if (e.key !== 'Enter' || !t.dataset || !t.dataset.t) return; e.preventDefault(); if (U.job) return; mark(t); const f = byId(caret.id); if (f && caret.k > 0 && caret.k < f.ws.length) { t.blur(); A.split(caret.id, caret.k); } else t.blur(); });
  // arrastar um efeito para trocar a ordem
  function moveFx(i, to) { const L = cur().fx; if (to < 0 || to >= L.length || to === i) return; L.splice(to, 0, L.splice(i, 1)[0]); U.open = -1; FC.saveConfig(); paintFx(true); }
  document.addEventListener('pointerdown', function (e) {
    const g = e.target.closest('.grip'); if (!g || e.button) return; e.preventDefault(); const i = +g.dataset.g, was = U.open; if (was >= 0) { U.open = -1; paintFx(true); }
    const E = Array.from(document.querySelectorAll('.fx')), me = E[i], R = E.map(function (x) { return x.getBoundingClientRect(); }), y0 = e.clientY, step = R[i].height + 6; let to = i; me.classList.add('drag');
    const mv = function (v) { const d = Math.max(R[0].top - R[i].top, Math.min(R[R.length - 1].top - R[i].top, v.clientY - y0)), c = R[i].top + d + R[i].height / 2; to = i; R.forEach(function (r, k) { const m = r.top + r.height / 2; if (k < i && c < m + 8) to = Math.min(to, k); if (k > i && c > m - 8) to = Math.max(to, k); }); E.forEach(function (x, k) { x.style.transform = x === me ? 'translateY(' + d + 'px)' : k > i && k <= to ? 'translateY(' + -step + 'px)' : k < i && k >= to ? 'translateY(' + step + 'px)' : ''; }); };
    const end = function (v) { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); me.classList.remove('drag'); E.forEach(function (x) { x.style.transform = ''; }); if (v.type === 'pointerup') moveFx(i, to); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  });
  document.addEventListener('keydown', function (e) { const g = e.target.closest && e.target.closest('.grip'), d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!g || !d) return; e.preventDefault(); const to = +g.dataset.g + d; moveFx(+g.dataset.g, to); const n = document.querySelector('.grip[data-g="' + to + '"]'); if (n) n.focus(); });
  let base = null; // fala em edicao: os tempos saem sempre do texto que estava antes de comecar a digitar
  document.addEventListener('focusin', function (e) { const id = e.target.dataset && e.target.dataset.t; if (id) { const f = byId(id); base = { id: id, a: f.a, b: f.b, ws: f.ws.slice() }; } });
  document.addEventListener('input', function (e) {
    const t = e.target, d = t.dataset;
    if (d.s) { t.style.setProperty('--v', t.value + '%'); t.nextElementSibling.textContent = t.value; const r = d.s.split(':'), s = cur(); if (r[0] === 'fx') s.fx[r[1]].p[r[2]] = +t.value; else s[r[0]] = +t.value; if (r[0] === 'stroke') s.strokeOn = 1; FC.saveConfig(); }
    else if (d.n) { const p = who(d.n), v = t.value.trim(); if (d.n[0] === 'A') { p.n = v || 'Faixa ' + d.n.slice(1); if (p.on === 2 && C.folks.EU) C.folks.EU.n = p.n; } else if (v) { p.n = v; delete p.auto; } FC.saveConfig(); if (U.tab === 1) list(); }
    else if (d.t) { const f = byId(d.t); if (!f || !base) return; const ws = T.retime(base, t.value); grow(t); if (ws.length) { ws.forEach(function (w, i) { const o = base.ws.find(function (x) { return x.a === w.a && x.b === w.b; }); if (o && w.t !== o.t && T.show(o.t, PLAIN()) === w.t) ws[i] = o; }); f.ws = ws; P.save(); list(); const a = t.closest('.fi').querySelector('.ask'); if (a && !f.ws.some(T.doubt)) a.remove(); } }
    else if (t.id === 'qn') { cur().n = t.value.trim() || 'Sem nome'; FC.saveConfig(); const c = body.querySelector('.chip.on'); if (c) c.lastChild.textContent = cur().n; $('ft').innerHTML = foot(); const q = body.querySelector('.qnm'); if (q) q.textContent = cur().n; }
  });
  document.addEventListener('focusout', function (e) { // uma palavra corrigida a mao: oferece para lembrar
    const id = e.target.dataset && e.target.dataset.t; if (!id || !base || base.id !== id) return; const f = byId(id), b = base; base = null; if (!f) return; if (!e.target.value.trim()) { e.target.value = shownText(f); grow(e.target); return; }
    const D = f.ws.length === b.ws.length ? f.ws.map(function (w, i) { return [b.ws[i], w]; }).filter(function (x) { return T.norm(x[0].t) !== T.norm(x[1].t); }) : []; if (D.length !== 1) return;
    const from = T.bare(D[0][0].t), to = T.bare(D[0][1].t); if (to.length > 1 && D[0][0].p < 0.9) toast('Trocar “' + from + '” por “' + to + '” sempre que eu ouvir mal?', 'Lembrar', function () { G.learn(from, to); });
  });
  // ---------- listas ----------
  // A lista padrao do sistema as vezes abre fora do painel dentro do Premiere: aqui ela e desenhada pelo proprio painel.
  let lst = null; const shut = function () { if (lst) { const e = lst.el; lst = null; e.classList.add('bye1'); e.classList.remove('drop1'); setTimeout(function () { e.remove(); }, 140); } };
  function openList(s) { pop(s, Array.from(s.options).map(function (o) { return o.text; }), s.selectedIndex, function (i) { if (s.selectedIndex !== i) { s.selectedIndex = i; s.dispatchEvent(new Event('change', { bubbles: true })); } }); }
  function pop(s, names, on, pick) { // s = quem abriu
    if (lst && lst.s === s) { shut(); return; } shut(); s.focus();
    const el = document.createElement('div'), b = s.getBoundingClientRect(); el.className = 'drop'; el.setAttribute('role', 'listbox');
    names.forEach(function (o, i) { const x = document.createElement('button'); x.type = 'button'; x.textContent = o; x.setAttribute('role', 'option'); x.className = i === on ? 'on' : ''; x.addEventListener('click', function (e) { e.stopPropagation(); pickList(i); }); el.appendChild(x); });
    document.body.appendChild(el); const w = Math.min(innerWidth - 12, Math.max(b.width, el.offsetWidth)), down = innerHeight - b.bottom - 10, up = b.top - 10, h = Math.min(el.scrollHeight + 2, Math.max(down, up)), low = down >= h || down >= up;
    el.style.width = w + 'px'; el.style.maxHeight = h + 'px'; el.style.left = Math.max(6, Math.min(b.right - w, innerWidth - w - 6)) + 'px'; el.style.top = (low ? b.bottom + 4 : Math.max(6, b.top - 4 - h)) + 'px'; lst = { s: s, el: el, i: on, pick: pick }; if (el.children[on]) el.children[on].scrollIntoView({ block: 'nearest' });
  }
  function pickList(i) { const l = lst; shut(); l.pick(i); if (l.s.isConnected) l.s.focus(); }
  document.addEventListener('mousedown', function (e) { const s = e.target.closest('select'); if (s) { e.preventDefault(); openList(s); } else if (lst && !e.target.closest('.drop') && !lst.s.contains(e.target)) shut(); });
  document.addEventListener('keydown', function (e) {
    const s = e.target.tagName === 'SELECT' ? e.target : null; if (!lst) { if (s && /^(Enter| |ArrowDown|ArrowUp|F4)$/.test(e.key)) { e.preventDefault(); openList(s); } return; }
    if (e.key === 'Escape' || e.key === 'Tab') { shut(); if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (lst.i >= 0) pickList(lst.i); else shut(); return; }
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const K = lst.el.children; K[lst.i] && K[lst.i].classList.remove('on'); lst.i = lst.i < 0 ? (d > 0 ? 0 : K.length - 1) : (lst.i + d + K.length) % K.length; K[lst.i].classList.add('on'); K[lst.i].scrollIntoView({ block: 'nearest' }); }
  }, true);
  document.addEventListener('scroll', function (e) { if (lst && e.target !== lst.el) shut(); }, true); window.addEventListener('resize', shut); window.addEventListener('blur', shut);
  document.addEventListener('change', function (e) {
    const t = e.target; if (t.dataset.w) { shot.tracks.find(function (x) { return x.id === t.dataset.w; }).clips.forEach(function (c) { if (c.guess) c.st = Math.min(+t.value, c.n - 1); }); FC.timeline.hush(); }
    if (t.dataset.n && t.dataset.n[0] === 'P' && !U.job) { const k = t.dataset.n, n = T.plain(who(k).n), o = Object.keys(C.folks).find(function (x) { return x !== k && T.plain(C.folks[x].n) === n; }); if (o) { together(k, o); return; } if (U.tab === 1) { const f = P.falas.find(function (x) { return x.id === U.sel; }); if (f) setTimeout(function () { if (node(f.id)) refresh(f.id); }, 0); } }
    if (t.dataset.o) { const k = C.tracks[t.dataset.o]; k.on = +t.value; if (!t.closest('.who')) delete k.ask; if (k.on === 2) Object.keys(C.tracks).forEach(function (x) { if (C.tracks[x] !== k && C.tracks[x].on === 2) { C.tracks[x].on = 1; document.querySelectorAll('[data-o="' + x + '"]').forEach(function (e) { e.value = '1'; }); } }); FC.saveConfig(); t.closest('.trk').classList.toggle('off', !+t.value); }
    if (t.dataset.who) { if (t.value === '+') A.newp(t.dataset.who); else A.who(t.dataset.who, t.value); }
  });
  document.addEventListener('submit', function (e) { e.preventDefault(); const v = $('gi').value.trim(); if (!v) return; if (G.add(v)) { cfg(true); $('gi').focus(); } else toast('Essa já está guardada'); });

  // ---------- atualizacao ----------
  const up = $('up'); let newer = null, updating = false, lastCheck = 0, later = '', askT = 0; const LOGO = '<svg width="58" height="58"><use href="#logo"/></svg>';
  function say(t) { updMsg = t; const m = $('updm'); if (m) m.textContent = t; }
  async function check(manual) {
    if (updating) return; lastCheck = Date.now(); if (manual) say('Procurando');
    try { newer = await FC.updater.check(); $('upd').hidden = !newer; if (newer) { $('upd').title = 'Versão ' + newer.version + ' disponível'; say('Versão ' + newer.version + ' disponível.'); if (manual) offer(); else if (later !== newer.version) soon(); } else if (manual) say('Você está na versão mais nova.'); } catch (e) { if (manual) say('Não consegui verificar: ' + why(e) + '.'); }
  }
  // o aviso espera a pessoa terminar o que esta fazendo
  function soon() { clearTimeout(askT); if (!newer || !up.hidden || later === newer.version) return; if (U.job || U.dl || over.innerHTML || FC.isField(document.activeElement)) askT = setTimeout(soon, 1500); else offer(); }
  function offer(err) {
    if (!newer || updating) return; clearTimeout(askT); up.classList.remove('out'); const t = String(newer.notes || '').slice(0, 600);
    up.innerHTML = '<div role="dialog" aria-modal="true" aria-label="Atualização do ForeverCaption">' + LOGO + '<h2>Versão ' + esc(newer.version) + ' disponível</h2><small>Você está na ' + esc(FC.version) + '</small>' + (t ? '<p>' + esc(t) + '</p>' : '') + '<div class="bar"><i style="transform:scaleX(0)"></i></div><small class="ups' + (err ? ' bad' : '') + '">' + (err ? esc(err) : 'Pode atualizar com o Premiere aberto.') + '</small><div class="upa"><button class="btn">Depois</button><button class="btn p">' + (err ? 'Tentar de novo' : 'Atualizar agora') + '</button></div></div>';
    const B = up.querySelectorAll('button'); B[0].addEventListener('click', notNow); B[1].addEventListener('click', update); up.hidden = false; B[1].focus();
  }
  function notNow() { if (updating) return; if (newer) later = newer.version; if (!up.hidden) { up.classList.add('out'); setTimeout(function () { up.classList.remove('out'); up.hidden = true; }, 200); } }
  async function update() {
    if (updating || !newer) return; if (U.job || U.dl) { toast('Espere terminar primeiro'); return; } updating = true; E.stop(); up.firstChild.classList.add('run'); const m = up.querySelector('.ups'), bar = up.querySelector('.bar i'); m.classList.remove('bad');
    try { const r = await FC.updater.apply(newer, function (t, f) { m.textContent = t; bar.style.transform = 'scaleX(' + f + ')'; }); FC.log('atualizado para ' + newer.version); reload(r.restart); } catch (e) { updating = false; FC.log('atualizar', why(e)); offer('Não deu para atualizar: ' + why(e) + '.'); }
  }
  function reload(restart) { updating = true; $('upd').hidden = true; if (!restart) { up.hidden = true; location.reload(); return; } up.innerHTML = '<div role="dialog" aria-modal="true">' + LOGO + '<h2>Atualização instalada</h2><p>Salve o projeto, feche e abra o Premiere para usar a versão nova.</p><div class="upa"><button class="btn p">Entendi</button></div></div>'; up.hidden = false; up.querySelector('button').addEventListener('click', function () { up.hidden = true; }); }
  $('upd').addEventListener('click', function () { offer(); });

  document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (!up.hidden) notNow(); else if (over.innerHTML) A.close(); else { wheelEnd(true); closeMenus(true); } });
  async function project() { if (U.job) return; const r = await FC.host('fc_projectPath'); if (U.job || FC.isField(document.activeElement)) return; if (P.open(r.ok ? r.value : '')) { P.falas.forEach(function (f) { if (!f.id) f.id = newId(); who(f.w); }); U.sel = ''; U.last = null; back = null; draw(); } }
  document.documentElement.addEventListener('mouseenter', peek);
  window.addEventListener('focus', function () {
    peek();
    const v = updating || U.job ? '' : FC.updater.onDisk(); if (v && v !== FC.version) { E.stop(); reload(FC.updater.needsRestart()); return; }
    if (U.tab === 2 && !U.put && !MENUS.some(opened) && !FC.isField(document.activeElement)) { const n = U.tpls && U.tpls.length; U.tpls = FC.library.templates(); if (n !== U.tpls.length) draw(); }
    project(); preheat(); if (Date.now() - lastCheck > 5 * 60 * 1000) check();
  });
  FC.updater.clean(); if (C.seen && FC.updater.cmp(FC.version, C.seen) > 0) toast('ForeverCaption atualizado para a versão ' + FC.version); if (C.seen !== FC.version) { C.seen = FC.version; FC.saveConfig(); }
  FC.log('painel aberto, v' + FC.version); draw('z'); project(); setTimeout(preheat, 400); setTimeout(check, 3000); setInterval(check, 30 * 60 * 1000);
})();
