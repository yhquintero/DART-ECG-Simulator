<p align="center"><img src="assets/brand-mark.svg" width="88" height="88" alt="DART ECG Simulator" /></p>

<h1 align="center">DART ECG Simulator</h1>
<p align="center"><strong>Simulation that connects.</strong> Interactive ECG, CPR and emergency scenarios for training.</p>
<p align="center">Static · Offline · Canvas 2D · EC P-256 localhost HTTPS · ES / EN</p>

<p align="center"><a href="README.md">Español</a> · <strong>English</strong> · <a href="standalone.html">Standalone HTML</a> · <a href="docs/GUIA-DOCENTE.md">Teaching guide (Spanish)</a> · <a href="https://github.com/yhquintero/DART-ECG-Simulator/issues">Issues</a></p>

<p align="center"><img src="assets/social-preview.png" width="100%" alt="DART ECG Simulator: interactive ECG and CPR training, offline" /></p>

> [!IMPORTANT]
> **Educational use only.** Not a medical device, not clinically validated, and not a substitute for clinical care or institutional protocols. No real patient data is used. The 12-lead view is generated from the same rhythm; it is not a diagnostic ECG or independent leads.

## Preview

<table>
<tr><td align="center" width="74%"><a href="assets/desktop.png"><img src="assets/desktop.png" width="100%" alt="Desktop screenshot of the project and simulator" /></a><br /><strong>Desktop</strong></td><td align="center" width="26%"><a href="assets/mobile.png"><img src="assets/mobile.png" width="210" alt="Mobile screenshot of the monitor and touch controls" /></a><br /><strong>Mobile</strong></td></tr>
</table>

## Features

- 9 cardiac rhythms, ECG/BP/SpO₂/CO₂ waveforms and simulated vitals.
- Preset scenarios, manual navigation and a rhythm keypad.
- CPR mode with button/spacebar compressions and simulated metrics.
- AED analysis, charge and shock demonstration; pacer frequency and amplitude.
- Educational 12-lead view, local image/audio/video playback, keyboard and touch controls.
- No backend, accounts, telemetry, external fonts or patient data. The standalone file works offline.

## Quick start

### Single file — no installation

Download [`standalone.html`](standalone.html) from GitHub using **Download raw file**, then open it in a current browser. CSS and JavaScript are embedded; no npm or Internet connection is required. On mobile, choose **Open with → browser** if your file manager displays text. The GitHub file viewer itself does not run the simulator.

### Optional localhost HTTPS — Node.js 20.11+

```bash
npm start
```

Open **https://localhost:3000/**. The server generates a local EC P-256 CA and certificate with SANs `localhost`, `127.0.0.1` and `::1`. If the browser warns, trust only the public CA certificate `.tls/localhost-ca.pem` (or `.tls/localhost-ca.cer` on Windows). Never share private keys.

```bash
npm start -- --lan                     # add local network IPs
npm start -- --ip 192.168.1.25         # add a specific IP
npm start -- --dns lab.example.local   # add a local DNS name
npm start -- --cert-info               # show certificate metadata
npm start -- --cert-renew              # renew the leaf certificate
npm start -- --http                    # testing only; unencrypted
```

For LAN, open `https://YOUR-COMPUTER-IP:3000/` on another device on the same network and allow the port through the firewall. Public Internet hosting requires publicly trusted HTTPS; never expose local private keys. GitHub Pages must be enabled separately; the expected URL is `https://yhquintero.github.io/DART-ECG-Simulator/`, not a claim that it is live.

## Development

```bash
npm ci
npm run build
npm test
npm run previews
npm run export
```

Tests cover ES5, 320/390/768/1280 px, high-DPI, Canvas, interactions, subpath routing, direct `file://`, HTTPS and the portable ZIP. Linux uses bundled Chromium; Windows can use installed Chrome/Edge or `CHROMIUM_EXECUTABLE`. The app itself needs no npm dependencies. The export generates `dart-ecg-simulator.zip` and a SHA-256 checksum; it excludes private keys, `.git` and `node_modules`.

## Presentation references

Compared with [Reportes_Nomina](https://github.com/yhquintero/Reportes_Nomina) and [inventario / NovaGest](https://github.com/yhquintero/inventario) for project structure, quick access and preview imagery. DART retains its own identity and does not reuse those projects’ data, branding or code.

| Reference | Criterion adapted for DART |
| --- | --- |
| Reportes_Nomina | Clear name and proposition, visible version/technology and local-first positioning |
| inventario / NovaGest | Centered branding, section navigation, multilingual links, badges and a wide visual hero |
| DART ECG Simulator | Original identity, vector cover, real desktop/mobile screenshots, direct simulator/offline access and a visible educational notice |
