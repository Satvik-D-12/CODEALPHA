/* ==========================================================================
   PULSE X — script.js
   A self-contained, dependency-free music player engine.
   Sections:
   1. Utilities & state
   2. Ambient background canvas
   3. Custom cursor
   4. Audio engine (Web Audio API graph: source -> compressor -> limiter -> analyser -> dest)
   5. Minimal ID3v2 tag reader (title/artist/album/genre/year/art)
   6. Playlist / library
   7. Transport controls
   8. Pulse Core visualizer (beat/bass/treble detection + render layers)
   9. Keyboard shortcuts & wiring
   ========================================================================== */

(() => {
"use strict";

/* --------------------------------------------------------------------
   1. Utilities & global state
   -------------------------------------------------------------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmtTime = (s) => {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
};
const uid = () => Math.random().toString(36).slice(2, 10);
const toast = (msg) => {
  const stack = $("#toast-stack");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3200);
};
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = {
  tracks: [],           // {id, file, url, title, artist, album, genre, year, duration, art, bpm, bitrate, sampleRate, isFav}
  queue: [],             // array of track ids, playback order
  queuePos: -1,
  shuffle: false,
  repeatMode: "off",     // off | all | one
  playing: false,
  volume: 0.8,
  muted: false,
  genreFilter: "all",
  reduceMotion: prefersReducedMotion,
  batterySaver: false,
};

/* --------------------------------------------------------------------
   Fixed Cyber Neon identity — pulses slightly brighter on each detected beat
   -------------------------------------------------------------------- */
let lastBeatThemeShift = 0;
function beatThemeShift() {
  if (state.reduceMotion) return;
  const now = performance.now();
  if (now - lastBeatThemeShift < 260) return;
  lastBeatThemeShift = now;
  document.documentElement.style.setProperty("--glow-strength", "1");
  setTimeout(() => document.documentElement.style.setProperty("--glow-strength", "0.55"), 180);
}

/* --------------------------------------------------------------------
   2. Ambient background canvas — mesh blobs, stars
   -------------------------------------------------------------------- */
const bgCanvas = $("#bg-canvas");
const bgCtx = bgCanvas.getContext("2d");
let bgW, bgH, blobs = [], stars = [];

function resizeBg() {
  bgW = bgCanvas.width = window.innerWidth;
  bgH = bgCanvas.height = window.innerHeight;
}
function initBg() {
  resizeBg();
  const blobCount = state.batterySaver ? 2 : 4;
  blobs = Array.from({ length: blobCount }, () => ({
    x: Math.random() * bgW, y: Math.random() * bgH,
    r: 180 + Math.random() * 220,
    vx: (Math.random() - 0.5) * 0.15, vy: (Math.random() - 0.5) * 0.15,
    hueIdx: Math.floor(Math.random() * 3),
  }));
  const starCount = state.batterySaver ? 40 : 100;
  stars = Array.from({ length: starCount }, () => ({
    x: Math.random() * bgW, y: Math.random() * bgH, r: Math.random() * 1.4 + 0.2,
    tw: Math.random() * Math.PI * 2, vy: 0.05 + Math.random() * 0.15,
  }));
}
window.addEventListener("resize", resizeBg);

function getAccentRGB() {
  const cs = getComputedStyle(document.documentElement);
  return [cs.getPropertyValue("--accent-a").trim(), cs.getPropertyValue("--accent-b").trim(), cs.getPropertyValue("--accent-c").trim()];
}

let bgFrame = 0;
function drawBg() {
  bgFrame++;
  if (state.batterySaver && bgFrame % 2 !== 0) { requestAnimationFrame(drawBg); return; }
  bgCtx.clearRect(0, 0, bgW, bgH);
  bgCtx.globalCompositeOperation = "lighter";
  const accents = getAccentRGB();
  const energy = audioState.smoothedEnergy || 0;

  blobs.forEach(b => {
    b.x += b.vx; b.y += b.vy;
    if (b.x < -b.r) b.x = bgW + b.r; if (b.x > bgW + b.r) b.x = -b.r;
    if (b.y < -b.r) b.y = bgH + b.r; if (b.y > bgH + b.r) b.y = -b.r;
    const r = b.r * (1 + energy * 0.25);
    const grad = bgCtx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
    grad.addColorStop(0, hexAlpha(accents[b.hueIdx], 0.16));
    grad.addColorStop(1, hexAlpha(accents[b.hueIdx], 0));
    bgCtx.fillStyle = grad;
    bgCtx.beginPath(); bgCtx.arc(b.x, b.y, r, 0, Math.PI * 2); bgCtx.fill();
  });

  bgCtx.globalCompositeOperation = "source-over";
  stars.forEach(s => {
    s.tw += 0.02; s.y -= s.vy; if (s.y < 0) s.y = bgH;
    const tw = (Math.sin(s.tw) + 1) / 2;
    bgCtx.fillStyle = `rgba(255,255,255,${0.15 + tw * 0.5})`;
    bgCtx.beginPath(); bgCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2); bgCtx.fill();
  });

  requestAnimationFrame(drawBg);
}
function hexAlpha(hex, a) {
  const h = hex.replace("#", "");
  const bigint = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
  const r = (bigint >> 16) & 255, g = (bigint >> 8) & 255, bch = bigint & 255;
  return `rgba(${r},${g},${bch},${a})`;
}

/* --------------------------------------------------------------------
   3. Custom cursor
   -------------------------------------------------------------------- */
const cursorDot = $("#cursor-dot");
const cursorRing = $("#cursor-ring");
const trailCanvas = $("#cursor-trail");
const trailCtx = trailCanvas.getContext("2d");
let trailParticles = [];
let mouseX = -100, mouseY = -100, ringX = -100, ringY = -100;

function resizeTrail() { trailCanvas.width = window.innerWidth; trailCanvas.height = window.innerHeight; }
window.addEventListener("resize", resizeTrail);
resizeTrail();

if (window.matchMedia("(hover:hover)").matches) {
  window.addEventListener("pointermove", (e) => {
    mouseX = e.clientX; mouseY = e.clientY;
    cursorDot.style.transform = `translate(${mouseX}px, ${mouseY}px) translate(-50%,-50%)`;
    if (!state.reduceMotion) {
      trailParticles.push({ x: mouseX, y: mouseY, life: 1, r: 2 + Math.random() * 2 });
      if (trailParticles.length > 40) trailParticles.shift();
    }
    const target = e.target.closest("button,a,input,select,.track-item,label");
    cursorRing.classList.toggle("is-active", !!target);
  });
  window.addEventListener("pointerdown", () => spawnRipple(mouseX, mouseY));
}

function spawnRipple(x, y) {
  for (let i = 0; i < 10; i++) {
    const ang = (Math.PI * 2 * i) / 10;
    trailParticles.push({ x, y, life: 1, r: 3, vx: Math.cos(ang) * 2.4, vy: Math.sin(ang) * 2.4, spark: true });
  }
}

function drawCursor() {
  ringX += (mouseX - ringX) * 0.2; ringY += (mouseY - ringY) * 0.2;
  cursorRing.style.transform = `translate(${ringX}px, ${ringY}px) translate(-50%,-50%)`;
  trailCtx.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
  const [a] = getAccentRGB();
  trailParticles.forEach(p => {
    p.life -= 0.035;
    if (p.vx) { p.x += p.vx; p.y += p.vy; }
    trailCtx.fillStyle = hexAlpha(a, Math.max(0, p.life * 0.6));
    trailCtx.beginPath(); trailCtx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2); trailCtx.fill();
  });
  trailParticles = trailParticles.filter(p => p.life > 0);
  requestAnimationFrame(drawCursor);
}

