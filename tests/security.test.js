const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const crypto = require('node:crypto');
const { ensureCertificates, certificateInfo, hostnames } = require('../tools/tls');
const { createServer, createDualServer, argumentsFor, redirectHost, shouldOfferTrust } = require('../tools/server');

function temporary(t) { const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dart-security-')); t.after(() => fs.rmSync(directory, { recursive: true, force: true })); return directory; }
function listen(server) { return new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve(server.address().port)); }); }
function close(server) { return new Promise(resolve => server.close(resolve)); }
function request(port, ca) { return new Promise((resolve, reject) => { const req = https.get({ hostname: '127.0.0.1', port, path: '/', ca }, response => { let body = ''; response.on('data', chunk => body += chunk); response.on('end', () => resolve({ status: response.statusCode, body, headers: response.headers })); }); req.on('error', reject); }); }
function plainRequest(port, host) { return new Promise((resolve, reject) => { const req = http.get({ hostname: '127.0.0.1', port, path: '/', headers: { host } }, response => { response.resume(); response.on('end', () => resolve({ status: response.statusCode, location: response.headers.location })); }); req.on('error', reject); }); }

test('EC P-256 CA and leaf have localhost/IP SANs and reusable keys', t => {
  const directory = temporary(t);
  const first = ensureCertificates({ directory });
  assert.equal(first.ca.ca, true);
  assert.equal(first.cert.ca, false);
  assert.equal(first.ca.publicKey.asymmetricKeyType, 'ec');
  assert.equal(first.ca.publicKey.asymmetricKeyDetails.namedCurve, 'prime256v1');
  assert.equal(first.cert.publicKey.asymmetricKeyDetails.namedCurve, 'prime256v1');
  assert.equal(first.cert.checkHost('localhost'), 'localhost');
  assert.equal(first.cert.checkIP('127.0.0.1'), '127.0.0.1');
  assert.equal(first.cert.checkIP('::1'), '::1');
  assert.equal(first.cert.verify(first.ca.publicKey), true);
  assert.equal(first.cert.checkIssued(first.ca), true);
  assert.equal(fs.readFileSync(first.files.caCer)[0], 0x30);
  assert.equal(new crypto.X509Certificate(fs.readFileSync(first.files.caCer)).fingerprint256, first.ca.fingerprint256);
  if (process.platform !== 'win32') { assert.equal(fs.statSync(first.files.key).mode & 0o777, 0o600); assert.equal(fs.statSync(first.files.caKey).mode & 0o777, 0o600); }
  const second = ensureCertificates({ directory });
  assert.equal(second.cert.fingerprint256, first.cert.fingerprint256);
  assert.equal(second.ca.fingerprint256, first.ca.fingerprint256);
  const renewed = ensureCertificates({ directory, renew: true });
  assert.notEqual(renewed.cert.fingerprint256, first.cert.fingerprint256);
  assert.equal(renewed.ca.fingerprint256, first.ca.fingerprint256);
  assert.equal(certificateInfo(renewed).certificate.san.includes('DNS:localhost'), true);
});

test('custom DNS and IPs are included and invalid values are rejected', t => {
  const directory = temporary(t);
  const result = ensureCertificates({ directory, dns: ['aula.example.local'], ips: ['192.168.10.25', '2001:db8::1'] });
  assert.equal(result.cert.checkHost('aula.example.local'), 'aula.example.local');
  assert.equal(result.cert.checkIP('192.168.10.25'), '192.168.10.25');
  assert.equal(result.cert.checkIP('2001:db8::1'), '2001:db8::1');
  assert.throws(() => hostnames({ dns: ['bad name'] }), /DNS/);
  assert.throws(() => hostnames({ ips: ['not-an-ip'] }), /IP/);
  const args = argumentsFor(['--lan', '--ip', '192.168.10.25', '--dns', 'aula.example.local', '--port', '3443']);
  assert.deepEqual(args.ips, ['192.168.10.25']); assert.deepEqual(args.dns, ['aula.example.local']); assert.equal(args.port, 3443); assert.equal(args.lan, true);
  assert.throws(() => argumentsFor(['--port', '0']), /Puerto/);
  assert.equal(argumentsFor([]).http, false); assert.equal(argumentsFor(['--http']).http, true); assert.equal(argumentsFor(['--trust']).trust, true); assert.equal(argumentsFor(['--no-trust']).noTrust, true);
  assert.throws(() => argumentsFor(['--trust', '--no-trust']), /no se pueden combinar/);
});

