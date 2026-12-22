const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const { ensureCertificates, certificateInfo } = require('./tls');
const { trustCertificate, trustStatus } = require('./trust');

const root = path.resolve(__dirname, '..');
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp', '.pem': 'application/x-pem-file', '.cer': 'application/pkix-cert'
};
const publicFiles = new Set(['/index.html', '/standalone.html', '/css/style.css', '/js/app.js', '/js/clinical.js', '/js/audio.js', '/assets/brand-mark.svg', '/assets/social-preview.svg', '/assets/social-preview.png', '/assets/desktop.png', '/assets/mobile.png']);
const publicCertificates = new Set(['/.tls/localhost-ca.pem', '/.tls/localhost-ca.cer']);
const securityHeaders = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' };

function normalizeBase(value) {
  if (!value || value === '/') return '';
  return '/' + value.replace(/^\/+|\/+$/g, '');
}
function send(response, status, message, headers = {}) { response.writeHead(status, { ...securityHeaders, ...headers }); response.end(message); }
function redirectHost(value, names) {
  if (!value || /[\s@\\/?#]/.test(value)) return '';
  try {
    const parsed = new URL('http://' + value);
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
    const allowed = (names.dns || []).includes(hostname) || (names.ips || []).includes(hostname);
    if (!allowed || parsed.username || parsed.password) return '';
    const port = value.match(/:(\d+)$/);
    if (port && (Number(port[1]) < 1 || Number(port[1]) > 65535)) return '';
    return (hostname.includes(':') ? '[' + hostname + ']' : hostname) + (port ? ':' + Number(port[1]) : '');
  } catch { return ''; }
}

function createServer(options = {}) {
  const base = normalizeBase(options.basePath || '/');
  const tlsDirectory = options.tlsDirectory || path.join(root, '.tls');
  const handler = (request, response) => {
    if (options.redirect) {
      const host = redirectHost(request.headers.host, options.redirect);
      if (host) { const target = request.url && request.url.charAt(0) === '/' ? request.url : '/'; send(response, 307, '', { Location: 'https://' + host + target, 'Cache-Control': 'no-store' }); return; }
    }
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

function createDualServer(options = {}) {
  if (!options.tls) return createServer(options);
  const secure = createServer(options);
  const plain = createServer({ ...options, tls: null, redirect: options.tls.names || { dns: ['localhost'], ips: ['127.0.0.1', '::1'] } });
  const sockets = new Set();
  const listener = net.createServer(socket => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    // Peek without consuming buffered bytes; TLS needs the full ClientHello.
    function sniff() {
      const first = socket.read(1);
      if (!first) return;
      socket.removeListener('readable', sniff);
      socket.unshift(first);
      const encrypted = first[0] === 22;
      (encrypted ? secure : plain).emit('connection', socket);
      socket.resume();
    }
    socket.on('readable', sniff);
  });
  const close = listener.close.bind(listener);
  listener.close = function (callback) { for (const socket of sockets) socket.destroy(); return close(callback); };
  return listener;
}

function argumentsFor(argv) {
  const result = { dns: [], ips: [], host: process.env.HOST || '0.0.0.0', port: Number(process.env.PORT) || 3000, basePath: process.env.BASE_PATH || '/', http: false, lan: false, renew: false, renewCa: false, info: false, init: false, trust: false, noTrust: false };
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === '--http') result.http = true;
    else if (argument === '--https') result.http = false;
    else if (argument === '--lan') result.lan = true;
    else if (argument === '--trust') result.trust = true;
    else if (argument === '--no-trust') result.noTrust = true;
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
  if (result.trust && result.noTrust) throw new Error('--trust y --no-trust no se pueden combinar.');
  return result;
}

function shouldOfferTrust(options, env = process.env, input = process.stdin, output = process.stdout) {
  return !!(input && input.isTTY && output && output.isTTY && !env.CI && !options.http && !options.trust && !options.noTrust && !options.info && !options.init && !options.renew && !options.renewCa);
}
function installLocalTrust(directory, tls) {
  console.log('Huella SHA-256 de la CA pública: ' + tls.ca.fingerprint256);
  if (process.platform === 'win32') console.log('Windows puede mostrar un aviso de seguridad. Acepta solo si reconoces esta CA local y su huella.');
  try {
    const trusted = trustCertificate({ directory, certificates: tls, checkExisting: true, verify: true });
    console.log(trusted.alreadyTrusted ? 'CA ya confiable en el almacén ' + trusted.scope + ' (' + trusted.platform + ').' : 'CA pública instalada y verificada en el almacén del usuario (' + trusted.platform + ').');
    console.log('Cierra todas las ventanas de Chrome/Edge/Safari y vuelve a abrir HTTPS. No ignores la advertencia del navegador.');
    return true;
  } catch (error) { console.error('No se pudo instalar o verificar la CA: ' + error.message); return false; }
}
function offerLocalTrust(directory, tls) {
  const status = trustStatus({ directory, certificates: tls });
  if (status.trusted) { console.log('CA ya confiable en el almacén ' + status.scope + ' (' + status.platform + ').'); return; }
  if (!status.available && status.platform === 'linux') { console.log('No se encontró certutil. Instala libnss3-tools (Debian/Ubuntu) o nss-tools (Fedora) y ejecuta npm run trust.'); return; }
  console.log('HTTPS usa una CA local. Para eliminar «No seguro», instálala solo si reconoces su huella.');
  console.log('Huella SHA-256 de la CA pública: ' + tls.ca.fingerprint256);
  const readline = require('node:readline');
  const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
  prompt.question('¿Instalar la CA pública en tu usuario para confiar en HTTPS? [S/n] ', answer => {
    prompt.close();
    if (/^(n|no)$/i.test(String(answer || '').trim())) console.log('No se instaló la CA. Puedes ejecutar npm run trust más tarde; no ignores la advertencia del navegador.');
    else installLocalTrust(directory, tls);
  });
}

function main(argv = process.argv.slice(2)) {
  const options = argumentsFor(argv);
  if (options.help) { console.log('npm start [-- --http|--lan|--trust|--no-trust|--ip IP|--dns NOMBRE|--port PUERTO|--host HOST|--base-path RUTA]\nnpm start -- --cert-init | --cert-info | --cert-renew\nnpm run trust | npm run trust:check'); return; }
  const directory = process.env.TLS_DIR || path.join(root, '.tls');
  const tls = options.http ? null : ensureCertificates({ directory, dns: options.dns, ips: options.ips, lan: options.lan, renew: options.renew, renewCa: options.renewCa });
  if (options.trust) {
    if (!tls) throw new Error('--trust requiere HTTPS.');
    if (!installLocalTrust(directory, tls)) throw new Error('HTTPS no se inició porque la confianza no se pudo verificar. Usa npm start -- --no-trust solo si comprendes el aviso del navegador.');
  }
  if (options.info || options.init || options.renew || options.renewCa) {
    if (!tls) throw new Error('Las opciones de certificados requieren HTTPS.');
    console.log(JSON.stringify(certificateInfo(tls), null, 2)); return;
  }
  const base = normalizeBase(options.basePath);
  const server = tls ? createDualServer({ basePath: base, tlsDirectory: directory, tls }) : createServer({ basePath: base, tlsDirectory: directory });
  server.on('error', error => { if (error.code === 'EADDRINUSE') console.error('El puerto ' + options.port + ' ya está ocupado. Puede ser un servidor HTTP anterior: ciérralo antes de abrir localhost o usa npm start -- --port ' + (options.port < 65535 ? options.port + 1 : 3001) + '. No uses el servidor anterior.'); else console.error(error.message); process.exitCode = 1; });
  server.listen(options.port, options.host, () => {
    console.log('DART ECG disponible en ' + (tls ? 'https' : 'http') + '://localhost:' + options.port + (base ? base + '/' : '/'));
    if (tls) console.log('HTTP local redirige a HTTPS en el mismo puerto. La CA local debe estar instalada en el equipo donde se abre el navegador.');
    if (tls) console.log('CA pública: ' + (base || '') + '/.tls/localhost-ca.pem (Windows: /.tls/localhost-ca.cer). Nunca compartas las claves privadas.');
    if (tls && shouldOfferTrust(options)) offerLocalTrust(directory, tls);
    else if (tls && !options.trust && !options.noTrust) console.log('Entorno no interactivo: ejecuta npm run trust en tu equipo y reinicia todas las ventanas del navegador. La vista previa externa usa el HTTPS del proxy.');
    if (options.http) console.log('HTTP explícito: sin cifrado y «No seguro» en localhost; úsalo solo para pruebas o vistas previas, nunca para acceso normal.');
  });
}

if (require.main === module) { try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; } }
module.exports = { createServer, createDualServer, argumentsFor, main, normalizeBase, redirectHost, shouldOfferTrust };
