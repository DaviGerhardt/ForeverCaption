// ForeverCaption - by revmpt
// Ponte com a timeline. `ready` fica falso ate os testes no Premiere: ler o audio do clipe ou do I/O e
// colocar as legendas entram aqui, sem mexer no resto do painel.
//   capture() -> { tracks: [{ id, pcm, t0 }], from, to }
//   apply(captions, styles) -> { count }
(function () {
  'use strict';
  const FC = window.FC, S = window.FC_SOUND;
  const MAX = 700 * 1048576;
  // enquanto isso: o som vem de arquivos escolhidos pela pessoa, um arquivo por faixa
  async function fromFiles(files) {
    const tracks = []; let end = 0;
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
      tracks.push({ id: 'A' + (i + 1), pcm: pcm, t0: 0, name: f.name.replace(/\.[^.]+$/, '') }); end = Math.max(end, pcm.length / S.RATE);
    }
    return { tracks: tracks, from: 0, to: end };
  }
  FC.timeline = { ready: false, fromFiles: fromFiles };
})();
