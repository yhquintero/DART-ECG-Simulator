const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const https = require('node:https');
const { exportPackage, crc32 } = require('../tools/export');

function entries(archive) {
  const end = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(end >= 0); const count = archive.readUInt16LE(end + 10); let offset = archive.readUInt32LE(end + 16); const result = {};
  for (let index = 0; index < count; index++) {
    assert.equal(archive.readUInt32LE(offset), 0x02014b50);
    const method = archive.readUInt16LE(offset + 10); const crc = archive.readUInt32LE(offset + 16); const compressed = archive.readUInt32LE(offset + 20); const size = archive.readUInt32LE(offset + 24); const length = archive.readUInt16LE(offset + 28); const extra = archive.readUInt16LE(offset + 30); const comment = archive.readUInt16LE(offset + 32); const local = archive.readUInt32LE(offset + 42);
    const name = archive.subarray(offset + 46, offset + 46 + length).toString();
    const dataOffset = local + 30 + archive.readUInt16LE(local + 26) + archive.readUInt16LE(local + 28);
    const payload = archive.subarray(dataOffset, dataOffset + compressed);
    const data = method === 8 ? zlib.inflateRawSync(payload) : payload;
    assert.equal(data.length, size); assert.equal(crc32(data), crc); result[name] = data;
    offset += 46 + length + extra + comment;
  }
  return result;
}
function pngDimensions(data) { assert.equal(data.subarray(1, 4).toString(), 'PNG'); return [data.readUInt32BE(16), data.readUInt32BE(20)]; }
function request(port, ca) { return new Promise((resolve, reject) => { const req = https.get({ hostname: '127.0.0.1', port, path: '/', ca }, response => { let body = ''; response.on('data', chunk => body += chunk); response.on('end', () => resolve({ status: response.statusCode, body })); }); req.on('error', reject); }); }

test('portable ZIP is deterministic, complete and excludes secrets', t => {
  const first = exportPackage(); const archive = fs.readFileSync(first.archive); const contents = entries(archive);
  assert.equal(first.files.length, Object.keys(contents).length);
  assert.equal(first.checksum, crypto.createHash('sha256').update(archive).digest('hex') + '  dart-ecg-simulator.zip\n');
  assert.equal(fs.readFileSync(first.archive + '.sha256', 'utf8'), first.checksum);
  assert.equal(fs.readFileSync(path.join(__dirname, '..', 'dist', 'dart-ecg-simulator.zip')).equals(archive), true);
  assert.equal(exportPackage().checksum, first.checksum);
  for (const name of ['index.html', 'standalone.html', 'css/style.css', 'js/app.js', 'js/clinical.js', 'js/audio.js', 'tools/server.js', 'tools/tls.js', 'tools/trust.js', 'package.json', 'README.txt', 'Iniciar-Windows.bat', 'Confiar-CA-Windows.bat', 'Iniciar-Linux-macOS.sh', 'docs/GUIA-DOCENTE.md', 'docs/SONIDOS-CLINICOS.md', 'assets/social-preview.png', 'assets/desktop.png', 'assets/mobile.png']) assert.ok(contents[name], name);
  assert.ok(!Object.keys(contents).some(name => /(^|\/)(\.git|\.tls|node_modules)(\/|$)|-key\.pem$/.test(name)));
  assert.match(contents['standalone.html'].toString(), /<style id="appStyles">/);
  assert.match(contents['standalone.html'].toString(), /<script id="appScript">/);
  assert.match(contents['standalone.html'].toString(), /<script id="clinicalScript">/);
  assert.match(contents['standalone.html'].toString(), /<script id="audioScript">/);
  assert.deepEqual(pngDimensions(contents['assets/social-preview.png']), [1280, 640]);
  assert.equal(pngDimensions(contents['assets/desktop.png'])[0], 1440);
  assert.deepEqual(pngDimensions(contents['assets/mobile.png']), [780, 1688]);
  if (process.platform !== 'win32') assert.notEqual(fs.statSync(path.join(__dirname, '..', 'dart-ecg-simulator-portable', 'Iniciar-Linux-macOS.sh')).mode & 0o111, 0);
});

test('isolated portable HTTPS works without node_modules', async t => {
  const result = exportPackage(); const contents = entries(fs.readFileSync(result.archive));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dart-portable-test-')); t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const [name, data] of Object.entries(contents)) { const target = path.join(directory, name); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, data); }
  assert.equal(fs.existsSync(path.join(directory, 'node_modules')), false);
  const tls = require(path.join(directory, 'tools', 'tls.js')).ensureCertificates({ directory: path.join(directory, '.tls') });
  const server = require(path.join(directory, 'tools', 'server.js')).createServer({ tls, tlsDirectory: path.join(directory, '.tls') });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); }); t.after(() => new Promise(resolve => server.close(resolve)));
  const response = await request(server.address().port, tls.ca.toString()); assert.equal(response.status, 200); assert.match(response.body, /DART ECG Simulator/);
});
