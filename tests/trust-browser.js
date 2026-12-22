const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { chromium } = require('playwright-core');
const { createDualServer } = require('../tools/server');
const { ensureCertificates } = require('../tools/tls');
const { resolveBrowser, browserLibraries, browserArgs } = require('../tools/browser');
let storeDiagnostic = '';

(async () => {
  if (process.platform !== 'win32' && process.env.DART_TEST_TRUSTED_CA !== '1') { console.log('Prueba de confianza del navegador omitida: ejecuta npm run trust y DART_TEST_TRUSTED_CA=1 en sistemas compatibles.'); return; }
  const directory = process.env.TLS_DIR || path.resolve(__dirname, '..', '.tls');
  const tls = ensureCertificates({ directory });
  console.log('CA de prueba (SHA-256): ' + tls.ca.fingerprint256);
  if (process.platform === 'win32') {
    const scope = process.env.DART_TEST_TRUST_SCOPE === 'machine' ? 'machine' : 'user';
    const args = scope === 'machine' ? ['-store', 'Root', tls.ca.fingerprint.replace(/:/g, '')] : ['-store', '-user', 'Root', tls.ca.fingerprint.replace(/:/g, '')];
    const store = spawnSync('certutil.exe', args, { encoding: 'utf8', timeout: 10000, windowsHide: true });
    storeDiagnostic = 'Windows ' + scope + ' store check: ' + (store.status === 0 ? 'OK' : 'FAILED') + ' ' + String(store.stdout || store.stderr || (store.error && store.error.message) || '').replace(/\s+/g, ' ').slice(0, 500);
    console.log(storeDiagnostic);
    assert.equal(store.status, 0, storeDiagnostic);
  }
  const server = createDualServer({ tls, tlsDirectory: directory });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, resolve); });
  const resolved = await resolveBrowser();
  console.log('Navegador: ' + resolved.executablePath);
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
    assert.ok(security && security.issuer.includes('DART ECG Simulator Local CA'), 'Detalles TLS: ' + JSON.stringify(security));
    console.log('✓ Navegador confía en la CA local sin ignorar errores TLS');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); if (process.env.GITHUB_ACTIONS === 'true') console.log('::error::' + (String(error.message || error) + (storeDiagnostic ? ' | ' + storeDiagnostic : '')).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')); process.exitCode = 1; });
