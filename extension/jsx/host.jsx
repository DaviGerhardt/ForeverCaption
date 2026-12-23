// ForeverCaption - by revmpt
// Lado do Premiere (ExtendScript, ES3). Nesta fase so le o que o painel precisa saber:
// ler a timeline e aplicar legendas entram depois dos testes no Premiere.

function fc_ping() { return "OK|" + app.version; }

function fc_projectPath() {
    try { return "OK|" + (app.project ? app.project.path : ""); }
    catch (e) { return "ERR|" + (e && e.message ? e.message : String(e)); }
}