test('local CA setup is offered only in interactive HTTPS sessions', () => {
  const tty = { isTTY: true };
  assert.equal(shouldOfferTrust(argumentsFor([]), {}, tty, tty), true);
  assert.equal(shouldOfferTrust(argumentsFor([]), { CI: 'true' }, tty, tty), false);
  assert.equal(shouldOfferTrust(argumentsFor([]), {}, { isTTY: false }, tty), false);
  for (const flag of ['--http', '--trust', '--no-trust', '--cert-init', '--cert-info', '--cert-renew']) assert.equal(shouldOfferTrust(argumentsFor([flag]), {}, tty, tty), false, flag);
});

test('static HTTP allowlist exposes only public assets and public CA', async t => {
  const directory = temporary(t);
  ensureCertificates({ directory });
  const server = createServer({ tlsDirectory: directory, basePath: '/DART-ECG-Simulator' });
  const port = await listen(server); t.after(() => close(server));
  const base = 'http://127.0.0.1:' + port + '/DART-ECG-Simulator';
  for (const route of ['/', '/standalone.html', '/css/style.css', '/js/app.js', '/js/clinical.js', '/js/audio.js', '/assets/social-preview.png']) {
    const response = await fetch(base + route); assert.equal(response.status, 200, route); assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  }
  const ca = await fetch(base + '/.tls/localhost-ca.pem'); assert.equal(ca.status, 200); assert.match(await ca.text(), /BEGIN CERTIFICATE/);
  const cer = await fetch(base + '/.tls/localhost-ca.cer'); assert.equal(cer.status, 200); assert.equal((await cer.arrayBuffer()).byteLength > 100, true);
  for (const route of ['/.tls/localhost-key.pem', '/.tls/localhost-ca-key.pem', '/.git/config', '/package.json', '/tools/tls.js']) {
    const response = await fetch(base + route); assert.equal(response.status, 404, route);
  }
  assert.equal((await fetch(base + '/%2e%2e%2fpackage.json')).status, 403);
  assert.equal((await fetch(base + '/', { method: 'POST' })).status, 405);
  assert.equal((await fetch(base + '/', { method: 'HEAD' })).status, 200);
});

test('HTTPS validates against the generated public CA', async t => {
  const directory = temporary(t);
  const tls = ensureCertificates({ directory });
  const server = createServer({ tls, tlsDirectory: directory });
  const port = await listen(server); t.after(() => close(server));
  const response = await request(port, tls.ca.toString());
  assert.equal(response.status, 200); assert.match(response.body, /DART ECG Simulator/); assert.equal(response.headers['x-content-type-options'], 'nosniff');
});

test('the same port redirects local HTTP to HTTPS and keeps preview hosts usable', async t => {
  const directory = temporary(t);
  const tls = ensureCertificates({ directory });
  const server = createDualServer({ tls, tlsDirectory: directory });
  const port = await listen(server); t.after(() => close(server));
  const base = 'http://127.0.0.1:' + port;
  const redirect = await fetch(base + '/standalone.html?x=1', { redirect: 'manual' });
  assert.equal(redirect.status, 307); assert.equal(redirect.headers.get('location'), 'https://127.0.0.1:' + port + '/standalone.html?x=1'); assert.equal(redirect.headers.get('cache-control'), 'no-store');
  const secure = await request(port, tls.ca.toString()); assert.equal(secure.status, 200); assert.match(secure.body, /DART ECG Simulator/);
  assert.deepEqual(await plainRequest(port, 'localhost:' + port), { status: 307, location: 'https://localhost:' + port + '/' });
  assert.deepEqual(await plainRequest(port, '3000-example.e2b.app'), { status: 200, location: undefined });
  assert.equal(redirectHost('localhost:3000', tls.names), 'localhost:3000'); assert.equal(redirectHost('localhost.:80', tls.names), 'localhost:80'); assert.equal(redirectHost('[::1]:3000', tls.names), '[::1]:3000'); assert.equal(redirectHost('localhost.evil:3000', tls.names), ''); assert.equal(redirectHost('localhost@evil.test', tls.names), ''); assert.equal(redirectHost('localhost/path', tls.names), ''); assert.equal(redirectHost('localhost:0', tls.names), '');
});
