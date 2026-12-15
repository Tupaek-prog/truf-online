// Truf Online - server WebSocket. Semua aturan ada di public/engine.js.
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws'), Engine = require('./public/engine.js');
const PORT = process.env.PORT || 3000, DELAY = +process.env.BOTDELAY || 1100, PUB = path.join(__dirname, 'public'), rooms = {};
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]) } catch { r.writeHead(400); return r.end() }
  if (u == '/healthz') { r.writeHead(200); return r.end('ok') }
  if (u == '/') u = '/index.html';
  const p = path.join(PUB, path.normalize(u)); if (!p.startsWith(PUB)) { r.writeHead(403); return r.end() }
  fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end('404') } r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d) });
});
const wss = new WebSocketServer({ server: srv, maxPayload: 4096 });
wss.on('connection', ws => {
  const send = o => { if (ws.readyState == 1) ws.send(JSON.stringify(o)) };
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw) } catch { return } if (!m || typeof m.t != 'string') return;
    if (m.t == 'ping') return send({ t: 'pong' });
    if (m.t == 'join') {
      const code = String(m.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8), pid = String(m.pid || '').slice(0, 40);
      if (!code || !pid) return send({ t: 'err', m: 'Kode meja kosong' });
      const R = rooms[code] || (rooms[code] = Object.assign(Engine.createRoom({ delay: DELAY }), { code }));
      if (ws.R) R.drop(ws.i, send);
      const r = R.join(pid, m.name, send, m.av); if (r.err) return send({ t: 'err', m: r.err });
      ws.R = R; ws.i = r.i; ws.send_ = send; return;
    }
    if (ws.R) ws.R.handle(ws.i, m);
  });
  ws.on('close', () => { if (ws.R) ws.R.drop(ws.i, ws.send_) });
});
setInterval(() => { for (const c in rooms) { const R = rooms[c]; if (Date.now() - R.at > 2 * 3600e3 && !R.seats.some(s => s && s.send)) { clearTimeout(R.tm); delete rooms[c] } } }, 600e3);
if (require.main === module) srv.listen(PORT, () => console.log('Truf online di port ' + PORT));
module.exports = srv;
