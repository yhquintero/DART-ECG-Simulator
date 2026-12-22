const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ensureCertificates } = require('./tls');

const root = path.resolve(__dirname, '..');
const nickname = 'DART ECG Simulator Local CA';

function runner(platform, options) {
  return options.run || ((command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: false, stdio: platform === 'win32' ? 'inherit' : ['ignore', 'pipe', 'pipe'], timeout: platform === 'win32' ? 0 : 15000 }));
}
function containsCertificate(output, fingerprint) {
  const blocks = String(output || '').match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) || [];
  return blocks.some(block => { try { return new crypto.X509Certificate(block).fingerprint256 === fingerprint; } catch { return false; } });
}
function windowsCertificateFound(result, thumbprint) {
  if (!result || result.status !== 0) return false;
  const output = String(result.stdout || '') + String(result.stderr || '');
  return output.toLowerCase().includes(nickname.toLowerCase()) || output.replace(/[^a-f0-9]/gi, '').toLowerCase().includes(thumbprint.toLowerCase());
}
function trustStatus(options = {}) {
  const platform = options.platform || process.platform;
  const home = options.home || os.homedir();
  const certificates = options.certificates || ensureCertificates({ directory: options.directory || process.env.TLS_DIR || path.join(root, '.tls') });
  const run = options.run || ((command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true, timeout: 10000 }));
  if (platform === 'win32') {
    const thumbprint = String(certificates.ca.fingerprint || '').replace(/:/g, '');
    for (const scope of ['user', 'machine']) {
      const args = scope === 'user' ? ['-store', '-user', 'Root', thumbprint] : ['-store', 'Root', thumbprint];
      const result = run('certutil.exe', args);
      if (result && result.error && result.error.code === 'ENOENT') return { trusted: false, available: false, platform };
      if (windowsCertificateFound(result, thumbprint)) return { trusted: true, available: true, platform, scope };
    }
    return { trusted: false, available: true, platform };
  }
  if (platform === 'linux') {
    const database = path.posix.join(home, '.pki', 'nssdb');
    const result = run('certutil', ['-L', '-d', 'sql:' + database, '-n', nickname, '-a']);
    if (result && result.error && result.error.code === 'ENOENT') return { trusted: false, available: false, platform };
    return { trusted: !!(result && result.status === 0 && containsCertificate(result.stdout, certificates.ca.fingerprint256)), available: true, platform, scope: 'user' };
  }
  if (platform === 'darwin') {
    const result = run('security', ['find-certificate', '-a', '-c', nickname, '-p']);
    if (result && result.error && result.error.code === 'ENOENT') return { trusted: false, available: false, platform };
    return { trusted: !!(result && result.status === 0 && containsCertificate(result.stdout, certificates.ca.fingerprint256)), available: true, platform, scope: 'user' };
  }
  return { trusted: false, available: false, platform };
}

function planTrust(platform, home, files, exists = fs.existsSync) {
  if (platform === 'win32') return [{ command: 'certutil.exe', args: ['-addstore', '-f', '-user', 'Root', files.caCer] }];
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
    else commands.push({ command: 'certutil', args: ['-D', '-d', 'sql:' + database, '-n', nickname], directory: database, optional: true });
    commands.push({ command: 'certutil', args: ['-A', '-d', 'sql:' + database, '-t', 'C,,', '-n', nickname, '-i', files.ca], directory: database });
    return commands;
  }
  throw new Error('Instalación automática no disponible para ' + platform + '. Importa solo el certificado público de la CA manualmente.');
}

