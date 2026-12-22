const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const acorn = require('acorn');
const { createServer, createDualServer } = require('../tools/server');
const { resolveBrowser, browserLibraries, browserArgs } = require('../tools/browser');
const { ensureCertificates } = require('../tools/tls');
const clinical = require('../js/clinical');

const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8');
acorn.parse(app, { ecmaVersion: 5 });
console.log('✓ JavaScript compatible con la sintaxis ES5');

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port));
  });
}
function close(server) { return new Promise(resolve => server.close(resolve)); }
function hidden(locator) { return locator.evaluate(el => el.classList.contains('hidden')); }
async function text(locator, expected) { assert.equal((await locator.textContent()).trim(), expected); }
async function waitReady(page) { await page.waitForSelector('#app[data-ready="true"]', { timeout: 8000 }); }

async function canvasHasWave(page, id) {
  await page.waitForFunction(id => {
    const el = document.getElementById(id);
    if (!el || !el.width || !el.height) return false;
    const ctx = el.getContext('2d');
    const pixels = ctx.getImageData(0, 0, el.width, el.height).data;
    let count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (g > 90 && b > 90 && r < 150) count++;
    }
    return count > 15;
  }, id, { timeout: 8000 });
}

async function assertViewport(page, width, height) {
  const sizes = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
    body: document.body.scrollWidth,
    canvas: document.getElementById('cv-ecg').getBoundingClientRect().width,
    bpMetaRight: document.querySelector('#row-bp .wave-meta').getBoundingClientRect().right,
    bpValueRight: document.querySelector('#row-bp .wave-value').getBoundingClientRect().right,
    color: getComputedStyle(document.body).backgroundColor,
    deck: getComputedStyle(document.getElementById('deck')).display
  }));
  assert.ok(sizes.scroll <= sizes.viewport + 1, JSON.stringify({ width, height, sizes }));
  assert.ok(sizes.body <= sizes.viewport + 1, JSON.stringify({ width, height, sizes }));
  assert.ok(sizes.canvas > 100, JSON.stringify({ width, height, sizes }));
  assert.ok(sizes.bpValueRight <= sizes.bpMetaRight - 1, JSON.stringify({ width, height, sizes }));
  assert.equal(sizes.color, 'rgb(20, 27, 34)');
  assert.equal(sizes.deck, 'grid');
  assert.equal(await hidden(page.locator('#assetNotice')), true);
  assert.equal(await hidden(page.locator('#canvasNotice')), true);
}

async function selectRhythm(page, name) {
  await page.locator('#btnKeypad').click();
  await page.locator('#keypadGrid button').filter({ hasText: name }).click();
  assert.equal(await hidden(page.locator('#modalKeypad')), true);
}

