// Makes the picture shown when the game's address is sent in a chat (public/assets/card.jpg, 1200 × 630).
// Run `node assets-src/card/make.cjs`, open http://localhost:5191/ in a browser: it draws the picture and hands it back.
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '../..'), PUB = path.join(ROOT, 'public');
http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]);
  if (q.method === 'POST' && p === '/card') { const b = []; q.on('data', (x) => b.push(x)).on('end', () => { fs.writeFileSync(path.join(PUB, 'assets/card.jpg'), Buffer.concat(b)); r.end('ok'); }); return; }
  const f = p === '/' ? path.join(__dirname, 'card.html') : path.join(PUB, path.normalize(p));
  if (!f.startsWith(p === '/' ? __dirname : PUB) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' }[path.extname(f)] ?? 'application/octet-stream'); r.end(fs.readFileSync(f));
}).listen(5191, '127.0.0.1', () => console.log('http://localhost:5191/'));
