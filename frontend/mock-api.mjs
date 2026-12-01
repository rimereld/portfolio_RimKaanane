// Dev-only stand-in for the Spring Boot API: same endpoints, same JSON, same error shape.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const [,, staticDir, contentFile, port = 8080] = process.argv;
const portfolio = fs.readFileSync(contentFile);
const types = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.glb':'model/gltf-binary','.obj':'text/plain','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon' };
const inbox = [];
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/portfolio') { res.writeHead(200, {'content-type':'application/json'}); return res.end(portfolio); }
  if (url.pathname === '/api/contact' && req.method === 'POST') {
    let b=''; req.on('data', c => b += c); req.on('end', () => {
      const j = JSON.parse(b||'{}'), e = {};
      if (!j.name?.trim()) e.name = 'Please tell me your name.';
      if (!/^[^@\s]+@[^@\s]+$/.test(j.email||'')) e.email = "That email doesn't look right.";
      if ((j.message||'').trim().length < 10) e.message = 'Write between 10 and 4000 characters.';
      if (Object.keys(e).length) { res.writeHead(400, {'content-type':'application/json'}); return res.end(JSON.stringify({errors:e})); }
      inbox.push(j); console.log('contact', j.email);
      res.writeHead(201, {'content-type':'application/json'}); res.end('{"status":"received"}');
    }); return;
  }
  let f = path.join(staticDir, decodeURIComponent(url.pathname));
  if (!f.startsWith(staticDir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(staticDir, 'index.html');
  res.writeHead(200, {'content-type': types[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(res);
}).listen(port, () => console.log('mock on', port));
