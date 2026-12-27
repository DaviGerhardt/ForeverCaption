// ForeverCaption - by revmpt
// Ponte com a timeline. `ready` fica falso ate os testes no Premiere: ler o audio do clipe ou do I/O e
// colocar as legendas entram aqui, sem mexer no resto do painel.
//   capture() -> { tracks: [{ id, pcm, t0 }], from, to }
//   apply(captions, styles) -> { count }
(function () {
  'use strict';
  const FC = window.FC, S = window.FC_SOUND;
  const MAX = 700 * 1048576;
  // Qual pessoa e este arquivo? Pelo nome dele, nunca pela ordem: "eu2.mp3" e a mesma pessoa de "eu.mp3".
  // tracks = as faixas ja conhecidas { A1: { n, f } }; -> ['A2', 'A1', ...] na ordem dos arquivos
  function match(names, tracks) {
    const full = function (n) { return String(n || '').trim().toLowerCase(); }, base = function (n) { return full(n).replace(/[\s_()\-.]*\d*[\s_()\-.]*$/, ''); };
    const out = names.map(function () { return ''; }), used = {}, ids = Object.keys(tracks);
    [full, base].forEach(function (key) {
      names.forEach(function (n, i) {
        const k = key(n); if (out[i] || !k || names.filter(function (m) { return key(m) === k; }).length > 1) return; // "faixa 1" e "faixa 2": pessoas diferentes
        const id = ids.find(function (d) { return !used[d] && (key(tracks[d].f) === k || key(tracks[d].n) === k); });
        if (id) { out[i] = id; used[id] = 1; }
      });
    });
    let n = 1; return out.map(function (id) { if (id) return id; while (used['A' + n] || tracks['A' + n]) n++; used['A' + n] = 1; return 'A' + n; });
  }
  // enquanto isso: o som vem de arquivos escolhidos pela pessoa, um arquivo por faixa
  async function fromFiles(files) {
    const tracks = [], name = function (f) { return f.name.replace(/\.[^.]+$/, ''); }, ids = match(Array.from(files).map(name), FC.config.tracks); let end = 0;
    for (let i = 0; i < files.length; i++) {
      const f = files[i]; if (f.size > MAX) throw new Error('“' + f.name + '” é grande demais para o teste');
      const ab = await f.arrayBuffer(), u = new Uint8Array(ab); let pcm;
      if (u[0] === 82 && u[1] === 73 && u[8] === 87) pcm = S.readWav(u);
      else {
        const cx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 16000, 16000); let b;
        try { b = await cx.decodeAudioData(ab); } catch (e) { throw new Error('não consegui abrir “' + f.name + '”, tente em WAV ou MP3'); }
        pcm = new Float32Array(b.length); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let k = 0; k < d.length; k++) pcm[k] += d[k] / b.numberOfChannels; }
        pcm = S.resample(pcm, b.sampleRate);
      }
      tracks.push({ id: ids[i], pcm: pcm, t0: 0, name: name(f) }); end = Math.max(end, pcm.length / S.RATE);
    }
    return { tracks: tracks, from: 0, to: end };
  }
  FC.timeline = { ready: false, fromFiles: fromFiles, match: match };
})();