/* --------------------------------------------------------------------
   4. Audio engine
   -------------------------------------------------------------------- */
const audio = document.createElement("audio");
audio.crossOrigin = "anonymous";
audio.preload = "auto";
document.body.appendChild(audio);

const AudioCtx = window.AudioContext || window.webkitAudioContext;
const actx = new AudioCtx();
const srcNode = actx.createMediaElementSource(audio);

const compressor = actx.createDynamicsCompressor();
compressor.threshold.value = -22; compressor.knee.value = 24; compressor.ratio.value = 3;
compressor.attack.value = 0.006; compressor.release.value = 0.2;

const limiter = actx.createDynamicsCompressor();
limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20;
limiter.attack.value = 0.001; limiter.release.value = 0.1;

const analyser = actx.createAnalyser();
analyser.fftSize = 2048;
analyser.smoothingTimeConstant = 0.82;
const freqData = new Uint8Array(analyser.frequencyBinCount);
const waveData = new Uint8Array(analyser.frequencyBinCount);

const masterGain = actx.createGain();
masterGain.gain.value = state.volume;

srcNode.connect(compressor);
compressor.connect(limiter);
limiter.connect(analyser);
analyser.connect(masterGain);
masterGain.connect(actx.destination);

const audioState = {
  energyHistory: [],
  smoothedEnergy: 0,
  bass: 0, mid: 0, treble: 0,
  lastBeatTime: 0,
  beatCooldown: 220,
};

