const test = require('node:test');
const assert = require('node:assert/strict');
const { candidates, resolveBrowser, browserArgs } = require('../tools/browser');

test('Windows prefers explicit Chrome/Edge paths without Sparticuz', async () => {
  const explicit = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const result = await resolveBrowser({ platform: 'win32', env: { CHROMIUM_EXECUTABLE: explicit }, exists: file => file === explicit });
  assert.deepEqual(result, { executablePath: explicit, bundled: false });
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const discovered = await resolveBrowser({ platform: 'win32', env: { 'PROGRAMFILES(X86)': 'C:\\Program Files (x86)' }, exists: file => file === edge });
  assert.deepEqual(discovered, { executablePath: edge, bundled: false });
  await assert.rejects(resolveBrowser({ platform: 'win32', env: { CHROMIUM_EXECUTABLE: 'D:\\missing\\chrome.exe' }, exists: () => false }), /no existe/);
  await assert.rejects(resolveBrowser({ platform: 'win32', env: {}, exists: () => false }), /Chrome o Edge/);
});

test('macOS and Linux paths are discovered without using a Windows executable', async () => {
  const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  assert.deepEqual(await resolveBrowser({ platform: 'darwin', env: {}, exists: file => file === mac }), { executablePath: mac, bundled: false });
  const linux = '/usr/bin/chromium';
  assert.deepEqual(await resolveBrowser({ platform: 'linux', env: {}, exists: file => file === linux }), { executablePath: linux, bundled: false });
  assert.ok(candidates('win32', {}).some(file => file.endsWith('msedge.exe')));
  assert.ok(!browserArgs(false).includes('--disable-web-security'));
});
