const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawnSync } = require('node:child_process');
const { Readable } = require('node:stream');

function candidates(platform = process.platform, env = process.env) {
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA || '';
    const program = env.PROGRAMFILES || 'C:\\Program Files';
    const program86 = env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
    return [
      env.CHROMIUM_EXECUTABLE, env.CHROME_PATH,
      path.win32.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.win32.join(program, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.win32.join(program86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.win32.join(local, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.win32.join(program, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.win32.join(program86, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    ].filter(Boolean);
  }
  if (platform === 'darwin') {
    return [env.CHROMIUM_EXECUTABLE, env.CHROME_PATH,
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'].filter(Boolean);
  }
  return [env.CHROMIUM_EXECUTABLE, env.CHROME_PATH,
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable', '/usr/bin/microsoft-edge'].filter(Boolean);
}

function commandPath(command, platform = process.platform) {
  if (platform === 'win32') return '';
  const result = spawnSync('which', [command], { encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim().split(/\r?\n/)[0] : '';
}

async function resolveBrowser(options = {}) {
  const platform = options.platform || process.platform;
  const env = options.env || process.env;
  const exists = options.exists || (file => !!file && fs.existsSync(file));
  const explicit = env.CHROMIUM_EXECUTABLE || env.CHROME_PATH;
  if (explicit && !exists(explicit)) throw new Error('El navegador indicado no existe: ' + explicit);
  const paths = candidates(platform, env);
  const installed = paths.find(file => exists(file));
  if (installed) return { executablePath: installed, bundled: false };
  if (platform === 'linux') {
    const command = ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'microsoft-edge']
      .map(name => commandPath(name, platform)).find(Boolean);
    if (command) return { executablePath: command, bundled: false };
    const chromium = require('@sparticuz/chromium');
    return { executablePath: await chromium.executablePath(), bundled: true };
  }
  if (platform === 'win32') throw new Error('No se encontró Chrome o Edge. Instala uno o define CHROMIUM_EXECUTABLE con la ruta completa al ejecutable.');
  if (platform === 'darwin') throw new Error('No se encontró Chrome, Edge o Chromium. Instala uno o define CHROMIUM_EXECUTABLE.');
  throw new Error('No se encontró Chromium. Define CHROMIUM_EXECUTABLE con la ruta completa al ejecutable.');
}

async function browserLibraries(bundled, platform = process.platform, env = process.env) {
  if (!bundled || platform !== 'linux') return {};
  const directory = path.join(os.tmpdir(), 'al2023');
  const library = path.join(directory, 'lib');
  if (!fs.existsSync(path.join(library, 'libnspr4.so'))) {
    fs.mkdirSync(directory, { recursive: true });
    const archive = path.join(path.dirname(require.resolve('@sparticuz/chromium')), '..', '..', 'bin', 'al2023.tar.br');
    const tar = require('tar-fs');
    await new Promise((resolve, reject) => {
      const extract = tar.extract(directory);
      extract.on('error', reject);
      extract.on('finish', resolve);
      Readable.from(zlib.brotliDecompressSync(fs.readFileSync(archive))).pipe(extract);
    });
  }
  return { LD_LIBRARY_PATH: [library, env.LD_LIBRARY_PATH].filter(Boolean).join(':') };
}

function browserArgs(bundled) {
  if (bundled) return require('@sparticuz/chromium').args.filter(arg => !arg.startsWith('--headless') && arg !== '--single-process' && arg !== '--disable-web-security' && arg !== '--allow-running-insecure-content' && arg !== '--disable-site-isolation-trials');
  return ['--no-sandbox', '--disable-dev-shm-usage'];
}

module.exports = { candidates, resolveBrowser, browserLibraries, browserArgs };
