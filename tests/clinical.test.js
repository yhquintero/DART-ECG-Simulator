const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const acorn = require('acorn');
const clinical = require('../js/clinical');
const audio = require('../js/audio');

const root = path.resolve(__dirname, '..');
const rhythms = new Set(['NSR', 'BRADY', 'TACHY', 'AFIB', 'VT', 'VF', 'PEA', 'ASYSTOLE', 'HB3']);
const silent = new Set(['absent-lung', 'silent-chest', 'bowel-absent', 'korotkoff-5']);
const handled = {
  heart: new Set(['normal', 's1', 's2', 'loud-p2', 'split-s1', 's3', 's4', 'summation', 'split-phys', 'split-fixed', 'split-wide', 'split-paradox', 'ejection-click', 'pulmonic-click', 'opening-snap', 'mvp', 'aortic-stenosis', 'mitral-regurg', 'aortic-regurg', 'austin-flint', 'carey-coombs', 'mitral-stenosis', 'tricuspid-regurg', 'tricuspid-stenosis', 'pulmonic-stenosis', 'pulmonic-regurg', 'vsd', 'pda', 'coarctation', 'hocm', 'pericardial-rub', 'pericardial-knock', 'innocent', 'prosthetic-aortic', 'prosthetic']),
  lung: new Set(['vesicular', 'bronchovesicular', 'bronchial', 'peripheral-bronchial', 'fine-crackles', 'coarse-crackles', 'wheeze', 'rhonchi', 'stridor', 'pleural-rub', 'diminished', 'absent', 'squawk', 'resonance-normal', 'bronchophony', 'egophony', 'pectoriloquy', 'monophonic']),
  bowel: new Set(['normal', 'hyper', 'hypo', 'absent', 'tinkling', 'abdominal-rub', 'borborygmi']),
  vascular: new Set(['carotid', 'abdominal', 'venous', 'duroziez', 'fistula']),
  pressure: new Set(['k1', 'k2', 'k3', 'k4', 'k5', 'sequence', 'gap']),
  monitor: new Set(['qrs', 'warning', 'vf', 'asystole', 'charge', 'shock', 'metronome'])
};
function bilingual(value, context) { assert.ok(value && typeof value.es === 'string' && value.es.trim().length > 0 && typeof value.en === 'string' && value.en.trim().length > 0, context); }
function peak(samples) { let maximum = 0; for (const sample of samples) maximum = Math.max(maximum, Math.abs(sample)); return maximum; }
function energy(samples) { let total = 0; for (const sample of samples) total += sample * sample; return total / samples.length; }

test('clinical modules retain ES5 syntax and offline UMD exports', () => {
  for (const file of ['js/clinical.js', 'js/audio.js', 'js/app.js']) acorn.parse(fs.readFileSync(path.join(root, file), 'utf8'), { ecmaVersion: 5 });
  assert.equal(typeof clinical.search, 'function'); assert.equal(typeof audio.render, 'function'); assert.equal(typeof audio.wav, 'function');
});

