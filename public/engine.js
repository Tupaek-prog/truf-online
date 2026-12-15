// Mesin permainan Truf (dipakai server Node dan juga mode offline di browser).
// Aturan mengikuti video: tawaran dari kartu 1 kembang, truf = kembang tawaran tertinggi,
// total 13 -> penawar tertinggi pilih +1/-1 untuk semua, kartu non-kembang tertutup, skor Atas/Bawah.
(function (root) {
  const cs = c => c / 13 | 0, cr = c => c % 13;
  const bv = c => { const r = cr(c); return r <= 8 ? r + 2 : r == 12 ? 1 : 0 }; // 2-10 = nilai, As = 1, J/Q/K = 0
  const ROUNDS = 5;
  const AVATARS = ['🕴️', '🕵️', '🎩', '🤵', '🦊', '🐺', '🦅', '🐍', '🃏', '👑', '💼', '🥃', '🎭', '🦁', '🐲', '🧛'];
  // suit: 0 wajik < 1 keriting < 2 hati < 3 sekop (urutan kekuatan untuk tie-break)

  function score(fb, won, T) {
    return fb.map((b, p) => {
      const w = won[p];
      if (b == 0) return w == 0 ? 0 : -(4 + w);            // tawaran 0: -5 trik pertama, -1 tiap trik berikutnya
      if (w == b) return b;                                   // tepat = poin sebesar tawaran
      const d = Math.abs(w - b), over = w > b;
      return -d * (T > 13 ? (over ? 1 : 2) : (over ? 2 : 1)); // Main Atas: kurang -2/lebih -1; Main Bawah: kurang -1/lebih -2
    });
  }
  function winnerOf(tp, tc, trump) {
    const I = tc.map((c, i) => i), tr = I.filter(i => cs(tc[i]) == trump);
    const pool = tr.length ? tr : I.filter(i => cs(tc[i]) == cs(tc[0]));
    return tp[pool.reduce((a, b) => cr(tc[b]) > cr(tc[a]) ? b : a)];
  }
  const sum = a => a.reduce((x, y) => x + y, 0);
  const matchOver = g => g.round + 1 >= ROUNDS && g.tot.filter(x => x == Math.max(...g.tot)).length == 1;

  function createRoom(o = {}) {
    const DELAY = o.delay || 1100;
    const R = { seats: [null, null, null, null], g: null, tm: null, at: Date.now() };
    const host = () => R.seats.findIndex(s => s && !s.bot && s.send);
    function dealG(round, tot, log) {
      const d = [...Array(52).keys()];
      for (let i = 51; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [d[i], d[j]] = [d[j], d[i]] }
      return { phase: 'bid', round, h: [0, 1, 2, 3].map(p => d.slice(p * 13, p * 13 + 13).sort((a, b) => cs(a) - cs(b) || cr(b) - cr(a))),
        pb: [null, null, null, null], bc: null, bids: [0, 0, 0, 0], fb: [0, 0, 0, 0], T0: 0, T: 0, bw: 0, trump: null, turn: -1,
        won: [0, 0, 0, 0], tp: [], tc: [], tk: [], last: null, tot: tot || [0, 0, 0, 0], log: log || [] };
    }
    const legal = (g, p) => { const h = g.h[p]; if (!g.tc.length) return h; const f = h.filter(c => cs(c) == cs(g.tc[0])); return f.length ? f : h };
    function setT(g) { g.T = sum(g.fb) }

    function bid(i, cards) {
      const g = R.g;
      if (!g || g.phase != 'bid' || g.pb[i] || !Array.isArray(cards) || cards.length < 1 || cards.length > 13) return;
      if (new Set(cards).size != cards.length || !cards.every(c => Number.isInteger(c) && g.h[i].includes(c))) return;
      if (!cards.every(c => cs(c) == cs(cards[0])) || sum(cards.map(bv)) > 13) return;
      g.pb[i] = cards.slice().sort((a, b) => cr(b) - cr(a));
      if (g.pb.every(Boolean)) {
        g.bc = g.pb.slice(); g.bids = g.bc.map(c => sum(c.map(bv))); g.fb = g.bids.slice(); g.T0 = sum(g.bids);
        const s0 = g.round % 4; let w = s0, best = null;
        for (let k = 0; k < 4; k++) { const p = (s0 + k) % 4, key = [g.bids[p], cs(g.bc[p][0])];
          if (!best || key[0] > best[0] || (key[0] == best[0] && key[1] > best[1])) { best = key; w = p } }
        g.bw = w; g.trump = cs(g.bc[w][0]); g.turn = w; setT(g);
        g.phase = g.T0 == 13 ? 'adjust' : 'play';
      }
      bc();
    }
    function adj(i, d) {
      const g = R.g; if (!g || g.phase != 'adjust' || g.bw != i || (d !== 1 && d !== -1)) return;
      g.fb = g.bids.map(b => Math.max(0, b + d)); setT(g); g.phase = 'play'; g.turn = g.bw; bc();
    }
    function play(i, c) {
      const g = R.g; if (!g || g.phase != 'play' || g.turn != i || !legal(g, i).includes(c)) return;
      const lead = !g.tc.length, s = cs(c);
      g.tk.push(s == g.trump ? 'trump' : lead ? 'open' : s == cs(g.tc[0]) ? 'open' : 'discard'); // SEMUA kartu truf tertutup, termasuk pembuka
      g.h[i] = g.h[i].filter(x => x != c); g.tp.push(i); g.tc.push(c);
      if (g.tp.length < 4) g.turn = (i + 1) % 4;
      else {
        const w = winnerOf(g.tp, g.tc, g.trump); g.won[w]++; g.last = { tp: g.tp, tc: g.tc, tk: g.tk, w };
        g.tp = []; g.tc = []; g.tk = []; g.turn = w;
        if (!g.h[i].length) { const d = score(g.fb, g.won, g.T); g.tot = g.tot.map((x, k) => x + d[k]);
          g.log = [...g.log, { b: g.fb, w: g.won, d, T: g.T }]; g.phase = 'end'; g.turn = -1 }
      }
      bc();
    }
    // ----- bot -----
    function estimate(h) {
      let e = 0;
      for (let x = 0; x < 4; x++) { const c = h.filter(k => cs(k) == x), n = c.length;
        c.forEach(k => { const r = cr(k); if (r == 12) e += .9; else if (r == 11 && n >= 2) e += .6; else if (r == 10 && n >= 3) e += .3 });
        if (n >= 5) e += (n - 4) * .7 }
      return Math.max(0, Math.min(13, Math.round(e + Math.random() + .3)));
    }
    function botBid(h) {
      const t = estimate(h); let best = null;
      for (let s = 0; s < 4; s++) {
        const c = h.filter(k => cs(k) == s), n = c.length; if (!n) continue;
        for (let m = 1; m < (1 << n); m++) {
          let v = 0, cnt = 0, cards = [];
          for (let k = 0; k < n; k++) if (m >> k & 1) { v += bv(c[k]); cnt++; cards.push(c[k]) }
          if (v > 13) continue;
          const sc = -Math.abs(v - t) * 100 - cnt * 3 + n * 2 + s;
          if (!best || sc > best.sc) best = { sc, cards };
        }
      }
      return best.cards;
    }
    function botPick(g, p) {
      const L = legal(g, p).slice().sort((a, b) => cr(a) - cr(b)), need = g.won[p] < g.fb[p];
      const vis = g.tp.map((q, k) => [q, g.tc[k], g.tk[k], k]).filter(x => x[2] == 'open' || x[3] == 0);
      const beats = c => { const tp = [...vis.map(x => x[0]), p], tc = [...vis.map(x => x[1]), c]; return winnerOf(tp, tc, g.trump) == p };
      const tr = L.filter(c => cs(c) == g.trump);
      if (!g.tc.length) return need ? L[L.length - 1] : (L.find(c => cs(c) != g.trump) ?? L[0]);
      const led = cs(g.tc[0]);
      if (!L.some(c => cs(c) == led) || L.every(c => cs(c) != led)) { // tidak punya kembang: truf atau buang
        if (need) return tr.length ? tr[0] : L[0];
        const dump = L.filter(c => cs(c) != g.trump); return dump.length ? dump[dump.length - 1] : L[0];
      }
      const win = L.filter(beats); if (need && win.length) return win[0];
      if (!need) { const lose = L.filter(c => !beats(c)); if (lose.length) return lose[lose.length - 1] }
      return L[0];
    }
    function tick() {
      clearTimeout(R.tm); const g = R.g; if (!g) return;
      R.tm = setTimeout(() => {
        if (R.g !== g) return;
        if (g.phase == 'bid') R.seats.forEach((s, i) => { if (s && s.bot && !g.pb[i]) bid(i, botBid(g.h[i])) });
        else if (g.phase == 'adjust' && R.seats[g.bw].bot) adj(g.bw, Math.random() < .5 ? 1 : -1);
        else if (g.phase == 'play' && R.seats[g.turn].bot) play(g.turn, botPick(g, g.turn));
      }, (g.phase == 'play' && !g.tc.length && g.last) ? DELAY + 1700 : DELAY);
    }
    // ----- tampilan per pemain (kartu tertutup disembunyikan) -----
    function view(i) {
      const g = R.g, mk = (tp, tc, tk, done) => tc.map((c, k) => tp[k] == i || tk[k] == 'open' || (done && tk[k] == 'trump') ? c : -1);
      return { room: R.code, me: i, host: host(), seats: R.seats.map(s => s && { name: s.name, bot: !!s.bot, av: s.av || null, on: !!(s.bot || s.send) }),
        g: g && { phase: g.phase, round: g.round, rounds: ROUNDS, hand: g.h[i], counts: g.h.map(h => h.length), pb: g.pb.map(Boolean),
          bc: g.bc, bids: g.bids, fb: g.fb, T0: g.T0, T: g.T, bw: g.bw, trump: g.trump, turn: g.turn, won: g.won,
          tp: g.tp, tc: mk(g.tp, g.tc, g.tk, false), hid: g.tk.map(k => k != 'open'), last: g.last && { tp: g.last.tp, tc: g.last.tc, tk: g.last.tk, w: g.last.w },
          tot: g.tot, log: g.log, legal: g.phase == 'play' && g.turn == i ? legal(g, i) : [], over: g.phase == 'end' && matchOver(g) } };
    }
    function bc() { R.at = Date.now(); R.seats.forEach((s, i) => { if (s && s.send) s.send({ t: 'state', v: view(i) }) }); tick() }
    // ----- meja -----
    R.join = (pid, name, send, av) => {
      name = (String(name || '').trim() || 'Pemain').slice(0, 12);
      let i = R.seats.findIndex(s => s && s.pid == pid);
      if (i < 0) { if (R.g) return { err: 'Game di meja ini sedang berjalan.' }; i = R.seats.findIndex(s => !s); if (i < 0) return { err: 'Meja penuh.' }; R.seats[i] = { pid, name } }
      R.seats[i].name = name; R.seats[i].send = send; if (AVATARS.includes(av)) R.seats[i].av = av; bc(); return { i };
    };
    R.drop = (i, send) => { const s = R.seats[i]; if (s && s.send === send) { s.send = null; if (!R.g) R.seats[i] = null; bc() } };
    R.handle = (i, m) => {
      if (!m || typeof m.t != 'string' || !R.seats[i]) return; const isHost = host() == i;
      switch (m.t) {
        case 'addbot': if (isHost && !R.g) { R.seats.forEach((s, k) => { if (!s && (m.i == null || m.i == k)) R.seats[k] = { pid: 'bot' + k, name: ['Don Vito', 'Lucky', 'Bugsy', 'Capo Tony'][k], bot: true } }); bc() } break;
        case 'rmbot': if (isHost && !R.g && R.seats[m.i] && R.seats[m.i].bot) { R.seats[m.i] = null; bc() } break;
        case 'start': if (isHost && !R.g && R.seats.every(Boolean)) { R.g = dealG(0); bc() } break;
        case 'bid': bid(i, m.cards); break;
        case 'adj': adj(i, m.d); break;
        case 'play': play(i, m.c); break;
        case 'next': if (isHost && R.g && R.g.phase == 'end') { R.g = matchOver(R.g) ? dealG(0) : dealG(R.g.round + 1, R.g.tot, R.g.log); bc() } break;
        case 'reset': R.g = null; R.seats.forEach((s, k) => { if (s && s.bot) R.seats[k] = null }); bc(); break;
        case 'avatar': { const k = m.i == null ? i : m.i, s = R.seats[k]; if (s && AVATARS.includes(m.av) && (k == i || (s.bot && isHost))) { s.av = m.av; bc() } break; }
        case 'leave': if (!R.g) { R.seats[i] = null; bc() } break;
      }
    };
    return R;
  }
  const api = { createRoom, score, winnerOf, cs, cr, bv, ROUNDS, AVATARS };
  if (typeof module != 'undefined') module.exports = api; else root.Engine = api;
})(this);
