const test = require('node:test');
const assert = require('node:assert/strict');
const { planTrust, trustCertificate } = require('../tools/trust');

const files = { ca: '/tmp/example/localhost-ca.pem', caCer: 'C:\\example\\localhost-ca.cer', caKey: '/tmp/example/localhost-ca-key.pem', key: '/tmp/example/localhost-key.pem' };

test('Windows trust imports only the public CA into the current user store without prompts', () => {
  const plan = planTrust('win32', 'C:\\Users\\example', files, () => false);
  assert.equal(plan.length, 2); assert.equal(plan[0].command, 'powershell.exe'); assert.equal(plan[1].command, 'certutil.exe');
  assert.ok(plan[0].args.includes('-NonInteractive')); assert.ok(plan[0].args.some(value => value.includes('CurrentUser'))); assert.ok(plan[0].args.some(value => value.includes('Import-Certificate'))); assert.ok(plan[0].args.some(value => value.includes('New-PSDrive')));
  assert.deepEqual(plan[0].environment, { DART_CA_FILE: files.caCer }); assert.deepEqual(plan[1].args, ['-addstore', '-f', '-user', 'Root', files.caCer]); assert.equal(plan[1].input, 'Y\n');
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
  const certificates = { files, ca: { fingerprint256: 'AA:BB' } };
  const calls = [];
  const result = trustCertificate({ platform: 'win32', home: 'C:\\Users\\example', certificates, run: (command, args, environment) => { calls.push({ command, args, environment }); return { status: 0 }; } });
  assert.equal(result.fingerprint, 'AA:BB'); assert.equal(calls.length, 1); assert.equal(calls[0].command, 'powershell.exe'); assert.equal(calls[0].environment.DART_CA_FILE, files.caCer);
  assert.throws(() => trustCertificate({ platform: 'linux', home: '/home/example', certificates, exists: () => true, run: () => ({ error: { code: 'ENOENT' } }) }), /libnss3-tools/);
  assert.throws(() => trustCertificate({ platform: 'win32', home: 'C:\\Users\\example', certificates, run: () => ({ error: { code: 'ETIMEDOUT' } }) }), /tiempo permitido/);
  const fallback = [];
  trustCertificate({ platform: 'win32', home: 'C:\\Users\\example', certificates, run: (command) => { fallback.push(command); return command === 'powershell.exe' ? { status: 1, stderr: 'PowerShell unavailable' } : { status: 0 }; } });
  assert.deepEqual(fallback, ['powershell.exe', 'certutil.exe']);
});