/* --------------------------------------------------------------------
   5. Minimal ID3v2 tag reader
   -------------------------------------------------------------------- */
function readSynchsafe(bytes, offset) {
  return ((bytes[offset] & 0x7f) << 21) | ((bytes[offset + 1] & 0x7f) << 14) |
         ((bytes[offset + 2] & 0x7f) << 7) | (bytes[offset + 3] & 0x7f);
}
function decodeText(bytes) {
  const enc = bytes[0];
  const body = bytes.slice(1);
  try {
    if (enc === 1 || enc === 2) return new TextDecoder("utf-16").decode(body).replace(/\u0000/g, "").trim();
    return new TextDecoder("latin1").decode(body).replace(/\u0000/g, "").trim();
  } catch (e) { return ""; }
}
async function readID3(file) {
  const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  const tags = {};
  if (String.fromCharCode(head[0], head[1], head[2]) !== "ID3") return tags;
  const tagSize = readSynchsafe(head, 6);
  const full = new Uint8Array(await file.slice(0, 10 + tagSize).arrayBuffer());
  let offset = 10;
  const map = { TIT2: "title", TPE1: "artist", TALB: "album", TCON: "genre", TYER: "year", TDRC: "year" };
  while (offset < full.length - 10) {
    const id = String.fromCharCode(full[offset], full[offset + 1], full[offset + 2], full[offset + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const size = (full[offset + 4] << 24) | (full[offset + 5] << 16) | (full[offset + 6] << 8) | full[offset + 7];
    const frameStart = offset + 10;
    if (size <= 0 || frameStart + size > full.length) break;
    const frameBytes = full.slice(frameStart, frameStart + size);
    if (map[id]) {
      tags[map[id]] = decodeText(frameBytes).replace(/^\(\d+\)/, "");
    } else if (id === "APIC") {
      try {
        let p = 1;
        while (frameBytes[p] !== 0 && p < frameBytes.length) p++; // mime type
        p += 1;
        p += 1; // picture type byte
        let descEnd = p;
        while (frameBytes[descEnd] !== 0 && descEnd < frameBytes.length) descEnd++;
        const imgBytes = frameBytes.slice(descEnd + 1);
        const mimeStr = new TextDecoder("latin1").decode(frameBytes.slice(1, p - 1)) || "image/jpeg";
        const blob = new Blob([imgBytes], { type: mimeStr.includes("/") ? mimeStr : "image/jpeg" });
        tags.art = URL.createObjectURL(blob);
      } catch (e) { /* ignore malformed art frame */ }
    }
    offset = frameStart + size;
  }
  return tags;
}

/* --------------------------------------------------------------------
   6. Playlist / library
   -------------------------------------------------------------------- */
const trackListEl = $("#track-list");
const genreFiltersEl = $("#genre-filters");

async function addFiles(fileList) {
  const files = Array.from(fileList).filter(f => f.type.startsWith("audio/") || /\.(mp3|wav|ogg|flac|m4a|aac)$/i.test(f.name));
  if (!files.length) { toast("No audio files found in your selection"); return; }
  for (const file of files) {
    const track = {
      id: uid(), file, url: URL.createObjectURL(file),
      title: file.name.replace(/\.[^/.]+$/, ""), artist: "Unknown Artist", album: "", genre: "Unknown",
      year: "", duration: 0, art: null, bpm: null, bitrate: null, sampleRate: null, isFav: false,
    };
    state.tracks.push(track);
    state.queue.push(track.id);
    try {
      const tags = await readID3(file);
      Object.assign(track, tags);
    } catch (e) { /* tag read failed, keep defaults */ }
    analyzeDuration(track);
  }
  renderTrackList();
  renderGenreFilters();
  toast(`${files.length} track${files.length > 1 ? "s" : ""} added`);
  if (!state.playing && state.queuePos === -1 && state.queue.length) {
    state.queuePos = 0;
    loadTrack(state.tracks.find(t => t.id === state.queue[0]));
  }
}

function analyzeDuration(track) {
  const probe = new Audio();
  probe.preload = "metadata";
  probe.src = track.url;
  probe.addEventListener("loadedmetadata", () => {
    track.duration = probe.duration || 0;
    track.bitrate = track.duration ? Math.round((track.file.size * 8) / track.duration / 1000) : null;
    renderTrackList();
    if (state.tracks[state.queuePos] === track) updateMetaTags(track);
  });
  estimateBPM(track);
}

async function estimateBPM(track) {
  try {
    const buf = await track.file.arrayBuffer();
    const audioBuffer = await actx.decodeAudioData(buf.slice(0));
    const data = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    track.sampleRate = sampleRate;
    const windowSize = 1024;
    const energies = [];
    for (let i = 0; i + windowSize < data.length; i += windowSize) {
      let sum = 0;
      for (let j = 0; j < windowSize; j++) sum += data[i + j] * data[i + j];
      energies.push(sum);
    }
    const peaks = [];
    const avg = energies.reduce((a, b) => a + b, 0) / (energies.length || 1);
    for (let i = 1; i < energies.length - 1; i++) {
      if (energies[i] > avg * 1.4 && energies[i] > energies[i - 1] && energies[i] > energies[i + 1]) {
        peaks.push(i * windowSize / sampleRate);
      }
    }
    if (peaks.length > 2) {
      const intervals = [];
      for (let i = 1; i < peaks.length; i++) intervals.push(peaks[i] - peaks[i - 1]);
      intervals.sort((a, b) => a - b);
      const median = intervals[Math.floor(intervals.length / 2)];
      let bpm = 60 / median;
      while (bpm < 70) bpm *= 2;
      while (bpm > 180) bpm /= 2;
      track.bpm = Math.round(bpm);
    }
  } catch (e) { /* decoding failed (unsupported format for decodeAudioData) — skip BPM */ }
  if (state.tracks[state.queuePos] === track) updateMetaTags(track);
}

function renderGenreFilters() {
  const genres = ["all", ...new Set(state.tracks.map(t => t.genre || "Unknown"))];
  genreFiltersEl.innerHTML = "";
  genres.forEach(g => {
    const btn = document.createElement("button");
    btn.className = "chip" + (state.genreFilter === g ? " is-active" : "");
    btn.textContent = g === "all" ? "All" : g;
    btn.dataset.genre = g;
    btn.addEventListener("click", () => { state.genreFilter = g; renderGenreFilters(); renderTrackList(); });
    genreFiltersEl.appendChild(btn);
  });
}

function trackRowHTML(track) {
  const isPlaying = state.queue[state.queuePos] === track.id;
  return `
  <li class="track-item${isPlaying ? " is-playing" : ""}" draggable="true" data-id="${track.id}" tabindex="0" role="button" aria-label="Play ${escapeHtml(track.title)}">
    <div class="track-thumb">${track.art ? `<img src="${track.art}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:8px;">` :
      (isPlaying && state.playing ? `<div class="track-eq-bars"><span></span><span></span><span></span></div>` : "")}</div>
    <div class="track-info">
      <div class="t-title">${escapeHtml(track.title)}</div>
      <div class="t-artist">${escapeHtml(track.artist)}</div>
    </div>
    <span class="track-genre-badge">${escapeHtml(track.genre || "Unknown")}</span>
    <span class="track-duration">${fmtTime(track.duration)}</span>
    <button class="track-fav${track.isFav ? " is-fav" : ""}" data-action="fav" data-id="${track.id}" aria-label="Toggle favorite">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="${track.isFav ? "currentColor" : "none"}"><path d="M12 21s-7-4.35-9.5-8.5C.7 8.6 2.7 5 6.2 5c2 0 3.4 1 5.8 3.6C14.4 6 15.8 5 17.8 5c3.5 0 5.5 3.6 3.7 7.5C19 16.65 12 21 12 21z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
    </button>
    <button class="track-remove" data-action="remove" data-id="${track.id}" aria-label="Remove track">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    </button>
  </li>`;
}
function escapeHtml(s) { return (s || "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }

function renderTrackList() {
  let list = state.tracks;
  if (state.genreFilter !== "all") list = list.filter(t => (t.genre || "Unknown") === state.genreFilter);
  if (!list.length) {
    trackListEl.innerHTML = `<li class="track-list-empty">No tracks yet — drop files anywhere or use <strong>Load Music</strong> above.</li>`;
    return;
  }
  trackListEl.innerHTML = list.map(t => trackRowHTML(t)).join("");
}

trackListEl.addEventListener("click", (e) => {
  const favBtn = e.target.closest('[data-action="fav"]');
  const rmBtn = e.target.closest('[data-action="remove"]');
  const item = e.target.closest(".track-item");
  if (favBtn) { toggleFav(favBtn.dataset.id); return; }
  if (rmBtn) { removeTrack(rmBtn.dataset.id); return; }
  if (item) playTrackById(item.dataset.id);
});
trackListEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { const item = e.target.closest(".track-item"); if (item) playTrackById(item.dataset.id); }
});

function toggleFav(id) {
  const t = state.tracks.find(t => t.id === id); if (!t) return;
  t.isFav = !t.isFav;
  renderTrackList();
  if (state.queue[state.queuePos] === id) {
    $("#fav-btn").classList.toggle("is-fav", t.isFav);
    $("#fav-btn").setAttribute("aria-pressed", t.isFav);
  }
}
function removeTrack(id) {
  state.tracks = state.tracks.filter(t => t.id !== id);
  state.queue = state.queue.filter(q => q !== id);
  renderTrackList(); renderGenreFilters();
}
function playTrackById(id) {
  const idx = state.queue.indexOf(id);
  if (idx === -1) return;
  state.queuePos = idx;
  loadTrack(state.tracks.find(t => t.id === id));
  playAudio();
}

/* drag & drop reordering within the library list */
let dragId = null;
trackListEl.addEventListener("dragstart", (e) => {
  const item = e.target.closest(".track-item"); if (!item) return;
  dragId = item.dataset.id; item.classList.add("is-dragging");
});
trackListEl.addEventListener("dragend", () => { $$(".track-item", trackListEl).forEach(i => i.classList.remove("is-dragging")); });
trackListEl.addEventListener("dragover", (e) => {
  e.preventDefault();
  const after = getDragAfterElement(trackListEl, e.clientY);
  const dragging = trackListEl.querySelector(".is-dragging");
  if (!dragging) return;
  if (after == null) trackListEl.appendChild(dragging); else trackListEl.insertBefore(dragging, after);
});
trackListEl.addEventListener("drop", () => {
  const newOrder = $$(".track-item", trackListEl).map(el => el.dataset.id);
  state.queue = newOrder.concat(state.queue.filter(id => !newOrder.includes(id)));
});
function getDragAfterElement(container, y) {
  const els = $$(".track-item:not(.is-dragging)", container);
  return els.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) return { offset, element: child };
    return closest;
  }, { offset: -Infinity }).element;
}

