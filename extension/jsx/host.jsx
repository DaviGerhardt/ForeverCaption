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
            var a, b;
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

// quantas legendas do ForeverCaption ja estao neste trecho
function fc_capOld(from, to) {
    try {
        var seq = app.project.activeSequence, n = 0, i, j, c; if (!seq) return "ERR|Abra uma sequência na timeline primeiro";
        for (i = 0; i < seq.videoTracks.numTracks; i++) for (j = 0; j < seq.videoTracks[i].clips.numItems; j++) { c = seq.videoTracks[i].clips[j]; if (fc_mine(c) && c.start.seconds < Number(to) && c.end.seconds > Number(from)) n++; }
        return "OK|" + n;
    } catch (e) { return fc_err(e); }
}
// tira as legendas do ForeverCaption deste trecho
function fc_capRemove(from, to) {
    try {
        var seq = app.project.activeSequence, n = 0, i, j, c;
        for (i = 0; i < seq.videoTracks.numTracks; i++) for (j = seq.videoTracks[i].clips.numItems - 1; j >= 0; j--) { c = seq.videoTracks[i].clips[j]; if (fc_mine(c) && c.start.seconds < Number(to) && c.end.seconds > Number(from)) { c.remove(false, false); n++; } }
        return "OK|" + n;
    } catch (e) { return fc_err(e); }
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
        while (base > 0 && !fc_busy(seq.videoTracks[base - 1], from, to)) base--;
        if (base === 0) base = n > need ? 1 : 0;
        var miss = need - (n - base);
        if (miss > 0) {
            app.enableQE(); var q = qe.project.getActiveSequence();
            for (var i = 0; i < miss; i++) q.addTracks(1, seq.videoTracks.numTracks, 0);
            if (seq.videoTracks.numTracks < base + need) return "ERR|O Premiere não criou a faixa para as legendas. Crie uma faixa de vídeo vazia no topo e tente de novo";
        }
        return "OK|" + base;
    } catch (e) { return fc_err(e); }
}
function fc_capRead(c) { // o texto que o Premiere diz ter no clipe
    try { for (var i = 0; i < c.components.numItems; i++) { var P = c.components[i].properties; for (var j = 0; j < P.numItems; j++) if (/source text|texto de origem|texto origem|texto fonte/i.test(P[j].displayName)) return String(P[j].getValue()); } } catch (e) {}
    return "";
}
// poe um template na faixa. aeText so vale para template feito no After Effects
// -> texto lido, inicio, fim, duracao de fabrica
function fc_capPut(file, a, b, track, name, label, aeText, room) {
    var c = null;
    try {
        var seq = app.project.activeSequence, tr = seq.videoTracks[Number(track)], tb = Number(seq.timebase) || 1, T = 254016000000;
        var s = Math.round(Number(a) * T / tb) * tb, e = Math.max(s + tb, Math.round(Number(b) * T / tb) * tb);
        if (!tr || fc_busy(tr, (s + tb * 1.5) / T, s / T + Number(room))) return "ERR|A faixa das legendas não está mais livre";
        var f = new File(file); if (!f.exists) return "ERR|Não achei a cópia do template";
        c = seq.importMGT(f.fsName, String(s), Number(track), 0);
        if (!c) { for (var i = 0; i < tr.clips.numItems; i++) if (Math.abs(Number(tr.clips[i].start.ticks) - s) < tb) c = tr.clips[i]; }
        if (!c) return "ERR|O Premiere não aceitou o template";
        c.name = FC_MARK + name;
        var full = c.end.seconds - c.start.seconds;
        c.end = fc_time(e);
        if (aeText) {
            var ok = false, m = c.getMGTComponent();
            for (var k = 0; m && k < m.properties.numItems && !ok; k++) {
                var v = m.properties[k].getValue(); if (typeof v !== "string" || v.indexOf("textEditValue") < 0) continue;
                var q = aeText.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
                v = v.replace(/("textEditValue"\s*:\s*)"(\\.|[^"\\])*"/, function (x, h) { return h + '"' + q + '"'; }).replace(/("fontTextRunLength"\s*:\s*)\[[^\]]*\]/, function (x, h) { return h + "[" + aeText.length + "]"; });
                m.properties[k].setValue(v, true); ok = true;
            }
            if (!ok) { c.remove(false, false); return "ERR|Esse template não tem um texto que dê para trocar"; }
        }
        try { c.projectItem.setColorLabel(Number(label)); } catch (e2) {}
        return "OK|" + [encodeURIComponent(aeText ? aeText : fc_capRead(c).slice(0, 4000)), c.start.seconds, c.end.seconds, full].join("\t");
    } catch (err) { try { if (c && fc_mine(c)) c.remove(false, false); } catch (e3) {} return fc_err(err); }
}
