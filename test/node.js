// Sobe os modulos do painel no Node, com pastas de mentira. usado pelos testes
const os = require('os'), fs = require('fs'), path = require('path');
module.exports = function (home) {
  home = home || fs.mkdtempSync(path.join(os.tmpdir(), 'fcap-')); const EXT = process.env.FC_EXT || path.join(__dirname, '..', 'extension');
  process.env.APPDATA = home; process.env.LOCALAPPDATA = home; const ev = {};
  global.window = { require, addEventListener: (n, f) => { (ev[n] = ev[n] || []).push(f); }, __adobe_cep__: { getSystemPath: (k) => 'file://' + (process.platform === 'win32' ? '/' : '') + (k === 'extension' ? EXT : home).replace(/\\/g, '/'), evalScript() {}, registerKeyEventsInterest() {} } };
  global.document = { addEventListener() {} }; global.location = { pathname: '/x' };
  const L = (f) => require(path.join(EXT, 'js', f)); L('core.js'); window.FC_TEXT = L('text.js'); window.FC_SOUND = L('sound.js'); window.FC_VALORANT = L('valorant.js'); L('store.js'); L('engine.js'); L('updater.js');
  return Object.assign(window.FC, { HOME: home, fire: (n) => (ev[n] || []).forEach((f) => f()) });
};
