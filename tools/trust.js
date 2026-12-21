const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { ensureCertificates } = require('./tls');

const root = path.resolve(__dirname, '..');

function windowsRegistry(ca) {
  // Windows' registry-backed store uses property records: SHA-1 (3) and DER (32).
  const certificate = Buffer.from(ca.raw);
  const hash = crypto.createHash('sha1').update(certificate).digest();
  function record(id, data) { const header = Buffer.alloc(12); header.writeUInt32LE(id, 0); header.writeUInt32LE(1, 4); header.writeUInt32LE(data.length, 8); return Buffer.concat([header, data]); }
  return { key: 'HKCU\\Software\\Microsoft\\SystemCertificates\\Root\\Certificates\\' + hash.toString('hex').toUpperCase(), blob: Buffer.concat([record(3, hash), record(32, certificate)]).toString('hex') };
}

function planTrust(platform, home, files, exists = fs.existsSync, ca) {
  if (platform === 'win32') {
    const registry = windowsRegistry(ca || { raw: fs.readFileSync(files.caCer) });
    return [
      { command: 'reg.exe', args: ['add', registry.key, '/v', 'Blob', '/t', 'REG_BINARY', '/d', registry.blob, '/f'], alternative: true },
      { command: 'certutil.exe', args: ['-addstore', '-f', '-user', 'Root', files.caCer], input: 'Y\n', alternative: true, last: true }
    ];
  }
  if (platform === 'darwin') {
    const database = path.posix.join(home, 'Library', 'Keychains', 'login.keychain-db');
    const legacy = path.posix.join(home, 'Library', 'Keychains', 'login.keychain');
    const keychain = exists(database) ? database : exists(legacy) ? legacy : '';
    return [{ command: 'security', args: ['add-trusted-cert', '-r', 'trustRoot', ...(keychain ? ['-k', keychain] : []), files.ca] }];
  }
  if (platform === 'linux') {
    const database = path.posix.join(home, '.pki', 'nssdb');
    const commands = [];
    if (!exists(path.posix.join(database, 'cert9.db'))) commands.push({ command: 'certutil', args: ['-N', '-d', 'sql:' + database, '--empty-password'], directory: database });
    else commands.push({ command: 'certutil', args: ['-D', '-d', 'sql:' + database, '-n', 'DART ECG Simulator Local CA'], directory: database, optional: true });
    commands.push({ command: 'certutil', args: ['-A', '-d', 'sql:' + database, '-t', 'C,,', '-n', 'DART ECG Simulator Local CA', '-i', files.ca], directory: database });
    return commands;
  }
  throw new Error('Instalación automática no disponible para ' + platform + '. Importa solo el certificado público de la CA manualmente.');
}

function trustCertificate(options = {}) {
  const platform = options.platform || process.platform;
  const home = options.home || os.homedir();
  const directory = options.directory || process.env.TLS_DIR || path.join(root, '.tls');
  const certificates = options.certificates || ensureCertificates({ directory });
  const run = options.run || ((command, args, environment, input) => spawnSync(command, args, { encoding: 'utf8', windowsHide: process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true', stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'], input, timeout: 15000, env: { ...process.env, ...(environment || {}) } }));
  const commands = planTrust(platform, home, certificates.files, options.exists || fs.existsSync, certificates.ca);
  const failures = [];
  let alternativeSucceeded = false;
  for (const entry of commands) {
    if (entry.alternative && alternativeSucceeded) continue;
    if (entry.directory && !options.exists) fs.mkdirSync(entry.directory, { recursive: true });
    const result = run(entry.command, entry.args, entry.environment, entry.input);
    let failure = '';
    if (result && result.error && result.error.code === 'ENOENT') failure = platform === 'linux' ? 'No se encontró certutil. Instala libnss3-tools (Debian/Ubuntu) o nss-tools (Fedora) y vuelve a ejecutar npm run trust.' : 'No se encontró ' + entry.command + '. Importa manualmente el certificado público de la CA.';
    else if (result && result.error && result.error.code === 'ETIMEDOUT') failure = 'La instalación de la CA excedió el tiempo permitido. Importa manualmente el certificado público de la CA.' + (result.stdout || result.stderr ? ' ' + String(result.stdout || result.stderr).trim() : '');
    else if (result && result.status !== 0 && !entry.optional) failure = (result.stderr || result.stdout || (result.error && result.error.message) || 'No se pudo instalar la CA').trim();
    if (entry.alternative) {
      if (failure) { failures.push(entry.command + ': ' + failure); if (entry.last) throw new Error(failures.join(' | ')); }
      else alternativeSucceeded = true;
    } else if (failure) throw new Error(failure);
  }
  return { platform, fingerprint: certificates.ca.fingerprint256, files: certificates.files, commands };
}

function main(argv = process.argv.slice(2)) {
  if (argv.includes('--help') || argv.includes('-h')) { console.log('npm run trust — instala solo la CA pública en el almacén del usuario. No instala claves privadas.'); return; }
  if (argv.length) throw new Error('Opción desconocida: ' + argv.join(' '));
  const result = trustCertificate();
  console.log('CA pública instalada en el almacén del usuario (' + result.platform + ').');
  console.log('Huella SHA-256: ' + result.fingerprint);
  console.log('Cierra y vuelve a abrir Chrome/Edge/Safari y visita https://localhost:3000/. Firefox puede requerir importación manual.');
}

if (require.main === module) { try { main(); } catch (error) { console.error(error.message); if (process.env.GITHUB_ACTIONS === 'true') console.log('::error::' + error.message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')); process.exitCode = 1; } }
module.exports = { planTrust, trustCertificate, windowsRegistry, main };