/* file loading — single entry point (top bar button) + whole-window drag & drop */
$("#file-input").addEventListener("change", (e) => addFiles(e.target.files));
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => { e.preventDefault(); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });

/* --------------------------------------------------------------------
   7. Transport controls
   -------------------------------------------------------------------- */
function loadTrack(track) {
  if (!track) return;
  audio.src = track.url;
  $("#track-title").textContent = track.title;
  $("#track-artist").textContent = `${track.artist}${track.album ? " — " + track.album : ""}`;
  $("#fav-btn").classList.toggle("is-fav", track.isFav);
  $("#fav-btn").setAttribute("aria-pressed", track.isFav);
  const artImg = $("#album-art"), placeholder = $("#art-placeholder");
  if (track.art) { artImg.src = track.art; artImg.style.display = "block"; placeholder.style.display = "none"; }
  else { artImg.removeAttribute("src"); artImg.style.display = "none"; placeholder.style.display = "flex"; }
  updateMetaTags(track);
  renderTrackList();
  document.title = `${track.title} · PULSE X`;
}
function updateMetaTags(track) {
  $("#meta-bpm").textContent = track.bpm ? `${track.bpm} BPM` : "— BPM";
  $("#meta-quality").textContent = track.bitrate ? `${track.bitrate} kbps` : "— kbps";
  $("#meta-samplerate").textContent = track.sampleRate ? `${(track.sampleRate / 1000).toFixed(1)} kHz` : "— kHz";
  $("#meta-filesize").textContent = track.file ? `${(track.file.size / (1024 * 1024)).toFixed(1)} MB` : "— MB";
}

