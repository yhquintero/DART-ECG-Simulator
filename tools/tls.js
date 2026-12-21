const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const DAY = 86400000;
const OID = {
  commonName: '2.5.4.3', organization: '2.5.4.10', sha256ecdsa: '1.2.840.10045.4.3.2',
  basic: '2.5.29.19', usage: '2.5.29.15', extended: '2.5.29.37', server: '1.3.6.1.5.5.7.3.1',
  san: '2.5.29.17', subjectKey: '2.5.29.14', authorityKey: '2.5.29.35'
};

function der(tag, ...parts) {
  const data = Buffer.concat(parts.map(part => Buffer.isBuffer(part) ? part : Buffer.from(part)));
  let length;
  if (data.length < 128) length = Buffer.from([data.length]);
  else {
    const bytes = [];
    for (let value = data.length; value; value = Math.floor(value / 256)) bytes.unshift(value % 256);
    length = Buffer.from([0x80 | bytes.length, ...bytes]);
  }
  return Buffer.concat([Buffer.from([tag]), length, data]);
}
function seq(...parts) { return der(0x30, ...parts); }
function set(...parts) { return der(0x31, ...parts); }
function integer(value) {
  let data = Buffer.isBuffer(value) ? value : Buffer.from([value]);
  while (data.length > 1 && data[0] === 0 && !(data[1] & 0x80)) data = data.slice(1);
  if (data[0] & 0x80) data = Buffer.concat([Buffer.from([0]), data]);
  return der(0x02, data);
}
function oid(value) {
  const parts = value.split('.').map(Number);
  const bytes = [];
  function base128(number) { const result = [number & 0x7f]; while ((number = Math.floor(number / 128))) result.unshift((number & 0x7f) | 0x80); return result; }
  bytes.push(...base128(parts[0] * 40 + parts[1]));
  parts.slice(2).forEach(number => bytes.push(...base128(number)));
  return der(0x06, Buffer.from(bytes));
}
function name(commonName) {
  return seq(set(seq(oid(OID.organization), der(0x0c, Buffer.from('DART ECG Simulator')))), set(seq(oid(OID.commonName), der(0x0c, Buffer.from(commonName)))));
}
function algorithm() { return seq(oid(OID.sha256ecdsa)); }
function time(date) {
  const year = date.getUTCFullYear();
  const text = String(year).padStart(4, '0') + String(date.getUTCMonth() + 1).padStart(2, '0') + String(date.getUTCDate()).padStart(2, '0') + String(date.getUTCHours()).padStart(2, '0') + String(date.getUTCMinutes()).padStart(2, '0') + String(date.getUTCSeconds()).padStart(2, '0') + 'Z';
  return der(year >= 2050 ? 0x18 : 0x17, Buffer.from(year >= 2050 ? text : text.slice(2)));
}
function bitString(data) { return der(0x03, Buffer.from([0]), data); }
function extension(identifier, critical, value) { return seq(oid(identifier), ...(critical ? [der(0x01, Buffer.from([0xff]))] : []), der(0x04, value)); }
function keyId(publicKey) { return crypto.createHash('sha1').update(publicKey.slice(-65)).digest(); }
function serial() { const value = crypto.randomBytes(16); value[0] = (value[0] & 0x3f) | 0x01; return value; }
function pem(label, data) { return '-----BEGIN ' + label + '-----\n' + data.toString('base64').match(/.{1,64}/g).join('\n') + '\n-----END ' + label + '-----\n'; }
function generateKey() { return crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1', publicKeyEncoding: { type: 'spki', format: 'der' }, privateKeyEncoding: { type: 'pkcs8', format: 'der' } }); }
function keyObject(privateKey) { return crypto.createPrivateKey({ key: privateKey, format: 'der', type: 'pkcs8' }); }
function publicFromPrivate(privateKey) { return crypto.createPublicKey(keyObject(privateKey)).export({ type: 'spki', format: 'der' }); }
function ipv6(address) {
  const expanded = address.toLowerCase().split('::');
  const left = expanded[0] ? expanded[0].split(':') : [];
  const right = expanded.length > 1 && expanded[1] ? expanded[1].split(':') : [];
  const zeros = expanded.length > 1 ? 8 - left.length - right.length : 0;
  const groups = left.concat(Array(Math.max(0, zeros)).fill('0'), right);
  if (groups.length !== 8) throw new Error('Dirección IPv6 no válida: ' + address);
  return Buffer.from(groups.flatMap(group => { const value = parseInt(group, 16); return [value >> 8, value & 255]; }));
}
function ipBytes(address) {
  if (net.isIP(address) === 4) return Buffer.from(address.split('.').map(Number));
  if (net.isIP(address) === 6) {
    if (address.includes('.')) {
      const last = address.lastIndexOf(':');
      const bytes = address.slice(last + 1).split('.').map(Number);
      address = address.slice(0, last + 1) + ((bytes[0] << 8) | bytes[1]).toString(16) + ':' + ((bytes[2] << 8) | bytes[3]).toString(16);
    }
    return ipv6(address.replace(/^\[|\]$/g, ''));
  }
  throw new Error('Dirección IP no válida: ' + address);
}
function normalizeDns(value) {
  const text = String(value || '').trim().toLowerCase();
  if (!text || text.length > 253 || !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(text) || text.includes('..')) throw new Error('Nombre DNS no válido: ' + value);
  return text;
}
function hostnames(options = {}) {
  const dns = new Set(['localhost']);
  const ips = new Set(['127.0.0.1', '::1']);
  (options.dns || []).forEach(value => dns.add(normalizeDns(value)));
  (options.ips || []).forEach(value => { const address = String(value).replace(/^\[|\]$/g, '').replace(/%.*$/, ''); if (!net.isIP(address)) throw new Error('Dirección IP no válida: ' + value); ips.add(address); });
  if (options.lan) {
    Object.values(os.networkInterfaces()).forEach(list => (list || []).forEach(item => {
      if (!item.internal && net.isIP(item.address) && (item.family === 'IPv4' || item.family === 4 || item.family === 'IPv6' || item.family === 6)) ips.add(item.address.replace(/%.*$/, ''));
    }));
  }
  return { dns: [...dns], ips: [...ips] };
}

function certificate(options) {
  const ca = options.ca === true;
  const now = options.now || new Date();
  const subject = name(ca ? 'DART ECG Simulator Local CA' : (options.primary || 'localhost'));
  const issuer = ca ? subject : options.issuer;
  const validity = seq(time(new Date(now.getTime() - DAY)), time(new Date(now.getTime() + (ca ? 3650 : 365) * DAY)));
  const extensions = [extension(OID.basic, true, seq(ca ? der(0x01, Buffer.from([0xff])) : Buffer.alloc(0), ...(ca ? [integer(0)] : []))),
    extension(OID.usage, true, der(0x03, Buffer.from([ca ? 1 : 7, ca ? 0x06 : 0x80]))),
    extension(OID.subjectKey, false, der(0x04, keyId(options.publicKey)))];
  if (!ca) {
    const names = [];
    options.dns.forEach(value => names.push(der(0x82, Buffer.from(value))));
    options.ips.forEach(value => names.push(der(0x87, ipBytes(value))));
    extensions.push(extension(OID.extended, false, seq(oid(OID.server))), extension(OID.san, false, seq(...names)), extension(OID.authorityKey, false, seq(der(0x80, keyId(options.authorityPublicKey)))));
  }
  const tbs = seq(der(0xa0, integer(2)), integer(serial()), algorithm(), issuer, validity, subject, options.publicKey, der(0xa3, seq(...extensions)));
  const signature = crypto.sign('sha256', tbs, keyObject(options.signingKey));
  return seq(tbs, algorithm(), bitString(signature));
}

function read(file) { return fs.existsSync(file) ? fs.readFileSync(file) : null; }
function write(file, data, mode) { fs.writeFileSync(file, data, { mode }); if (process.platform !== 'win32') fs.chmodSync(file, mode); }
function parseCertificate(file) { try { const data = read(file); return data ? new crypto.X509Certificate(data) : null; } catch { return null; } }
function expiring(cert, days) { return !cert || new Date(cert.validTo).getTime() < Date.now() + days * DAY; }
function privateKey(file) {
  const data = read(file);
  if (!data) return null;
  try { return crypto.createPrivateKey(data).export({ type: 'pkcs8', format: 'der' }); } catch { return null; }
}
function matches(cert, names) {
  if (!cert) return false;
  const san = cert.subjectAltName || '';
  return names.dns.every(value => cert.checkHost ? cert.checkHost(value) : san.toUpperCase().includes('DNS:' + value.toUpperCase())) && names.ips.every(value => cert.checkIP ? cert.checkIP(value) : san.toUpperCase().includes('IP ADDRESS:' + value.toUpperCase()));
}

function ensureCertificates(options = {}) {
  const directory = options.directory || path.resolve(__dirname, '..', '.tls');
  const names = hostnames(options);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const files = { caKey: path.join(directory, 'localhost-ca-key.pem'), ca: path.join(directory, 'localhost-ca.pem'), caCer: path.join(directory, 'localhost-ca.cer'), key: path.join(directory, 'localhost-key.pem'), cert: path.join(directory, 'localhost-cert.pem') };
  let caKey = privateKey(files.caKey);
  let caCert = parseCertificate(files.ca);
  let caPublic;
  const replaceCa = options.renewCa || !caKey || !caCert || expiring(caCert, 90) || !caCert.ca || !caCert.checkIssued(caCert) || !caCert.verify(crypto.createPublicKey(keyObject(caKey)));
  if (replaceCa) {
    if (!caKey || options.renewCa) caKey = generateKey().privateKey;
    caPublic = publicFromPrivate(caKey);
    const derCert = certificate({ ca: true, publicKey: caPublic, signingKey: caKey });
    write(files.caKey, pem('PRIVATE KEY', caKey), 0o600);
    write(files.ca, pem('CERTIFICATE', derCert), 0o644);
    write(files.caCer, derCert, 0o644);
    caCert = new crypto.X509Certificate(derCert);
  } else {
    caPublic = publicFromPrivate(caKey);
    if (!read(files.caCer)) write(files.caCer, caCert.raw, 0o644);
  }
  let key = privateKey(files.key);
  let cert = parseCertificate(files.cert);
  if (replaceCa || options.renew || !key || !cert || expiring(cert, 30) || !matches(cert, names) || !cert.verify(crypto.createPublicKey(keyObject(caKey))) || !cert.checkIssued(caCert) || !crypto.createPublicKey(keyObject(key)).export({ type: 'spki', format: 'der' }).equals(cert.publicKey.export({ type: 'spki', format: 'der' }))) {
    if (!key) key = generateKey().privateKey;
    const publicKey = publicFromPrivate(key);
    const derCert = certificate({ publicKey, signingKey: caKey, authorityPublicKey: caPublic, issuer: name('DART ECG Simulator Local CA'), primary: names.dns[0], dns: names.dns, ips: names.ips });
    write(files.key, pem('PRIVATE KEY', key), 0o600);
    write(files.cert, pem('CERTIFICATE', derCert), 0o644);
    cert = new crypto.X509Certificate(derCert);
  }
  return { directory, files, names, ca: caCert, cert, key: read(files.key), certificate: read(files.cert) };
}

function certificateInfo(result) {
  return { directory: result.directory, ca: { subject: result.ca.subject, validFrom: result.ca.validFrom, validTo: result.ca.validTo, fingerprint256: result.ca.fingerprint256 }, certificate: { subject: result.cert.subject, validFrom: result.cert.validFrom, validTo: result.cert.validTo, san: result.cert.subjectAltName, fingerprint256: result.cert.fingerprint256 } };
}

module.exports = { ensureCertificates, certificateInfo, hostnames, ipBytes, privateKey, parseCertificate };
