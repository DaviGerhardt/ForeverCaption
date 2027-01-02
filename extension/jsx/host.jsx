// ForeverCaption - by revmpt
// Lado do Premiere (ExtendScript, ES3). Aqui so se LE o projeto; a unica coisa que muda e o lugar da agulha.

function fc_ping() { return "OK|" + app.version; }

function fc_err(e) { return "ERR|" + (e && e.message ? e.message : String(e)); }

function fc_projectPath() {
    try { return "OK|" + (app.project ? app.project.path : ""); }
    catch (e) { return fc_err(e); }
}

// O que transcrever: os clipes selecionados ou, sem selecao, o trecho entre I e O.
// Resposta em linhas, campos separados por tab:
//   1a linha: modo (sel | io), inicio, fim, clipes sem arquivo (sequencia dentro de sequencia)
//   outras: faixa, nome da faixa, inicio, fim, entrada, saida, selecionado, ao contrario, caminho
// com inicio e fim: aquele trecho, sem olhar a selecao (para ouvir uma fala)
function fc_scan(x0, x1) {
    try {
        var seq = app.project ? app.project.activeSequence : null;
        if (!seq) return "ERR|Abra uma sequência na timeline primeiro";
        var from = -1, to = -1, mode = "", audio = false, i, j, c, tr;
        var sel = [];
        if (x1 !== undefined) { from = Number(x0); to = Number(x1); mode = "io"; } else try { sel = seq.getSelection() || []; } catch (e1) {}
        for (i = 0; i < sel.length; i++) {
            var a, b; if (fc_mine(sel[i])) continue; // legenda selecionada nao conta como trecho
            try { a = sel[i].start.seconds; b = sel[i].end.seconds; } catch (e2) { continue; }
            if (!(b > a)) continue;
            if (from < 0 || a < from) from = a;
            if (b > to) to = b;
            mode = "sel";
            if (sel[i].mediaType === "Audio") audio = true;
        }
        if (!mode) {
            from = Number(seq.getInPoint()); to = Number(seq.getOutPoint());
            if (!(from >= 0) && to > 0) from = 0;
            if (!(to > from) || from < 0) return "ERR|Selecione um clipe ou marque um trecho com I e O";
            mode = "io";
        }
        var rows = [], none = 0;
        for (i = 0; i < seq.audioTracks.numTracks; i++) {
            tr = seq.audioTracks[i];
            var muted = false;
            try { muted = tr.isMuted(); } catch (e3) {}
            for (j = 0; j < tr.clips.numItems; j++) {
                c = tr.clips[j];
                var s = c.start.seconds, e = c.end.seconds;
                if (e <= from || s >= to) continue;
                var off = false, on = false, rev = false, p = "";
                try { off = c.disabled === true; } catch (e4) {}
                try { on = c.isSelected(); } catch (e5) {}
                try { rev = !!c.isSpeedReversed(); } catch (e6) {}
                try { p = c.projectItem.getMediaPath() || ""; } catch (e7) {}
                // faixa muda ou clipe desligado so ajuda a achar de qual som do arquivo cada faixa e
                var use = muted || off ? 0 : mode === "io" || !audio || on ? 1 : 0;
                if (!p) { if (use) none++; continue; }
                rows.push([i + 1, encodeURIComponent(tr.name || ""), s, e, c.inPoint.seconds, c.outPoint.seconds, use, rev ? 1 : 0, encodeURIComponent(p)].join("\t"));
            }
        }
        return "OK|" + [mode, from, to, none].join("\t") + (rows.length ? "\n" + rows.join("\n") : "");
    } catch (err) { return fc_err(err); }
}

// leva a agulha ate a fala
function fc_seek(sec) {
    try {
        var seq = app.project.activeSequence;
        if (seq) seq.setPlayerPosition(String(Math.round(Number(sec) * 254016000000)));
        return "OK|";
    } catch (e) { return fc_err(e); }
}