function playAudio() {
  if (actx.state === "suspended") actx.resume();
  audio.play().catch(() => toast("Playback needs a user interaction to start — try clicking play again."));
}
function pauseAudio() { audio.pause(); }

function setPlayingUI(isPlaying) {
  state.playing = isPlaying;
  $("#play-btn").classList.toggle("is-playing", isPlaying);
  $("#core-play-btn").classList.toggle("is-playing", isPlaying);
  $("#play-btn").setAttribute("aria-label", isPlaying ? "Pause" : "Play");
  $("#core-play-btn").setAttribute("aria-label", isPlaying ? "Pause" : "Play");
  renderTrackList();
}
audio.addEventListener("play", () => setPlayingUI(true));
audio.addEventListener("pause", () => setPlayingUI(false));
audio.addEventListener("ended", () => handleTrackEnd());
audio.addEventListener("timeupdate", () => {
  if (!audio.duration) return;
  $("#time-current").textContent = fmtTime(audio.currentTime);
  $("#time-duration").textContent = fmtTime(audio.duration);
  const pct = (audio.currentTime / audio.duration) * 100;
  $("#seek-bar").value = Math.round(pct * 10);
  $("#seek-bar").style.setProperty("--fill", pct + "%");
});

function handleTrackEnd() {
  if (state.repeatMode === "one") { audio.currentTime = 0; playAudio(); return; }
  goNext(true);
}
function currentQueueTrack() { return state.tracks.find(t => t.id === state.queue[state.queuePos]); }

