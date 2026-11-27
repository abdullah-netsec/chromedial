<div align="center">

<img src="public/icon.svg" alt="ChromeDial Icon" width="96" height="96" />

# CHROMEDIAL

### `DELUXE AUTO STEREO · MODEL CD-74`

**An old-school analog car radio head-unit engineered for Desktop (`Windows`, `macOS`, `Linux`) & Mobile (`iOS`, `Android`, `PWA`).**

[![Live Demo](https://img.shields.io/badge/LIVE_APP-GitHub_Pages-ff9838?style=for-the-badge&logo=githubpages&logoColor=140f09)](https://abdullah-netsec.github.io/chromedial/)
[![CI Builds](https://img.shields.io/github/actions/workflow/status/abdullah-netsec/chromedial/build.yml?branch=main&style=for-the-badge&label=MULTI--OS_CI)](https://github.com/abdullah-netsec/chromedial/actions)
[![Stack](https://img.shields.io/badge/REACT_19-TYPESCRIPT-39f0b8?style=for-the-badge&logo=react&logoColor=140f09)](#architecture)
[![Platforms](https://img.shields.io/badge/PLATFORMS-WIN_|_MAC_|_LINUX_|_iOS_|_ANDROID-d6dbe2?style=for-the-badge)](#cross-platform-builds)

**[Launch Live Radio](https://abdullah-netsec.github.io/chromedial/)** · **[Download Builds](https://github.com/abdullah-netsec/chromedial/actions)** · **[Report Issue](https://github.com/abdullah-netsec/chromedial/issues)**

<br />

<img src="docs/screenshots/desktop-chrome74.png" alt="ChromeDial '74 Chrome & Walnut Desktop Head Unit" width="900" />

</div>

---

## Visual Showcase

<table>
  <tr>
    <td width="65%" align="center">
      <img src="docs/screenshots/desktop-amber85.png" alt="ChromeDial '85 Euro Amber Skin" />
      <br />
      <sub><b>'85 Euro Amber</b> — Brushed dark dash bezel with burnt-amber VFD illumination</sub>
    </td>
    <td width="35%" align="center" rowspan="2">
      <img src="docs/screenshots/mobile-portrait.png" alt="ChromeDial Mobile Portrait View" />
      <br />
      <sub><b>Mobile Portrait (iOS / Android / PWA)</b> — Thumb-first knobs, 3×2 preset grid, safe-area layout</sub>
    </td>
  </tr>
  <tr>
    <td width="65%" align="center">
      <img src="docs/screenshots/desktop-emerald91-glovebox.png" alt="ChromeDial '91 Emerald VFD with Glovebox Drawer" />
      <br />
      <sub><b>'91 Emerald VFD + Glovebox Guide</b> — Live search across 20,000+ HTTPS stations worldwide</sub>
    </td>
  </tr>
</table>

---

## Hardware & DSP Capabilities

| Subsystem | Implementation | Details |
| :--- | :--- | :--- |
| **Analog Glass Dial** | Dual FM/AM Scale + Sliding Needle | `87.5–107.9 MHz` (`0.2 MHz` FM steps) & `530–1700 kHz` (`10 kHz` AM steps) with tap/drag glass tuning and glowing station lock dots |
| **Procedural Car Audio FX** | Pure Web Audio API (`AudioContext`) | Synthesized solenoid power clunks, knurled knob detent ticks, `1046Hz`/`1318Hz` preset-save chime, and pink-noise FM/AM static filters |
| **Live Stream Engine** | `HTMLAudioElement` + `hls.js` | Zero-CORS direct stream playback with automatic `.m3u8` HLS support and OS `MediaSession` lock-screen / hardware media keys |
| **Auto City Detection** | IP Geolocation + `Intl` Timezone | Automatically detects your city & country on boot and tunes `FM1` to local live stations (toggleable anytime via `LOCAL`) |
| **Mechanical Presets** | `1`–`6` Plungers per Band | Short tap recalls station; **press & hold `1.2s`** stores current frequency to `localStorage` across `FM1`, `FM2`, `FM3`, and `AM` |
| **Glovebox Directory** | Multi-Mirror Radio Browser API | Searches 20,000+ HTTPS streams with genre chips, quick `P1`–`P6` slot assignment, and offline curated station fallback |

---

## Controls & Shortcuts

- **Left Rotary Knob (`VOLUME` / `PWR`)**: Drag or scroll to adjust volume; click center cap to toggle deck power (displays local dashboard clock in standby).
- **Right Rotary Knob (`TUNING` / `SEEK`)**: Drag or scroll to sweep the dial needle; click center cap to jump to the next station.
- **Deck Rockers**: `BAND` (`FM1` / `FM2` / `FM3` / `AM`) · `◄◄ SEEK` / `SEEK ►►` · `SCAN` (4s auto-hop) · `STATIC` · `LOUD` · `MUTE` · `LOCAL` · `GLOVEBOX`

| Key | Action | Key | Action |
| :---: | :--- | :---: | :--- |
| `Space` | Power On / Off | `↑` / `↓` | Volume Up / Down |
| `←` / `→` | Step Frequency | `Shift + ←/→` | Seek Prev / Next Station |
| `1` – `6` | Recall Preset `1`–`6` | `B` / `G` | Cycle Band / Toggle Glovebox |

---

## Architecture

```text
chromedial/
├── src/
│   ├── components/       # AnalogDialDisplay, RotaryKnob, PresetButtonsRow, DeckTransportControls, GloveboxDrawer
│   ├── services/         # streamPlayer (HTML5+HLS), soundEffects (Web Audio), radioApi, locationService, nativeBridge
│   ├── utils/            # dialMath (FM/AM frequency snapping, lock clarity, seek wraparound)
│   ├── data/             # Curated multi-band HTTPS stations
│   └── styles/           # Skeuomorphic CSS themes ('74 Chrome, '85 Amber, '91 Emerald)
├── electron/             # Desktop main & preload processes (Windows, macOS, Linux)
├── android/ & ios/       # Pre-scaffolded Capacitor 8 native mobile projects
└── .github/workflows/    # GitHub Pages auto-deploy + Multi-OS desktop & Android APK CI
```

---

## Cross-Platform Builds

```bash
# Install dependencies
npm install
```

### Web & Installable PWA
```bash
npm run dev       # Local dev server (http://localhost:5173)
npm run build     # Type-check & build production dist/
npm test          # Run Vitest unit & component test suite
```

### Desktop (Electron — Windows, macOS, Linux)
```bash
npm run electron:dev   # Launch Electron desktop window with live reload
npm run dist:win       # Build Windows NSIS installer & portable .exe -> release/
npm run dist:mac       # Build macOS .dmg & .zip -> release/
npm run dist:linux     # Build Linux .AppImage & .deb -> release/
```

### Mobile (Capacitor — Android & iOS)
```bash
npm run cap:sync       # Build dist/ & sync assets into android/ and ios/
npx cap open android   # Open in Android Studio
npx cap open ios       # Open in Xcode (macOS)
```