function trustCertificate(options = {}) {
  const platform = options.platform || process.platform;
  const home = options.home || os.homedir();
  const directory = options.directory || process.env.TLS_DIR || path.join(root, '.tls');
  const certificates = options.certificates || ensureCertificates({ directory });
  if (platform === 'win32' && process.env.CI === 'true' && !options.allowInteractive && !options.run) throw new Error('Windows requiere confirmar la CA en una sesión interactiva. Ejecuta npm run trust en tu equipo y acepta el aviso de seguridad.');
  const run = runner(platform, options);
  if (options.checkExisting) {
    const existing = trustStatus({ platform, home, certificates, run: options.checkRun || options.run });
    if (existing.trusted) return { platform, fingerprint: certificates.ca.fingerprint256, files: certificates.files, commands: [], alreadyTrusted: true, scope: existing.scope };
  }
  const commands = planTrust(platform, home, certificates.files, options.exists || fs.existsSync);
  for (const entry of commands) {
    if (entry.directory && !options.exists) fs.mkdirSync(entry.directory, { recursive: true });
    const result = run(entry.command, entry.args);
    if (result && result.error && result.error.code === 'ENOENT') throw new Error(platform === 'linux' ? 'No se encontró certutil. Instala libnss3-tools (Debian/Ubuntu) o nss-tools (Fedora) y vuelve a ejecutar npm run trust.' : 'No se encontró ' + entry.command + '. Importa manualmente el certificado público de la CA.');
    if (result && result.error && result.error.code === 'ETIMEDOUT') throw new Error('La instalación de la CA excedió el tiempo permitido. Importa manualmente el certificado público de la CA.');
    if (result && result.status !== 0 && !entry.optional) throw new Error((result.stderr || result.stdout || (result.error && result.error.message) || 'No se pudo instalar la CA').trim());
  }
  if (options.verify) {
    const status = trustStatus({ platform, home, certificates, run: options.checkRun || options.run });
    if (!status.trusted) throw new Error('La instalación no se pudo verificar en el almacén del usuario. No continúes con la advertencia del navegador; revisa la huella e importa solo la CA pública.');
  }
  return { platform, fingerprint: certificates.ca.fingerprint256, files: certificates.files, commands };
}

function main(argv = process.argv.slice(2)) {
  if (argv.includes('--help') || argv.includes('-h')) { console.log('npm run trust — instala y verifica solo la CA pública en el almacén del usuario. npm run trust:check — solo comprueba.'); return; }
  if (argv.length && (argv.length !== 1 || argv[0] !== '--check')) throw new Error('Opción desconocida: ' + argv.join(' '));
  const directory = process.env.TLS_DIR || path.join(root, '.tls');
  const certificates = ensureCertificates({ directory });
  console.log('Huella SHA-256 de la CA pública: ' + certificates.ca.fingerprint256);
  if (argv[0] === '--check') {
    const status = trustStatus({ directory, certificates });
    if (status.trusted) { console.log('CA confiable en el almacén ' + status.scope + ' (' + status.platform + ').'); return; }
    if (!status.available && status.platform === 'linux') throw new Error('No se encontró certutil. Instala libnss3-tools (Debian/Ubuntu) o nss-tools (Fedora) y vuelve a ejecutar npm run trust.');
    throw new Error('La CA no está confiable en este equipo. Ejecuta npm run trust y reinicia todas las ventanas del navegador.');
  }
  if (process.platform === 'win32') console.log('Windows puede mostrar un aviso de seguridad. Acepta solo si reconoces esta CA local y su huella.');
  const result = trustCertificate({ directory, certificates, checkExisting: true, verify: true });
  console.log(result.alreadyTrusted ? 'CA ya confiable en el almacén ' + result.scope + ' (' + result.platform + ').' : 'CA pública instalada y verificada en el almacén del usuario (' + result.platform + ').');
  console.log('Cierra todas las ventanas de Chrome/Edge/Safari y visita https://localhost:3000/. Firefox puede requerir importación manual. No ignores la advertencia del navegador.');
}

if (require.main === module) { try { main(); } catch (error) { console.error(error.message); if (process.env.GITHUB_ACTIONS === 'true') console.log('::error::' + error.message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')); process.exitCode = 1; } }
module.exports = { planTrust, trustStatus, trustCertificate, main };