function goNext(fromEnd = false) {
  if (!state.queue.length) return;
  if (state.shuffle) {
    let next = Math.floor(Math.random() * state.queue.length);
    if (state.queue.length > 1) while (next === state.queuePos) next = Math.floor(Math.random() * state.queue.length);
    state.queuePos = next;
  } else {
    state.queuePos++;
    if (state.queuePos >= state.queue.length) {
      if (state.repeatMode === "all") state.queuePos = 0;
      else { state.queuePos = state.queue.length - 1; if (fromEnd) setPlayingUI(false); return; }
    }
  }
  loadTrack(currentQueueTrack());
  playAudio();
}
function goPrev() {
  if (!state.queue.length) return;
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  state.queuePos = state.queuePos <= 0 ? (state.repeatMode === "all" ? state.queue.length - 1 : 0) : state.queuePos - 1;
  loadTrack(currentQueueTrack());
  playAudio();
}

$("#play-btn").addEventListener("click", () => (state.playing ? pauseAudio() : playAudio()));
$("#core-play-btn").addEventListener("click", () => (state.playing ? pauseAudio() : playAudio()));
$("#next-btn").addEventListener("click", () => goNext());
$("#prev-btn").addEventListener("click", goPrev);
$("#shuffle-btn").addEventListener("click", (e) => {
  state.shuffle = !state.shuffle;
  e.currentTarget.setAttribute("aria-pressed", state.shuffle);
  toast(state.shuffle ? "Shuffle on" : "Shuffle off");
});
$("#repeat-btn").addEventListener("click", (e) => {
  const modes = ["off", "all", "one"];
  const next = modes[(modes.indexOf(state.repeatMode) + 1) % modes.length];
  state.repeatMode = next;
  e.currentTarget.dataset.mode = next;
  e.currentTarget.setAttribute("aria-label", `Repeat ${next}`);
  toast(`Repeat: ${next}`);
});
$("#fav-btn").addEventListener("click", () => {
  const t = currentQueueTrack(); if (!t) return;
  toggleFav(t.id);
});

$("#seek-bar").addEventListener("input", (e) => {
  if (!audio.duration) return;
  audio.currentTime = (e.target.value / 1000) * audio.duration;
});
$("#volume-bar").addEventListener("input", (e) => {
  state.volume = e.target.value / 100;
  masterGain.gain.setTargetAtTime(state.muted ? 0 : state.volume, actx.currentTime, 0.01);
  e.target.style.setProperty("--fill", e.target.value + "%");
});
$("#mute-btn").addEventListener("click", (e) => {
  state.muted = !state.muted;
  masterGain.gain.setTargetAtTime(state.muted ? 0 : state.volume, actx.currentTime, 0.01);
  e.currentTarget.setAttribute("aria-pressed", state.muted);
});
$("#speed-select").addEventListener("change", (e) => { audio.playbackRate = parseFloat(e.target.value); });

/* --------------------------------------------------------------------
   8. Pulse Core visualizer
   -------------------------------------------------------------------- */
