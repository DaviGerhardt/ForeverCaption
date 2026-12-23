// ForeverCaption - by revmpt
// Pacote Valorant. "hint" vai como dica para o Whisper (ele aceita pouca coisa por vez), o resto
// serve para conferir o que ele escreveu.
//   sure:  grafias que so podem ser aquele termo -> corrige sozinho
//   maybe: palavras que existem em portugues -> so sublinha e sugere
(function (root) {
  'use strict';
  const V = {
    hint: ['Sage', 'Jett', 'Reyna', 'Raze', 'Omen', 'Sova', 'Killjoy', 'Cypher', 'Clove', 'Phoenix', 'Vandal', 'Phantom', 'Operator', 'Sheriff', 'Spike', 'Haven', 'Ascent', 'Bind', 'clutch', 'ace', 'eco', 'ult', 'smoke', 'flash', 'rush', 'push', 'bait', 'whiff', 'one tap', 'headshot'],
    terms: [
      'Astra', 'Breach', 'Brimstone', 'Chamber', 'Clove', 'Cypher', 'Deadlock', 'Fade', 'Gekko', 'Harbor', 'Iso', 'Jett', 'KAY/O', 'Killjoy', 'Neon', 'Omen', 'Phoenix', 'Raze', 'Reyna', 'Sage', 'Skye', 'Sova', 'Tejo', 'Veto', 'Viper', 'Vyse', 'Waylay', 'Yoru',
      'Abyss', 'Ascent', 'Bind', 'Breeze', 'Corrode', 'Fracture', 'Haven', 'Icebox', 'Lotus', 'Pearl', 'Split', 'Sunset',
      'Ares', 'Bucky', 'Bulldog', 'Classic', 'Frenzy', 'Ghost', 'Guardian', 'Judge', 'Marshal', 'Odin', 'Operator', 'Outlaw', 'Phantom', 'Sheriff', 'Shorty', 'Spectre', 'Stinger', 'Vandal',
      'Radiante', 'Imortal', 'Ascendente', 'Diamante', 'Platina', 'Riot', 'Valorant', 'Vava', 'smurf', 'boosted', 'elo', 'ranked', 'unrated', 'deathmatch', 'premier',
      'ace', 'aim', 'anchor', 'anti-eco', 'bait', 'baitar', 'bang', 'bonus', 'buff', 'bugado', 'burst', 'call', 'callar', 'camp', 'camper', 'carregar', 'clutch', 'clutchar', 'comms', 'crosshair', 'defuse', 'defusar', 'default', 'dash', 'double', 'drone', 'dropar', 'drop', 'duelista', 'eco', 'entry', 'fake', 'fakear', 'flank', 'flankar', 'flash', 'flashar', 'flick', 'force', 'full buy', 'gank', 'ghostar', 'half', 'headshot', 'heaven', 'hell', 'hit', 'hook', 'HS', 'info', 'IGL', 'insta', 'jiggle', 'kill', 'kit', 'knife', 'lag', 'leaver', 'link', 'lineup', 'long', 'lurk', 'lurkar', 'main', 'match point', 'meta', 'mid', 'molly', 'nerf', 'noob', 'off angle', 'one tap', 'one shot', 'op', 'overtime', 'parede', 'peek', 'peekar', 'ping', 'pistol', 'pixel', 'pixelada', 'plant', 'plantar', 'prefire', 'push', 'pushar', 'quad', 'rage', 'recon', 'res', 'ressar', 'retake', 'rez', 'rotação', 'rotar', 'round', 'rush', 'rushar', 'save', 'savar', 'shield', 'site', 'skin', 'slow', 'smoke', 'smokar', 'spam', 'spawn', 'spike', 'spray', 'sprayar', 'stun', 'stunar', 'swing', 'swingar', 'tag', 'tap', 'team kill', 'throw', 'throwar', 'tilt', 'tiltar', 'tiltado', 'timing', 'top frag', 'trade', 'tradar', 'trip', 'triple', 'ult', 'ultar', 'ultimate', 'wallbang', 'whiff', 'whiffar', 'zoar',
      'mano', 'mn', 'véi', 'véio', 'pô', 'tlgd', 'tmj', 'mds', 'bora', 'partiu', 'trollar', 'trollando', 'GG', 'GGWP', 'EZ', 'FF', 'AFK', 'nice', 'nice try', 'let\'s go', 'bagre', 'bala', 'balaço', 'capa', 'capudo', 'cagado', 'na maldade', 'amassar', 'amassei', 'tankar', 'farmar', 'cria', 'brabo', 'braba', 'insano', 'slk', 'deu ruim', 'deu bom',
    ],
    sure: { seige: 'Sage', seidge: 'Sage', seidji: 'Sage', jeti: 'Jett', reina: 'Reyna', kiljoy: 'Killjoy', 'kill joy': 'Killjoy', 'quil joy': 'Killjoy', saifer: 'Cypher', cifer: 'Cypher', brimstom: 'Brimstone', geko: 'Gekko', 'ge ko': 'Gekko', chambers: 'Chamber', vandau: 'Vandal', phanton: 'Phantom', fantom: 'Phantom', sherif: 'Sheriff', 'hs': 'HS', cluti: 'clutch', clutche: 'clutch', cleti: 'clutch', smouke: 'smoke', esmoke: 'smoke', ismouque: 'smoke', smok: 'smoke', valorante: 'Valorant', 'valorã': 'Valorant', riteique: 'retake', reteique: 'retake', ueifi: 'whiff', uifi: 'whiff', wiff: 'whiff', wif: 'whiff', 'one tape': 'one tap', 'uan tap': 'one tap', 'head shot': 'headshot', 'redi chot': 'headshot', espaique: 'spike', spaik: 'spike', 'ice box': 'Icebox', reven: 'Haven', heiven: 'Haven', acent: 'Ascent',  },
    maybe: { 'xerife': 'Sheriff', 'fênix': 'Phoenix', 'útil': 'ult', 'jet': 'Jett', 'reis': 'Raze', 'homem': 'Omen', 'pique': 'peek', 'beite': 'bait', 'beiti': 'bait', 'eis': 'ace', 'molho': 'molly', 'mole': 'molly' },
  };
  root.FC_VALORANT = V; if (typeof module !== 'undefined' && module.exports) module.exports = V; // no Premiere os dois existem
})(typeof window !== 'undefined' ? window : globalThis);