async function interactions(page) {
  await page.locator('#btnScenarios').click();
  await page.locator('#scenarioTabs button').filter({ hasText: 'Default' }).click();
  await page.locator('#scenarioList button').filter({ hasText: 'Symptomatic Bradycardia' }).click();
  await text(page.locator('#v-hr'), '42');
  await page.locator('#btnNext').click(); await text(page.locator('#v-hr'), '60');
  await page.locator('#btnPrev').click(); await text(page.locator('#v-hr'), '42');
  await page.locator('#btnReset').click(); await text(page.locator('#v-hr'), '42');

  await selectRhythm(page, 'Ventricular Fibrillation');
  await text(page.locator('#v-hr'), '0');
  await page.locator('#btnAnalyze').click();
  assert.match(await page.locator('#toast').textContent(), /DESFIBRILABLE/);
  await page.locator('#btnCharge').click();
  assert.equal(await page.locator('#btnShock').isEnabled(), true);
  await page.locator('#btnShock').click();
  await text(page.locator('#v-hr'), '60'); await text(page.locator('#v-shockCount'), 'Shock - 1');

  await selectRhythm(page, 'Sinus Bradycardia');
  await page.locator('#btnPacerOn').click(); await text(page.locator('#v-hr'), '70');
  await page.locator('#btnPacerPause').click(); await text(page.locator('#v-hr'), '42');
  await page.locator('#btnPacerPause').click(); await page.locator('#btnPacerOn').click();

  await page.locator('#hidePanel [data-hide="row-ecg"]').click();
  assert.equal(await hidden(page.locator('#row-ecg')), true);
  await page.locator('#hidePanel [data-hide="row-ecg"]').click();
  assert.equal(await hidden(page.locator('#row-ecg')), false);
  await page.locator('#hidePanel [data-hide="deck"]').click();
  assert.equal(await hidden(page.locator('#deck')), true);
  await page.locator('#btnShowControls').click();
  assert.equal(await hidden(page.locator('#deck')), false);

  await page.locator('#btnSettings').click();
  await page.locator('input[name="temp"][value="C"]').check();
  await text(page.locator('#v-temp'), '37.0 °C');
  await page.locator('input[name="len"][value="cm"]').check();
  await page.locator('#setRhythms').click();
  await page.locator('#beatColors [data-color="#f87171"]').click();
  await page.locator('#thickUp').click();
  await page.keyboard.press('Escape');
  assert.equal(await hidden(page.locator('#modalBeat')), true);
  assert.equal(await hidden(page.locator('#modalSettings')), false);
  await page.locator('#setRhythms').click();
  assert.equal(await page.locator('#beatColors [data-color="#2dd4d4"]').getAttribute('aria-pressed'), 'true');
  await page.locator('#beatOk').click();
  await page.locator('#modalSettings [data-close]').click();

  await page.locator('#btn12Lead').click();
  const leads = await page.locator('#cv-12lead').evaluate(el => ({ width: el.width, height: el.height, css: el.getBoundingClientRect().width }));
  assert.ok(leads.width > 100 && leads.height > 100 && leads.css > 100);
  await page.locator('#modal12 [data-close]').click();

  await page.locator('#btnCpr').click();
  assert.equal(await hidden(page.locator('#row-ecg')), true);
  assert.equal(await hidden(page.locator('#row-cpr')), false);
  await text(page.locator('#cprDepthLabel'), 'Depth (cm)');
  await page.locator('#btnCompress').click();
  assert.ok(parseFloat(await page.locator('#v-depth').textContent()) >= 4.5);
  assert.equal(await page.locator('#v-cprrate').textContent(), '105');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Space');
  assert.notEqual(await page.locator('#v-cprrate').textContent(), '0');
  await page.locator('#btnCprClose').click();
  assert.equal(await hidden(page.locator('#row-ecg')), false);

  await page.locator('#btnMedia1').click();
  await page.locator('#mediaImage').setInputFiles({
    name: 'test.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2QAAAAASUVORK5CYII=', 'base64')
  });
  await page.waitForFunction(() => { const el = document.getElementById('mediaImagePreview'); return el.getAttribute('src') && el.complete && el.naturalWidth > 0; });
  assert.equal(await hidden(page.locator('#mediaImagePreview')), false);
  await page.locator('#btnClearMedia').click();
  assert.equal(await hidden(page.locator('#mediaImagePreview')), true);
  await page.locator('#modalMedia [data-close]').click();

  await page.locator('#btnMax').click();
  await page.waitForFunction(() => document.getElementById('btnMax').getAttribute('aria-pressed') === 'true');
  await page.locator('#btnMax').click();
  await page.waitForFunction(() => document.getElementById('btnMax').getAttribute('aria-pressed') === 'false');
}

