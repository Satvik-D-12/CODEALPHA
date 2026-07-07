/* =========================================================
   THE WALL — Gallery Script
   Sections: DATA → RENDER → FILTER → LIGHTBOX → EVENTS
   ========================================================= */

/* ---------- DATA ---------- */
// Picsum seeded images so every reload is stable but each photo is distinct.
const PHOTOS = [
  { seed: "fern",     cat: "nature",  w: 600, h: 800, title: "Fern Light",        photographer: "Studio A" },
  { seed: "skyline",  cat: "urban",   w: 600, h: 400, title: "Glass & Steel",     photographer: "Studio B" },
  { seed: "fox",      cat: "animals", w: 600, h: 750, title: "Quiet Fox",         photographer: "Studio C" },
  { seed: "market",   cat: "people",  w: 600, h: 600, title: "Morning Market",    photographer: "Studio D" },
  { seed: "dunes",    cat: "nature",  w: 600, h: 700, title: "Dune Line",         photographer: "Studio A" },
  { seed: "alley",    cat: "urban",   w: 600, h: 850, title: "Back Alley",       photographer: "Studio E" },
  { seed: "owl",      cat: "animals", w: 600, h: 600, title: "Night Watch",       photographer: "Studio C" },
  { seed: "reader",   cat: "people",  w: 600, h: 780, title: "The Reader",        photographer: "Studio F" },
  { seed: "coast",    cat: "nature",  w: 600, h: 400, title: "Low Tide",          photographer: "Studio A" },
  { seed: "bridge",   cat: "urban",   w: 600, h: 700, title: "Steel Bridge",      photographer: "Studio B" },
  { seed: "wolf",     cat: "animals", w: 600, h: 820, title: "Grey Wolf",         photographer: "Studio C" },
  { seed: "dancer",   cat: "people",  w: 600, h: 750, title: "Mid Motion",        photographer: "Studio D" },
  { seed: "forest",   cat: "nature",  w: 600, h: 780, title: "Deep Green",        photographer: "Studio A" },
  { seed: "rooftop",  cat: "urban",   w: 600, h: 600, title: "Rooftop View",      photographer: "Studio E" },
  { seed: "heron",    cat: "animals", w: 600, h: 700, title: "Still Heron",       photographer: "Studio C" },
  { seed: "tailor",   cat: "people",  w: 600, h: 650, title: "The Tailor",        photographer: "Studio F" },
  { seed: "canyon",   cat: "nature",  w: 600, h: 850, title: "Canyon Walls",      photographer: "Studio A" },
  { seed: "subway",   cat: "urban",   w: 600, h: 750, title: "Underground",       photographer: "Studio B" },
  { seed: "hare",     cat: "animals", w: 600, h: 640, title: "Snow Hare",         photographer: "Studio C" },
  { seed: "chef",     cat: "people",  w: 600, h: 800, title: "The Chef",          photographer: "Studio D" },
];

const CATEGORY_LABEL = {
  nature: "Nature", urban: "Urban", people: "People", animals: "Animals"
};

/* ---------- RENDER ---------- */
const galleryEl = document.getElementById("gallery");

function imgUrl(photo) {
  return `https://picsum.photos/seed/${photo.seed}/${photo.w}/${photo.h}`;
}

function renderGallery() {
  galleryEl.innerHTML = PHOTOS.map((photo, i) => `
    <figure class="card" data-index="${i}" data-cat="${photo.cat}" style="animation-delay:${(i % 8) * 60}ms">
      <img
        src="${imgUrl(photo)}"
        alt="${photo.title} — ${CATEGORY_LABEL[photo.cat]}"
        loading="lazy"
        width="${photo.w}" height="${photo.h}"
      />
      <figcaption class="card-caption">
        <span class="title">${photo.title}</span>
        <span class="cat">${CATEGORY_LABEL[photo.cat]}</span>
      </figcaption>
    </figure>
  `).join("");
}

/* ---------- FILTER ---------- */
const chips = document.querySelectorAll(".chip");

chips.forEach(chip => {
  chip.addEventListener("click", () => {
    chips.forEach(c => c.classList.remove("is-active"));
    chip.classList.add("is-active");

    const filter = chip.dataset.filter;
    document.querySelectorAll(".card").forEach(card => {
      const show = filter === "all" || card.dataset.cat === filter;
      card.classList.toggle("is-hidden", !show);
    });
  });
});

/* ---------- LIGHTBOX ---------- */
const lightbox = document.getElementById("lightbox");
const lbImage  = document.getElementById("lbImage");
const lbTitle  = document.getElementById("lbTitle");
const lbMeta   = document.getElementById("lbMeta");
const lbCount  = document.getElementById("lbCount");

let currentIndex = 0;

function visiblePhotoIndices() {
  // Respects the active filter so next/prev only cycles through what's shown
  return [...document.querySelectorAll(".card")]
    .filter(c => !c.classList.contains("is-hidden"))
    .map(c => Number(c.dataset.index));
}

function openLightbox(index) {
  currentIndex = index;
  updateLightbox();
  lightbox.classList.add("is-open");
  lightbox.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  lightbox.classList.remove("is-open");
  lightbox.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

function updateLightbox() {
  const photo = PHOTOS[currentIndex];
  lbImage.src = imgUrl(photo);
  lbImage.alt = photo.title;
  lbTitle.textContent = photo.title;
  lbMeta.textContent = `${CATEGORY_LABEL[photo.cat]} · ${photo.w}×${photo.h} · ${photo.photographer}`;

  const visible = visiblePhotoIndices();
  const pos = visible.indexOf(currentIndex) + 1;
  lbCount.textContent = `${pos} / ${visible.length}`;
}

function step(direction) {
  const visible = visiblePhotoIndices();
  if (visible.length === 0) return;
  const pos = visible.indexOf(currentIndex);
  const nextPos = (pos + direction + visible.length) % visible.length;
  currentIndex = visible[nextPos];
  updateLightbox();
}

/* ---------- EVENTS ---------- */
galleryEl.addEventListener("click", e => {
  const card = e.target.closest(".card");
  if (card) openLightbox(Number(card.dataset.index));
});

document.getElementById("lbClose").addEventListener("click", closeLightbox);
document.getElementById("lbPrev").addEventListener("click", () => step(-1));
document.getElementById("lbNext").addEventListener("click", () => step(1));

// Click outside the frame closes the lightbox
lightbox.addEventListener("click", e => {
  if (e.target === lightbox) closeLightbox();
});

// Keyboard navigation
document.addEventListener("keydown", e => {
  if (!lightbox.classList.contains("is-open")) return;
  if (e.key === "Escape") closeLightbox();
  if (e.key === "ArrowRight") step(1);
  if (e.key === "ArrowLeft") step(-1);
});

/* ---------- INIT ---------- */
renderGallery();
