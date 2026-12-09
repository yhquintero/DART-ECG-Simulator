/* DART Sim Pro — Simulador ECG offline y multiplataforma (HTML5 Canvas) */
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  // ===== RITMOS DISPONIBLES =====
  const RHYTHMS = {
    NSR: { name: "Sinus Rhythm", desc: "Normal · P-QRS-T", hr: 60, sys: 120, dia: 80, spo2: 97, co2: 40, resp: 12, shockable: false },
    BRADY: { name: "Sinus Bradycardia", desc: "Lento < 60 bpm", hr: 42, sys: 96, dia: 60, spo2: 94, co2: 36, resp: 10, shockable: false },
    TACHY: { name: "Sinus Tachycardia", desc: "Rápido > 100 bpm", hr: 132, sys: 112, dia: 74, spo2: 96, co2: 35, resp: 22, shockable: false },
    AFIB: { name: "Atrial Fibrillation", desc: "Irregular sin onda P", hr: 110, sys: 108, dia: 70, spo2: 95, co2: 37, resp: 18, shockable: false },
    VT: { name: "Ventricular Tachycardia", desc: "QRS ancho · Desfibrilable", hr: 170, sys: 78, dia: 48, spo2: 86, co2: 26, resp: 24, shockable: true },
    VF: { name: "Ventricular Fibrillation", desc: "Caótico · SIN pulso · Shock", hr: 0, sys: 0, dia: 0, spo2: 0, co2: 12, resp: 0, shockable: true },
    PEA: { name: "PEA", desc: "Actividad eléctrica sin pulso", hr: 52, sys: 0, dia: 0, spo2: 0, co2: 14, resp: 0, shockable: false },
    ASYSTOLE: { name: "Asystole", desc: "Línea isoeléctrica · No shock", hr: 0, sys: 0, dia: 0, spo2: 0, co2: 8, resp: 0, shockable: false },
    HB3: { name: "3rd Degree AV Block", desc: "Disociación AV", hr: 36, sys: 84, dia: 52, spo2: 90, co2: 32, resp: 14, shockable: false }
  };

  // ===== ESCENARIOS ACLS (como en la captura 3) =====
  const SCENARIOS = {
    Default: [
      { id: 101, title: "Normal Sinus Rhythm", steps: ["NSR"] },
      { id: 102, title: "Symptomatic Bradycardia", steps: ["BRADY", "NSR"] }
    ],
    Acls: [
      { id: 120, title: "Cardiac Arrest VF -> ROSC", steps: ["VF", "PEA", "NSR"] },
      { id: 121, title: "Unstable VT -> Shock -> NSR", steps: ["VT", "NSR"] }
    ],
    Nrp: [{ id: 130, title: "Neonatal Bradycardia", steps: ["BRADY", "NSR"] }],
    Pals: [{ id: 135, title: "Pediatric SVT / Tachy", steps: ["TACHY", "NSR"] }],
    Acos: [{ id: 138, title: "AFib RVR", steps: ["AFIB", "NSR"] }],
    Acls2020: [
      { id: 140, title: "MegaCode 1 OH Unstable", steps: ["BRADY", "VT", "PEA", "NSR"] },
      { id: 141, title: "MegaCode 2 OH Unstable", steps: ["BRADY", "VF", "ASYSTOLE", "PEA", "NSR"] },
      { id: 142, title: "MegaCode 3 OH Unstable", steps: ["BRADY", "VT", "PEA", "NSR"] },
      { id: 143, title: "MegaCode 4 OH Unstable", steps: ["VT", "VF", "PEA", "NSR"] },
      { id: 144, title: "MegaCode 5 Unstable", steps: ["BRADY", "VF", "ASYSTOLE", "ROSC" in RHYTHMS ? "ROSC" : "NSR"] },
      { id: 145, title: "MegaCode 6 IH Unstable Brady 3rd Deg", steps: ["HB3", "VF", "PEA", "NSR"] },
      { id: 146, title: "MegaCode 7 IH Unstable VT_VF_PEA_ROSC", steps: ["VT", "VF", "PEA", "NSR"] }
    ]
  };

  // ===== ESTADO =====
  const state = {
    running: true,
    rhythmKey: "NSR",
    scenario: SCENARIOS.Acls2020[0],
    stepIdx: 0,
    pacerOn: false,
    pacerPaused: false,
    pacerRate: 70,
    pacerAmp: 4,
    sync: false,
    energy: 150,
    charged: false,
    shocks: 0,
    tempF: 98.6,
    tempUnit: "F",
    lenUnit: "in",
    ecgColor: "#2dd4d4",
    ecgWidth: 2.2,
    cprMode: false,
    cprHits: [],
    cprDepth: 0,
    cprRate: 0,
    seconds: 0
  };

  // ===== UTILIDADES =====
  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add("hidden"), 2600);
  }

  function currentRhythm() {
    const base = RHYTHMS[state.rhythmKey];
    if (state.pacerOn && !state.pacerPaused && state.pacerAmp >= 4 && base.hr < state.pacerRate) {
      return { ...base, name: base.name + " (Paced)", hr: state.pacerRate, sys: Math.max(base.sys, 104), dia: Math.max(base.dia, 66), spo2: Math.max(base.spo2, 95) };
    }
    return base;
  }

  function applyRhythm(key) {
    state.rhythmKey = key;
    const r = currentRhythm();
    $("#v-hr").textContent = r.hr;
    $("#v-sys").textContent = r.sys || "--";
    $("#v-dia").textContent = r.dia || "--";
    $("#v-map").textContent = r.sys ? `(${Math.round((r.sys + 2 * r.dia) / 3)})` : "";
    $("#v-spo2").textContent = r.spo2 || "--";
    $("#v-co2").textContent = r.co2;
    $("#v-resp").textContent = r.resp;
    $("#rhythmName").textContent = r.name;
    $("#rhythmDesc").textContent = r.desc;
    $("#scenarioBadge").textContent = `${state.scenario.id} · ${key} (${r.hr} bpm)`;
    $("#pacerRate").textContent = state.pacerRate;
    $("#pacerAmp").textContent = state.pacerAmp;
    $("#pacerState").textContent = state.pacerOn ? (state.pacerPaused ? "PAUSED" : "ON") : "OFF";
    $("#v-energy").textContent = state.energy + "j";
    $("#v-shockCount").textContent = `Shock - ${state.shocks}`;
    $("#v-temp").textContent = state.tempUnit === "F" ? `${state.tempF.toFixed(1)} °F` : `${(((state.tempF - 32) * 5) / 9).toFixed(1)} °C`;
  }

  // ===== GENERADOR DE ONDAS =====
  function gauss(x, mu, s) {
    return Math.exp(-Math.pow((x - mu) / s, 2));
  }

  function ecgSample(phase, key, t) {
    if (key === "ASYSTOLE") return (Math.random() - 0.5) * 0.03;
    if (key === "VF") return 0.45 * Math.sin(t * 21) + 0.3 * Math.sin(t * 34 + 1.1) + (Math.random() - 0.5) * 0.12;
    if (key === "VT") return 0.75 * Math.sin(phase * Math.PI * 2) - 0.25 * Math.sin(phase * Math.PI * 4);
    const p = key === "AFIB" ? (Math.random() - 0.5) * 0.08 : 0.14 * gauss(phase, 0.16, 0.035);
    const q = -0.14 * gauss(phase, 0.28, 0.012);
    const r = 0.95 * gauss(phase, 0.31, 0.015);
    const s = -0.25 * gauss(phase, 0.34, 0.014);
    const tw = 0.26 * gauss(phase, 0.55, 0.055);
    let spike = 0;
    if (state.pacerOn && !state.pacerPaused && phase > 0.25 && phase < 0.265) spike = 0.85;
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
    const p = (t * (r.resp / 60)) % 1;
    if (p < 0.45) return -0.35;
    if (p < 0.52) return -0.35 + ((p - 0.45) / 0.07) * 0.75;
    if (p < 0.88) return 0.4 + (p - 0.52) * 0.15;
    return 0.45 - ((p - 0.88) / 0.12) * 0.8;
  }

  // ===== CANVAS LOOP =====
  const canvases = [
    { id: "cv-ecg", color: () => state.ecgColor, fn: (ph, r, t) => ecgSample(ph, state.rhythmKey, t) },
    { id: "cv-bp", color: () => "#ef4444", fn: (ph, r) => bpSample(ph, r) },
    { id: "cv-spo2", color: () => "#a855f7", fn: (ph, r) => spo2Sample(ph, r) },
    { id: "cv-co2", color: () => "#d4e157", fn: (_ph, r, t) => co2Sample(t, r) }
  ];
  const cursors = { "cv-ecg": 0, "cv-bp": 0, "cv-spo2": 0, "cv-co2": 0 };
  const lastY = {};
  let simTime = 0;

  function resizeCanvases() {
    canvases.forEach((c) => {
      const el = document.getElementById(c.id);
      if (!el) return;
      el.width = el.clientWidth || 600;
      el.height = el.clientHeight || 92;
    });
  }
  window.addEventListener("resize", resizeCanvases);
  resizeCanvases();

  function tick() {
    if (state.running) {
      simTime += 0.016;
      const r = currentRhythm();
      const bpm = r.hr || 60;
      const phase = (simTime * (bpm / 60)) % 1;

      canvases.forEach((c) => {
        const el = document.getElementById(c.id);
        if (!el || el.offsetParent === null) return;
        const ctx = el.getContext("2d");
        const w = el.width, h = el.height;
        const x = cursors[c.id];
        const nx = (x + 2.2) % w;

        // Borrar franja por delante (efecto monitor clínico)
        ctx.fillStyle = "#1c2630";
        ctx.fillRect(nx, 0, 14, h);

        const val = c.fn(phase, r, simTime);
        const y = h * 0.55 - val * (h * 0.38);

        ctx.strokeStyle = c.color();
        ctx.lineWidth = c.id === "cv-ecg" ? state.ecgWidth : 2;
        ctx.beginPath();
        if (nx > x && lastY[c.id] !== undefined) {
          ctx.moveTo(x, lastY[c.id]);
          ctx.lineTo(nx, y);
        } else {
          ctx.moveTo(nx, y);
          ctx.lineTo(nx + 1, y);
        }
        ctx.stroke();

        cursors[c.id] = nx;
        lastY[c.id] = y;
      });
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // Reloj
  setInterval(() => {
    const now = new Date();
    $("#clock").textContent = now.toTimeString().slice(0, 8);
    if (state.running) {
      state.seconds++;
      const m = String(Math.floor(state.seconds / 60)).padStart(2, "0");
      const s = String(state.seconds % 60).padStart(2, "0");
      $("#alarmTimer").textContent = `${m}:${s}`;
    }
  }, 1000);

  // ===== CONTROLES SUPERIORES =====
  $("#btnStop").onclick = () => { state.running = false; toast("Monitor en pausa"); };
  $("#btnResume").onclick = () => { state.running = true; toast("Monitor reanudado"); };
  $("#btnReset").onclick = () => {
    state.stepIdx = 0; state.shocks = 0; state.charged = false; $("#btnShock").disabled = true;
    applyRhythm(state.scenario.steps[0]);
    toast("Escenario reiniciado");
  };
  $("#btnPrev").onclick = () => {
    state.stepIdx = Math.max(0, state.stepIdx - 1);
    applyRhythm(state.scenario.steps[state.stepIdx]);
  };
  $("#btnNext").onclick = () => {
    state.stepIdx = Math.min(state.scenario.steps.length - 1, state.stepIdx + 1);
    applyRhythm(state.scenario.steps[state.stepIdx]);
  };
  $("#btnManual").onclick = () => toast("Modo Manual: usa Rhythm Keypad o Previous/Next");
  $("#btnMax").onclick = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  };

  // ===== HIDE BUTTONS =====
  $$("#hidePanel button").forEach((b) => {
    b.onclick = () => {
      const target = document.getElementById(b.dataset.hide);
      target.classList.toggle("hidden");
      resizeCanvases();
    };
  });

  // ===== PACER =====
  $("#btnPacerOn").onclick = () => { state.pacerOn = !state.pacerOn; applyRhythm(state.rhythmKey); };
  $("#btnPacerPause").onclick = () => { state.pacerPaused = !state.pacerPaused; applyRhythm(state.rhythmKey); };
  $("#pRateUp").onclick = () => { state.pacerRate = Math.min(180, state.pacerRate + 5); applyRhythm(state.rhythmKey); };
  $("#pRateDown").onclick = () => { state.pacerRate = Math.max(30, state.pacerRate - 5); applyRhythm(state.rhythmKey); };
  $("#pAmpUp").onclick = () => { state.pacerAmp = Math.min(20, state.pacerAmp + 1); applyRhythm(state.rhythmKey); };
  $("#pAmpDown").onclick = () => { state.pacerAmp = Math.max(0, state.pacerAmp - 1); applyRhythm(state.rhythmKey); };
  $("#btnSync").onclick = () => { state.sync = !state.sync; $("#btnSync").classList.toggle("on", state.sync); toast(`SYNC ${state.sync ? "ON" : "OFF"}`); };

  // ===== AED / DESFIBRILADOR =====
  const ENERGIES = [50, 100, 120, 150, 200, 300, 360];
  $("#eUp").onclick = () => {
    const i = ENERGIES.indexOf(state.energy);
    state.energy = ENERGIES[Math.min(ENERGIES.length - 1, i + 1)];
    applyRhythm(state.rhythmKey);
  };
  $("#eDown").onclick = () => {
    const i = ENERGIES.indexOf(state.energy);
    state.energy = ENERGIES[Math.max(0, i - 1)];
    applyRhythm(state.rhythmKey);
  };
  $("#btnAnalyze").onclick = () => {
    const r = RHYTHMS[state.rhythmKey];
    toast(r.shockable ? "⚡ Ritmo DESFIBRILABLE detectado: pulsa Charge" : "Ritmo NO desfibrilable — continúa RCP");
  };
  $("#btnCharge").onclick = () => {
    state.charged = true;
    $("#btnShock").disabled = false;
    toast(`Cargado a ${state.energy}J`);
  };
  $("#btnDisarm").onclick = () => {
    state.charged = false;
    $("#btnShock").disabled = true;
    toast("Desarmado");
  };
  $("#btnShock").onclick = () => {
    if (!state.charged) return;
    state.shocks++;
    state.charged = false;
    $("#btnShock").disabled = true;
    if (RHYTHMS[state.rhythmKey].shockable) {
      applyRhythm("NSR");
      toast(`⚡ Shock ${state.energy}J administrado → ROSC (Sinus Rhythm)`);
    } else {
      toast(`⚡ Shock ${state.energy}J administrado`);
    }
  };

  // ===== MODALES =====
  const openModal = (id) => document.getElementById(id).classList.remove("hidden");
  $$(".modal-close, [data-close]").forEach((b) => {
    b.onclick = () => document.getElementById(b.dataset.close).classList.add("hidden");
  });

  // Scenarios modal
  function renderScenarios(tab = "Acls2020") {
    const tabs = $("#scenarioTabs");
    tabs.innerHTML = "";
    Object.keys(SCENARIOS).forEach((k) => {
      const btn = document.createElement("button");
      btn.textContent = k;
      if (k === tab) btn.classList.add("active");
      btn.onclick = () => renderScenarios(k);
      tabs.appendChild(btn);
    });
    const list = $("#scenarioList");
    list.innerHTML = "";
    SCENARIOS[tab].forEach((sc) => {
      const item = document.createElement("button");
      item.className = "scenario-item";
      item.innerHTML = `<b>${sc.id} ${sc.title}</b><small>${sc.steps.join(" → ")}</small>`;
      item.onclick = () => {
        state.scenario = sc;
        state.stepIdx = 0;
        applyRhythm(sc.steps[0]);
        $("#modalScenarios").classList.add("hidden");
        toast(`Escenario ${sc.id} cargado`);
      };
      list.appendChild(item);
    });
  }
  $("#btnScenarios").onclick = () => { renderScenarios(); openModal("modalScenarios"); };
  $("#btnRunSchedule").onclick = () => {
    state.stepIdx = (state.stepIdx + 1) % state.scenario.steps.length;
    applyRhythm(state.scenario.steps[state.stepIdx]);
    toast(`Paso ${state.stepIdx + 1}/${state.scenario.steps.length}: ${state.rhythmKey}`);
  };

  // Rhythm Keypad
  const kg = $("#keypadGrid");
  Object.entries(RHYTHMS).forEach(([k, r]) => {
    const b = document.createElement("button");
    b.innerHTML = `${r.name}<br><small>${r.desc}</small>`;
    b.onclick = () => { applyRhythm(k); $("#modalKeypad").classList.add("hidden"); };
    kg.appendChild(b);
  });
  $("#btnKeypad").onclick = () => openModal("modalKeypad");

  // Settings + Beat Editor
  $("#btnSettings").onclick = () => openModal("modalSettings");
  $$("input[name='temp']").forEach((r) => (r.onchange = () => { state.tempUnit = r.value; applyRhythm(state.rhythmKey); }));
  $$("input[name='len']").forEach((r) => (r.onchange = () => { state.lenUnit = r.value; }));
  $("#setRhythms").onclick = () => { drawBeatPreview(); openModal("modalBeat"); };
  $("#setPacer").onclick = () => toast("Ajusta Rate y mAMP en el panel Pacer inferior");
  $("#setShock").onclick = () => toast("Ritmos desfibrilables: VT y VF");
  $("#setMedia").onclick = () => toast("Media Panel offline listo");

  function drawBeatPreview() {
    const cv = $("#cv-beat");
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.strokeStyle = state.ecgColor;
    ctx.lineWidth = state.ecgWidth * 2;
    ctx.beginPath();
    for (let x = 0; x < cv.width; x++) {
      const ph = x / cv.width;
      const y = cv.height * 0.65 - ecgSample(ph, state.rhythmKey, ph) * (cv.height * 0.5);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  $$("#beatColors button").forEach((b) => (b.onclick = () => { state.ecgColor = b.dataset.color; drawBeatPreview(); }));
  $("#thickUp").onclick = () => { state.ecgWidth = Math.min(5, state.ecgWidth + 0.5); $("#thickVal").textContent = Math.round(state.ecgWidth * 4); drawBeatPreview(); };
  $("#thickDown").onclick = () => { state.ecgWidth = Math.max(1, state.ecgWidth - 0.5); $("#thickVal").textContent = Math.round(state.ecgWidth * 4); drawBeatPreview(); };
  $("#beatOk").onclick = () => $("#modalBeat").classList.add("hidden");

  // 12 Lead, Meds, Help, Tasks
  $("#btn12Lead").onclick = () => {
    openModal("modal12");
    const cv = $("#cv-12lead");
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#0b1220"; ctx.fillRect(0, 0, cv.width, cv.height);
    const names = ["I","II","III","aVR","aVL","aVF","V1","V2","V3","V4","V5","V6"];
    names.forEach((n, idx) => {
      const col = idx % 4, row = Math.floor(idx / 4);
      const x0 = col * 175 + 10, y0 = row * 95 + 55;
      ctx.fillStyle = "#9ca3af"; ctx.font = "11px sans-serif"; ctx.fillText(n, x0, y0 - 28);
      ctx.strokeStyle = state.ecgColor; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let x = 0; x < 155; x++) {
        const ph = (x % 52) / 52;
        const amp = n === "aVR" ? -1 : 1;
        const y = y0 - amp * ecgSample(ph, state.rhythmKey, ph) * 28;
        if (x === 0) ctx.moveTo(x0 + x, y); else ctx.lineTo(x0 + x, y);
      }
      ctx.stroke();
    });
  };
  const MEDS = [
    { name: "Epinephrine 1 mg IV", action: () => toast("Epinephrine 1 mg IV administrada") },
    { name: "Amiodarone 300 mg IV", action: () => toast("Amiodarone 300 mg IV administrada") },
    { name: "Atropine 1 mg IV", action: () => { if (state.rhythmKey === "BRADY") applyRhythm("NSR"); toast("Atropine 1 mg IV administrada"); } },
    { name: "Adenosine 6 mg IV", action: () => { if (state.rhythmKey === "TACHY") applyRhythm("NSR"); toast("Adenosine 6 mg IV administrada"); } }
  ];
  MEDS.forEach((m) => {
    const b = document.createElement("button");
    b.textContent = m.name;
    b.onclick = () => { m.action(); $("#modalMeds").classList.add("hidden"); };
    $("#medsList").appendChild(b);
  });
  $("#btnMeds").onclick = () => openModal("modalMeds");
  $("#btnNibp").onclick = () => toast(`NIBP: ${$("#v-sys").textContent}/${$("#v-dia").textContent} mmHg`);
  $("#btnHelp").onclick = () => {
    $("#helpTitle").textContent = "Help — Guía rápida";
    $("#helpBody").innerHTML = "<p>1. Elige un ritmo en <b>Rhythm Keypad</b> o un caso en <b>Scenarios</b>.<br>2. Prueba <b>AED MODE</b> (Analyze → Charge → Shock) en VT o VF.<br>3. Activa <b>PACER</b> en bradicardia.<br>4. Pulsa <b>CPR</b> (❤) y usa <b>Espacio</b> para practicar compresiones.</p>";
    openModal("modalHelp");
  };
  $("#btnTasks").onclick = () => {
    $("#helpTitle").textContent = "Tasks — Escenario actual";
    $("#helpBody").innerHTML = `<p><b>${state.scenario.id} ${state.scenario.title}</b><br>Secuencia: ${state.scenario.steps.join(" → ")}</p>`;
    openModal("modalHelp");
  };

  // ===== MODO CPR =====
  function toggleCpr(on) {
    state.cprMode = on;
    $("#row-ecg").classList.toggle("hidden", on);
    $("#row-cpr").classList.toggle("hidden", !on);
    $("#schedulePanel").classList.toggle("hidden", on);
    $("#cprPanel").classList.toggle("hidden", !on);
    resizeCanvases();
  }
  $("#btnCpr").onclick = () => toggleCpr(!state.cprMode);
  $("#btnCpr2").onclick = () => toggleCpr(true);
  $("#btnCprClose").onclick = () => toggleCpr(false);

  function doCompress() {
    if (!state.cprMode) return;
    const now = performance.now();
    state.cprHits.push(now);
    state.cprHits = state.cprHits.filter((t) => now - t < 5000);
    const rate = state.cprHits.length > 1 ? Math.round((state.cprHits.length - 1) / ((now - state.cprHits[0]) / 60000)) : 105;
    const depth = +(1.8 + Math.random() * 0.5).toFixed(2);
    $("#v-depth").textContent = depth.toFixed(2);
    $("#v-cprrate").textContent = rate;
    $("#cprDepthTxt").textContent = depth.toFixed(2);
    $("#cprRateTxt").textContent = rate;
    $("#depthFill").style.height = Math.min(100, (depth / 2.5) * 100) + "%";
    const deg = Math.max(-70, Math.min(70, (rate - 110) * 1.5));
    $("#rateNeedle").style.transform = `rotate(${deg}deg)`;
    const ccf = rate >= 100 && rate <= 120 ? 85 : 65;
    $("#ccfScore").textContent = ccf;
    $("#ccfLabel").textContent = ccf >= 80 ? "Very Good" : "Adjust Rate";

    // Dibujar barra verde/amarilla/roja en cv-cpr
    const cv = $("#cv-cpr");
    const ctx = cv.getContext("2d");
    cv.width = cv.clientWidth || 600;
    cv.height = cv.clientHeight || 92;
    const bars = 28;
    const bw = cv.width / bars;
    ctx.fillStyle = "#1c2630"; ctx.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < bars; i++) {
      const ok = rate >= 100 && rate <= 120;
      ctx.fillStyle = ok ? "#16a34a" : "#ea580c";
      ctx.fillRect(i * bw + 2, 12, bw - 4, cv.height - 24);
    }
  }
  $("#btnCompress").onclick = doCompress;
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && state.cprMode) { e.preventDefault(); doCompress(); }
  });

  // Inicializar
  applyRhythm("NSR");
})();
