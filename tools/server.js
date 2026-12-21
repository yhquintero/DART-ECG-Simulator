const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const { ensureCertificates, certificateInfo } = require('./tls');

const root = path.resolve(__dirname, '..');
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp', '.pem': 'application/x-pem-file', '.cer': 'application/pkix-cert'
};
const publicFiles = new Set(['/index.html', '/standalone.html', '/css/style.css', '/js/app.js', '/assets/brand-mark.svg', '/assets/social-preview.svg', '/assets/social-preview.png', '/assets/desktop.png', '/assets/mobile.png']);
const publicCertificates = new Set(['/.tls/localhost-ca.pem', '/.tls/localhost-ca.cer']);
const securityHeaders = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' };

function normalizeBase(value) {
  if (!value || value === '/') return '';
  return '/' + value.replace(/^\/+|\/+$/g, '');
}
function send(response, status, message, headers = {}) { response.writeHead(status, { ...securityHeaders, ...headers }); response.end(message); }

function createServer(options = {}) {
  const base = normalizeBase(options.basePath || '/');
  const tlsDirectory = options.tlsDirectory || path.join(root, '.tls');
  const handler = (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') { send(response, 405, 'Method not allowed', { Allow: 'GET, HEAD' }); return; }
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
    catch { send(response, 400, 'Bad request'); return; }
    if (base && pathname === '/') { send(response, 302, '', { Location: base + '/' }); return; }
    if (base && pathname !== base && !pathname.startsWith(base + '/')) { send(response, 404, 'Not found'); return; }
    if (base && pathname === base) { send(response, 301, '', { Location: base + '/' }); return; }
    const relative = base ? pathname.slice(base.length) : pathname;
    const filePath = relative === '/' || relative === '' ? '/index.html' : relative;
    if (filePath.includes('\\') || filePath.includes('\0') || filePath.split('/').some(part => part === '..' || part === '.')) { send(response, 403, 'Forbidden'); return; }
    const publicCertificate = publicCertificates.has(filePath);
    if (!publicFiles.has(filePath) && !publicCertificate) { send(response, 404, 'Not found'); return; }
    const target = publicCertificate ? path.join(tlsDirectory, path.basename(filePath)) : path.join(root, filePath.slice(1));
    fs.stat(target, (error, stat) => {
      if (error || !stat.isFile()) { send(response, 404, 'Not found'); return; }
      response.writeHead(200, { ...securityHeaders, 'Content-Type': mime[path.extname(target).toLowerCase()] || 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': 'no-cache' });
      if (request.method === 'HEAD') { response.end(); return; }
      fs.createReadStream(target).pipe(response);
    });
  };
  return options.tls ? https.createServer({ key: options.tls.key, cert: options.tls.certificate, minVersion: 'TLSv1.2' }, handler) : http.createServer(handler);
}

function argumentsFor(argv) {
  const result = { dns: [], ips: [], host: process.env.HOST || '0.0.0.0', port: Number(process.env.PORT) || 3000, basePath: process.env.BASE_PATH || '/', http: false, lan: false, renew: false, renewCa: false, info: false, init: false };
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === '--http') result.http = true;
    else if (argument === '--https') result.http = false;
    else if (argument === '--lan') result.lan = true;
    else if (argument === '--renew-cert' || argument === '--cert-renew') result.renew = true;
    else if (argument === '--renew-ca') { result.renewCa = true; result.renew = true; }
    else if (argument === '--cert-info') result.info = true;
    else if (argument === '--init-cert' || argument === '--cert-init') result.init = true;
    else if (argument === 'cert' && ['init', 'renew', 'info'].includes(argv[index + 1])) { const command = argv[++index]; result[command === 'init' ? 'init' : command === 'renew' ? 'renew' : 'info'] = true; }
    else if (['--dns', '--ip', '--host', '--port', '--base-path'].includes(argument)) {
      const value = argv[++index];
      if (!value || value.startsWith('--')) throw new Error('Falta el valor de ' + argument);
      if (argument === '--dns') result.dns.push(value);
      else if (argument === '--ip') result.ips.push(value);
      else if (argument === '--host') result.host = value;
      else if (argument === '--port') result.port = Number(value);
      else result.basePath = value;
    } else if (argument === '--help' || argument === '-h') result.help = true;
    else throw new Error('Opción desconocida: ' + argument);
  }
  if (!Number.isInteger(result.port) || result.port < 1 || result.port > 65535) throw new Error('Puerto no válido (1–65535).');
  return result;
}

function main(argv = process.argv.slice(2)) {
  const options = argumentsFor(argv);
  if (options.help) { console.log('npm start [-- --http|--lan|--ip IP|--dns NOMBRE|--port PUERTO|--host HOST|--base-path RUTA]\nnpm start -- --cert-init | --cert-info | --cert-renew'); return; }
  const directory = process.env.TLS_DIR || path.join(root, '.tls');
  const tls = options.http ? null : ensureCertificates({ directory, dns: options.dns, ips: options.ips, lan: options.lan, renew: options.renew, renewCa: options.renewCa });
  if (options.info || options.init || options.renew || options.renewCa) {
    if (!tls) throw new Error('Las opciones de certificados requieren HTTPS.');
    console.log(JSON.stringify(certificateInfo(tls), null, 2)); return;
  }
  const base = normalizeBase(options.basePath);
  createServer({ basePath: base, tlsDirectory: directory, tls }).listen(options.port, options.host, () => {
    console.log('DART ECG disponible en ' + (tls ? 'https' : 'http') + '://localhost:' + options.port + (base ? base + '/' : '/'));
    if (tls) console.log('CA pública: ' + (base || '') + '/.tls/localhost-ca.pem (Windows: /.tls/localhost-ca.cer). Importa la CA en el almacén de confianza si el navegador la advierte.');
    if (options.http) console.log('HTTP explícito: sin cifrado; úsalo solo para pruebas locales o entornos de vista previa.');
  });
}

if (require.main === module) { try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; } }
module.exports = { createServer, argumentsFor, main, normalizeBase };
