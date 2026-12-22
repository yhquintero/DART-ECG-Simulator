/* DART Sim Pro — Simulador ECG offline y multiplataforma (HTML5 Canvas). */
(function () {
  "use strict";

  function $(selector) { return document.querySelector(selector); }
  function $$(selector) { var list = document.querySelectorAll(selector); var result = []; for (var i = 0; i < list.length; i++) result.push(list[i]); return result; }
  function byId(id) { return document.getElementById(id); }
  function each(items, fn) { for (var i = 0; i < items.length; i++) fn(items[i], i); }
  function keys(object) { if (Object.keys) return Object.keys(object); var result = []; for (var key in object) if (Object.prototype.hasOwnProperty.call(object, key)) result.push(key); return result; }
  function hasClass(el, name) { return el && (el.classList ? el.classList.contains(name) : (" " + el.className + " ").indexOf(" " + name + " ") !== -1); }
  function setClass(el, name, enabled) {
    if (!el) return;
    if (el.classList) { if (enabled) el.classList.add(name); else el.classList.remove(name); }
    else if (enabled && !hasClass(el, name)) el.className += (el.className ? " " : "") + name;
    else if (!enabled && hasClass(el, name)) el.className = (" " + el.className + " ").replace(" " + name + " ", " ").replace(/^\s+|\s+$/g, "");
  }
  function setHidden(el, hidden) { setClass(el, "hidden", hidden); }
  function setPressed(el, pressed) { if (el) el.setAttribute("aria-pressed", pressed ? "true" : "false"); }
  function data(el, name) { return el.getAttribute("data-" + name); }
  function setText(el, value) { if (!el) return; if ("textContent" in el) el.textContent = value; else el.innerText = value; }
  function now() { return window.performance && window.performance.now ? window.performance.now() : new Date().getTime(); }
  function pad(value) { return value < 10 ? "0" + value : String(value); }
  function listen(el, type, fn) { if (el) { if (el.addEventListener) el.addEventListener(type, fn, false); else if (el.attachEvent) el.attachEvent("on" + type, fn); } }
  function on(id, fn) { var el = byId(id); if (el) el.onclick = fn; }
  function forEachKey(object, fn) { each(keys(object), function (key) { fn(key, object[key]); }); }

  var RHYTHMS = {
    NSR: { name: "Sinus Rhythm", desc: "Normal · P-QRS-T", hr: 60, sys: 120, dia: 80, spo2: 97, co2: 40, resp: 12, shockable: false },
    BRADY: { name: "Sinus Bradycardia", desc: "Lento < 60 bpm", hr: 42, sys: 96, dia: 60, spo2: 94, co2: 36, resp: 10, shockable: false },
    TACHY: { name: "Sinus Tachycardia", desc: "Rápido > 100 bpm", hr: 132, sys: 112, dia: 74, spo2: 96, co2: 35, resp: 22, shockable: false },
    AFIB: { name: "Atrial Fibrillation", desc: "Irregular sin onda P", hr: 110, sys: 108, dia: 70, spo2: 95, co2: 37, resp: 18, shockable: false },
    VT: { name: "Ventricular Tachycardia", desc: "QRS ancho · SIN pulso · Shock", hr: 170, sys: 0, dia: 0, spo2: 0, co2: 12, resp: 0, shockable: true },
    VF: { name: "Ventricular Fibrillation", desc: "Caótico · SIN pulso · Shock", hr: 0, sys: 0, dia: 0, spo2: 0, co2: 12, resp: 0, shockable: true },
    PEA: { name: "PEA", desc: "Actividad eléctrica sin pulso", hr: 52, sys: 0, dia: 0, spo2: 0, co2: 14, resp: 0, shockable: false },
    ASYSTOLE: { name: "Asystole", desc: "Línea isoeléctrica · No shock", hr: 0, sys: 0, dia: 0, spo2: 0, co2: 8, resp: 0, shockable: false },
    HB3: { name: "3rd Degree AV Block", desc: "Disociación AV", hr: 36, sys: 84, dia: 52, spo2: 90, co2: 32, resp: 14, shockable: false }
  };

  var SCENARIOS = {
    Default: [
      { id: 101, title: "Normal Sinus Rhythm", steps: ["NSR"] },
      { id: 102, title: "Symptomatic Bradycardia", steps: ["BRADY", "NSR"] }
    ],
    Acls: [
      { id: 120, title: "Cardiac Arrest VF -> ROSC", steps: ["VF", "PEA", "NSR"] },
      { id: 121, title: "Pulseless VT -> Shock -> NSR", steps: ["VT", "NSR"] }
    ],
    Nrp: [{ id: 130, title: "Neonatal Bradycardia", steps: ["BRADY", "NSR"] }],
    Pals: [{ id: 135, title: "Pediatric SVT / Tachy", steps: ["TACHY", "NSR"] }],
    Acos: [{ id: 138, title: "AFib RVR", steps: ["AFIB", "NSR"] }],
    Acls2020: [
      { id: 140, title: "MegaCode 1 OH Unstable", steps: ["BRADY", "VT", "PEA", "NSR"] },
      { id: 141, title: "MegaCode 2 OH Unstable", steps: ["BRADY", "VF", "ASYSTOLE", "PEA", "NSR"] },
      { id: 142, title: "MegaCode 3 OH Unstable", steps: ["BRADY", "VT", "PEA", "NSR"] },
      { id: 143, title: "MegaCode 4 OH Unstable", steps: ["VT", "VF", "PEA", "NSR"] },
      { id: 144, title: "MegaCode 5 Unstable", steps: ["BRADY", "VF", "ASYSTOLE", "NSR"] },
      { id: 145, title: "MegaCode 6 IH Unstable Brady 3rd Deg", steps: ["HB3", "VF", "PEA", "NSR"] },
      { id: 146, title: "MegaCode 7 IH Unstable VT_VF_PEA_ROSC", steps: ["VT", "VF", "PEA", "NSR"] }
    ]
  };

  var state = {
    running: true, rhythmKey: "NSR", scenario: SCENARIOS.Acls2020[0], stepIdx: 0,
    pacerOn: false, pacerPaused: false, pacerRate: 70, pacerAmp: 4, pulseMode: "normal", sync: false,
    energy: 150, charged: false, shocks: 0, tempF: 98.6, tempUnit: "F", lenUnit: "in",
    ecgColor: "#2dd4d4", ecgWidth: 2.2, ecgHidden: false, controlsHidden: false,
    cprMode: false, cprHits: [], cprDepth: 0, cprRate: 0, seconds: 0, clinicalVitals: null
  };
  var toastTimer;
  var modalStack = [];
  var savedScroll = 0;
  var beatDraft = null;
  var lastClock = new Date().getTime();
  var simTime = 0;
  var lastFrame = 0;
  var frameRequest = window.requestAnimationFrame || window.webkitRequestAnimationFrame || window.mozRequestAnimationFrame || function (fn) { return window.setTimeout(function () { fn(now()); }, 16); };
  var frameCancel = window.cancelAnimationFrame || window.webkitCancelAnimationFrame || window.mozCancelAnimationFrame || window.clearTimeout;
  var animationFrame = null;
  var resizeTimer = null;
  var canvasSupported = true;
  var initialized = false;
  var lastDrawRate = 60;
  var canvasMetrics = {};
  var cursors = {};
  var lastY = {};
  var mediaUrls = {};
  var mediaReaders = {};
  var presentationLanguage = "es";
  var clinicalState = { tab: "sounds", category: "all", soundId: "normal-heart", caseId: "normal", rareOnly: false, maneuver: "rest", quizIndex: 0, quizAnswers: [], quizFinished: false };
  var clinicalAudioUrl = null;
  var clinicalAudioKey = null;

  function setLanguage(language) {
    if (language !== "en" && language !== "es") language = "es";
    presentationLanguage = language;
    document.documentElement.lang = language;
    each($$("[data-es][data-en]"), function (el) { setText(el, el.getAttribute("data-" + language)); });
    each($$("[data-es-label][data-en-label]"), function (el) { el.setAttribute("aria-label", el.getAttribute("data-" + language + "-label")); });
    each($$("[data-es-placeholder][data-en-placeholder]"), function (el) { el.setAttribute("placeholder", el.getAttribute("data-" + language + "-placeholder")); });
    each($$("[data-language-scope]"), function (el) { el.setAttribute("lang", language); });
    each($$("[data-language]"), function (button) { setPressed(button, data(button, "language") === language); });
    try { if (window.localStorage) window.localStorage.setItem("dart-presentation-language", language); } catch (error) {}
    if (initialized && window.DARTClinical) { renderClinical(); applyRhythm(state.rhythmKey); }
  }
  each($$("[data-language]"), function (button) { button.onclick = function () { setLanguage(data(button, "language")); }; });
  try { if (window.localStorage) setLanguage(window.localStorage.getItem("dart-presentation-language") || "es"); } catch (error) { setLanguage("es"); }

  function updateConnectionNotice() {
    var notice = byId("connectionNotice");
    var link = byId("secureLink");
    if (!notice || !link) return;
    var hostname = (window.location.hostname || "").replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
    var local = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || /^10\./.test(hostname) || /^192\.168\./.test(hostname) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(hostname);
    var insecure = window.location.protocol === "http:" && local;
    setHidden(notice, !insecure);
    if (insecure) link.href = "https://" + window.location.host.replace(/\.:/, ":").replace(/\.$/, "") + window.location.pathname + window.location.search + window.location.hash;
  }
  updateConnectionNotice();
  listen(window, "hashchange", updateConnectionNotice);

  function toast(message) {
    var el = byId("toast");
    if (!el) return;
    setText(el, message);
    setHidden(el, false);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { setHidden(el, true); }, 2600);
  }

  function currentRhythm() {
    var base = RHYTHMS[state.rhythmKey];
    if (state.clinicalVitals && state.clinicalVitals.rhythm === state.rhythmKey) {
      var clinical = {};
      forEachKey(base, function (key, value) { clinical[key] = value; });
      each(["hr", "sys", "dia", "spo2", "co2", "resp"], function (key) { if (state.clinicalVitals[key] !== undefined) clinical[key] = state.clinicalVitals[key]; });
      base = clinical;
    }
    if (state.pacerOn && !state.pacerPaused && state.pacerAmp >= 4 && base.hr < state.pacerRate && state.rhythmKey !== "VF" && state.rhythmKey !== "ASYSTOLE") {
      var paced = {};
      forEachKey(base, function (key, value) { paced[key] = value; });
      paced.name = base.name + " (Paced)";
      paced.hr = state.pacerRate;
      paced.sys = Math.max(base.sys, 104);
      paced.dia = Math.max(base.dia, 66);
      paced.spo2 = Math.max(base.spo2, 95);
      return paced;
    }
    return base;
  }

  function formatDepth() {
    if (!state.cprDepth) return state.lenUnit === "cm" ? "0.0" : "0.00";
    return state.lenUnit === "cm" ? (state.cprDepth * 2.54).toFixed(1) : state.cprDepth.toFixed(2);
  }

  function updateDepth() {
    var unit = state.lenUnit === "cm" ? "cm" : "in";
    var value = formatDepth();
    setText(byId("cprDepthLabel"), "Depth (" + unit + ")");
    setText(byId("cprGaugeLabel"), "Depth (" + unit + ")");
    setText(byId("v-depth"), value);
    setText(byId("cprDepthTxt"), value);
  }

  function clearClinical() { state.clinicalVitals = null; }

  function applyRhythm(key) {
    if (!RHYTHMS[key]) return;
    var previousKey = state.rhythmKey;
    if (state.clinicalVitals && state.clinicalVitals.rhythm !== key) clearClinical();
    state.rhythmKey = key;
    var r = currentRhythm();
    setText(byId("v-hr"), r.hr);
    setText(byId("v-sys"), r.sys || "--");
    setText(byId("v-dia"), r.dia || "--");
    setText(byId("v-map"), r.sys ? "(" + Math.round((r.sys + 2 * r.dia) / 3) + ")" : "");
    setText(byId("v-spo2"), r.spo2 || "--");
    setText(byId("v-co2"), r.co2);
    setText(byId("v-resp"), r.resp);
    setText(byId("rhythmName"), r.name);
    setText(byId("rhythmDesc"), r.desc);
    setText(byId("scenarioBadge"), state.clinicalVitals ? (presentationLanguage === "en" ? "CASE" : "CASO") + " · " + key + " (" + r.hr + " bpm)" : state.scenario.id + " · " + key + " (" + r.hr + " bpm)");
    setText(byId("pacerRate"), state.pacerRate);
    setText(byId("pacerAmp"), state.pacerAmp);
    setText(byId("pacerState"), state.pacerOn ? (state.pacerPaused ? "PAUSED" : "ON") : "OFF");
    setPressed(byId("btnPacerOn"), state.pacerOn);
    setPressed(byId("btnPacerPause"), state.pacerPaused);
    setText(byId("v-energy"), state.energy + "j");
    setText(byId("v-shockCount"), "Shock - " + state.shocks);
    var temperature = state.clinicalVitals && state.clinicalVitals.tempF !== undefined ? state.clinicalVitals.tempF : state.tempF;
    setText(byId("v-temp"), state.tempUnit === "F" ? temperature.toFixed(1) + " °F" : (((temperature - 32) * 5) / 9).toFixed(1) + " °C");
    setClass(byId("btnSync"), "on", state.sync);
    setPressed(byId("btnSync"), state.sync);
    byId("btnShock").disabled = !state.charged;
    updateDepth();
    if (initialized && (previousKey !== key || lastDrawRate !== r.hr)) primeWaves();
    lastDrawRate = r.hr;
  }

  function setRunning(running) {
    if (state.running !== running) { updateClock(); state.running = running; lastClock = new Date().getTime(); }
    setPressed(byId("btnResume"), state.running);
    setPressed(byId("btnStop"), !state.running);
  }

  function updateClock() {
    var time = new Date();
    setText(byId("clock"), pad(time.getHours()) + ":" + pad(time.getMinutes()) + ":" + pad(time.getSeconds()));
    var timestamp = time.getTime();
    if (state.running) state.seconds += Math.max(0, Math.floor((timestamp - lastClock) / 1000));
    if (timestamp - lastClock >= 1000) lastClock += Math.floor((timestamp - lastClock) / 1000) * 1000;
    if (!state.running) lastClock = timestamp;
    setText(byId("alarmTimer"), pad(Math.floor(state.seconds / 60)) + ":" + pad(state.seconds % 60));
  }

  // ===== GENERADOR DE ONDAS =====
  function gauss(x, mu, s) { return Math.exp(-Math.pow((x - mu) / s, 2)); }
  function ecgSample(phase, key, t) {
    if (key === "ASYSTOLE") return (Math.random() - 0.5) * 0.03;
    if (key === "VF") return 0.45 * Math.sin(t * 21) + 0.3 * Math.sin(t * 34 + 1.1) + (Math.random() - 0.5) * 0.12;
    if (key === "VT") return 0.75 * Math.sin(phase * Math.PI * 2) - 0.25 * Math.sin(phase * Math.PI * 4);
    var p = key === "AFIB" ? (Math.random() - 0.5) * 0.08 : 0.14 * gauss(phase, 0.16, 0.035);
    var q = -0.14 * gauss(phase, 0.28, 0.012);
    var r = 0.95 * gauss(phase, 0.31, 0.015);
    var s = -0.25 * gauss(phase, 0.34, 0.014);
    var tw = 0.26 * gauss(phase, 0.55, 0.055);
    var spike = 0;
    if (state.pacerOn && !state.pacerPaused && state.pulseMode !== "nopacer" && phase > 0.25 && phase < 0.265) spike = 0.85;
    return p + q + r + s + tw + spike;
  }
  function bpSample(phase, r) {
    if (!r.sys) return 0;
    return 0.75 * gauss(phase, 0.38, 0.08) + 0.32 * gauss(phase, 0.54, 0.12) - 0.15;
  }
  function spo2Sample(phase, r) {
    if (!r.spo2) return 0;
    return 0.7 * gauss(phase, 0.42, 0.09) + 0.25 * gauss(phase, 0.6, 0.11) - 0.1;
  }
  function co2Sample(t, r) {
    if (!r.resp) return -0.35;
    var p = ((t * (r.resp / 60)) % 1 + 1) % 1;
    if (p < 0.45) return -0.35;
    if (p < 0.52) return -0.35 + ((p - 0.45) / 0.07) * 0.75;
    if (p < 0.88) return 0.4 + (p - 0.52) * 0.15;
    return 0.45 - ((p - 0.88) / 0.12) * 0.8;
  }

  // ===== CANVAS Y ANIMACIÓN =====
  var canvases = [
    { id: "cv-ecg", color: function () { return state.ecgColor; }, fn: function (ph, r, t) { return ecgSample(ph, state.rhythmKey, t); } },
    { id: "cv-bp", color: function () { return "#ef4444"; }, fn: function (ph, r) { return bpSample(ph, r); } },
    { id: "cv-spo2", color: function () { return "#a855f7"; }, fn: function (ph, r) { return spo2Sample(ph, r); } },
    { id: "cv-co2", color: function () { return "#d4e157"; }, fn: function (ph, r, t) { return co2Sample(t, r); } }
  ];

  function getCanvas(id) {
    var el = byId(id);
    if (!el || !el.getContext) return null;
    var width = el.clientWidth || Math.round(el.getBoundingClientRect().width);
    var height = el.clientHeight || Math.round(el.getBoundingClientRect().height);
    if (!width || !height) return null;
    var ratio = window.devicePixelRatio || 1;
    ratio = Math.max(1, Math.min(3, ratio));
    var pixelWidth = Math.round(width * ratio);
    var pixelHeight = Math.round(height * ratio);
    var ctx;
    try { ctx = el.getContext("2d"); } catch (error) { return null; }
    if (!ctx) return null;
    var previous = canvasMetrics[id];
    var changed = !previous || previous.width !== width || previous.height !== height || previous.ratio !== ratio || el.width !== pixelWidth || el.height !== pixelHeight;
    if (changed) {
      el.width = pixelWidth;
      el.height = pixelHeight;
      canvasMetrics[id] = { width: width, height: height, ratio: ratio };
      cursors[id] = 0;
      lastY[id] = undefined;
      ctx.setTransform ? ctx.setTransform(ratio, 0, 0, ratio, 0, 0) : ctx.scale(ratio, ratio);
    }
    return { el: el, ctx: ctx, width: width, height: height, changed: changed };
  }

  function clearCanvas(canvas, color) {
    canvas.ctx.fillStyle = color || "#101d2b";
    canvas.ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function clearAhead(ctx, x, width, height) {
    var gap = 14;
    ctx.fillStyle = "#101d2b";
    if (x + gap <= width) ctx.fillRect(x, 0, gap, height);
    else { ctx.fillRect(x, 0, width - x, height); ctx.fillRect(0, 0, x + gap - width, height); }
  }

  function primeCanvas(c, canvas) {
    if (!canvas) return;
    clearCanvas(canvas);
    var ctx = canvas.ctx;
    var r = currentRhythm(); var bpm = r.hr || 60;
    ctx.strokeStyle = c.color(); ctx.lineWidth = c.id === "cv-ecg" ? state.ecgWidth : 2; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    var step = canvas.width < 400 ? 0.5 : 1;
    for (var x = 0; x <= canvas.width; x += step) {
      var t = simTime - 6 + (x / canvas.width) * 6;
      var phase = ((t * (bpm / 60)) % 1 + 1) % 1;
      var y = canvas.height * 0.55 - c.fn(phase, r, t) * (canvas.height * 0.38);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); cursors[c.id] = 0; lastY[c.id] = undefined;
  }
  function primeWaves() {
    if (!canvasSupported) return;
    each(canvases, function (c) { primeCanvas(c, getCanvas(c.id)); });
  }

  function resizeCanvases() {
    each(canvases, function (c) {
      var canvas = getCanvas(c.id);
      if (canvas && canvas.changed) primeCanvas(c, canvas);
    });
    if (state.cprMode) drawCpr();
    if (hasClass(byId("modalBeat"), "hidden") === false) drawBeatPreview();
    if (hasClass(byId("modal12"), "hidden") === false) draw12Lead();
  }

  function drawWaves(delta) {
    if (!canvasSupported) return;
    var r = currentRhythm();
    var bpm = r.hr || 60;
    var phase = (simTime * (bpm / 60)) % 1;
    each(canvases, function (c) {
      var canvas = getCanvas(c.id);
      if (!canvas) return;
      var ctx = canvas.ctx;
      var width = canvas.width;
      var height = canvas.height;
      if (canvas.changed) primeCanvas(c, canvas);
      var x = cursors[c.id] || 0;
      var nx = (x + (width / 6) * delta) % width;
      clearAhead(ctx, nx, width, height);
      var value = c.fn(phase, r, simTime);
      var y = height * 0.55 - value * (height * 0.38);
      ctx.strokeStyle = c.color();
      ctx.lineWidth = c.id === "cv-ecg" ? state.ecgWidth : 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      if (nx > x && lastY[c.id] !== undefined) { ctx.moveTo(x, lastY[c.id]); ctx.lineTo(nx, y); }
      else { ctx.moveTo(nx, y); ctx.lineTo(nx + 1, y); }
      ctx.stroke();
      cursors[c.id] = nx;
      lastY[c.id] = y;
    });
  }

  function tick(timestamp) {
    if (lastFrame === 0) lastFrame = timestamp;
    var delta = Math.min(0.1, Math.max(0, (timestamp - lastFrame) / 1000));
    lastFrame = timestamp;
    if (state.running) { simTime += delta; drawWaves(delta); }
    animationFrame = frameRequest.call(window, tick);
  }

  function queueResize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resizeCanvases, 75);
  }

  function resetWaves() {
    simTime = 0;
    primeWaves();
  }

  function drawCpr() {
    var canvas = getCanvas("cv-cpr");
    if (!canvas) return;
    clearCanvas(canvas);
    if (!state.cprRate) return;
    var bars = 28;
    var barWidth = canvas.width / bars;
    for (var i = 0; i < bars; i++) {
      canvas.ctx.fillStyle = state.cprRate >= 100 && state.cprRate <= 120 ? "#16a34a" : "#ea580c";
      canvas.ctx.fillRect(i * barWidth + 2, 12, Math.max(1, barWidth - 4), canvas.height - 24);
    }
  }

  // ===== CONTROLES SUPERIORES =====
  on("btnStop", function () { setRunning(false); toast("Monitor en pausa"); });
  on("btnResume", function () { setRunning(true); toast("Monitor reanudado"); });
  on("btnReset", function () {
    state.stepIdx = 0; state.shocks = 0; state.charged = false; state.seconds = 0; lastClock = new Date().getTime(); clearClinical();
    applyRhythm(state.scenario.steps[0]); updateClock(); resetWaves(); toast("Escenario reiniciado");
  });
  on("btnPrev", function () { clearClinical(); state.stepIdx = Math.max(0, state.stepIdx - 1); applyRhythm(state.scenario.steps[state.stepIdx]); });
  on("btnNext", function () { clearClinical(); state.stepIdx = Math.min(state.scenario.steps.length - 1, state.stepIdx + 1); applyRhythm(state.scenario.steps[state.stepIdx]); });
  on("btnManual", function () { toast("Modo Manual: usa Rhythm Keypad o Previous/Next"); });

  var fallbackFullscreen = false;
  function isNativeFullscreen() { return document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement; }
  function syncFullscreen() {
    var active = !!isNativeFullscreen() || fallbackFullscreen;
    setPressed(byId("btnMax"), active);
    byId("btnMax").setAttribute("aria-label", active ? "Minimize" : "Maximize");
    byId("btnMax").title = active ? "Minimize" : "Maximize";
    setText($("#btnMax small"), active ? "Minimize" : "Maximize");
    setClass(byId("app"), "maximized", active);
    queueResize();
  }
  function toggleFallback() { fallbackFullscreen = !fallbackFullscreen; syncFullscreen(); }
  function fallbackIfUnsupported() { if (!isNativeFullscreen()) { toggleFallback(); toast(fallbackFullscreen ? "Vista ampliada; pulsa de nuevo para salir" : "Vista normal"); } }
  on("btnMax", function () {
    if (fallbackFullscreen) { toggleFallback(); return; }
    if (isNativeFullscreen()) {
      var exit = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
      if (exit) { try { var exiting = exit.call(document); if (exiting && exiting.then) exiting.then(syncFullscreen, syncFullscreen); } catch (error) { syncFullscreen(); } }
      return;
    }
    var root = document.documentElement;
    var enter = root.requestFullscreen || root.webkitRequestFullscreen || root.mozRequestFullScreen || root.msRequestFullscreen;
    if (!enter) { fallbackIfUnsupported(); return; }
    try {
      var entering = enter.call(root);
      if (entering && entering.then) entering.then(syncFullscreen, fallbackIfUnsupported);
      else if (entering === false) fallbackIfUnsupported();
    } catch (error) { fallbackIfUnsupported(); }
  });
  each(["fullscreenchange", "webkitfullscreenchange", "mozfullscreenchange", "MSFullscreenChange"], function (event) { listen(document, event, syncFullscreen); });

  // ===== OCULTAR PANELES =====
  function syncHidden() {
    setHidden(byId("row-ecg"), state.cprMode || state.ecgHidden);
    setHidden(byId("row-cpr"), !state.cprMode);
    setHidden(byId("deck"), state.controlsHidden);
    setHidden(byId("btnShowControls"), !state.controlsHidden);
    each($$("#hidePanel button"), function (button) {
      var target = data(button, "hide");
      var hidden = target === "row-ecg" ? state.ecgHidden : target === "deck" ? state.controlsHidden : hasClass(byId(target), "hidden");
      setPressed(button, hidden);
      if (target === "row-ecg") setText(button, hidden ? "Show HR" : "Hide HR");
      if (target === "row-bp") setText(button, hidden ? "Show BP" : "Hide BP");
      if (target === "row-spo2") setText(button, hidden ? "Show SPO2" : "Hide SPO2");
      if (target === "row-co2") setText(button, hidden ? "Show CO2" : "Hide CO2");
      if (target === "deck") setText(button, hidden ? "Show Controls" : "Hide Controls");
    });
    resizeCanvases();
  }
  each($$("#hidePanel button"), function (button) {
    button.onclick = function () {
      var target = data(button, "hide");
      if (target === "row-ecg") state.ecgHidden = !state.ecgHidden;
      else if (target === "deck") state.controlsHidden = !state.controlsHidden;
      else setHidden(byId(target), !hasClass(byId(target), "hidden"));
      syncHidden();
      if (target === "deck" && state.controlsHidden) byId("btnShowControls").focus();
    };
  });
  on("btnShowControls", function () { state.controlsHidden = false; syncHidden(); $("#hidePanel [data-hide='deck']").focus(); });

  // ===== PACER =====
  on("btnPacerOn", function () { state.pacerOn = !state.pacerOn; applyRhythm(state.rhythmKey); });
  on("btnPacerPause", function () { state.pacerPaused = !state.pacerPaused; applyRhythm(state.rhythmKey); });
  on("pRateUp", function () { state.pacerRate = Math.min(180, state.pacerRate + 5); applyRhythm(state.rhythmKey); });
  on("pRateDown", function () { state.pacerRate = Math.max(30, state.pacerRate - 5); applyRhythm(state.rhythmKey); });
  on("pAmpUp", function () { state.pacerAmp = Math.min(20, state.pacerAmp + 1); applyRhythm(state.rhythmKey); });
  on("pAmpDown", function () { state.pacerAmp = Math.max(0, state.pacerAmp - 1); applyRhythm(state.rhythmKey); });
  on("btnSync", function () {
    if (state.pulseMode === "nosync") { toast("SYNC desactivado por la opción No sync del editor"); return; }
    state.sync = !state.sync; applyRhythm(state.rhythmKey); toast("SYNC " + (state.sync ? "ON" : "OFF"));
  });

  // ===== AED / DESFIBRILADOR =====
  var ENERGIES = [50, 100, 120, 150, 200, 300, 360];
  function energyIndex() { for (var i = 0; i < ENERGIES.length; i++) if (ENERGIES[i] === state.energy) return i; return 0; }
  on("eUp", function () { state.energy = ENERGIES[Math.min(ENERGIES.length - 1, energyIndex() + 1)]; applyRhythm(state.rhythmKey); });
  on("eDown", function () { state.energy = ENERGIES[Math.max(0, energyIndex() - 1)]; applyRhythm(state.rhythmKey); });
  on("btnAnalyze", function () { var r = RHYTHMS[state.rhythmKey]; toast(r.shockable ? "⚡ Ritmo DESFIBRILABLE detectado: pulsa Charge" : "Ritmo NO desfibrilable — continúa RCP"); });
  on("btnCharge", function () { state.charged = true; applyRhythm(state.rhythmKey); toast("Cargado a " + state.energy + "J"); });
  on("btnDisarm", function () { state.charged = false; applyRhythm(state.rhythmKey); toast("Desarmado"); });
  on("btnShock", function () {
    if (!state.charged) return;
    state.shocks++; state.charged = false;
    if (RHYTHMS[state.rhythmKey].shockable) { applyRhythm("NSR"); toast("⚡ Shock " + state.energy + "J administrado → ROSC (Sinus Rhythm)"); }
    else { applyRhythm(state.rhythmKey); toast("⚡ Shock " + state.energy + "J administrado"); }
  });

  // ===== MODALES =====
  function modalFocus(modal) {
    var card = modal.querySelector(".modal-card");
    if (card && card.focus) card.focus();
  }
  function openModal(id) {
    var modal = byId(id);
    if (!modal || modalStack.length && modalStack[modalStack.length - 1].id === id) return;
    if (!modalStack.length) {
      savedScroll = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
      document.body.style.position = "fixed";
      document.body.style.top = "-" + savedScroll + "px";
      document.body.style.width = "100%";
      setClass(document.body, "modal-open", true);
    }
    var previous = modalStack[modalStack.length - 1];
    if (previous) byId(previous.id).setAttribute("aria-hidden", "true");
    modalStack.push({ id: id, focus: document.activeElement, z: 50 + modalStack.length });
    modal.style.zIndex = 50 + modalStack.length - 1;
    modal.setAttribute("aria-hidden", "false");
    setHidden(modal, false);
    modalFocus(modal);
    if (id === "modalBeat") drawBeatPreview();
    if (id === "modal12") draw12Lead();
  }
  function closeModal(id) {
    if (!modalStack.length) return;
    var current = modalStack[modalStack.length - 1];
    if (id && current.id !== id) return;
    modalStack.pop();
    var modal = byId(current.id);
    setHidden(modal, true); modal.setAttribute("aria-hidden", "true");
    if (current.id === "modalBeat") beatDraft = null;
    if (modalStack.length) {
      var previous = modalStack[modalStack.length - 1];
      byId(previous.id).setAttribute("aria-hidden", "false");
    } else {
      document.body.style.position = ""; document.body.style.top = ""; document.body.style.width = "";
      setClass(document.body, "modal-open", false);
      window.scrollTo(0, savedScroll);
    }
    if (current.focus && current.focus.focus) current.focus.focus();
  }
  each($$(".modal-close, [data-close]"), function (button) { button.onclick = function () { closeModal(data(button, "close")); }; });
  each($$(".modal"), function (modal) {
    listen(modal, "click", function (event) { if (event.target === modal) closeModal(modal.id); });
  });
  function trapFocus(event) {
    if (!modalStack.length || (event.key !== "Tab" && event.keyCode !== 9)) return;
    var modal = byId(modalStack[modalStack.length - 1].id);
    var focusables = $$("#" + modal.id + " button:not([disabled]), #" + modal.id + " input:not([disabled]), #" + modal.id + " a[href], #" + modal.id + " audio[controls], #" + modal.id + " video[controls]");
    var visible = [];
    each(focusables, function (el) { if (el.offsetWidth || el.offsetHeight || el.getClientRects().length) visible.push(el); });
    focusables = visible;
    if (!focusables.length) return;
    var first = focusables[0]; var last = focusables[focusables.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === modal.querySelector(".modal-card"))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  listen(document, "keydown", function (event) {
    if (modalStack.length && (event.key === "Escape" || event.key === "Esc" || event.keyCode === 27)) { event.preventDefault(); closeModal(); return; }
    trapFocus(event);
  });

  function renderScenarios(tab) {
    tab = tab || "Acls2020";
    var tabs = byId("scenarioTabs"); var list = byId("scenarioList");
    tabs.innerHTML = ""; list.innerHTML = "";
    forEachKey(SCENARIOS, function (key) {
      var button = document.createElement("button"); button.type = "button"; setText(button, key); setClass(button, "active", key === tab); setPressed(button, key === tab);
      button.onclick = function () { renderScenarios(key); };
      tabs.appendChild(button);
    });
    each(SCENARIOS[tab], function (scenario) {
      var item = document.createElement("button"); item.type = "button"; item.className = "scenario-item";
      var title = document.createElement("b"); setText(title, scenario.id + " " + scenario.title);
      var steps = document.createElement("small"); setText(steps, scenario.steps.join(" → "));
      item.appendChild(title); item.appendChild(steps);
      item.onclick = function () { clearClinical(); state.scenario = scenario; state.stepIdx = 0; applyRhythm(scenario.steps[0]); closeModal("modalScenarios"); toast("Escenario " + scenario.id + " cargado"); };
      list.appendChild(item);
    });
  }
  on("btnScenarios", function () { renderScenarios(); openModal("modalScenarios"); });
  on("btnRunSchedule", function () {
    clearClinical(); state.stepIdx = (state.stepIdx + 1) % state.scenario.steps.length;
    applyRhythm(state.scenario.steps[state.stepIdx]);
    toast("Paso " + (state.stepIdx + 1) + "/" + state.scenario.steps.length + ": " + state.rhythmKey);
  });

  var keypad = byId("keypadGrid");
  forEachKey(RHYTHMS, function (key, rhythm) {
    var button = document.createElement("button"); button.type = "button";
    setText(button, rhythm.name); var description = document.createElement("small"); setText(description, rhythm.desc);
    button.appendChild(description);
    button.onclick = function () { clearClinical(); applyRhythm(key); closeModal("modalKeypad"); };
    keypad.appendChild(button);
  });
  on("btnKeypad", function () { openModal("modalKeypad"); });

  // ===== CONFIGURACIÓN Y EDITOR =====
  on("btnSettings", function () { openModal("modalSettings"); });
  each($$("input[name='temp']"), function (radio) { radio.onchange = function () { state.tempUnit = radio.value; applyRhythm(state.rhythmKey); }; });
  each($$("input[name='len']"), function (radio) { radio.onchange = function () { state.lenUnit = radio.value; updateDepth(); }; });
  function updateBeatControls() {
    if (!beatDraft) return;
    setText(byId("thickVal"), Math.round(beatDraft.width * 4.5));
    each($$("#beatColors button"), function (button) { setPressed(button, data(button, "color") === beatDraft.color); });
    each($$("input[name='pulse']"), function (radio) { radio.checked = radio.value === beatDraft.pulse; });
  }
  on("setRhythms", function () {
    beatDraft = { color: state.ecgColor, width: state.ecgWidth, pulse: state.pulseMode };
    updateBeatControls(); openModal("modalBeat");
  });
  on("setPacer", function () { toast("Ajusta Rate y mAMP en el panel Pacer inferior"); });
  on("setShock", function () { toast("Ritmos desfibrilables: VT y VF"); });
  on("setMedia", function () { openModal("modalMedia"); });

  function drawBeatPreview() {
    var canvas = getCanvas("cv-beat");
    if (!canvas) return;
    clearCanvas(canvas, "#111827");
    var ctx = canvas.ctx;
    ctx.strokeStyle = beatDraft ? beatDraft.color : state.ecgColor;
    ctx.lineWidth = (beatDraft ? beatDraft.width : state.ecgWidth) * 2;
    ctx.beginPath();
    for (var x = 0; x < canvas.width; x++) {
      var phase = x / canvas.width;
      var y = canvas.height * 0.65 - ecgSample(phase, state.rhythmKey, phase) * (canvas.height * 0.5);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  each($$("#beatColors button"), function (button) { button.onclick = function () { if (beatDraft) { beatDraft.color = data(button, "color"); updateBeatControls(); drawBeatPreview(); } }; });
  each($$("input[name='pulse']"), function (radio) { radio.onchange = function () { if (beatDraft) { beatDraft.pulse = radio.value; drawBeatPreview(); } }; });
  on("thickUp", function () { if (beatDraft) { beatDraft.width = Math.min(5, beatDraft.width + 0.5); updateBeatControls(); drawBeatPreview(); } });
  on("thickDown", function () { if (beatDraft) { beatDraft.width = Math.max(1, beatDraft.width - 0.5); updateBeatControls(); drawBeatPreview(); } });
  on("beatOk", function () {
    if (beatDraft) { state.ecgColor = beatDraft.color; state.ecgWidth = beatDraft.width; state.pulseMode = beatDraft.pulse; if (state.pulseMode === "nosync") state.sync = false; applyRhythm(state.rhythmKey); primeWaves(); }
    closeModal("modalBeat");
  });

  // ===== 12 DERIVACIONES, MEDICACIÓN Y AYUDA =====
  function draw12Lead() {
    var canvas = getCanvas("cv-12lead");
    if (!canvas) return;
    clearCanvas(canvas, "#0b1220");
    var names = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
    var cols = canvas.width < 520 ? 2 : 4;
    var rows = Math.ceil(names.length / cols);
    var cellWidth = canvas.width / cols; var cellHeight = canvas.height / rows;
    var ctx = canvas.ctx;
    each(names, function (name, index) {
      var col = index % cols; var row = Math.floor(index / cols);
      var x0 = col * cellWidth + 8; var y0 = row * cellHeight + cellHeight * 0.63;
      ctx.fillStyle = "#9ca3af"; ctx.font = "11px sans-serif"; ctx.fillText(name, x0, row * cellHeight + 15);
      ctx.strokeStyle = state.ecgColor; ctx.lineWidth = 1.5; ctx.beginPath();
      var available = cellWidth - 16;
      for (var x = 0; x < available; x++) {
        var phase = (x % (available / 3)) / (available / 3);
        var amp = name === "aVR" ? -1 : 1;
        var y = y0 - amp * ecgSample(phase, state.rhythmKey, phase) * (cellHeight * 0.3);
        if (x === 0) ctx.moveTo(x0 + x, y); else ctx.lineTo(x0 + x, y);
      }
      ctx.stroke();
    });
  }
  on("btn12Lead", function () { openModal("modal12"); });
  var MEDS = [
    { name: "Epinephrine 1 mg IV", action: function () { toast("Epinephrine 1 mg IV administrada"); } },
    { name: "Amiodarone 300 mg IV", action: function () { toast("Amiodarone 300 mg IV administrada"); } },
    { name: "Atropine 1 mg IV", action: function () { if (state.rhythmKey === "BRADY") applyRhythm("NSR"); toast("Atropine 1 mg IV administrada"); } },
    { name: "Adenosine 6 mg IV", action: function () { if (state.rhythmKey === "TACHY") applyRhythm("NSR"); toast("Adenosine 6 mg IV administrada"); } }
  ];
  each(MEDS, function (med) {
    var button = document.createElement("button"); button.type = "button"; setText(button, med.name);
    button.onclick = function () { med.action(); closeModal("modalMeds"); };
    byId("medsList").appendChild(button);
  });
  on("btnMeds", function () { openModal("modalMeds"); });
  on("btnNibp", function () { toast("NIBP: " + byId("v-sys").textContent + "/" + byId("v-dia").textContent + " mmHg"); });
  on("btnHelp", function () {
    setText(byId("helpTitle"), "Help — Guía rápida");
    byId("helpBody").innerHTML = "<p>1. Elige un ritmo en <b>Rhythm Keypad</b> o un caso en <b>Scenarios</b>.<br>2. Prueba <b>AED MODE</b> (Analyze → Charge → Shock) en VT o VF.<br>3. Activa <b>PACER</b> en bradicardia.<br>4. Pulsa <b>CPR</b> (❤) y usa <b>Espacio</b> o el botón <b>COMPRESS</b> para practicar compresiones.</p>";
    openModal("modalHelp");
  });
  on("btnTasks", function () {
    setText(byId("helpTitle"), "Tasks — Escenario actual");
    byId("helpBody").innerHTML = "<p><b>" + state.scenario.id + " " + state.scenario.title + "</b><br>Secuencia: " + state.scenario.steps.join(" → ") + "</p>";
    openModal("modalHelp");
  });

  // ===== MEDIOS LOCALES (SIN SUBIR ARCHIVOS) =====
  function clearMedia(kind) {
    var preview = byId("media" + kind + "Preview");
    var input = byId("media" + kind);
    if (preview && preview.pause) preview.pause();
    if (preview) { preview.removeAttribute("src"); if (preview.load) preview.load(); }
    if (input) input.value = "";
    setHidden(preview, true);
    if (mediaUrls[kind] && window.URL && window.URL.revokeObjectURL) window.URL.revokeObjectURL(mediaUrls[kind]);
    delete mediaUrls[kind];
    if (mediaReaders[kind] && mediaReaders[kind].readyState === 1) mediaReaders[kind].abort();
    delete mediaReaders[kind];
  }
  function showMedia(kind, input) {
    var file = input.files && input.files[0];
    clearMedia(kind);
    if (!file) return;
    var preview = byId("media" + kind + "Preview");
    if (!preview) return;
    function display(url) { preview.src = url; setHidden(preview, false); }
    if (window.URL && window.URL.createObjectURL) {
      var url = window.URL.createObjectURL(file); mediaUrls[kind] = url; display(url);
    } else if (window.FileReader) {
      var reader = new window.FileReader(); mediaReaders[kind] = reader;
      reader.onload = function () { if (mediaReaders[kind] === reader) { display(reader.result); delete mediaReaders[kind]; } };
      reader.onerror = function () { toast("No se pudo abrir el archivo seleccionado"); };
      reader.readAsDataURL(file);
    } else toast("Este navegador no puede abrir archivos locales");
  }
  var mediaKinds = ["Image", "Audio", "Video"];
  each(mediaKinds, function (kind) {
    var input = byId("media" + kind);
    listen(input, "change", function () { showMedia(kind, input); });
    var preview = byId("media" + kind + "Preview");
    listen(preview, "error", function () { if (preview.getAttribute("src")) toast("Formato no compatible con este navegador"); });
  });
  function openMedia(kind) { openModal("modalMedia"); if (kind) byId("media" + kind).focus(); }
  on("btnMediaPanel", function () { openMedia(); });
  on("btnMedia1", function () { openMedia("Image"); });
  on("btnMedia2", function () { openMedia("Audio"); });
  on("btnMedia3", function () { openMedia("Video"); });
  on("btnClearMedia", function () { each(mediaKinds, clearMedia); });
  listen(window, "beforeunload", function () { each(mediaKinds, clearMedia); });

  // ===== MODO CPR =====
  function toggleCpr(on) {
    state.cprMode = on;
    setHidden(byId("schedulePanel"), on); setHidden(byId("cprPanel"), !on);
    setPressed(byId("btnCpr"), on); setPressed(byId("btnCpr2"), on);
    syncHidden(); if (on) drawCpr();
  }
  on("btnCpr", function () { toggleCpr(!state.cprMode); });
  on("btnCpr2", function () { toggleCpr(true); });
  on("btnCprClose", function () { toggleCpr(false); });
  function doCompress() {
    if (!state.cprMode) return;
    var time = now();
    state.cprHits.push(time);
    var recent = [];
    each(state.cprHits, function (hit) { if (time - hit < 5000) recent.push(hit); });
    state.cprHits = recent;
    var elapsed = time - state.cprHits[0];
    var rate = state.cprHits.length > 1 && elapsed > 0 ? Math.round((state.cprHits.length - 1) / (elapsed / 60000)) : 105;
    rate = Math.max(0, Math.min(300, rate));
    state.cprRate = rate; state.cprDepth = +(1.8 + Math.random() * 0.5).toFixed(2);
    updateDepth(); setText(byId("v-cprrate"), rate); setText(byId("cprRateTxt"), rate);
    byId("depthFill").style.height = Math.min(100, (state.cprDepth / 2.5) * 100) + "%";
    var deg = Math.max(-70, Math.min(70, (rate - 110) * 1.5));
    byId("rateNeedle").style.transform = "rotate(" + deg + "deg)";
    var ccf = rate >= 100 && rate <= 120 ? 85 : 65;
    setText(byId("ccfScore"), ccf); setText(byId("ccfLabel"), ccf >= 80 ? "Very Good" : "Adjust Rate");
    drawCpr();
  }
  on("btnCompress", doCompress);
  listen(window, "keydown", function (event) {
    var target = event.target || event.srcElement;
    var tag = target && target.tagName ? target.tagName.toLowerCase() : "";
    if ((event.code === "Space" || event.key === " " || event.keyCode === 32) && state.cprMode && !modalStack.length && tag !== "button" && tag !== "input" && tag !== "textarea" && tag !== "select") {
      event.preventDefault(); if (!event.repeat) doCompress();
    }
  });

  // ===== LABORATORIO CLÍNICO, AUDIO Y PRÁCTICA =====
  function clinicalText(es, en) { return presentationLanguage === "en" ? en : es; }
  function clinicalLocal(value) { return window.DARTClinical.local(value, presentationLanguage); }
  function clinicalElement(tag, text, className) { var element = document.createElement(tag); if (text !== undefined) setText(element, text); if (className) element.className = className; return element; }
  function clinicalParagraph(container, label, value) { var paragraph = clinicalElement("p"); paragraph.appendChild(clinicalElement("strong", label + ": ")); paragraph.appendChild(document.createTextNode(value)); container.appendChild(paragraph); }
  function clinicalSources(container, ids) {
    if (!container) return; container.innerHTML = "";
    if (!ids || !ids.length) return;
    container.appendChild(clinicalElement("strong", clinicalText("Fuentes clínicas", "Clinical sources")));
    each(ids, function (id) {
      var source = window.DARTClinical.sources[id]; if (!source) return;
      var link = clinicalElement("a", source.name); link.href = source.url; link.target = "_blank"; link.rel = "noopener noreferrer"; container.appendChild(link);
    });
  }
  function activateClinicalTab(tab, focus) {
    if (tab !== "sounds" && tab !== "cases" && tab !== "quiz") return;
    clinicalState.tab = tab;
    each($$("[data-clinical-tab]"), function (button) {
      var active = data(button, "clinical-tab") === tab; button.setAttribute("aria-selected", active ? "true" : "false"); button.tabIndex = active ? 0 : -1;
      var panel = byId(button.getAttribute("aria-controls")); setHidden(panel, !active); if (active && focus) button.focus();
    });
  }
  function renderClinicalCategories() {
    var target = byId("clinicalCategories"); if (!target) return; target.innerHTML = "";
    var all = clinicalElement("button", clinicalText("Todas", "All")); all.type = "button"; all.setAttribute("data-category", "all");
    function add(button, id) { setPressed(button, clinicalState.category === id); button.onclick = function () { clinicalState.category = id; renderClinicalCategories(); renderSoundList(); var next = target.querySelector('[data-category="' + id + '"]'); if (next) next.focus(); }; target.appendChild(button); }
    add(all, "all");
    each(window.DARTClinical.categories, function (category) { var button = clinicalElement("button", clinicalLocal(category.name)); button.type = "button"; button.setAttribute("data-category", category.id); add(button, category.id); });
  }
  function renderSoundList() {
    var list = byId("clinicalList"); if (!list) return; list.innerHTML = "";
    var sounds = window.DARTClinical.search(clinicalState.category, byId("clinicalSearch").value, presentationLanguage);
    setText(byId("clinicalCount"), sounds.length + " " + clinicalText("sonidos", "sounds"));
    if (!sounds.length) { list.appendChild(clinicalElement("p", clinicalText("No se encontraron sonidos. Prueba otra palabra o categoría.", "No sounds found. Try another word or category."), "clinical-empty")); return; }
    each(sounds, function (sound) {
      var button = clinicalElement("button"); button.type = "button"; button.setAttribute("data-sound", sound.id); setPressed(button, sound.id === clinicalState.soundId);
      button.appendChild(clinicalElement("span", clinicalLocal(sound.name)));
      var category = window.DARTClinical.findCategory(sound.category);
      button.appendChild(clinicalElement("small", clinicalLocal(category.name) + (sound.rare ? " · " + clinicalText("Poco frecuente", "Less common") : "")));
      button.onclick = function () { selectClinicalSound(sound.id, false); var next = list.querySelector('[data-sound="' + sound.id + '"]'); if (next) next.focus(); };
      list.appendChild(button);
    });
  }
  function renderSoundDetail() {
    var detail = byId("clinicalDetail"); if (!detail) return; detail.innerHTML = "";
    var sound = window.DARTClinical.findSound(clinicalState.soundId); if (!sound) return;
    var category = window.DARTClinical.findCategory(sound.category);
    detail.appendChild(clinicalElement("h3", clinicalLocal(sound.name)));
    var tag = clinicalElement("span", clinicalLocal(category.name), "clinical-tag"); detail.appendChild(tag);
    if (sound.rare) detail.appendChild(clinicalElement("span", clinicalText("Raro / poco frecuente", "Rare / less common"), "clinical-tag clinical-rare"));
    clinicalParagraph(detail, clinicalText("Significado", "Meaning"), clinicalLocal(sound.meaning));
    clinicalParagraph(detail, clinicalText("Localización", "Location"), clinicalLocal(sound.location));
    clinicalParagraph(detail, clinicalText("Momento", "Timing"), clinicalLocal(sound.timing));
    clinicalParagraph(detail, clinicalText("Pista clínica", "Clinical clue"), clinicalLocal(sound.tip));
    var sources = clinicalElement("div", undefined, "clinical-sources"); detail.appendChild(sources); clinicalSources(sources, sound.sources);
    var wrap = byId("clinicalManeuverWrap"); var select = byId("clinicalManeuver");
    var maneuvers = sound.audio.maneuvers || [];
    setHidden(wrap, !maneuvers.length); select.innerHTML = "";
    if (maneuvers.length) {
      if (maneuvers.indexOf(clinicalState.maneuver) === -1) clinicalState.maneuver = "rest";
      each(maneuvers, function (id) {
        var option = clinicalElement("option", id === "rest" ? clinicalText("Reposo", "Rest") : id === "valsalva" ? "Valsalva" : id === "squat" ? clinicalText("Sentadilla", "Squat") : id === "handgrip" ? clinicalText("Apretar manos", "Handgrip") : clinicalText("Inspiración", "Inspiration")); option.value = id; select.appendChild(option);
      });
      select.value = clinicalState.maneuver;
    } else clinicalState.maneuver = "rest";
    syncClinicalAudioStatus();
  }
  function syncClinicalAudioStatus() {
    var status = byId("clinicalAudioStatus"); var audio = byId("clinicalAudio"); if (!status || !audio) return;
    var sound = window.DARTClinical.findSound(clinicalState.soundId); if (!sound) return;
    if (!clinicalAudioKey) setText(status, clinicalText("Selecciona un sonido y pulsa Reproducir. Usa volumen bajo.", "Select a sound and press Play. Use low volume."));
    else if (!audio.paused && !audio.ended) setText(status, clinicalText("Reproduciendo: ", "Playing: ") + clinicalLocal(sound.name));
    else if (audio.ended) setText(status, clinicalText("Finalizado: ", "Finished: ") + clinicalLocal(sound.name));
    else setText(status, clinicalText("Listo: ", "Ready: ") + clinicalLocal(sound.name));
  }
  function stopClinicalAudio(clear) {
    var audio = byId("clinicalAudio"); if (!audio) return;
    if (audio.pause) audio.pause(); try { audio.currentTime = 0; } catch (error) {}
    if (clear) {
      audio.removeAttribute("src"); if (audio.load) audio.load();
      if (clinicalAudioUrl && window.URL && window.URL.revokeObjectURL) window.URL.revokeObjectURL(clinicalAudioUrl);
      clinicalAudioUrl = null; clinicalAudioKey = null;
    }
    byId("clinicalStop").disabled = !clinicalAudioKey;
    syncClinicalAudioStatus();
  }
  function selectClinicalSound(id, reveal) {
    var sound = window.DARTClinical.findSound(id); if (!sound) return;
    if (reveal) { clinicalState.category = "all"; byId("clinicalSearch").value = ""; }
    if (clinicalState.soundId !== id) { stopClinicalAudio(true); clinicalState.soundId = id; clinicalState.maneuver = "rest"; }
    renderClinicalCategories(); renderSoundList(); renderSoundDetail();
    if (reveal) byId("clinicalPlay").focus();
  }
  function prepareClinicalAudio() {
    var sound = window.DARTClinical.findSound(clinicalState.soundId); var audio = byId("clinicalAudio");
    if (!sound || !audio || !window.DARTAudio) { setText(byId("clinicalAudioStatus"), clinicalText("Este navegador no puede generar el audio.", "This browser cannot generate the audio.")); return false; }
    var key = sound.id + ":" + clinicalState.maneuver;
    if (clinicalAudioKey === key && audio.getAttribute("src")) return true;
    stopClinicalAudio(true);
    try {
      var buffer = window.DARTAudio.wav(window.DARTAudio.render(sound.audio, 22050, clinicalState.maneuver));
      if (window.Blob && window.URL && window.URL.createObjectURL) { clinicalAudioUrl = window.URL.createObjectURL(new window.Blob([buffer], { type: "audio/wav" })); audio.src = clinicalAudioUrl; }
      else if (window.btoa) { var bytes = new Uint8Array(buffer); var binary = ""; for (var i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); audio.src = "data:audio/wav;base64," + window.btoa(binary); }
      else { setText(byId("clinicalAudioStatus"), clinicalText("Este navegador no puede abrir el audio sintetizado.", "This browser cannot open synthetic audio.")); return false; }
      audio.volume = Number(byId("clinicalVolume").value); audio.loop = byId("clinicalLoop").checked;
      if (audio.load) audio.load(); clinicalAudioKey = key; byId("clinicalStop").disabled = false; syncClinicalAudioStatus(); return true;
    } catch (error) { setText(byId("clinicalAudioStatus"), clinicalText("No se pudo preparar el audio en este navegador.", "Could not prepare audio in this browser.")); return false; }
  }
  function playClinicalAudio() {
    if (!prepareClinicalAudio()) return;
    var audio = byId("clinicalAudio");
    try { var playing = audio.play(); if (playing && playing.then) playing.then(syncClinicalAudioStatus, function () { setText(byId("clinicalAudioStatus"), clinicalText("No se pudo reproducir. Usa los controles nativos o comprueba el volumen.", "Could not play. Use native controls or check volume.")); }); }
    catch (error) { setText(byId("clinicalAudioStatus"), clinicalText("No se pudo reproducir. Usa los controles nativos o comprueba el volumen.", "Could not play. Use native controls or check volume.")); }
  }
  function downloadClinicalAudio() {
    if (!prepareClinicalAudio()) return;
    var sound = window.DARTClinical.findSound(clinicalState.soundId); var audio = byId("clinicalAudio");
    var link = document.createElement("a"); link.href = audio.getAttribute("src"); link.download = "dart-" + sound.id + (clinicalState.maneuver !== "rest" ? "-" + clinicalState.maneuver : "") + ".wav";
    if (typeof link.download === "undefined") { setText(byId("clinicalAudioStatus"), clinicalText("Este navegador no permite descargar. Usa los controles del reproductor.", "This browser does not allow downloads. Use the player controls.")); return; }
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
  }
  function availableClinicalCases() { return window.DARTClinical.cases.filter(function (item) { return !clinicalState.rareOnly || item.rare; }); }
  function renderCaseOptions() {
    var select = byId("clinicalCaseSelect"); if (!select) return; select.innerHTML = "";
    var cases = availableClinicalCases(); var selected = window.DARTClinical.findCase(clinicalState.caseId);
    if (!selected || clinicalState.rareOnly && !selected.rare) clinicalState.caseId = cases[0].id;
    each(cases, function (item) { var option = clinicalElement("option", clinicalLocal(item.name) + (item.rare ? " · " + clinicalText("Poco frecuente", "Less common") : "")); option.value = item.id; select.appendChild(option); });
    select.value = clinicalState.caseId; byId("clinicalCaseRare").checked = clinicalState.rareOnly;
  }
  function caseVital(container, label, value) { var item = clinicalElement("div"); item.appendChild(clinicalElement("small", label)); item.appendChild(clinicalElement("b", value)); container.appendChild(item); }
  function renderCaseDetail() {
    var detail = byId("clinicalCaseDetail"); if (!detail) return; detail.innerHTML = "";
    var item = window.DARTClinical.findCase(clinicalState.caseId); if (!item) return; var v = item.vitals;
    detail.appendChild(clinicalElement("h3", clinicalLocal(item.name)));
    if (item.rare) detail.appendChild(clinicalElement("span", clinicalText("Raro / poco frecuente", "Rare / less common"), "clinical-tag clinical-rare"));
    detail.appendChild(clinicalElement("p", clinicalLocal(item.story)));
    detail.appendChild(clinicalElement("p", clinicalText("Ejemplo ficticio para demostración; no son datos de pacientes.", "Fictional demonstration example; not patient data.")));
    var vitals = clinicalElement("div", undefined, "clinical-vitals"); detail.appendChild(vitals);
    caseVital(vitals, clinicalText("FC / ritmo", "HR / rhythm"), v.hr + " bpm · " + item.rhythm);
    caseVital(vitals, clinicalText("Presión arterial", "Blood pressure"), v.sys ? v.sys + "/" + v.dia + " mmHg" : "--/--");
    caseVital(vitals, clinicalText("PAM calculada", "Calculated MAP"), v.sys ? Math.round((v.sys + 2 * v.dia) / 3) + " mmHg" : "--");
    caseVital(vitals, "SpO₂", v.spo2 ? v.spo2 + "%" : "--"); caseVital(vitals, "ETCO₂", v.co2 + " mmHg"); caseVital(vitals, clinicalText("Respiración", "Respiration"), v.resp + "/min");
    caseVital(vitals, clinicalText("Temperatura", "Temperature"), v.tempF.toFixed(1) + " °F / " + (((v.tempF - 32) * 5) / 9).toFixed(1) + " °C");
    if (v.legSys !== undefined) caseVital(vitals, clinicalText("Sistólica de pierna", "Leg systolic"), v.legSys + " mmHg · Δ " + (v.sys - v.legSys));
    if (v.lactate !== undefined) caseVital(vitals, clinicalText("Lactato (ejemplo)", "Lactate (example)"), v.lactate + " mmol/L");
    clinicalParagraph(detail, clinicalText("Referencia clínica", "Clinical reference"), clinicalLocal(item.reference));
    clinicalParagraph(detail, clinicalText("Límite del ejemplo", "Example limitation"), clinicalLocal(item.notes));
    var sources = clinicalElement("div", undefined, "clinical-sources"); detail.appendChild(sources); clinicalSources(sources, item.sources);
  }
  function applyClinicalCase() {
    var item = window.DARTClinical.findCase(clinicalState.caseId); if (!item) return;
    state.clinicalVitals = { rhythm: item.rhythm, id: item.id };
    forEachKey(item.vitals, function (key, value) { state.clinicalVitals[key] = value; });
    state.pacerOn = false; state.pacerPaused = false; setRunning(true); applyRhythm(item.rhythm); primeWaves();
    setText(byId("clinicalStatus"), clinicalText("Caso aplicado al monitor: ", "Case applied to monitor: ") + clinicalLocal(item.name));
  }
  function quizScore() { var score = 0; each(clinicalState.quizAnswers, function (answer, index) { if (answer === window.DARTClinical.quiz[index].correct) score++; }); return score; }
  function renderQuiz() {
    var questionContainer = byId("clinicalQuizQuestion"); var options = byId("clinicalQuizOptions"); var feedback = byId("clinicalQuizFeedback"); var result = byId("clinicalQuizResult");
    if (!questionContainer || !options || !feedback || !result) return;
    questionContainer.innerHTML = ""; options.innerHTML = ""; feedback.innerHTML = ""; feedback.className = "clinical-feedback"; result.innerHTML = "";
    var quiz = window.DARTClinical.quiz; var total = quiz.length; var score = quizScore();
    setText(byId("clinicalQuizProgress"), clinicalText("Pregunta ", "Question ") + (clinicalState.quizIndex + 1) + " / " + total + " · " + score + " " + clinicalText("correctas", "correct"));
    if (clinicalState.quizFinished) {
      setHidden(result, false); setHidden(byId("clinicalQuizNext"), true); setHidden(byId("clinicalQuizListen"), true);
      result.appendChild(clinicalElement("strong", clinicalText("Práctica completada: ", "Practice complete: ") + score + " / " + total));
      result.appendChild(clinicalElement("p", clinicalText("Revisa las explicaciones y repite; no es una certificación clínica.", "Review the explanations and repeat; this is not clinical certification."))); clinicalSources(byId("clinicalQuizSources"), []); return;
    }
    setHidden(result, true); setHidden(byId("clinicalQuizNext"), false);
    var question = quiz[clinicalState.quizIndex]; var answer = clinicalState.quizAnswers[clinicalState.quizIndex]; var answered = answer !== undefined;
    var title = clinicalElement("h3", clinicalLocal(question.question)); title.tabIndex = -1; questionContainer.appendChild(title);
    each(question.options, function (option, index) {
      var button = clinicalElement("button", clinicalLocal(option)); button.type = "button"; button.setAttribute("data-quiz-option", String(index));
      if (answered) { button.disabled = true; if (index === question.correct) setClass(button, "correct", true); if (index === answer && index !== question.correct) setClass(button, "incorrect", true); }
      button.onclick = function () { if (clinicalState.quizAnswers[clinicalState.quizIndex] !== undefined) return; clinicalState.quizAnswers[clinicalState.quizIndex] = index; renderQuiz(); byId("clinicalQuizNext").focus(); };
      options.appendChild(button);
    });
    if (answered) { setText(feedback, (answer === question.correct ? clinicalText("Correcto. ", "Correct. ") : clinicalText("No es la opción más adecuada. ", "Not the best option. ")) + clinicalLocal(question.explanation)); setClass(feedback, answer === question.correct ? "correct" : "incorrect", true); }
    clinicalSources(byId("clinicalQuizSources"), answered ? question.sources : []);
    setHidden(byId("clinicalQuizListen"), !question.soundId); byId("clinicalQuizNext").disabled = !answered;
    setText(byId("clinicalQuizNext"), clinicalState.quizIndex === total - 1 ? clinicalText("Ver resultados", "View results") : clinicalText("Siguiente", "Next"));
  }
  function renderClinical() { renderClinicalCategories(); renderSoundList(); renderSoundDetail(); renderCaseOptions(); renderCaseDetail(); renderQuiz(); }
  function initClinical() {
    if (!window.DARTClinical || !byId("laboratorio")) return;
    each($$("[data-clinical-tab]"), function (button) {
      button.onclick = function () { activateClinicalTab(data(button, "clinical-tab"), false); };
      listen(button, "keydown", function (event) {
        var tabs = $$("[data-clinical-tab]"); var index = tabs.indexOf(button); var next = index;
        if (event.key === "ArrowRight") next = (index + 1) % tabs.length; else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length; else if (event.key === "Home") next = 0; else if (event.key === "End") next = tabs.length - 1; else return;
        event.preventDefault(); activateClinicalTab(data(tabs[next], "clinical-tab"), true);
      });
    });
    listen(byId("clinicalSearch"), "input", renderSoundList);
    listen(byId("clinicalManeuver"), "change", function () { clinicalState.maneuver = byId("clinicalManeuver").value; stopClinicalAudio(true); });
    on("clinicalPlay", playClinicalAudio); on("clinicalStop", function () { stopClinicalAudio(false); }); on("clinicalDownload", downloadClinicalAudio);
    listen(byId("clinicalVolume"), "input", function () { byId("clinicalAudio").volume = Number(byId("clinicalVolume").value); });
    listen(byId("clinicalLoop"), "change", function () { byId("clinicalAudio").loop = byId("clinicalLoop").checked; });
    each(["play", "pause", "ended"], function (type) { listen(byId("clinicalAudio"), type, syncClinicalAudioStatus); });
    listen(byId("clinicalAudio"), "error", function () { if (clinicalAudioKey) setText(byId("clinicalAudioStatus"), clinicalText("Audio no compatible con este navegador.", "Audio is not supported by this browser.")); });
    listen(byId("clinicalCaseSelect"), "change", function () { clinicalState.caseId = byId("clinicalCaseSelect").value; renderCaseDetail(); });
    listen(byId("clinicalCaseRare"), "change", function () { clinicalState.rareOnly = byId("clinicalCaseRare").checked; renderCaseOptions(); renderCaseDetail(); });
    on("clinicalApplyCase", applyClinicalCase);
    on("clinicalCaseListen", function () { var item = window.DARTClinical.findCase(clinicalState.caseId); if (item) { activateClinicalTab("sounds", false); selectClinicalSound(item.soundId, true); playClinicalAudio(); } });
    on("clinicalQuizListen", function () { var question = window.DARTClinical.quiz[clinicalState.quizIndex]; if (question && question.soundId) { activateClinicalTab("sounds", false); selectClinicalSound(question.soundId, true); playClinicalAudio(); } });
    on("clinicalQuizNext", function () { if (clinicalState.quizAnswers[clinicalState.quizIndex] === undefined) return; if (clinicalState.quizIndex === window.DARTClinical.quiz.length - 1) clinicalState.quizFinished = true; else clinicalState.quizIndex++; renderQuiz(); var heading = $("#clinicalQuizQuestion h3"); if (heading) heading.focus(); });
    on("clinicalQuizRestart", function () { clinicalState.quizIndex = 0; clinicalState.quizAnswers = []; clinicalState.quizFinished = false; renderQuiz(); });
    on("btnLab", function () { var section = byId("laboratorio"); if (section.scrollIntoView) section.scrollIntoView(); else window.location.hash = "laboratorio"; });
    listen(window, "beforeunload", function () { stopClinicalAudio(true); });
    renderClinical(); activateClinicalTab("sounds", false); byId("laboratorio").setAttribute("data-ready", "true");
  }

  // ===== INICIALIZACIÓN Y FALLBACK DE RECURSOS =====
  function checkStyles() {
    var link = byId("appStyles");
    var loaded = !!(link && link.sheet);
    if (!loaded && window.getComputedStyle) {
      var display = window.getComputedStyle(byId("app"), null).display;
      loaded = display === "flex" || display === "-ms-flexbox";
    }
    if (loaded) setHidden(byId("assetNotice"), true);
    else byId("assetNotice").innerHTML = "El JavaScript está activo, pero no se pudo cargar el CSS. Abre el proyecto completo desde un servidor HTTP/HTTPS o usa <a href='./standalone.html'>la versión de un solo archivo</a>.";
  }
  function checkCanvas() {
    var canvas = byId("cv-ecg");
    try { canvasSupported = !!(canvas && canvas.getContext && canvas.getContext("2d")); } catch (error) { canvasSupported = false; }
    setHidden(byId("canvasNotice"), canvasSupported);
  }

  listen(window, "resize", queueResize);
  listen(window, "orientationchange", queueResize);
  listen(byId("appStyles"), "load", checkStyles);
  if (window.ResizeObserver) {
    var observer = new window.ResizeObserver(queueResize);
    observer.observe(byId("app"));
  }
  applyRhythm("NSR"); syncHidden(); updateClock(); checkCanvas(); checkStyles(); primeWaves(); initClinical(); initialized = true;
  byId("app").setAttribute("data-ready", "true");
  window.setInterval(updateClock, 1000);
  if (canvasSupported) animationFrame = frameRequest.call(window, tick);
  if (window.addEventListener) listen(window, "pagehide", function () { if (animationFrame !== null && frameCancel) frameCancel.call(window, animationFrame); });
  listen(window, "pageshow", function (event) { if (event.persisted && canvasSupported) { lastFrame = 0; animationFrame = frameRequest.call(window, tick); } });
})();
