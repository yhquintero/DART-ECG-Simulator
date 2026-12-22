/* DART — síntesis de audio educativa. No contiene grabaciones clínicas ni datos de pacientes. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DARTAudio = factory();
}(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  var TAU = Math.PI * 2;
  function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }
  function phase(time, period) { return ((time / period) % 1 + 1) % 1; }
  function sine(time, frequency) { return Math.sin(TAU * time * frequency); }
  function random(seed) { return function () { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; }; }
  function hash(text) { var value = 2166136261; for (var i = 0; i < text.length; i++) { value ^= text.charCodeAt(i); value = (value * 16777619) >>> 0; } return value || 1; }
  function windowAt(value, start, end, shape) {
    if (value < start || value >= end) return 0;
    var x = (value - start) / (end - start);
    if (shape === 'decay') return Math.pow(1 - x, 1.5);
    if (shape === 'rise') return Math.pow(x, 1.3);
    if (shape === 'flat') return Math.min(1, x * 8, (1 - x) * 8);
    if (shape === 'plateau') return Math.min(1, x * 5, (1 - x) * 5);
    return Math.sin(Math.PI * x) * Math.sin(Math.PI * x);
  }
  function event(age, frequency, duration, gain) {
    if (age < 0 || age > duration) return 0;
    var env = (1 - Math.exp(-age * 220)) * Math.exp(-age * (4.8 / duration));
    return gain * env * (sine(age, frequency) + 0.30 * sine(age, frequency * 1.72) + 0.12 * sine(age, frequency * 2.31));
  }
  function click(age, frequency, gain) { return event(age, frequency, 0.075, gain) + event(age, frequency * 1.65, 0.045, gain * 0.22); }
  function cycleAge(p, at, period) { var age = (p - at) * period; if (age < 0) age += period; return age; }
  function murmur(p, start, end, shape, noise, toneFrequency, gain) { return windowAt(p, start, end, shape) * gain * (noise * 0.78 + (toneFrequency ? sine(p * 2.4, toneFrequency) * 0.22 : 0)); }
  function heart(t, p, period, spec, maneuver, noise) {
    var pattern = spec.pattern; var value = 0; var inspiration = Math.floor(t / 2.4) % 2 === 0;
    var s1 = event(cycleAge(p, 0.08, period), 78, 0.12, 0.65) + event(cycleAge(p, 0.08, period), 148, 0.075, 0.15);
    var s2 = event(cycleAge(p, 0.46, period), 118, 0.105, 0.55) + event(cycleAge(p, 0.46, period), 184, 0.075, 0.10);
    if (pattern === 's1') return s1;
    if (pattern === 's2') return s2;
    value = s1 + s2;
    if (pattern === 'split-s1') value += event(cycleAge(p, 0.08 + 0.065 / period, period), 90, 0.09, 0.42);
    if (pattern === 'loud-p2') value += event(cycleAge(p, 0.46 + 0.025 / period, period), 155, 0.10, 0.70);
    if (pattern === 's3' || pattern === 'carey-coombs') value += event(cycleAge(p, 0.60, period), 60, 0.17, 0.50) + event(cycleAge(p, 0.60, period), 86, 0.11, 0.17);
    if (pattern === 's4') value += event(cycleAge(p, 0.98, period), 67, 0.14, 0.45) + event(cycleAge(p, 0.98, period), 95, 0.10, 0.16);
    if (pattern === 'summation') { value += event(cycleAge(p, 0.67, period), 63, 0.16, 0.48); value += event(cycleAge(p, 0.88, period), 73, 0.13, 0.42); }
    if (pattern === 'split-phys' || pattern === 'split-fixed' || pattern === 'split-wide' || pattern === 'split-paradox') {
      var delay = pattern === 'split-fixed' ? 0.078 : pattern === 'split-wide' ? (inspiration ? 0.105 : 0.065) : pattern === 'split-paradox' ? (inspiration ? 0.008 : -0.075) : (inspiration ? 0.055 : 0.008);
      if (pattern === 'split-paradox') value -= s2;
      if (pattern === 'split-paradox') value += event(cycleAge(p, 0.46, period), 118, 0.105, 0.53);
      value += event(cycleAge(p, 0.46 + delay / period, period), 140, 0.085, 0.42);
    }
    if (pattern === 'ejection-click' || pattern === 'pulmonic-stenosis') value += click(cycleAge(p, 0.14, period), 680, 0.35);
    if (pattern === 'pulmonic-click') value += click(cycleAge(p, 0.14, period), 700, maneuver === 'inspiration' ? 0.16 : 0.44);
    if (pattern === 'opening-snap') value += click(cycleAge(p, 0.53, period), 540, 0.47);
    if (pattern === 'mvp') {
      var clickAt = maneuver === 'valsalva' ? 0.23 : maneuver === 'squat' ? 0.36 : 0.30;
      value += click(cycleAge(p, clickAt, period), 720, 0.45);
      value += murmur(p, clickAt + 0.025, 0.46, 'rise', noise.mid, 240, 0.21);
    }
    if (pattern === 'aortic-stenosis') value += murmur(p, 0.14, 0.43, 'crescendo', noise.mid, 260, maneuver === 'valsalva' ? 0.19 : maneuver === 'squat' ? 0.46 : 0.32);
    if (pattern === 'mitral-regurg') value += murmur(p, 0.08, 0.46, 'flat', noise.mid, 300, maneuver === 'handgrip' ? 0.48 : 0.34);
    if (pattern === 'aortic-regurg' || pattern === 'austin-flint') value += murmur(p, 0.48, 0.82, 'decay', noise.high, 460, pattern === 'austin-flint' ? 0.19 : maneuver === 'handgrip' ? 0.42 : 0.28);
    if (pattern === 'austin-flint') value += murmur(p, 0.62, 0.90, 'crescendo', noise.low, 145, 0.30);
    if (pattern === 'carey-coombs') value += murmur(p, 0.64, 0.84, 'crescendo', noise.low, 150, 0.30);
    if (pattern === 'mitral-stenosis') { value += click(cycleAge(p, 0.53, period), 540, 0.42); value += murmur(p, 0.56, 0.96, 'decay', noise.low, 130, 0.35) + murmur(p, 0.89, 0.98, 'rise', noise.low, 125, 0.18); }
    if (pattern === 'tricuspid-regurg') value += murmur(p, 0.08, 0.46, 'flat', noise.mid, 260, maneuver === 'inspiration' ? 0.45 : 0.28);
    if (pattern === 'tricuspid-stenosis') value += murmur(p, 0.55, 0.92, 'decay', noise.low, 135, maneuver === 'inspiration' ? 0.42 : 0.27);
    if (pattern === 'pulmonic-stenosis') value += murmur(p, 0.15, 0.43, 'crescendo', noise.mid, 275, maneuver === 'inspiration' ? 0.46 : 0.30);
    if (pattern === 'pulmonic-regurg') value += murmur(p, 0.48, 0.77, 'decay', noise.high, 435, maneuver === 'inspiration' ? 0.37 : 0.25);
    if (pattern === 'vsd') value += murmur(p, 0.08, 0.46, 'plateau', noise.mid, 280, maneuver === 'handgrip' ? 0.57 : 0.44);
    if (pattern === 'pda') { var continuous = 0.15 + 0.68 * Math.exp(-Math.pow((p - 0.47) / 0.23, 2)); value += continuous * (noise.mid * 0.62 + sine(t, 235) * 0.11); }
    if (pattern === 'hocm') value += murmur(p, 0.18, 0.46, 'rise', noise.mid, 255, maneuver === 'valsalva' ? 0.53 : maneuver === 'squat' ? 0.13 : 0.32) + event(cycleAge(p, 0.98, period), 67, 0.13, 0.18);
    if (pattern === 'pericardial-rub') value += (windowAt(p, 0.10, 0.26, 'crescendo') + 0.85 * windowAt(p, 0.48, 0.65, 'crescendo') + 0.40 * windowAt(p, 0.77, 0.91, 'crescendo')) * (noise.high * 0.55 + sine(t, 380) * 0.09);
    if (pattern === 'pericardial-knock') value += click(cycleAge(p, 0.52, period), 235, 0.67);
    if (pattern === 'innocent') value += murmur(p, 0.16, 0.40, 'crescendo', noise.mid, 235, 0.20);
    if (pattern === 'prosthetic') { value += click(cycleAge(p, 0.08, period), 1080, 0.75) + click(cycleAge(p, 0.55, period), 910, 0.42); }
    if (pattern === 'prosthetic-aortic') { value += click(cycleAge(p, 0.46, period), 1120, 0.76) + click(cycleAge(p, 0.14, period), 930, 0.38); }
    if (pattern === 'coarctation') value += murmur(p, 0.14, 0.44, 'crescendo', noise.mid, 285, 0.38) + murmur(p, 0.48, 0.63, 'decay', noise.mid, 235, 0.10);
    return value + noise.white * 0.006;
  }
  function lung(t, p, period, spec, noise) {
    var pattern = spec.pattern;
    if (pattern === 'absent') return 0;
    var insp = windowAt(p, 0.06, 0.50, 'crescendo'); var exp = windowAt(p, 0.54, 0.94, 'crescendo');
    var value = 0;
    if (pattern === 'vesicular') value = (insp * 0.30 + exp * 0.11) * (noise.low * 0.80 + noise.mid * 0.28);
    if (pattern === 'bronchovesicular') value = (insp * 0.34 + exp * 0.29) * (noise.mid * 0.62 + noise.low * 0.45);
    if (pattern === 'bronchial' || pattern === 'peripheral-bronchial') value = (insp * 0.28 + exp * 0.46) * (noise.mid * 0.75 + noise.high * 0.18 + sine(t, 180) * 0.09);
    if (pattern === 'fine-crackles' || pattern === 'squawk') {
      value = (insp * 0.20 + exp * 0.06) * noise.low;
      for (var f = 0; f < 5; f++) value += event(cycleAge(p, 0.32 + f * 0.037, period), 880 + f * 60, 0.025, 0.36) * (0.78 + noise.high * 0.28);
    }
    if (pattern === 'coarse-crackles') {
      value = (insp * 0.22 + exp * 0.10) * noise.low;
      for (var c = 0; c < 4; c++) value += event(cycleAge(p, 0.18 + c * 0.14, period), 245 + c * 41, 0.060, 0.44) * (0.75 + noise.mid * 0.45);
    }
    if (pattern === 'wheeze') value = (insp * 0.19 + exp * 0.50) * (sine(t, 490 + 22 * Math.sin(t * 3)) * 0.43 + sine(t, 720) * 0.16 + noise.mid * 0.25);
    if (pattern === 'monophonic') value = (insp * 0.10 + exp * 0.53) * (sine(t, 535) * 0.57 + noise.mid * 0.12);
    if (pattern === 'rhonchi') value = (insp * 0.33 + exp * 0.39) * (sine(t, 142) * 0.40 + sine(t, 191) * 0.15 + noise.low * 0.40);
    if (pattern === 'stridor') value = (insp * 0.62 + exp * 0.12) * (sine(t, 805) * 0.48 + sine(t, 1090) * 0.18 + noise.high * 0.11);
    if (pattern === 'pleural-rub') value = (windowAt(p, 0.17, 0.46, 'crescendo') + windowAt(p, 0.61, 0.88, 'crescendo')) * (noise.high * 0.56 + sine(t, 330) * 0.11);
    if (pattern === 'diminished') value = (insp * 0.07 + exp * 0.03) * (noise.low * 0.75 + noise.mid * 0.22);
    if (pattern === 'squawk') { var age = cycleAge(p, 0.43, period); if (age < 0.16) value += Math.sin(TAU * (650 * age + 360 * age * age)) * windowAt(age, 0, 0.16, 'crescendo') * 0.40; }
    if (pattern === 'resonance-normal' || pattern === 'bronchophony' || pattern === 'egophony' || pattern === 'pectoriloquy') {
      var phrase = t % 2.4; var envelope = windowAt(phrase, 0.20, 1.65, 'crescendo'); var fundamental = 125 + 4 * Math.sin(t * 3);
      var f1 = 520; var f2 = 1750; if (pattern === 'egophony' && Math.floor(t / 2.4) % 2 === 1) { f1 = 760; f2 = 1200; }
      if (pattern === 'resonance-normal') value = envelope * (sine(t, fundamental) * 0.13 + sine(t, f1) * 0.05 + noise.low * 0.05);
      if (pattern === 'bronchophony') value = envelope * (sine(t, fundamental) * 0.19 + sine(t, f1) * 0.15 + sine(t, f2) * 0.11 + noise.mid * 0.05);
      if (pattern === 'egophony') value = envelope * (sine(t, fundamental) * 0.15 + sine(t, f1) * 0.19 + sine(t, f2) * 0.13);
      if (pattern === 'pectoriloquy') value = envelope * (noise.mid * 0.24 + noise.high * 0.18 + sine(t, f1) * 0.10 + sine(t, f2) * 0.08);
    }
    return value;
  }
  function bowel(t, spec, noise) {
    var pattern = spec.pattern; if (pattern === 'absent') return 0;
    if (pattern === 'abdominal-rub') { var cycle = phase(t, 3.3); return (windowAt(cycle, 0.12, 0.45, 'crescendo') + windowAt(cycle, 0.60, 0.88, 'crescendo')) * (noise.high * 0.46 + sine(t, 325) * 0.08); }
    var events = pattern === 'hyper' ? [0.4, 1.0, 1.6, 2.25, 2.85, 3.45, 4.05, 4.7, 5.3, 5.9, 6.5] : pattern === 'hypo' ? [2.2, 5.8] : pattern === 'tinkling' ? [0.6, 1.0, 2.8, 3.15, 5.0, 5.4] : pattern === 'borborygmi' ? [0.8, 3.3, 5.8] : [0.8, 3.0, 5.2];
    var value = 0;
    for (var i = 0; i < events.length; i++) {
      var age = t - events[i]; if (age < 0) continue;
      var duration = pattern === 'borborygmi' ? 0.78 : pattern === 'tinkling' ? 0.22 : 0.29;
      if (age >= duration) continue;
      var envelope = windowAt(age, 0, duration, 'crescendo');
      if (pattern === 'tinkling') value += envelope * (sine(age, 820 + i * 33) * 0.43 + sine(age, 1150) * 0.13);
      else value += envelope * (sine(age, 180 + i * 27 + 65 * Math.sin(age * 13)) * 0.36 + noise.low * 0.45 + noise.mid * 0.12);
    }
    return value;
  }
  function vascular(t, p, period, spec, noise) {
    var pattern = spec.pattern; var value = 0;
    if (pattern === 'carotid') value = murmur(p, 0.10, 0.50, 'crescendo', noise.mid, 250, 0.50);
    if (pattern === 'abdominal') value = murmur(p, 0.12, 0.50, 'crescendo', noise.mid, 230, 0.45) + murmur(p, 0.52, 0.82, 'decay', noise.mid, 210, 0.15);
    if (pattern === 'duroziez') value = murmur(p, 0.12, 0.48, 'crescendo', noise.mid, 250, 0.48) + murmur(p, 0.54, 0.87, 'decay', noise.high, 340, 0.34);
    if (pattern === 'venous') value = (0.16 + 0.20 * windowAt(p, 0.50, 0.95, 'crescendo')) * (noise.low * 0.60 + sine(t, 190) * 0.16);
    if (pattern === 'fistula') value = (0.18 + 0.48 * windowAt(p, 0.09, 0.52, 'crescendo')) * (noise.mid * 0.63 + sine(t, 225) * 0.15);
    return value;
  }
  function pressure(t, p, period, spec, noise) {
    var pattern = spec.pattern; if (pattern === 'k5') return 0;
    if (pattern === 'sequence') { var stage = Math.floor(t / 2); if (stage >= 4) return 0; pattern = ['k1', 'k2', 'k3', 'k4'][stage]; }
    var beat = Math.floor(t / period); if (pattern === 'gap' && (beat === 2 || beat === 3)) return 0;
    var age = cycleAge(p, 0.12, period);
    if (pattern === 'k1' || pattern === 'gap') return event(age, 155, 0.09, 0.60) + event(age, 245, 0.06, 0.18);
    if (pattern === 'k2') return event(age, 145, 0.12, 0.27) + murmur(p, 0.13, 0.31, 'crescendo', noise.mid, 210, 0.34);
    if (pattern === 'k3') return event(age, 175, 0.075, 0.72) + event(age, 290, 0.055, 0.25);
    if (pattern === 'k4') return event(age, 95, 0.15, 0.30) + murmur(p, 0.13, 0.30, 'decay', noise.low, 145, 0.30);
    return 0;
  }
  function monitor(t, p, period, spec, noise) {
    var pattern = spec.pattern; var value = 0;
    if (pattern === 'qrs' || pattern === 'metronome') value = event(cycleAge(p, 0.10, period), pattern === 'metronome' ? 930 : 880, pattern === 'metronome' ? 0.055 : 0.10, 0.52);
    if (pattern === 'warning') { var warning = phase(t, 1.4); value = event(cycleAge(warning, 0.10, 1.4), 720, 0.12, 0.48) + event(cycleAge(warning, 0.28, 1.4), 720, 0.12, 0.48); }
    if (pattern === 'asystole') value = sine(t, 740) * (0.42 + 0.07 * Math.sin(t * 4));
    if (pattern === 'vf') { var urgent = phase(t, 0.65); value = event(cycleAge(urgent, 0.05, 0.65), 860, 0.10, 0.50) + event(cycleAge(urgent, 0.32, 0.65), 1040, 0.10, 0.50) + event(cycleAge(urgent, 0.58, 0.65), 860, 0.08, 0.45); }
    if (pattern === 'charge') { var local = t % 0.20; var frequency = 460 + (t / (spec.duration || 3)) * 680; value = event(local, frequency, 0.10, 0.37); }
    if (pattern === 'shock') { if (t > 0.32 && t < 0.46) value = noise.white * 0.75 * Math.exp(-(t - 0.32) * 15); }
    return value;
  }
  function render(spec, sampleRate, maneuver) {
    if (!spec || !spec.kind) return { samples: new Float32Array(0), sampleRate: sampleRate || 22050, duration: 0 };
    sampleRate = sampleRate || 22050;
    var duration = spec.duration || (spec.kind === 'heart' || spec.kind === 'vascular' || spec.kind === 'pressure' ? 6 : spec.kind === 'lung' || spec.kind === 'bowel' ? 7 : 4);
    var length = Math.round(sampleRate * duration); var samples = new Float32Array(length); var rng = random(hash(spec.pattern || spec.kind));
    var period = 60 / (spec.bpm || 72); if (spec.kind === 'lung') period = 60 / (spec.rr || 16);
    var low = 0; var mid = 0; var peak = 0;
    for (var i = 0; i < length; i++) {
      var t = i / sampleRate; var p = phase(t, period); var white = rng();
      low += 0.085 * (white - low); mid += 0.28 * (white - mid);
      var noise = { white: white, low: low * 3.8, mid: (mid - low) * 4.4, high: (white - mid) * 0.92 };
      var value = 0;
      if (spec.kind === 'heart') value = heart(t, p, period, spec, maneuver || 'rest', noise);
      else if (spec.kind === 'lung') value = lung(t, p, period, spec, noise);
      else if (spec.kind === 'bowel') value = bowel(t, spec, noise);
      else if (spec.kind === 'vascular') value = vascular(t, p, period, spec, noise);
      else if (spec.kind === 'pressure') value = pressure(t, p, period, spec, noise);
      else if (spec.kind === 'monitor') value = monitor(t, p, period, spec, noise);
      var fade = Math.min(1, t / 0.03, (duration - t) / 0.05);
      value *= fade; samples[i] = value; peak = Math.max(peak, Math.abs(value));
    }
    if (peak > 0.76) { var scale = 0.76 / peak; for (var j = 0; j < length; j++) samples[j] *= scale; }
    return { samples: samples, sampleRate: sampleRate, duration: duration };
  }
  function wav(rendered) {
    var samples = rendered.samples; var sampleRate = rendered.sampleRate; var length = samples.length * 2;
    var buffer = new ArrayBuffer(44 + length); var view = new DataView(buffer);
    function ascii(offset, text) { for (var i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i)); }
    ascii(0, 'RIFF'); view.setUint32(4, 36 + length, true); ascii(8, 'WAVE'); ascii(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); ascii(36, 'data'); view.setUint32(40, length, true);
    for (var index = 0; index < samples.length; index++) { var value = clamp(samples[index], -1, 1); view.setInt16(44 + index * 2, value < 0 ? Math.round(value * 32768) : Math.round(value * 32767), true); }
    return buffer;
  }
  return { render: render, wav: wav };
}));
