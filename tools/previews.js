const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { createServer } = require('./server');
const { resolveBrowser, browserLibraries, browserArgs } = require('./browser');
const { ensureCertificates } = require('./tls');

const root = path.resolve(__dirname, '..');
const destination = path.join(root, 'assets');
function listen(server) { return new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port)); }); }
function close(server) { return new Promise(resolve => server.close(resolve)); }

(async () => {
  fs.mkdirSync(destination, { recursive: true });
  const tlsDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'dart-previews-tls-'));
  const tls = ensureCertificates({ directory: tlsDirectory });
  const server = createServer({ tls, tlsDirectory });
  const origin = (await listen(server)).replace('http:', 'https:');
  const resolved = await resolveBrowser();
  const environment = await browserLibraries(resolved.bundled);
  // Captures use an isolated CA; the separate trust-browser test never ignores TLS.
  let browser;
  try {
    browser = await chromium.launch({ executablePath: resolved.executablePath, headless: true, args: browserArgs(resolved.bundled), env: { ...process.env, ...environment } });
    const social = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 1, ignoreHTTPSErrors: true });
    await social.goto(origin + '/assets/social-preview.svg', { waitUntil: 'networkidle' });
    await social.screenshot({ path: path.join(destination, 'social-preview.png'), animations: 'disabled' });
    await social.close();

    const desktop = await browser.newPage({ viewport: { width: 1440, height: 1050 }, deviceScaleFactor: 1, ignoreHTTPSErrors: true });
    await desktop.goto(origin + '/', { waitUntil: 'networkidle' });
    await desktop.waitForSelector('#app[data-ready="true"]');
    await desktop.waitForTimeout(450);
    await desktop.screenshot({ path: path.join(destination, 'desktop.png'), fullPage: true, animations: 'disabled' });
    await desktop.close();

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
    await mobile.goto(origin + '/', { waitUntil: 'networkidle' });
    await mobile.waitForSelector('#app[data-ready="true"]');
    await mobile.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, document.getElementById('simulador').getBoundingClientRect().top + window.pageYOffset - 12); });
    await mobile.waitForTimeout(450);
    await mobile.screenshot({ path: path.join(destination, 'mobile.png'), animations: 'disabled' });
    await mobile.close();
    console.log('Vistas previas generadas: assets/social-preview.png, assets/desktop.png y assets/mobile.png');
  } finally {
    if (browser) await browser.close();
    await close(server);
    fs.rmSync(tlsDirectory, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
