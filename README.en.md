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
- Bilingual clinical lab: 80 synthetic sounds in 6 categories, with meanings, locations, timing, clinical clues and sources; 16 fictional adult cases (7 less common) and 10 practice questions with feedback. Local playback and WAV downloads. [Sound guide](docs/SONIDOS-CLINICOS.md).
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

Open **https://localhost:3000/**. The server generates a local EC P-256 CA and certificate with SANs `localhost`, `127.0.0.1` and `::1`. Local `http://localhost:3000/...` redirects to HTTPS on the same port; do not use `--http` for normal use. In an interactive terminal, `npm start` offers to install the public CA and shows its SHA-256 fingerprint: press **Y** or Enter only if you recognize it. If there is no interactive terminal, or you prefer a separate step, run once:

```bash
npm run trust
```

On Windows, the portable ZIP also includes `Confiar-CA-Windows.bat`. The command installs and verifies only the public CA in the current user store (Windows `CurrentUser\Root`, macOS login keychain, Linux NSS if `certutil` is installed). Windows may show a security confirmation: accept only if you recognize this local CA and its SHA-256 fingerprint. Close all Chrome/Edge/Safari windows and reopen HTTPS. Firefox may require manual import of `.tls/localhost-ca.pem`. Do not bypass the browser warning: a local CA cannot be publicly trusted on every machine. `npm run trust:check` verifies without modifying the store. Never share private keys.

```bash
npm start -- --lan                     # add local network IPs
npm start -- --ip 192.168.1.25         # add a specific IP
npm start -- --dns lab.example.local   # add a local DNS name
npm start -- --cert-info               # show certificate metadata
npm start -- --cert-renew              # renew the leaf certificate
npm start -- --trust                   # install/verify the public CA and start HTTPS
npm start -- --no-trust                # skip the interactive offer; does not remove warnings
npm start -- --http                    # preview/testing only; unencrypted, no redirect
```

For LAN, open `https://YOUR-COMPUTER-IP:3000/` on another device on the same network and allow the port through the firewall. Public Internet hosting requires publicly trusted HTTPS; never expose local private keys. The workflow attempts to enable GitHub Pages and enforce HTTPS from `main`; feature branches and PRs are verified without publishing. If repository permissions block it, enable **GitHub Actions** in [Settings → Pages](https://github.com/yhquintero/DART-ECG-Simulator/settings/pages), then rerun from `main`. The expected URL is `https://yhquintero.github.io/DART-ECG-Simulator/`, not a claim that it is live. Repository description, topics and website are also attempted; an administrator can edit them in **About** if the integration lacks permission.

## Development

```bash
npm ci
npm run build
npm test
npm run previews
npm run export
```

After `npm run trust`, `npm run test:trust-browser` checks Chrome/Edge without ignoring TLS errors; on Linux/macOS enable it with `DART_TEST_TRUSTED_CA=1` and use a browser that supports the configured trust store.

Tests cover ES5, 320/390/768/1280 px, high-DPI, Canvas, interactions, subpath routing, direct `file://`, HTTPS, the portable ZIP and the clinical lab: bilingual catalog, actual playback, WAV downloads, maneuvers, cases and practice. Linux uses bundled Chromium; Windows can use installed Chrome/Edge or `CHROMIUM_EXECUTABLE`. The app itself needs no npm dependencies. The export generates `dart-ecg-simulator.zip` and a SHA-256 checksum; it excludes private keys, `.git` and `node_modules`.

## Presentation references

Compared with [Reportes_Nomina](https://github.com/yhquintero/Reportes_Nomina) and [inventario / NovaGest](https://github.com/yhquintero/inventario) for project structure, quick access and preview imagery. DART retains its own identity and does not reuse those projects’ data, branding or code.

| Reference | Criterion adapted for DART |
| --- | --- |
| Reportes_Nomina | Clear name and proposition, visible version/technology and local-first positioning |
| inventario / NovaGest | Centered branding, section navigation, multilingual links, badges and a wide visual hero |
| DART ECG Simulator | Original identity, vector cover, real desktop/mobile screenshots, direct simulator/offline access and a visible educational notice |
