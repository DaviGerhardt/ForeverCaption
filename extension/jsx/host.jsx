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
function fc_scan() {
    try {
        var seq = app.project ? app.project.activeSequence : null;
        if (!seq) return "ERR|Abra uma sequência na timeline primeiro";
        var from = -1, to = -1, mode = "", audio = false, i, j, c, tr;
        var sel = [];
        try { sel = seq.getSelection() || []; } catch (e1) {}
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
