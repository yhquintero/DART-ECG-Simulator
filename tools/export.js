const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');
const packageName = 'dart-ecg-simulator.zip';
const packageDirectory = path.join(root, 'dart-ecg-simulator-portable');
const sources = [
  ['index.html', 'index.html'], ['standalone.html', 'standalone.html'], ['css/style.css', 'css/style.css'], ['js/app.js', 'js/app.js'], ['js/clinical.js', 'js/clinical.js'], ['js/audio.js', 'js/audio.js'],
  ['tools/server.js', 'tools/server.js'], ['tools/tls.js', 'tools/tls.js'], ['tools/trust.js', 'tools/trust.js'], ['tools/portable/package.json', 'package.json'],
  ['tools/portable/README.txt', 'README.txt'], ['tools/portable/Iniciar-Windows.bat', 'Iniciar-Windows.bat'], ['tools/portable/Confiar-CA-Windows.bat', 'Confiar-CA-Windows.bat'],
  ['tools/portable/Iniciar-Linux-macOS.sh', 'Iniciar-Linux-macOS.sh'], ['docs/GUIA-DOCENTE.md', 'docs/GUIA-DOCENTE.md'], ['docs/SONIDOS-CLINICOS.md', 'docs/SONIDOS-CLINICOS.md'],
  ['assets/brand-mark.svg', 'assets/brand-mark.svg'], ['assets/social-preview.svg', 'assets/social-preview.svg'],
  ['assets/social-preview.png', 'assets/social-preview.png'], ['assets/desktop.png', 'assets/desktop.png'], ['assets/mobile.png', 'assets/mobile.png']
];
const crcTable = Array.from({ length: 256 }, (_, index) => { let value = index; for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1; return value >>> 0; });
function crc32(data) { let value = 0xffffffff; for (const byte of data) value = crcTable[(value ^ byte) & 255] ^ (value >>> 8); return (value ^ 0xffffffff) >>> 0; }
function header(size) { return Buffer.alloc(size); }
function zip(entries) {
  const local = []; const central = []; let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const compressed = zlib.deflateRawSync(entry.data, { level: 9 });
    const method = compressed.length < entry.data.length ? 8 : 0;
    const payload = method === 8 ? compressed : entry.data;
    const crc = crc32(entry.data);
    const file = header(30);
    file.writeUInt32LE(0x04034b50, 0); file.writeUInt16LE(20, 4); file.writeUInt16LE(0x0800, 6); file.writeUInt16LE(method, 8); file.writeUInt16LE(0x5c21, 12); file.writeUInt32LE(crc, 14); file.writeUInt32LE(payload.length, 18); file.writeUInt32LE(entry.data.length, 22); file.writeUInt16LE(name.length, 26);
    local.push(file, name, payload);
    const record = header(46);
    record.writeUInt32LE(0x02014b50, 0); record.writeUInt16LE(0x0314, 4); record.writeUInt16LE(20, 6); record.writeUInt16LE(0x0800, 8); record.writeUInt16LE(method, 10); record.writeUInt16LE(0x5c21, 14); record.writeUInt32LE(crc, 16); record.writeUInt32LE(payload.length, 20); record.writeUInt32LE(entry.data.length, 24); record.writeUInt16LE(name.length, 28); record.writeUInt32LE(((entry.name.endsWith('.sh') ? 0o100755 : 0o100644) << 16) >>> 0, 38); record.writeUInt32LE(offset, 42);
    central.push(record, name); offset += file.length + name.length + payload.length;
  }
  const directory = Buffer.concat(central);
  const end = header(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

function readSource(source) {
  const data = fs.readFileSync(path.join(root, source));
  if (!/\.(html|css|js|json|md|txt|bat|sh|svg)$/.test(source)) return data;
  const text = data.toString('utf8').replace(/\r\n/g, '\n');
  return Buffer.from(source.endsWith('.bat') ? text.replace(/\n/g, '\r\n') : text);
}
function exportPackage() {
  const entries = sources.map(([source, name]) => ({ name, data: readSource(source) })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const archive = zip(entries);
  const hash = crypto.createHash('sha256').update(archive).digest('hex');
  const checksum = hash + '  ' + packageName + '\n';
  fs.mkdirSync(output, { recursive: true });
  fs.rmSync(packageDirectory, { recursive: true, force: true });
  fs.mkdirSync(packageDirectory, { recursive: true });
  for (const entry of entries) {
    const target = path.join(packageDirectory, entry.name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, entry.data, { mode: entry.name.endsWith('.sh') ? 0o755 : 0o644 });
    if (entry.name.endsWith('.sh') && process.platform !== 'win32') fs.chmodSync(target, 0o755);
  }
  fs.writeFileSync(path.join(output, packageName), archive);
  fs.writeFileSync(path.join(output, packageName + '.sha256'), checksum);
  fs.writeFileSync(path.join(root, packageName), archive);
  fs.writeFileSync(path.join(root, packageName + '.sha256'), checksum);
  return { archive: path.join(root, packageName), checksum, files: entries.map(entry => entry.name) };
}

if (require.main === module) { const result = exportPackage(); console.log('Paquete portátil: ' + result.archive); console.log(result.checksum.trim()); console.log(result.files.length + ' archivos; sin claves privadas, node_modules ni dependencias externas.'); }
module.exports = { exportPackage, zip, crc32, sources };