// ---------- legendas na timeline ----------
// So mexe em clipe cujo nome comeca com esta marca. Nenhum outro clipe e movido, cortado ou apagado.
var FC_MARK = "FC \u00B7 ";
function fc_mine(c) { try { return String(c.name).indexOf(FC_MARK) === 0; } catch (e) { return false; } }
function fc_time(ticks) { var t = new Time(); t.ticks = String(Math.round(ticks)); return t; }

// quantas legendas do ForeverCaption ja estao neste trecho (a que so encosta na borda e de outro trecho e fica)
function fc_capOld(from, to) {
    try {
        var seq = app.project.activeSequence, n = 0, i, j, c; if (!seq) return "ERR|Abra uma sequência na timeline primeiro";
        for (i = 0; i < seq.videoTracks.numTracks; i++) for (j = 0; j < seq.videoTracks[i].clips.numItems; j++) { c = seq.videoTracks[i].clips[j]; if (fc_mine(c) && c.start.seconds < Number(to) - 0.01 && c.end.seconds > Number(from) + 0.01) n++; }
        return "OK|" + n;
    } catch (e) { return fc_err(e); }
}
// tira as legendas do ForeverCaption deste trecho
function fc_capRemove(from, to) {
    try {
        var seq = app.project.activeSequence, n = 0, i, j, c;
        for (i = 0; i < seq.videoTracks.numTracks; i++) for (j = seq.videoTracks[i].clips.numItems - 1; j >= 0; j--) { c = seq.videoTracks[i].clips[j]; if (fc_mine(c) && c.start.seconds < Number(to) - 0.01 && c.end.seconds > Number(from) + 0.01) { c.remove(false, false); n++; } }
        return "OK|" + n;
    } catch (e) { return fc_err(e); }
}
// as legendas do ForeverCaption deste trecho: faixa, inicio, fim, nome
function fc_capList(from, to) {
    try {
        var seq = app.project.activeSequence, out = [], i, j, c; if (!seq) return "ERR|Abra uma sequência na timeline primeiro";
        for (i = 0; i < seq.videoTracks.numTracks; i++) for (j = 0; j < seq.videoTracks[i].clips.numItems; j++) { c = seq.videoTracks[i].clips[j]; if (fc_mine(c) && c.start.seconds < Number(to) - 0.01 && c.end.seconds > Number(from) + 0.01) out.push([i, c.start.seconds, c.end.seconds, encodeURIComponent(c.name)].join("\t")); }
        return "OK|" + out.join("\n");
    } catch (e) { return fc_err(e); }
}
// tira so estas. rows: faixa e inicio, uma por linha
// as legendas do ForeverCaption que a pessoa selecionou
function fc_capSel() {
    try {
        var seq = app.project.activeSequence, out = [], i, j, c, on; if (!seq) return "ERR|Abra uma sequência na timeline primeiro";
        for (i = 0; i < seq.videoTracks.numTracks; i++) for (j = 0; j < seq.videoTracks[i].clips.numItems; j++) { c = seq.videoTracks[i].clips[j]; if (!fc_mine(c)) continue; on = false; try { on = c.isSelected(); } catch (e1) {} if (on) out.push([i, c.start.seconds, c.end.seconds, encodeURIComponent(c.name)].join("\t")); }
        return "OK|" + out.join("\n");
    } catch (e) { return fc_err(e); }
}
// a legenda trocada volta selecionada: da para experimentar outro estilo em seguida
function fc_capPick(rows) {
    try {
        var seq = app.project.activeSequence, L = String(rows).split("\n"), n = 0, i, j, c, C;
        for (i = 0; i < L.length; i++) { c = L[i].split("\t"); C = seq.videoTracks[Number(c[0])].clips; for (j = 0; j < C.numItems; j++) if (fc_mine(C[j]) && Math.abs(C[j].start.seconds - Number(c[1])) < 0.03) { C[j].setSelected(true, true); n++; break; } }
        return "OK|" + n;
    } catch (e) { return fc_err(e); }
}
function fc_capDrop(rows) {
    try {
        var seq = app.project.activeSequence, L = String(rows).split("\n"), W = {}, n = 0, i, j, k, c, C;
        for (i = 0; i < L.length; i++) { c = L[i].split("\t"); (W[c[0]] = W[c[0]] || []).push(Number(c[1])); }
        for (k in W) if (W.hasOwnProperty(k)) { C = seq.videoTracks[Number(k)].clips; for (j = C.numItems - 1; j >= 0; j--) if (fc_mine(C[j])) for (i = 0; i < W[k].length; i++) if (Math.abs(C[j].start.seconds - W[k][i]) < 0.002) { C[j].remove(false, false); n++; break; } }
        return "OK|" + n;
    } catch (e) { return fc_err(e); }
}
// as faixas onde as outras legendas ja estao
function fc_capBase(base, need) {
    try { var seq = app.project.activeSequence; if (seq.videoTracks.numTracks < Number(base) + Number(need)) return "ERR|A faixa das legendas não está mais lá"; return "OK|" + Number(base) + "\t" + seq.timebase; } catch (e) { return fc_err(e); }
}
// tira so a legenda que comeca neste instante, nesta faixa
function fc_capUndo(track, a) {
    try {
        var seq = app.project.activeSequence, C = seq.videoTracks[Number(track)].clips, f = Number(seq.timebase) / 254016000000 * 1.5;
        for (var j = C.numItems - 1; j >= 0; j--) if (fc_mine(C[j]) && Math.abs(C[j].start.seconds - Number(a)) < f) { C[j].remove(false, false); return "OK|1"; }
        return "OK|0";
    } catch (e) { return fc_err(e); }
}
function fc_busy(tr, from, to) {
    try { if (tr.isLocked()) return true; } catch (e) {}
    for (var j = 0; j < tr.clips.numItems; j++) { var c = tr.clips[j]; if (c.start.seconds < to && c.end.seconds > from) return true; }
    return false;
}
// acha `need` faixas de video livres no trecho, acima de tudo que ja aparece nele; se faltar, cria no topo
function fc_capTracks(from, to, need) {
    try {
        var seq = app.project.activeSequence, n = seq.videoTracks.numTracks, base = n; from = Number(from); to = Number(to); need = Number(need);
        while (base > 0 && !fc_busy(seq.videoTracks[base - 1], from, to) && !fc_foe(seq.videoTracks[base - 1], 0, to - from < 30 ? to - from : 30)) base--;
        if (base === 0) base = n > need ? 1 : 0;
        var miss = need - (n - base);
        if (miss > 0) {
            app.enableQE(); var q = qe.project.getActiveSequence();
            for (var i = 0; i < miss; i++) q.addTracks(1, seq.videoTracks.numTracks, 0);
            if (seq.videoTracks.numTracks < base + need) return "ERR|O Premiere não criou a faixa para as legendas. Crie uma faixa de vídeo vazia no topo e tente de novo";
        }
        return "OK|" + base + "\t" + seq.timebase;
    } catch (e) { return fc_err(e); }
}
function fc_capRead(c) { // o texto que o Premiere diz ter no clipe
    try { for (var i = 0; i < c.components.numItems; i++) { var P = c.components[i].properties; if (/ADBE Text$/.test(String(c.components[i].matchName)) && P.numItems) return String(P[0].getValue()); for (var j = 0; j < P.numItems; j++) if (/source text|texto de origem|texto origem|texto fonte/i.test(P[j].displayName)) return String(P[j].getValue()); } } catch (e) {}
    return "";
}
// ha clipe da pessoa (ou faixa trancada) neste trecho?
function fc_foe(tr, from, to) {
    try { if (tr.isLocked()) return true; } catch (e) {}
    for (var j = 0; j < tr.clips.numItems; j++) { var c = tr.clips[j]; if (!fc_mine(c) && c.start.seconds < to && c.end.seconds > from) return true; }
    return false;
}
// o clipe que comeca neste instante nesta faixa
function fc_at(tr, sec, tol) {
    for (var j = tr.clips.numItems - 1; j >= 0; j--) if (Math.abs(tr.clips[j].start.seconds - sec) < tol) return tr.clips[j];
    return null;
}
// jeitos de dizer o instante da entrada e de encurtar; guarda o que este Premiere obedeceu
var FC_IN = 0, FC_END = 0;
function fc_when(way, ticks) { var t = new Time(); if (way === 1) { t.seconds = ticks / 254016000000; return t; } t.ticks = String(ticks); return way === 2 ? t : t.ticks; }
function fc_cut(way, c, s, e) {
    var t;
    if (way === 0) c.end = fc_time(e);
    else if (way === 1) { t = new Time(); t.seconds = e / 254016000000; c.end = t; }
    else { t = new Time(); t.seconds = c.inPoint.seconds + (e - s) / 254016000000; c.outPoint = t; }
}
// poe um template na faixa. aeText so vale para template feito no After Effects
// O Premiere ja respondeu uma coisa e fez outra: o clipe e sempre procurado na faixa, nunca pela resposta do importMGT.
// O comeco da sequencia tambem tem que estar livre nesta faixa: e onde o clipe cai quando o instante nao e entendido.
// quick = "1": a faixa ja foi conferida e so o comeco do texto e lido de volta
// -> texto lido, inicio, fim, duracao de fabrica, tempo da importacao, tempo do resto (0,001 s), jeitos usados
// has = { seq, tr, tb } ja buscados: pedir a sequencia de novo depois de cada mudanca e caro no Premiere
function fc_capPut(file, a, b, track, name, aeText, room, quick, has) {
    var c = null;
    try {
        var z0 = new Date().getTime(), seq = has ? has.seq : app.project.activeSequence, tr = has ? has.tr : seq.videoTracks[Number(track)], tb = has ? has.tb : Number(seq.timebase) || 1, T = 254016000000, w, why = "";
        var s = Math.round(Number(a) * T / tb) * tb, e = Math.max(s + tb, Math.round(Number(b) * T / tb) * tb), tol = tb * 1.5 / T, at = s / T;
        if (!tr || quick !== "1" && (fc_busy(tr, at + tol, at + Number(room)) || fc_foe(tr, 0, Number(room)))) return "ERR|A faixa das legendas não está mais livre";
        var f = new File(file); if (!f.exists) return "ERR|Não achei a cópia do template";
        var t0 = new Date().getTime(), i0 = FC_IN, k;
        for (k = 0; k < 3 && !c; k++) {
            w = (i0 + k) % 3; var ret = null;
            try { ret = seq.importMGT(f.fsName, fc_when(w, s), Number(track), 0); } catch (e0) { why += " entrada " + w + ": " + e0.message; }
            c = fc_at(tr, at, tol);
            if (c && fc_mine(c) && c.name !== FC_MARK + name) c = null; // e a legenda anterior, nao a nova
            if (c) { FC_IN = w; break; }
            var lost = at > tol ? fc_at(tr, 0, tol) : null;
            if (lost && (!fc_mine(lost) || lost.name === FC_MARK + name)) { lost.name = FC_MARK + name; lost.remove(false, false); why += " entrada " + w + ": caiu no começo"; }
            else if (!ret) return "ERR|O Premiere não aceitou o template" + why;
            else why += " entrada " + w + ": não apareceu na faixa";
        }
        if (!c) return "ERR|O Premiere não colocou a legenda no ponto certo:" + why;
        var t1 = new Date().getTime(), full = c.end.seconds - c.start.seconds, e1 = FC_END, fine = false;
        if (c.name !== FC_MARK + name) c.name = FC_MARK + name; // a copia ja vem com nome e duracao: mexer so se precisar
        fine = Math.abs(c.end.seconds - e / T) < tol / 3;
        for (k = 0; k < 3 && !fine; k++) {
            w = (e1 + k) % 3; try { fc_cut(w, c, s, e); } catch (e4) { why += " corte " + w + ": " + e4.message; }
            var c2 = fc_at(tr, at, tol); fine = !!c2 && fc_mine(c2) && Math.abs(c2.end.seconds - e / T) < tol;
            if (fine) { c = c2; FC_END = w; } else { why += " corte " + w + ": " + c.start.seconds.toFixed(2) + " a " + c.end.seconds.toFixed(2); if (!c2) { if (fc_mine(c)) c.remove(false, false); FC_END = (w + 1) % 3; return "ERR|O Premiere tirou a legenda do lugar ao cortar:" + why; } }
        }
        if (!fine) { c.remove(false, false); return "ERR|O Premiere não deixou cortar a legenda no tempo da fala:" + why; }
        if (aeText) {
            var ok = false, m = c.getMGTComponent();
            for (k = 0; m && k < m.properties.numItems && !ok; k++) {
                var v = m.properties[k].getValue(); if (typeof v !== "string" || v.indexOf("textEditValue") < 0) continue;
                var q = aeText.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
                v = v.replace(/("textEditValue"\s*:\s*)"(\\.|[^"\\])*"/, function (x, h) { return h + '"' + q + '"'; }).replace(/("fontTextRunLength"\s*:\s*)\[[^\]]*\]/, function (x, h) { return h + "[" + aeText.length + "]"; });
                m.properties[k].setValue(v, true); ok = true;
            }
            if (!ok) { c.remove(false, false); return "ERR|Esse template não tem um texto que dê para trocar"; }
        }
        return "OK|" + [encodeURIComponent(aeText ? "" : quick === "1" ? fc_capRead(c).slice(0, 4) : fc_capRead(c).slice(0, 4000)), c.start.seconds, c.end.seconds, full, t1 - t0, new Date().getTime() - t1 + t0 - z0, encodeURIComponent("entrada " + FC_IN + " corte " + FC_END + (why ? " (" + why + ")" : ""))].join("\t");
    } catch (err) { try { if (c && fc_mine(c)) c.remove(false, false); } catch (e3) {} return fc_err(err); }
}
// varias legendas numa chamada so. Para depois de `ms` para o painel mostrar o andamento e poder cancelar.
// rows: uma por linha, campos com encodeURIComponent separados por tab: arquivo, inicio, fim, faixa, nome, texto do After
// -> tempo total e da conferencia (0,001 s); depois uma linha por legenda tentada: 1 + resposta do fc_capPut, ou 0 + erro
function fc_capMany(rows, room, ms) {
    try {
        var seq = app.project.activeSequence, L = String(rows).split("\n"), R = [], out = [], span = {}, i, j, k, t0 = new Date().getTime();
        for (i = 0; i < L.length; i++) {
            var c = L[i].split("\t"); for (j = 0; j < c.length; j++) c[j] = decodeURIComponent(c[j]); R.push(c); k = c[3];
            if (!span[k]) span[k] = [Number(c[1]), Number(c[2])]; else span[k] = [Math.min(span[k][0], Number(c[1])), Math.max(span[k][1], Number(c[2]))];
        }
        // nada da pessoa pode estar no caminho, contando a duracao de fabrica do template
        for (k in span) if (span.hasOwnProperty(k)) {
            var tr = seq.videoTracks[Number(k)]; if (!tr) return "ERR|A faixa das legendas não está mais livre";
            if (fc_foe(tr, 0, Number(room))) return "ERR|A faixa das legendas não está mais livre";
            for (j = 0; j < tr.clips.numItems; j++) { var q = tr.clips[j]; if (q.start.seconds < span[k][1] + Number(room) && q.end.seconds > span[k][0] + 0.05 && (!fc_mine(q) || q.start.seconds > span[k][0] + 0.05)) return "ERR|A faixa das legendas não está mais livre"; }
        }
        var TR = {}, tb = Number(seq.timebase) || 1, t9 = new Date().getTime() - t0; for (k in span) if (span.hasOwnProperty(k)) TR[k] = seq.videoTracks[Number(k)];
        for (i = 0; i < R.length; i++) {
            c = R[i]; var r = fc_capPut(c[0], c[1], c[2], c[3], c[4], c[5], room, "1", { seq: seq, tr: TR[c[3]], tb: tb });
            out.push(r.indexOf("OK|") === 0 ? "1\t" + r.slice(3) : "0\t" + encodeURIComponent(r.slice(4)));
            if (r.indexOf("OK|") !== 0 || new Date().getTime() - t0 > Number(ms)) break;
        }
        return "OK|" + (new Date().getTime() - t0) + " " + t9 + "\n" + out.join("\n");
    } catch (err) { return fc_err(err); }
}
