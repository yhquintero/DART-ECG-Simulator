const test = require('node:test');
const assert = require('node:assert/strict');
const { planTrust, trustCertificate, windowsRegistry } = require('../tools/trust');

const files = { ca: '/tmp/example/localhost-ca.pem', caCer: 'C:\\example\\localhost-ca.cer', caKey: '/tmp/example/localhost-ca-key.pem', key: '/tmp/example/localhost-key.pem' };
const publicCa = { raw: Buffer.from([0x30, 0x03, 0x02, 0x01, 0x01]), fingerprint256: 'AA:BB' };

test('Windows trust imports only the public CA into the current user store without prompts', () => {
  const plan = planTrust('win32', 'C:\\Users\\example', files, () => false, publicCa);
  const registry = windowsRegistry(publicCa);
  assert.equal(plan.length, 2); assert.equal(plan[0].command, 'reg.exe'); assert.equal(plan[1].command, 'certutil.exe');
  assert.deepEqual(plan[0].args, ['add', registry.key, '/v', 'Blob', '/t', 'REG_BINARY', '/d', registry.blob, '/f']);
  assert.match(registry.key, /^HKCU\\Software\\Microsoft\\SystemCertificates\\Root\\Certificates\\[A-F0-9]{40}$/);
  const blob = Buffer.from(registry.blob, 'hex'); assert.equal(blob.readUInt32LE(0), 3); assert.equal(blob.readUInt32LE(4), 1); assert.equal(blob.readUInt32LE(8), 20); assert.equal(blob.readUInt32LE(32), 32); assert.equal(blob.readUInt32LE(36), 1); assert.deepEqual(blob.subarray(44), publicCa.raw);
  assert.deepEqual(plan[1].args, ['-addstore', '-f', '-user', 'Root', files.caCer]); assert.equal(plan[1].input, 'Y\n');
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
  const result = trustCertificate({ platform: 'win32', home: 'C:\\Users\\example', certificates, run: (command, args, environment) => { calls.push({ command, args, environment }); return { status: 0 }; } });
  assert.equal(result.fingerprint, 'AA:BB'); assert.equal(calls.length, 1); assert.equal(calls[0].command, 'reg.exe'); assert.ok(calls[0].args.includes('REG_BINARY'));
  assert.throws(() => trustCertificate({ platform: 'linux', home: '/home/example', certificates, exists: () => true, run: () => ({ error: { code: 'ENOENT' } }) }), /libnss3-tools/);
  assert.throws(() => trustCertificate({ platform: 'win32', home: 'C:\\Users\\example', certificates, run: () => ({ error: { code: 'ETIMEDOUT' } }) }), /tiempo permitido/);
  const fallback = [];
  trustCertificate({ platform: 'win32', home: 'C:\\Users\\example', certificates, run: (command) => { fallback.push(command); return command === 'reg.exe' ? { status: 1, stderr: 'Registry unavailable' } : { status: 0 }; } });
  assert.deepEqual(fallback, ['reg.exe', 'certutil.exe']);
});
