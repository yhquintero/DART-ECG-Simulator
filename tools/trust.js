const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ensureCertificates } = require('./tls');

const root = path.resolve(__dirname, '..');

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
  if (platform === 'win32' && process.env.CI === 'true' && !options.allowInteractive && !options.run) throw new Error('Windows requiere confirmar la CA en una sesión interactiva. Ejecuta npm run trust en tu equipo y acepta el aviso de seguridad.');
  const run = options.run || ((command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: false, stdio: platform === 'win32' ? 'inherit' : ['ignore', 'pipe', 'pipe'], timeout: platform === 'win32' ? 0 : 15000 }));
  const commands = planTrust(platform, home, certificates.files, options.exists || fs.existsSync);
  for (const entry of commands) {
    if (entry.directory && !options.exists) fs.mkdirSync(entry.directory, { recursive: true });
    const result = run(entry.command, entry.args);
    if (result && result.error && result.error.code === 'ENOENT') throw new Error(platform === 'linux' ? 'No se encontró certutil. Instala libnss3-tools (Debian/Ubuntu) o nss-tools (Fedora) y vuelve a ejecutar npm run trust.' : 'No se encontró ' + entry.command + '. Importa manualmente el certificado público de la CA.');
    if (result && result.error && result.error.code === 'ETIMEDOUT') throw new Error('La instalación de la CA excedió el tiempo permitido. Importa manualmente el certificado público de la CA.');
    if (result && result.status !== 0 && !entry.optional) throw new Error((result.stderr || result.stdout || (result.error && result.error.message) || 'No se pudo instalar la CA').trim());
  }
  return { platform, fingerprint: certificates.ca.fingerprint256, files: certificates.files, commands };
}

function main(argv = process.argv.slice(2)) {
  if (argv.includes('--help') || argv.includes('-h')) { console.log('npm run trust — instala solo la CA pública en el almacén del usuario. No instala claves privadas.'); return; }
  if (argv.length) throw new Error('Opción desconocida: ' + argv.join(' '));
  const directory = process.env.TLS_DIR || path.join(root, '.tls');
  const certificates = ensureCertificates({ directory });
  console.log('Huella SHA-256 de la CA pública: ' + certificates.ca.fingerprint256);
  if (process.platform === 'win32') console.log('Windows puede mostrar un aviso de seguridad. Acepta solo si reconoces esta CA local y su huella.');
  const result = trustCertificate({ directory, certificates });
  console.log('CA pública instalada en el almacén del usuario (' + result.platform + ').');
  console.log('Cierra y vuelve a abrir Chrome/Edge/Safari y visita https://localhost:3000/. Firefox puede requerir importación manual.');
}

if (require.main === module) { try { main(); } catch (error) { console.error(error.message); if (process.env.GITHUB_ACTIONS === 'true') console.log('::error::' + error.message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')); process.exitCode = 1; } }
module.exports = { planTrust, trustCertificate, main };
