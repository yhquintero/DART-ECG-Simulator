const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { createDualServer } = require('../tools/server');
const { ensureCertificates } = require('../tools/tls');
const { resolveBrowser, browserLibraries, browserArgs } = require('../tools/browser');

(async () => {
  if (process.platform !== 'win32' && process.env.DART_TEST_TRUSTED_CA !== '1') { console.log('Prueba de confianza del navegador omitida: ejecuta npm run trust y DART_TEST_TRUSTED_CA=1 en sistemas compatibles.'); return; }
  const directory = process.env.TLS_DIR || path.resolve(__dirname, '..', '.tls');
  const tls = ensureCertificates({ directory });
  const server = createDualServer({ tls, tlsDirectory: directory });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, resolve); });
  const resolved = await resolveBrowser();
  const environment = await browserLibraries(resolved.bundled);
  let browser;
  try {
    browser = await chromium.launch({ executablePath: resolved.executablePath, headless: true, args: browserArgs(resolved.bundled), env: { ...process.env, ...environment } });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const response = await page.goto('https://localhost:' + server.address().port + '/standalone.html', { waitUntil: 'networkidle' });
    await page.waitForSelector('#app[data-ready="true"]');
    assert.equal(response.status(), 200);
    assert.equal(await page.evaluate(() => window.isSecureContext), true);
    const security = await response.securityDetails();
    assert.ok(security && security.issuer.includes('DART ECG Simulator Local CA'));
    console.log('✓ Navegador confía en la CA local sin ignorar errores TLS');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
