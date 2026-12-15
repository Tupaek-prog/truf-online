// Smoke test: 1 pemain acak + 3 komputer memainkan satu pertandingan penuh lewat WebSocket
const WebSocket = require('ws'), srv = require('./server'), E = require('./public/engine.js');
srv.listen(0, () => {
  const ws = new WebSocket('ws://localhost:' + srv.address().port); let started = false, lastKey = '';
  const send = o => ws.send(JSON.stringify(o)), fail = m => { console.error('GAGAL:', m); process.exit(1) };
  setTimeout(() => fail('timeout'), 90000);
  ws.on('open', () => send({ t: 'join', room: 'TEST', name: 'Tes', pid: 'p1' }));
  ws.on('message', raw => {
    const m = JSON.parse(raw); if (m.t == 'err') fail(m.m); if (m.t != 'state') return;
    const v = m.v, g = v.g, me = v.me;
    if (!g) { if (!started) { started = true; send({ t: 'addbot' }); setTimeout(() => send({ t: 'start' }), 50) } return }
    const key = JSON.stringify([g.phase, g.round, g.turn, g.hand.length, g.pb, g.fb, g.log.length]); if (key == lastKey) return; lastKey = key;
    if (g.phase == 'bid' && !g.pb[me]) { const c = g.hand[Math.random() * g.hand.length | 0]; const same = g.hand.filter(x => E.cs(x) == E.cs(c) && E.bv(x) <= 3).slice(0, 2); send({ t: 'bid', cards: same.length ? same : [c] }) }
    else if (g.phase == 'adjust' && g.bw == me) send({ t: 'adj', d: Math.random() < .5 ? 1 : -1 });
    else if (g.phase == 'play' && g.turn == me) send({ t: 'play', c: g.legal[Math.random() * g.legal.length | 0] });
    else if (g.phase == 'end') {
      const L = g.log[g.log.length - 1]; if (L.w.reduce((a, b) => a + b, 0) != 13) fail('total trik salah');
      if (g.last && g.last.tc.some(c => c < 0)) {} // buangan tertutup boleh ada
      console.log('game', g.round + 1, 'T', L.T, 'tawar', L.b.join(','), 'dapat', L.w.join(','), 'skor', L.d.join(','), '| total', g.tot.join(','));
      if (g.over) { console.log('OK: pertandingan selesai setelah', g.round + 1, 'game'); process.exit(0) }
      send({ t: 'next' });
    }
  });
});
