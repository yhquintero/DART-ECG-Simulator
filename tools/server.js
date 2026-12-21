const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

function normalizeBase(value) {
  if (!value || value === '/') return '';
  return '/' + value.replace(/^\/+|\/+$/g, '');
}

function createServer(options = {}) {
  const base = normalizeBase(options.basePath || '/');
  return http.createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end('Method not allowed');
      return;
    }
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
    catch { response.writeHead(400); response.end('Bad request'); return; }
    if (base && pathname === '/') {
      response.writeHead(302, { Location: base + '/' }); response.end(); return;
    }
    if (base && pathname !== base && !pathname.startsWith(base + '/')) {
      response.writeHead(404); response.end('Not found'); return;
    }
    if (base && pathname === base) {
      response.writeHead(301, { Location: base + '/' }); response.end(); return;
    }
    const relative = base ? pathname.slice(base.length) : pathname;
    const filePath = relative === '/' || relative === '' ? '/index.html' : relative;
    if (filePath.split('/').some(part => part.startsWith('.')) || filePath.includes('\\')) {
      response.writeHead(403); response.end('Forbidden'); return;
    }
    const target = path.resolve(root, '.' + filePath);
    if (target !== root && !target.startsWith(root + path.sep)) {
      response.writeHead(403); response.end('Forbidden'); return;
    }
    fs.stat(target, (error, stat) => {
      if (error || !stat.isFile()) { response.writeHead(404); response.end('Not found'); return; }
      response.writeHead(200, {
        'Content-Type': mime[path.extname(target).toLowerCase()] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      });
      if (request.method === 'HEAD') { response.end(); return; }
      fs.createReadStream(target).pipe(response);
    });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  const basePath = process.env.BASE_PATH || '/';
  createServer({ basePath }).listen(port, host, () => {
    console.log('DART ECG disponible en http://' + host + ':' + port + (basePath === '/' ? '/' : normalizeBase(basePath) + '/'));
  });
}

module.exports = { createServer };
