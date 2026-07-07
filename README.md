# CODEALPHA

A collection of front-end projects built with plain **HTML, CSS, and vanilla JavaScript** — no frameworks, no build tools, no dependencies.

## 📁 Repository structure

```
CODEALPHA/
├── README.md          ← you are here
├── Image Gallery/
│   ├── index.html
│   ├── style.css
│   ├── script.js
│   └── README.md
│
└── Music Player/
    ├── index.html
    ├── style.css
    ├── script.js
    └── README.md
```

## 🖼️ [Image Gallery](./Image%20Gallery)
**The Wall** — a responsive photo gallery with a masonry-style CSS grid, category filter chips, and a full-screen lightbox with keyboard navigation. Images are pulled live from picsum.photos.

- Masonry grid (4 → 3 → 2 → 1 columns, responsive)
- Category filters (All, Nature, Urban, People, Animals)
- Lightbox with next/prev, arrow-key navigation, and escape-to-close
- Lazy-loaded images, hover zoom, and caption reveal

➡️ See [`Image Gallery/README.md`](./Image%20Gallery/README.md) for full details.

## 🎧 [Music Player](./Music%20Player)
**PULSE X** — a beat-reactive music player centered on the "Pulse Core," a glassmorphic, audio-reactive visualizer built with the Web Audio API.

- Real-time spectrum, waveform, and bass-reactive visualizer
- Local audio playback via drag-and-drop or file picker (nothing leaves your browser)
- Automatic ID3 tag & album art reading for MP3s, plus BPM estimation
- Full transport controls, shuffle/repeat, favorites, genre filters
- Accessibility features including high-contrast mode and reduced-motion support

➡️ See [`Music Player/README.md`](./Music%20Player/README.md) for full details.

## 🚀 Running any project

Every project here is a static site — no installation or build step required:

1. Open the project folder (e.g. `Image Gallery/` or `Music Player/`) in your editor or file explorer.
2. Open `index.html` directly in a browser, or right-click → **Open with Live Server** in VS Code.

## 🛠 Tech stack

- HTML5
- CSS3 (custom properties, Flexbox/Grid, animations)
- Vanilla JavaScript (ES6+)

No external JS libraries or frameworks are used in either project.