const core = $("#pulse-core");
const coreCtx = core.getContext("2d");
let coreDPR = Math.min(window.devicePixelRatio || 1, 2);
function fitCoreCanvas() {
  const rect = core.getBoundingClientRect();
  coreDPR = Math.min(window.devicePixelRatio || 1, 2);
  core.width = rect.width * coreDPR; core.height = rect.height * coreDPR;
  coreCtx.setTransform(coreDPR, 0, 0, coreDPR, 0, 0);
}
window.addEventListener("resize", fitCoreCanvas);
setTimeout(fitCoreCanvas, 50);

let shockwaves = []; // {r, alpha}

function analyzeAudioFrame() {
  analyser.getByteFrequencyData(freqData);
  analyser.getByteTimeDomainData(waveData);
  const n = freqData.length;
  const bassEnd = Math.floor(n * 0.08), midEnd = Math.floor(n * 0.35);
  let bass = 0, mid = 0, treble = 0;
  for (let i = 0; i < bassEnd; i++) bass += freqData[i];
  for (let i = bassEnd; i < midEnd; i++) mid += freqData[i];
  for (let i = midEnd; i < n; i++) treble += freqData[i];
  bass /= (bassEnd * 255); mid /= ((midEnd - bassEnd) * 255); treble /= ((n - midEnd) * 255);
  audioState.bass = bass; audioState.mid = mid; audioState.treble = treble;

  const totalEnergy = (bass * 1.4 + mid + treble * 0.6) / 3;
  audioState.smoothedEnergy += (totalEnergy - audioState.smoothedEnergy) * 0.12;
  audioState.energyHistory.push(totalEnergy);
  if (audioState.energyHistory.length > 43) audioState.energyHistory.shift();
  const avgEnergy = audioState.energyHistory.reduce((a, b) => a + b, 0) / (audioState.energyHistory.length || 1);

  const now = performance.now();
  if (totalEnergy > avgEnergy * 1.32 && totalEnergy > 0.18 && now - audioState.lastBeatTime > audioState.beatCooldown) {
    audioState.lastBeatTime = now;
    onBeat();
  }
}
function onBeat() {
  shockwaves.push({ r: 0.28, alpha: 1 });
  beatThemeShift();
}

