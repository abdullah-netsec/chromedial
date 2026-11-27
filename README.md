# ChromeDial — Vintage Car Radio

**ChromeDial** (`com.chromedial.radio`) is a skeuomorphic old-school car stereo radio app built for **Desktop (Windows, macOS, Linux)** and **Mobile (iOS, Android, PWA)**.

Turn heavy knurled chrome knobs, sweep an illuminated needle across FM/AM glass dial scales with authentic Web Audio inter-station static, punch mechanical station memory plungers, and browse 20,000+ live HTTPS radio stations worldwide from the Glovebox directory.

---

## Features & Vintage Car Stereo Controls

- **3 Authentic Head-Unit Eras**:
  - `'74 Chrome & Walnut` — Polished chrome bezel, woodgrain faceplate, tungsten amber glass.
  - `'85 Euro Amber` — Matte European dash trim with classic burnt-amber VFD glow.
  - `'91 Emerald VFD` — Gunmetal deck with bright emerald/cyan vacuum fluorescent readout.
- **Left Rotary Knob (Volume & Power)**:
  - **Click center cap (`PWR` / `OFF`)**: Mechanical solenoid clunk to power the deck on/off (displays local dashboard clock in standby).
  - **Drag / Scroll**: Smooth analog volume rotation.
- **Right Rotary Knob (Tuning & Seek)**:
  - **Drag / Scroll**: Sweep across `87.5–107.9 MHz` (FM1/FM2/FM3, `0.2 MHz` steps) or `530–1700 kHz` (AM, `10 kHz` steps).
  - **Click center cap (`SEEK`)**: Jump directly to the next station on the band.
  - **Slide directly on the glass dial**: Tap or drag along the frequency ruler to slide the illuminated pointer needle.
- **6 Mechanical Preset Plungers (`1`–`6`)**:
  - **Short tap**: Recall saved station with mechanical plunger latch sound.
  - **Press & hold `1.2s`**: Store the currently tuned station into memory with a car stereo confirmation beep (persisted to `localStorage`).
- **Deck Rocker Switches**:
  - `BAND` (`FM1` / `FM2` / `FM3` / `AM`), `◄◄ SEEK` / `SEEK ►►`, `SCAN` (4-second preview hop), `STATIC` (toggle synthesized FM/AM inter-station static), `LOUD`, `MUTE`, and `GLOVEBOX` (genre chips + live Radio Browser worldwide station directory).
- **Desktop Keyboard Shortcuts**:
  - `Space`: Power On/Off
  - `←` / `→`: Manual tune (`Shift + ←/→` to Seek)
  - `↑` / `↓`: Volume
  - `1`–`6`: Recall preset
  - `B`: Cycle band
  - `G`: Toggle Glovebox station directory

---

## Cross-Platform Setup & Build Guide

### Prerequisites
- **Node.js 20+** (tested on Node 22 / 24)

```bash
npm install
```

### 1. Web & Installable PWA (Any OS / Mobile Safari & Chrome)
```bash
npm run dev      # Start local dev server at http://localhost:5173
npm run build    # Type-check & produce production dist/ bundle
npm run preview  # Preview production PWA locally
npm test         # Run Vitest unit & component suite
```

### 2. Desktop (Electron — Windows, macOS, Linux)
```bash
npm run electron:dev   # Launch desktop Electron app with live Vite reload
npm run dist:win       # Windows installer (.exe NSIS + portable) -> release/
npm run dist:mac       # macOS bundle (.dmg + .zip) -> release/
npm run dist:linux     # Linux packages (.AppImage + .deb) -> release/
```

### 3. Mobile (Capacitor — Android & iOS)
Both `android/` and `ios/` native Capacitor projects are pre-scaffolded and synced from `dist/`.
```bash
npm run cap:sync       # Rebuild web bundle & sync assets to android/ and ios/
npx cap open android   # Open in Android Studio to run or build APK/AAB
npx cap open ios       # Open in Xcode (macOS) to run on iPhone/iPad or archive
```
For Android CLI builds (requires Java 21 + Android SDK):
```bash
cd android && ./gradlew assembleDebug
```

### 4. Automated Multi-OS CI (GitHub Actions)
Push to `main` or trigger `.github/workflows/build.yml` manually to build:
- Web/PWA (`dist/`)
- Windows, macOS, and Linux Electron installers
- Android Debug APK