(async () => {
  const rootServer = createServer();
  const projectServer = createServer({ basePath: '/DART-ECG-Simulator' });
  const origin = await listen(rootServer);
  const projectOrigin = await listen(projectServer);
  const tlsDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'dart-browser-tls-'));
  const tls = ensureCertificates({ directory: tlsDirectory });
  const secureServer = createDualServer({ tls, tlsDirectory });
  const secureOrigin = (await listen(secureServer)).replace('http:', 'https:');
  const resolved = await resolveBrowser();
  const executablePath = resolved.executablePath;
  const environment = await browserLibraries(resolved.bundled);
  const args = browserArgs(resolved.bundled);
  let browser;
  const errors = [];
  const viewports = [
    { name: 'iPhone SE', width: 320, height: 568, mobile: true, dpr: 2 },
    { name: 'iPhone', width: 390, height: 844, mobile: true, dpr: 3 },
    { name: 'tableta', width: 768, height: 1024, mobile: true, dpr: 2 },
    { name: 'escritorio', width: 1280, height: 800, mobile: false, dpr: 1 }
  ];
  try {
    browser = await chromium.launch({ executablePath, headless: true, args, env: { ...process.env, ...environment } });
    for (const viewport of viewports) {
      const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: viewport.dpr, isMobile: viewport.mobile, hasTouch: viewport.mobile });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      const responses = [];
      page.on('response', response => { if (response.status() >= 400) errors.push(response.status() + ' ' + response.url()); responses.push(response); });
      await page.goto(origin + '/index.html', { waitUntil: 'networkidle' });
      await waitReady(page);
      await assertViewport(page, viewport.width, viewport.height);
      assert.equal(await page.locator('main').count(), 1);
      assert.equal(await page.locator('.hero h1').textContent(), 'Simulaciónque conecta.');
      assert.equal(await page.locator('.hero-actions a').first().getAttribute('href'), '#simulador');
      assert.equal(await page.locator('.hero-actions a').last().getAttribute('href'), './standalone.html');
      assert.equal(await hidden(page.locator('#connectionNotice')), false);
      assert.match(await page.locator('#secureLink').getAttribute('href'), /^https:\/\/127\.0\.0\.1:/);
      await page.locator('[data-language="en"]').click();
      assert.equal(await page.locator('.hero h1').textContent(), 'Simulationthat connects.');
      assert.equal(await page.locator('[data-language="en"]').getAttribute('aria-pressed'), 'true');
      await page.locator('[data-language="es"]').click();
      assert.equal(await page.locator('.hero h1').textContent(), 'Simulaciónque conecta.');
      await canvasHasWave(page, 'cv-ecg');
      const css = responses.find(response => response.url().endsWith('/css/style.css'));
      const js = responses.find(response => response.url().endsWith('/js/app.js'));
      assert.ok(css && js, 'No se cargaron CSS y JS');
      assert.match(css.headers()['content-type'], /^text\/css/);
      assert.match(js.headers()['content-type'], /(?:javascript|ecmascript)/);
      const dpr = await page.locator('#cv-ecg').evaluate(el => ({ width: el.width, client: el.clientWidth }));
      assert.ok(dpr.width >= dpr.client * Math.min(viewport.dpr, 3) - 1);
      if (viewport.width === 320) await interactions(page);
      await context.close();
      console.log('✓ ' + viewport.name + ' ' + viewport.width + '×' + viewport.height + ' (canvas, CSS y JavaScript)');
    }

    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    const projectRequests = [];
    page.on('request', request => projectRequests.push(request.url()));
    await page.goto(projectOrigin + '/DART-ECG-Simulator/', { waitUntil: 'networkidle' });
    await waitReady(page);
    assert.equal(await hidden(page.locator('#assetNotice')), true);
    assert.ok(projectRequests.includes(projectOrigin + '/DART-ECG-Simulator/css/style.css'));
    assert.ok(projectRequests.includes(projectOrigin + '/DART-ECG-Simulator/js/app.js'));
    await canvasHasWave(page, 'cv-ecg');
    console.log('✓ Rutas relativas bajo /DART-ECG-Simulator/');

    const standaloneRequests = [];
    page.on('request', request => standaloneRequests.push(request.url()));
    await page.goto(projectOrigin + '/DART-ECG-Simulator/standalone.html', { waitUntil: 'networkidle' });
    await waitReady(page);
    assert.equal(await hidden(page.locator('#assetNotice')), true);
    assert.ok(!standaloneRequests.some(url => /\/(css\/style\.css|js\/app\.js)$/.test(url)));
    assert.ok(!standaloneRequests.some(url => /^https?:/.test(url) && !url.startsWith(projectOrigin)));
    await canvasHasWave(page, 'cv-ecg');
    console.log('✓ Versión de un solo archivo sin peticiones CSS/JS');

    const filePage = await context.newPage();
    filePage.on('pageerror', error => errors.push(error.message));
    await filePage.goto(pathToFileURL(path.join(root, 'standalone.html')).href, { waitUntil: 'load' });
    await waitReady(filePage);
    assert.equal(await hidden(filePage.locator('#assetNotice')), true);
    await canvasHasWave(filePage, 'cv-ecg');
    console.log('✓ Versión de un solo archivo abierta directamente (file://)');
    await context.close();

    const secureContext = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });
    const securePage = await secureContext.newPage();
    securePage.on('pageerror', error => errors.push(error.message));
    await securePage.goto(secureOrigin.replace('https:', 'http:') + '/standalone.html#inicio', { waitUntil: 'networkidle' });
    await waitReady(securePage);
    assert.match(securePage.url(), /^https:\/\/127\.0\.0\.1:/);
    assert.equal(new URL(securePage.url()).hash, '#inicio');
    assert.equal(await securePage.evaluate(() => window.isSecureContext), true);
    assert.equal(await hidden(securePage.locator('#connectionNotice')), true);
    await canvasHasWave(securePage, 'cv-ecg');
    const caResponse = await secureContext.request.get(secureOrigin + '/.tls/localhost-ca.pem');
    assert.equal(caResponse.status(), 200);
    assert.match(await caResponse.text(), /BEGIN CERTIFICATE/);
    const privateResponse = await secureContext.request.get(secureOrigin + '/.tls/localhost-key.pem');
    assert.equal(privateResponse.status(), 404);
    await secureContext.close();
    const untrustedContext = await browser.newContext();
    const untrustedPage = await untrustedContext.newPage();
    await assert.rejects(untrustedPage.goto(secureOrigin + '/standalone.html', { waitUntil: 'domcontentloaded' }), /ERR_CERT_AUTHORITY_INVALID/);
    await untrustedContext.close();
    console.log('✓ HTTPS localhost: contexto seguro, CA pública y rechazo de certificados no confiables');

    const fallbackContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await fallbackContext.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = function () { return null; };
      ['requestFullscreen', 'webkitRequestFullscreen', 'mozRequestFullScreen', 'msRequestFullscreen'].forEach(name => Object.defineProperty(Element.prototype, name, { configurable: true, value: undefined }));
    });
    const fallbackPage = await fallbackContext.newPage();
    fallbackPage.on('pageerror', error => errors.push(error.message));
    await fallbackPage.goto(origin, { waitUntil: 'networkidle' });
    await waitReady(fallbackPage);
    assert.equal(await hidden(fallbackPage.locator('#canvasNotice')), false);
    await text(fallbackPage.locator('#v-hr'), '60');
    await fallbackPage.locator('#btnMax').click();
    assert.equal(await fallbackPage.locator('#btnMax').getAttribute('aria-pressed'), 'true');
    await fallbackPage.locator('#btnMax').click();
    assert.equal(await fallbackPage.locator('#btnMax').getAttribute('aria-pressed'), 'false');
    await fallbackContext.close();
    console.log('✓ Alternativas para Canvas y pantalla completa no disponibles');

    const clinicalPage = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    clinicalPage.on('pageerror', error => errors.push(error.message));
    await clinicalPage.goto(origin + '/index.html', { waitUntil: 'networkidle' });
    await waitReady(clinicalPage);
    await clinicalPage.locator('#btnLab').click();
    assert.equal(await clinicalPage.locator('#clinicalList button').count(), 80);
    assert.equal(await clinicalPage.locator('#clinicalCaseSelect option').count(), 16);
    await clinicalPage.locator('#clinicalSearch').fill('coartacion');
    assert.equal(await clinicalPage.locator('#clinicalList button').count(), 1);
    await clinicalPage.locator('#clinicalList button').first().click();
    assert.match(await clinicalPage.locator('#clinicalDetail').innerText(), /Coartación/);
    await clinicalPage.locator('#clinicalPlay').click();
    await clinicalPage.waitForFunction(() => document.getElementById('clinicalAudioStatus').textContent.includes('Reproduciendo'));
    await clinicalPage.waitForFunction(() => { const audio = document.getElementById('clinicalAudio'); return audio.duration > 0 && !audio.paused && audio.currentTime > 0; });
    await clinicalPage.locator('#clinicalStop').click();
    assert.equal(await clinicalPage.locator('#clinicalAudio').evaluate(audio => audio.paused), true);
    await clinicalPage.locator('#clinicalSearch').fill('');
    for (const id of ['wheeze', 'bowel-normal', 'carotid-bruit', 'korotkoff-sequence', 'monitor-vf', 'egophony', 'silent-chest']) {
      await clinicalPage.locator('#clinicalList button[data-sound="' + id + '"]').click();
      await clinicalPage.locator('#clinicalPlay').click();
      await clinicalPage.waitForFunction(id => { const audio = document.getElementById('clinicalAudio'); return audio.duration > 0 && !audio.paused && audio.currentTime > 0 && document.querySelector('#clinicalList button[data-sound="' + id + '"]').getAttribute('aria-pressed') === 'true'; }, id);
      await clinicalPage.locator('#clinicalStop').click();
    }
    await clinicalPage.locator('#clinicalList button[data-sound="hocm"]').click();
    assert.equal(await clinicalPage.locator('#clinicalManeuver').isVisible(), true);
    await clinicalPage.locator('#clinicalManeuver').selectOption('valsalva');
    const downloadEvent = clinicalPage.waitForEvent('download');
    await clinicalPage.locator('#clinicalDownload').click();
    const download = await downloadEvent; assert.equal(download.suggestedFilename(), 'dart-hocm-valsalva.wav');
    assert.equal(fs.readFileSync(await download.path()).subarray(0, 4).toString(), 'RIFF');
    await clinicalPage.locator('#tabClinicalCases').click();
    await clinicalPage.locator('#clinicalCaseSelect').selectOption('coarctation');
    assert.match(await clinicalPage.locator('#clinicalCaseDetail').innerText(), /104/);
    assert.match(await clinicalPage.locator('#clinicalCaseDetail').innerText(), /68/);
    await clinicalPage.locator('#clinicalApplyCase').click();
    assert.equal(await clinicalPage.locator('#v-hr').textContent(), '88');
    assert.equal(await clinicalPage.locator('#v-sys').textContent(), '172');
    assert.match(await clinicalPage.locator('#clinicalStatus').innerText(), /Caso aplicado/);
    await clinicalPage.locator('#clinicalCaseRare').check();
    assert.equal(await clinicalPage.locator('#clinicalCaseSelect option').count(), 7);
    await selectRhythm(clinicalPage, 'Ventricular Tachycardia');
    assert.equal(await clinicalPage.locator('#v-sys').textContent(), '--');
    assert.equal(await clinicalPage.locator('#v-spo2').textContent(), '--');
    assert.equal(await clinicalPage.locator('#v-resp').textContent(), '0');
    await clinicalPage.locator('#tabClinicalQuiz').click();
    await clinicalPage.locator('#clinicalQuizOptions button').nth(clinical.quiz[0].correct).click();
    assert.match(await clinicalPage.locator('#clinicalQuizFeedback').innerText(), /Correcto/);
    await clinicalPage.locator('#clinicalQuizNext').click();
    assert.match(await clinicalPage.locator('#clinicalQuizProgress').innerText(), /2 \/ 10/);
    await clinicalPage.locator('[data-language="en"]').click();
    assert.equal(await clinicalPage.locator('#tabClinicalSounds').textContent(), 'Sounds & meanings');
    assert.match(await clinicalPage.locator('#clinicalQuizProgress').innerText(), /Question 2 \/ 10/);
    await clinicalPage.locator('#tabClinicalSounds').click();
    assert.equal(await clinicalPage.locator('#clinicalPlay').textContent(), 'Play');
    for (const width of [320, 390, 768, 1280]) {
      await clinicalPage.setViewportSize({ width, height: 900 });
      await clinicalPage.locator('#laboratorio').scrollIntoViewIfNeeded();
      const dimensions = await clinicalPage.locator('#laboratorio').evaluate(el => ({ scroll: el.scrollWidth, client: el.clientWidth, left: el.getBoundingClientRect().left, right: el.getBoundingClientRect().right }));
      assert.ok(dimensions.scroll <= dimensions.client + 1 && dimensions.left >= -1 && dimensions.right <= width + 1, JSON.stringify({ width, dimensions }));
    }
    await clinicalPage.close();
    console.log('✓ Laboratorio clínico: catálogo, audio real, WAV, casos, quiz y ES/EN');
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    await Promise.all([close(rootServer), close(projectServer), close(secureServer)]);
    fs.rmSync(tlsDirectory, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