function drawPulseCore() {
  const w = core.clientWidth, h = core.clientHeight;
  const cx = w / 2, cy = h / 2;
  const baseR = Math.min(w, h) * 0.30;
  coreCtx.clearRect(0, 0, w, h);
  if (!state.playing) analyzeIdleDecay();
  else analyzeAudioFrame();

  const [a, b, c] = getAccentRGB();
  const bass = audioState.bass, mid = audioState.mid, treble = audioState.treble;
  const energy = audioState.smoothedEnergy;

  // Outer halo
  const haloR = baseR * (1.55 + energy * 0.35);
  const haloGrad = coreCtx.createRadialGradient(cx, cy, baseR * 0.6, cx, cy, haloR);
  haloGrad.addColorStop(0, hexAlpha(a, 0.16 + energy * 0.25));
  haloGrad.addColorStop(1, hexAlpha(a, 0));
  coreCtx.fillStyle = haloGrad;
  coreCtx.beginPath(); coreCtx.arc(cx, cy, haloR, 0, Math.PI * 2); coreCtx.fill();

  // Bass shockwaves
  shockwaves.forEach(s => {
    coreCtx.strokeStyle = hexAlpha(b, s.alpha * 0.6);
    coreCtx.lineWidth = 2.5;
    coreCtx.beginPath(); coreCtx.arc(cx, cy, baseR * (1 + s.r * 1.6), 0, Math.PI * 2); coreCtx.stroke();
    s.r += 0.03; s.alpha -= 0.028;
  });
  shockwaves = shockwaves.filter(s => s.alpha > 0 && baseR * (1 + s.r * 1.6) < Math.min(w, h) / 2);

  // Frequency bars (circular)
  const barCount = 90;
  coreCtx.save();
  coreCtx.translate(cx, cy);
  for (let i = 0; i < barCount; i++) {
    const idx = Math.floor((i / barCount) * freqData.length * 0.7);
    const v = state.playing ? freqData[idx] / 255 : 0.05;
    const ang = (i / barCount) * Math.PI * 2;
    const r1 = baseR * 1.08, r2 = r1 + v * baseR * 0.5;
    coreCtx.strokeStyle = hexAlpha(i % 2 === 0 ? a : c, 0.55 + v * 0.4);
    coreCtx.lineWidth = 2;
    coreCtx.beginPath();
    coreCtx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
    coreCtx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
    coreCtx.stroke();
  }
  coreCtx.restore();

  // Waveform ring
  coreCtx.save();
  coreCtx.translate(cx, cy);
  coreCtx.beginPath();
  const waveR = baseR * 0.86;
  for (let i = 0; i < waveData.length; i += 4) {
    const v = state.playing ? (waveData[i] - 128) / 128 : 0;
    const ang = (i / waveData.length) * Math.PI * 2;
    const r = waveR + v * baseR * 0.12;
    const x = Math.cos(ang) * r, y = Math.sin(ang) * r;
    i === 0 ? coreCtx.moveTo(x, y) : coreCtx.lineTo(x, y);
  }
  coreCtx.closePath();
  coreCtx.strokeStyle = hexAlpha(b, 0.7);
  coreCtx.lineWidth = 1.6;
  coreCtx.stroke();
  coreCtx.restore();

  // Glow ring
  coreCtx.beginPath();
  coreCtx.arc(cx, cy, baseR * 1.02, 0, Math.PI * 2);
  coreCtx.strokeStyle = hexAlpha(a, 0.5 + treble * 0.4);
  coreCtx.lineWidth = 1.5 + treble * 3;
  coreCtx.shadowColor = a; coreCtx.shadowBlur = 12 + treble * 20;
  coreCtx.stroke();
  coreCtx.shadowBlur = 0;

  // Morphing blob (inner core)
  coreCtx.save();
  coreCtx.translate(cx, cy);
  const points = 10;
  coreCtx.beginPath();
  for (let i = 0; i <= points; i++) {
    const ang = (i / points) * Math.PI * 2;
    const wobble = 1 + Math.sin(ang * 3 + performance.now() * 0.0012) * 0.06 + bass * 0.35;
    const r = baseR * 0.62 * wobble;
    const x = Math.cos(ang) * r, y = Math.sin(ang) * r;
    i === 0 ? coreCtx.moveTo(x, y) : coreCtx.lineTo(x, y);
  }
  coreCtx.closePath();
  const blobGrad = coreCtx.createRadialGradient(0, 0, 0, 0, 0, baseR * 0.7);
  blobGrad.addColorStop(0, hexAlpha(a, 0.9));
  blobGrad.addColorStop(0.6, hexAlpha(c, 0.55));
  blobGrad.addColorStop(1, hexAlpha(b, 0.15));
  coreCtx.fillStyle = blobGrad;
  coreCtx.fill();
  coreCtx.restore();

  requestAnimationFrame(drawPulseCore);
}
function analyzeIdleDecay() {
  audioState.bass *= 0.92; audioState.mid *= 0.92; audioState.treble *= 0.92;
  audioState.smoothedEnergy *= 0.92;
}

/* --------------------------------------------------------------------
   9. Keyboard shortcuts & top-bar toggles
   -------------------------------------------------------------------- */
$("#battery-toggle").addEventListener("click", (e) => {
  const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
  e.currentTarget.setAttribute("aria-pressed", on);
  state.batterySaver = on;
  initBg();
  toast(on ? "Battery saver enabled" : "Battery saver disabled");
});
$("#contrast-toggle").addEventListener("click", (e) => {
  const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
  e.currentTarget.setAttribute("aria-pressed", on);
  document.body.classList.toggle("high-contrast", on);
});

document.addEventListener("keydown", (e) => {
  if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;
  switch (e.code) {
    case "Space": e.preventDefault(); state.playing ? pauseAudio() : playAudio(); break;
    case "ArrowRight": audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5); break;
    case "ArrowLeft": audio.currentTime = Math.max(0, audio.currentTime - 5); break;
    case "ArrowUp": e.preventDefault(); $("#volume-bar").value = Math.min(100, +$("#volume-bar").value + 5); $("#volume-bar").dispatchEvent(new Event("input")); break;
    case "ArrowDown": e.preventDefault(); $("#volume-bar").value = Math.max(0, +$("#volume-bar").value - 5); $("#volume-bar").dispatchEvent(new Event("input")); break;
    case "KeyN": goNext(); break;
    case "KeyP": goPrev(); break;
    case "KeyM": $("#mute-btn").click(); break;
  }
});

/* --------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------- */
function boot() {
  renderTrackList();
  renderGenreFilters();
  initBg();
  $("#volume-bar").style.setProperty("--fill", "80%");
  requestAnimationFrame(drawBg);
  requestAnimationFrame(drawCursor);
  requestAnimationFrame(drawPulseCore);
}
boot();

})();