test('sound catalogue is unique, bilingual, categorized and sourced', () => {
  assert.equal(clinical.sounds.length, 80); assert.equal(clinical.cases.length, 16); assert.equal(clinical.quiz.length, 10);
  const ids = new Set(); const categories = new Set(clinical.categories.map(item => item.id));
  for (const sound of clinical.sounds) {
    assert.ok(!ids.has(sound.id), sound.id); ids.add(sound.id); assert.ok(categories.has(sound.category), sound.id);
    for (const field of ['name', 'meaning', 'location', 'timing', 'tip']) bilingual(sound[field], sound.id + '.' + field);
    assert.ok(sound.sources.length, sound.id); for (const source of sound.sources) assert.ok(clinical.sources[source], sound.id + ':' + source);
    assert.ok(sound.audio.kind && sound.audio.pattern, sound.id); assert.ok(handled[sound.audio.kind] && handled[sound.audio.kind].has(sound.audio.pattern), sound.id + ':' + sound.audio.pattern);
  }
  assert.equal(clinical.sounds.filter(sound => sound.category === 'heart').length, 35);
  assert.equal(clinical.sounds.filter(sound => sound.category === 'lung').length, 19);
  assert.equal(clinical.sounds.filter(sound => sound.category === 'bowel').length, 7);
  assert.equal(clinical.sounds.filter(sound => sound.category === 'vascular').length, 5);
  assert.equal(clinical.sounds.filter(sound => sound.category === 'pressure').length, 7);
  assert.equal(clinical.sounds.filter(sound => sound.category === 'monitor').length, 7);
  for (const source of Object.values(clinical.sources)) { assert.match(source.url, /^https:\/\//); assert.ok(source.name.length > 8); }
});

test('search supports Spanish accents, English terms and category filters', () => {
  assert.ok(clinical.search('all', 'coartacion', 'es').some(item => item.id === 'coarctation'));
  assert.ok(clinical.search('all', 'HOCM', 'en').some(item => item.id === 'hocm'));
  assert.ok(clinical.search('heart', 's3', 'es').some(item => item.id === 's3'));
  assert.equal(clinical.search('lung', 'stridor', 'en').some(item => item.id === 'stridor'), true);
  assert.equal(clinical.search('bowel', 'stridor', 'en').length, 0);
  assert.equal(clinical.search('all', 'zzzzzz', 'es').length, 0);
});

test('fictional adult cases and quiz have valid links and reference values', () => {
  for (const item of clinical.cases) {
    for (const field of ['name', 'story', 'reference', 'notes']) bilingual(item[field], item.id + '.' + field);
    assert.ok(rhythms.has(item.rhythm), item.id); assert.ok(clinical.findSound(item.soundId), item.id);
    for (const source of item.sources) assert.ok(clinical.sources[source], item.id + ':' + source);
    for (const field of ['hr', 'sys', 'dia', 'spo2', 'co2', 'resp', 'tempF']) assert.equal(Number.isFinite(item.vitals[field]), true, item.id + '.' + field);
    assert.ok(item.vitals.hr >= 0 && item.vitals.hr <= 180); assert.ok(item.vitals.spo2 >= 0 && item.vitals.spo2 <= 100);
    assert.ok(item.vitals.tempF >= 95 && item.vitals.tempF <= 105); assert.ok(item.vitals.sys >= item.vitals.dia);
  }
  assert.equal(clinical.cases.filter(item => item.rare).length, 7);
  assert.equal(clinical.findCase('coarctation').vitals.sys - clinical.findCase('coarctation').vitals.legSys, 68);
  assert.equal(clinical.findCase('sepsis').vitals.lactate, 4.2);
  assert.equal(clinical.findCase('arrest').soundId, 'monitor-vf'); assert.equal(clinical.findCase('arrest').vitals.sys, 0);
  for (const question of clinical.quiz) {
    bilingual(question.question, question.id); bilingual(question.explanation, question.id); assert.equal(question.options.length, 3);
    question.options.forEach(option => bilingual(option, question.id)); assert.ok(question.correct >= 0 && question.correct < question.options.length);
    if (question.soundId) assert.ok(clinical.findSound(question.soundId), question.id);
    for (const source of question.sources) assert.ok(clinical.sources[source], question.id + ':' + source);
  }
});

test('all sound patterns synthesize finite, bounded offline PCM; intentional silence is explicit', () => {
  for (const sound of clinical.sounds) {
    const result = audio.render(sound.audio, 8000, 'rest');
    assert.ok(result.samples.length > 0, sound.id); assert.equal(result.sampleRate, 8000); assert.ok(result.duration >= 3, sound.id);
    let finite = true; for (const sample of result.samples) if (!Number.isFinite(sample)) { finite = false; break; }
    assert.equal(finite, true, sound.id); assert.ok(peak(result.samples) <= 0.76001, sound.id);
    if (silent.has(sound.id)) assert.equal(peak(result.samples), 0, sound.id); else assert.ok(peak(result.samples) > 0.01, sound.id);
  }
});

test('WAV is deterministic, valid mono PCM and maneuvers alter the relevant sounds', () => {
  const hocm = clinical.findSound('hocm').audio; const rest = audio.render(hocm, 11025, 'rest'); const valsalva = audio.render(hocm, 11025, 'valsalva'); const squat = audio.render(hocm, 11025, 'squat');
  assert.deepEqual(audio.render(hocm, 11025, 'rest').samples, rest.samples);
  assert.ok(energy(valsalva.samples) > energy(rest.samples)); assert.ok(energy(rest.samples) > energy(squat.samples));
  const aortic = clinical.findSound('aortic-stenosis').audio; assert.ok(energy(audio.render(aortic, 11025, 'squat').samples) > energy(audio.render(aortic, 11025, 'valsalva').samples));
  const grip = clinical.findSound('aortic-regurg').audio; assert.ok(energy(audio.render(grip, 11025, 'handgrip').samples) > energy(audio.render(grip, 11025, 'rest').samples));
  const buffer = audio.wav(rest); const view = new DataView(buffer);
  assert.equal(Buffer.from(buffer, 0, 4).toString(), 'RIFF'); assert.equal(Buffer.from(buffer, 8, 4).toString(), 'WAVE'); assert.equal(Buffer.from(buffer, 36, 4).toString(), 'data');
  assert.equal(view.getUint32(4, true), buffer.byteLength - 8); assert.equal(view.getUint16(20, true), 1); assert.equal(view.getUint16(22, true), 1); assert.equal(view.getUint32(24, true), 11025); assert.equal(view.getUint32(40, true), rest.samples.length * 2);
});
