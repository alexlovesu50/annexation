// Bakes the home screen's pictures: node bake.cjs <name> [scale] [outdir]   (needs Microsoft Edge or Chrome with a graphics card)
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const SHOTS = require('./shots.cjs'); const [, , name, scale = '1', out = __dirname] = process.argv; const shot = SHOTS[name]; if (!shot) throw new Error('One of: ' + Object.keys(SHOTS).join(', '));
const exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find((f) => fs.existsSync(f));
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'bake-')); let child; const t0 = Date.now();
const end = (code) => { try { child.kill(); } catch {} server.close(); setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(code); }, 400); };
const server = http.createServer((q, r) => {
  if (q.method === 'POST') { const b = []; q.on('data', (x) => b.push(x)).on('end', () => { r.end(); const d = Buffer.concat(b); if (q.url === '/log') return console.log(String(d)); if (q.url === '/fail') { console.log('FAILED', String(d)); return end(1); }
    const f = path.join(out, decodeURIComponent(q.url.slice(1))); fs.writeFileSync(f, d); console.log(f, d.length, 'bytes', ((Date.now() - t0) / 1000).toFixed(1) + 's'); if (q.headers['x-last']) end(0); }); return; }
  if (q.url === '/') { r.setHeader('content-type', 'text/html'); return r.end(`<meta charset=utf-8><script>window.SHOT=${JSON.stringify({ name, scale: +scale, ...shot, ...JSON.parse(process.env.SET || '{}') })}</script><script src=/${shot.page}></script>`); }
  const f = q.url.startsWith('/earth/') ? path.join(__dirname, '../../public/assets', 'earth', path.basename(q.url)) : path.join(__dirname, path.basename(q.url)); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.jpg') ? 'image/jpeg' : 'text/plain; charset=utf-8'); r.end(fs.readFileSync(f)); });
server.listen(0, '127.0.0.1', () => { child = spawn(exe, ['--headless=new', '--use-angle=' + (process.env.ANGLE || 'vulkan'), '--ignore-gpu-blocklist', '--enable-gpu', '--no-first-run', '--user-data-dir=' + prof, 'http://127.0.0.1:' + server.address().port + '/'], { stdio: 'ignore' }); });
setTimeout(() => { console.log('took too long'); end(1); }, +(process.env.LIMIT || 560) * 1000);
