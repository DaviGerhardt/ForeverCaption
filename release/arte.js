// Desenha as imagens do instalador (logo e botao apertando) a partir do logo do painel.
// node release/arte.js   (precisa do Playwright e do ImageMagick)
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const OUT = path.join(__dirname, 'setup'), ANIM = path.join(OUT, 'anim'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'arte-')), N = 60;
const conv = (a) => execFileSync('convert', a);
// O logo: balao de fala com legendas que vao aparecendo. t = 0..1 na animacao, -1 = parado
const LINES = [[11, 15.5, 8], [26, 15.5, 3], [11, 23.5, 3], [21, 23.5, 8]];
const clamp = (x) => Math.max(0, Math.min(1, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
function logo(t) {
  const n = (x) => +x.toFixed(2), bars = LINES.map(([x, y, w], i) => { const k = t < 0 ? 1 : t > 0.8 ? 1 - ease((t - 0.8) / 0.19) : ease((t - 0.03 - i * 0.13) / 0.24); return k < 0.02 ? '' : `<path fill="none" stroke="#fff" stroke-opacity="${n(Math.min(1, k * 1.6))}" stroke-width="4" stroke-linecap="round" d="M${x} ${y}h${n(w * k)}"/>`; }).join('');
  return '<path fill="url(#lg)" d="M11 5h18a9 9 0 0 1 9 9v9a9 9 0 0 1-9 9H18l-8 6v-6.500A9 9 0 0 1 2 23v-9a9 9 0 0 1 9-9z"/>' + bars;
}
const defs = '<linearGradient id="lg" x2="1" y2="1"><stop stop-color="#8fd0ff"/><stop offset=".5" stop-color="#7d9bff"/><stop offset="1" stop-color="#7a5cf5"/></linearGradient>';
const art = (t) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 1 40 40" width="100%" height="100%"><defs>${defs}</defs>${logo(t)}</svg>`;
(async () => {
  fs.mkdirSync(ANIM, { recursive: true }); fs.readdirSync(ANIM).forEach((f) => /\.bmp$/.test(f) && fs.unlinkSync(path.join(ANIM, f)));
  // o mesmo logo no painel
  const ix = path.join(__dirname, '../extension/index.html'), H0 = fs.readFileSync(ix, 'utf8');
  fs.writeFileSync(ix, H0.replace(/<!--logo-->[\s\S]*<!--\/logo-->/, '<!--logo--><defs>' + defs + '</defs><symbol id="logo" viewBox="0 0 40 40">' + logo(-1) + '</symbol><!--/logo-->'));
  const b = await chromium.launch(), pg = await b.newPage();
  const shot = async (W, H, body, out, clear) => { await pg.setViewportSize({ width: W, height: H }); await pg.setContent(`<style>*{margin:0;box-sizing:border-box}body{width:${W}px;height:${H}px;overflow:hidden;font-family:'Segoe UI',Inter,sans-serif}</style>` + body); await pg.screenshot({ path: out, omitBackground: !!clear }); };
  const bmp = (png, out) => conv([png, '-background', '#2b2b2b', '-flatten', '-type', 'TrueColor', '-define', 'bmp:format=bmp3', 'BMP3:' + out]);
  const side = (W, H, t) => { const s = Math.round(W * 0.5); return `<div style="position:relative;width:${W}px;height:${H}px;background:radial-gradient(circle at 50% 38%,#1c2540,#11141d 58%,#0e1015)"><div style="position:absolute;left:${(W - s) / 2}px;top:${H * 0.25}px;width:${s}px;height:${s}px">${art(t)}</div><div style="position:absolute;left:0;right:0;top:${H * 0.585}px;text-align:center;color:#f2f4f8;font-weight:700;font-size:${W * 0.107}px;letter-spacing:-.01em">ForeverCaption</div><div style="position:absolute;left:0;right:0;top:${H * 0.655}px;text-align:center;color:#98a0b0;font-size:${W * 0.062}px">by revmpt</div></div>`; };
  const small = (S, t) => `<div style="width:${S}px;height:${S}px;padding:${S * 0.045}px"><div style="width:100%;height:100%;border-radius:${S * 0.2}px;background:linear-gradient(#1a2033,#0f1116);padding:${S * 0.11}px">${art(t)}</div></div>`;
  const t = path.join(TMP, 't.png');
  for (const [W, H] of [[164, 314], [205, 392], [246, 471], [287, 549], [328, 628], [410, 785]]) { await shot(W, H, side(W, H, -1), t); bmp(t, path.join(OUT, `wizard-${W}.bmp`)); }
  for (const S of [55, 69, 82, 96, 110, 138]) { await shot(S, S, small(S, -1), t, true); bmp(t, path.join(OUT, `small-${S}.bmp`)); }
  for (let i = 0; i < N; i++) {
    const n = String(i).padStart(2, '0');
    for (const [W, H] of [[164, 314], [246, 471], [328, 628]]) { await shot(W, H, side(W, H, i / N), t); const s = Math.round(W * 0.5) + 1, x0 = Math.floor((W - s + 1) / 2), y0 = Math.floor(H * 0.25); conv([t, '-crop', `${s}x${s}+${x0}+${y0}`, '+repage', '-type', 'TrueColor', '-define', 'bmp:format=bmp3', 'BMP3:' + path.join(ANIM, `w${W}-${n}.bmp`)]); }
    for (const S of [55, 82, 110]) { await shot(S, S, small(S, i / N), t, true); bmp(t, path.join(ANIM, `s${S}-${n}.bmp`)); }
  }
  const pngs = []; for (const S of [16, 24, 32, 48, 64, 128, 256]) { const f = path.join(TMP, S + '.png'); await shot(S, S, small(S, -1), f, true); pngs.push(f); }
  conv(pngs.concat(path.join(OUT, 'icon.ico'))); await b.close(); console.log('ok');
})();
