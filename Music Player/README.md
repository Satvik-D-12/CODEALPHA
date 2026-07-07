# PULSE X

**A futuristic, beat-reactive music player for the browser — no frameworks, no build step, no dependencies.**

PULSE X turns local audio playback into a small piece of interactive digital art. Its centerpiece, the **Pulse Core**, is a glassmorphic orb that doubles as your play button and visualizes your music in real time using the Web Audio API — circular spectrum bars, a waveform ring, a morphing blob, glow, and bass-triggered shockwaves, all reacting to the actual frequency content of whatever you're playing.

---

## ✨ Features

- **Pulse Core visualizer** — a single signature centerpiece combining multiple audio-reactive layers (spectrum bars, waveform ring, morphing blob, glow ring, bass shockwaves) instead of scattered effects.
- **Real beat/bass/mid/treble detection** — computed live from an `AnalyserNode`, not canned animation.
- **Local library** — drag and drop audio files anywhere on the page, or use the **Load Music** button. Files never leave your browser.
- **Automatic tag reading** — a small built-in ID3v2 parser reads title, artist, album, genre, and embedded album art directly from MP3 files.
- **BPM estimation** — approximated from the decoded waveform's peak intervals (not a placeholder value).
- **Full transport controls** — play/pause, next/previous, shuffle, repeat (off → all → one), seek, volume, mute, and playback speed (0.5×–2×).
- **Favorites, genre filters, drag-to-reorder** playlist.
- **Cyber Neon identity** — a fixed, polished color theme that brightens subtly in sync with detected beats.
- **Custom cursor** with a soft particle trail and click ripple (automatically disabled on touch devices).
- **Animated ambient background** — drifting gradient blobs and a starfield, independent of the visualizer.
- **Accessibility built in** — keyboard shortcuts, ARIA labels, a high-contrast toggle, and automatic respect for `prefers-reduced-motion`.
- **Battery Saver mode** — reduces background particle count and animation load for lower-power devices.

---

## 📁 File structure

```
pulse-x/
├── index.html   → structure & markup
├── style.css    → design tokens, layout, animations
└── script.js    → audio engine, visualizer, playlist logic
```

All three files must stay in the same folder — there's nothing to install or build.

---

## 🚀 Getting started

1. Download all three files into one folder.
2. Open `index.html` in a modern desktop browser (Chrome, Edge, or Firefox recommended).
3. Click **Load Music** (top right) or drag audio files onto the page.
4. Click the Pulse Core, or press <kbd>Space</kbd>, to start playback.

> Browsers require a user interaction (like a click) before audio can play — this is a standard browser autoplay policy, not a bug.

No server, no npm install, no internet connection required after the first load (aside from the Google Fonts stylesheet, which fails gracefully to a system font if offline).

---

## 🎧 Supported audio formats

Playback relies on the browser's native `<audio>` support, so anything your browser can already play will work — typically **MP3, WAV, OGG, M4A/AAC**, and often **FLAC**. ID3 tag reading and album art extraction are currently implemented for **MP3 (ID3v2)** files; other formats will still play but fall back to the filename as the title.

---

## ⌨️ Keyboard shortcuts

| Key             | Action                  |
|-----------------|--------------------------|
| `Space`         | Play / pause             |
| `→`             | Seek forward 5s           |
| `←`             | Seek backward 5s          |
| `↑`             | Volume up                 |
| `↓`             | Volume down               |
| `N`             | Next track                 |
| `P`             | Previous track             |
| `M`             | Mute / unmute              |

Shortcuts are disabled while typing in an input field.

---

## 🛠 Customization

Everything visual is driven by CSS custom properties at the top of `style.css`:

```css
:root{
  --accent-a: #24F5E0;   /* primary neon accent */
  --accent-b: #FF2BD6;   /* secondary accent */
  --accent-c: #7C6BFF;   /* tertiary accent */
  --void: #05060a;       /* base background */
}
```

Changing these three accent colors re-themes the entire interface — buttons, visualizer, glow effects, and background — without touching any other code.

---

## ♿ Accessibility notes

- All interactive controls have `aria-label`s and visible focus states.
- The **high-contrast toggle** (top bar) strengthens text and border contrast.
- Motion is automatically reduced if your OS has "reduce motion" enabled, independent of any in-app setting.
- The custom cursor is automatically disabled on touch/coarse-pointer devices, falling back to the normal system cursor.

---

## ⚙️ Performance notes

- The visualizer targets 60fps using `requestAnimationFrame` and canvas 2D rendering (GPU-accelerated by the browser's compositor).
- **Battery Saver** (top bar, battery icon) halves background animation updates and reduces particle/star counts — useful on laptops or lower-powered devices.
- Audio processing runs through a lightweight chain: `source → compressor → limiter → analyser → output`, keeping CPU overhead low even with the visualizer active.

---

## 🔒 Privacy

PULSE X does not upload, transmit, or store your audio files anywhere. Files are read locally via the browser's File API and played back entirely client-side; closing or refreshing the tab clears everything.

---

## 📌 Known limitations

- BPM and bitrate are **estimates** derived from the actual audio data, since most files don't embed this metadata reliably.
- ID3 tag/album-art reading currently targets MP3 files; other formats play fine but won't show rich metadata.
- Very large files may take a moment to analyze for BPM on first load, since it involves decoding the full waveform.

---

Built with plain **HTML5, CSS3, and modern JavaScript (ES6+)** — no external JS libraries.
