const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ensureCertificates } = require('../tools/tls');
const { planTrust, trustStatus, trustCertificate } = require('../tools/trust');

const files = { ca: '/tmp/example/localhost-ca.pem', caCer: 'C:\\example\\localhost-ca.cer', caKey: '/tmp/example/localhost-ca-key.pem', key: '/tmp/example/localhost-key.pem' };
const publicCa = { fingerprint256: 'AA:BB' };

test('Windows trust imports only the public CA into the current user store', () => {
  const plan = planTrust('win32', 'C:\\Users\\example', files, () => false);
  assert.deepEqual(plan, [{ command: 'certutil.exe', args: ['-addstore', '-f', '-user', 'Root', files.caCer] }]);
  assert.ok(!JSON.stringify(plan).includes('-key.pem'));
});

test('macOS and Linux trust plans use user stores and no private keys', () => {
  const mac = planTrust('darwin', '/Users/example', files, file => file.endsWith('login.keychain-db'));
  assert.equal(mac[0].command, 'security'); assert.ok(mac[0].args.includes('/Users/example/Library/Keychains/login.keychain-db')); assert.ok(!mac[0].args.includes('-d')); assert.equal(mac[0].args.at(-1), files.ca);
  assert.ok(!planTrust('darwin', '/Users/example', files, () => false)[0].args.includes('-k'));
  const linux = planTrust('linux', '/home/example', files, () => false);
  assert.equal(linux[0].args[0], '-N'); assert.equal(linux[1].args[0], '-A'); assert.ok(linux[1].args.includes('C,,')); assert.equal(linux[1].args.at(-1), files.ca);
  assert.ok(!JSON.stringify(linux).includes('-key.pem'));
});

test('trust command reports missing tools without claiming success', () => {
  const certificates = { files, ca: publicCa };
  const calls = [];
  const result = trustCertificate({ platform: 'win32', home: 'C:\\Users\\example', certificates, run: (command, args) => { calls.push({ command, args }); return { status: 0 }; } });
  assert.equal(result.fingerprint, 'AA:BB'); assert.equal(calls.length, 1); assert.equal(calls[0].command, 'certutil.exe'); assert.ok(calls[0].args.includes('Root'));
  assert.throws(() => trustCertificate({ platform: 'linux', home: '/home/example', certificates, exists: () => true, run: () => ({ error: { code: 'ENOENT' } }) }), /libnss3-tools/);
  assert.throws(() => trustCertificate({ platform: 'win32', home: 'C:\\Users\\example', certificates, run: () => ({ error: { code: 'ETIMEDOUT' } }) }), /tiempo permitido/);
  assert.throws(() => trustCertificate({ platform: 'win32', home: 'C:\\Users\\example', certificates, run: () => ({ status: 1, stderr: 'Confirmation declined' }) }), /Confirmation declined/);
});

test('trust status checks only public certificates and recognizes the exact CA', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dart-trust-status-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const certificates = ensureCertificates({ directory });
  const pem = fs.readFileSync(certificates.files.ca, 'utf8');
  const windows = trustStatus({ platform: 'win32', certificates, run: (command, args) => { assert.equal(command, 'certutil.exe'); assert.ok(args.includes('-user')); assert.ok(args.includes(certificates.ca.fingerprint.replace(/:/g, ''))); return { status: 0, stdout: 'DART ECG Simulator Local CA' }; } });
  assert.deepEqual(windows, { trusted: true, available: true, platform: 'win32', scope: 'user' });
  assert.equal(trustStatus({ platform: 'win32', certificates, run: () => ({ status: 0, stdout: 'No matching certificate' }) }).trusted, false);
  assert.equal(trustStatus({ platform: 'linux', certificates, run: () => ({ status: 0, stdout: pem }) }).trusted, true);
  assert.equal(trustStatus({ platform: 'linux', certificates, run: () => ({ status: 0, stdout: 'not a certificate' }) }).trusted, false);
  assert.equal(trustStatus({ platform: 'darwin', certificates, run: () => ({ status: 0, stdout: pem }) }).trusted, true);
  assert.equal(trustStatus({ platform: 'linux', certificates, run: () => ({ error: { code: 'ENOENT' } }) }).available, false);
});

test('trust installation is idempotent and verifies the resulting store', () => {
  const certificates = { files, ca: { fingerprint: 'AA:BB', fingerprint256: 'AA:BB' } };
  const existing = trustCertificate({ platform: 'win32', certificates, checkExisting: true, run: (command, args) => { assert.equal(args[0], '-store'); return { status: 0, stdout: 'DART ECG Simulator Local CA' }; } });
  assert.equal(existing.alreadyTrusted, true); assert.deepEqual(existing.commands, []);
  assert.throws(() => trustCertificate({ platform: 'win32', certificates, verify: true, run: () => ({ status: 0 }), checkRun: () => ({ status: 1 }) }), /no se pudo verificar/);
});

test('Windows avoids an unattended trust prompt in CI by default', () => {
  const original = process.env.CI;
  try {
    process.env.CI = 'true';
    const certificates = { files, ca: publicCa };
    assert.throws(() => trustCertificate({ platform: 'win32', certificates }), /sesión interactiva/);
    let invoked = false;
    trustCertificate({ platform: 'win32', certificates, allowInteractive: true, run: () => { invoked = true; return { status: 0 }; } });
    assert.equal(invoked, true);
  } finally {
    if (original === undefined) delete process.env.CI; else process.env.CI = original;
  }
});
