# The Wall — Image Gallery

A responsive photo gallery built with plain HTML, CSS, and vanilla JavaScript. No frameworks.

## Features
- Masonry-style responsive grid (CSS columns)
- Click any photo to open a full-screen lightbox
- Next / Previous buttons + Left/Right arrow key navigation
- Escape key or click-outside to close the lightbox
- Hover zoom + caption reveal on gallery cards
- Category filter chips (All, Nature, Urban, People, Animals) — filtering also updates lightbox navigation, so next/prev only cycles the filtered set
- Lazy-loaded images
- Fully responsive: 4 columns → 3 → 2 → 1 as the screen narrows

## How to run
1. Open the `Nova-Gallery` (or this) folder in VS Code.
2. Right-click `index.html` → **Open with Live Server**.
   (Or just double-click `index.html` to open it in a browser — no build step needed.)

## Files
- `index.html` — page structure
- `style.css` — all styling and animations
- `script.js` — gallery rendering, filtering, and lightbox logic

## Notes
Images are pulled live from picsum.photos (seeded, so they're stable on reload). Swap the `PHOTOS` array in `script.js` for your own image URLs any time.
