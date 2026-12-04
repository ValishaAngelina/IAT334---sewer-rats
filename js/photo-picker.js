/* ==========================================================================
   Photo picker ("Ipad Photo Input Poopuup" in Figma).
   One pop-up shared by the New Post image button (Explore) and the draft
   board's Import image button. Styled by css/photo-picker.css; needs
   js/data.js (IMG, DRAFTS).

   PhotoPicker.open({
     max,          // how many photos can be picked this time
     limitNote,    // optional: shown when the max is reached, e.g. "max 10 photos per post"
     onAdd(srcs),  // the picked photos, in the order tapped
     onFiles(files), // photos chosen with "Import from device…"
     returnFocus,  // element to focus again when it closes
   });
   ========================================================================== */

const PhotoPicker = (() => {
  const ICONS = "assets/icons/";
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // A pretend camera roll. `in` lists the sidebar views each photo shows up in.
  const LIBRARY = [
    { src: IMG + "library-knit-top.jpg",        name: "Knit tank top",        in: ["favorites", "recent", "people"] },
    { src: IMG + "library-fish-tee.jpg",        name: "Embroidered fish tee", in: ["favorites", "recent"] },
    { src: IMG + "draft-shirt.jpg",             name: "Shirt draft",          in: ["recent"] },
    { src: IMG + "ov-sewing-hands.webp",        name: "Sewing by hand",       in: ["people"] },
    { src: IMG + "ov-embroidered-shirt.webp",   name: "Embroidered shirt",    in: ["favorites"] },
    { src: IMG + "ov-boro-jacket.webp",         name: "Patchwork jacket",     in: [] },
    { src: IMG + "ov-spools-blue.webp",         name: "Blue thread spools",   in: [] },
    { src: IMG + "ov-cross-stitch.webp",        name: "Cross-stitch",         in: [] },
    { src: IMG + "ov-buttons-jar.webp",         name: "Jar of buttons",       in: ["favorites"] },
    { src: IMG + "ov-quilt-hexagon.webp",       name: "Hexagon quilt",        in: [] },
    { src: IMG + "ov-bag-red.webp",             name: "Red bag",              in: [] },
    { src: IMG + "ov-shears.webp",              name: "Fabric shears",        in: [] },
    { src: IMG + "ov-machine-sewing.webp",      name: "Sewing machine",       in: ["people"] },
    { src: IMG + "ov-embroidered-blouse.webp",  name: "Embroidered coat",     in: [] },
    { src: IMG + "ov-sewing-kit.webp",          name: "Sewing kit",           in: [] },
  ];
  // "Collection" is your saved draft boards
  const COLLECTION = DRAFTS.map((d) => ({ src: d.image, name: d.title, in: [] }));

  const VIEWS = {
    photos: "Photos", collection: "Collection", favorites: "Favorites", recent: "Recently Saved",
    videos: "Videos", screenshots: "Screenshots", people: "People",
  };

  const row = (view, icon, label, extra = "") =>
    `<li><button class="pp-row" type="button" data-view="${view}"${extra}>${icon}<span>${label}</span></button></li>`;
  const head = (id, label, open) =>
    `<button class="pp-head" type="button" aria-expanded="${open}" aria-controls="${id}">
       <span>${label}</span><img src="${ICONS}arrow-down.svg" alt="" width="32" height="32" /></button>`;

  const MARKUP = `
    <nav class="pp-side" aria-label="Photo library">
      <button class="pp-close" type="button" aria-label="Close">
        <img src="${ICONS}close.svg" alt="" width="32" height="32" />
      </button>
      <ul class="pp-list">
        ${row("photos", `<img src="${ICONS}image.svg" alt="" width="24" height="20" />`, "Photos", ' aria-current="true"')}
        ${row("collection", `<img src="${ICONS}photos/collection.svg" alt="" />`, "Collection")}
      </ul>
      <div class="pp-section">
        ${head("pp-pinned", "Pinned", true)}
        <ul class="pp-list" id="pp-pinned">
          ${row("favorites", `<img src="${ICONS}photos/favorites.svg" alt="" />`, "Favorites")}
          ${row("recent", `<img src="${ICONS}photos/recently-saved.svg" alt="" />`, "Recently Saved")}
          ${row("videos", `<img src="${ICONS}photos/videos.svg" alt="" />`, "Videos")}
          ${row("screenshots", `<img src="${ICONS}photos/screenshots.svg" alt="" />`, "Screenshots")}
          ${row("people", `<img src="${ICONS}photos/people.svg" alt="" />`, "People")}
        </ul>
      </div>
      <div class="pp-section pp-section--line">
        ${head("pp-albums", "Albums", false)}
        <p class="pp-none t-secondary" id="pp-albums" hidden>No albums yet</p>
      </div>
      <div class="pp-section pp-section--line">
        ${head("pp-shared", "Shared Albums", false)}
        <p class="pp-none t-secondary" id="pp-shared" hidden>No shared albums</p>
      </div>
      <div class="pp-section pp-section--line">
        ${head("pp-media", "Media Types", false)}
        <ul class="pp-list" id="pp-media" hidden>
          <li><button class="pp-row pp-row--plain" type="button" data-view="videos"><span>Videos</span></button></li>
          <li><button class="pp-row pp-row--plain" type="button" data-view="screenshots"><span>Screenshots</span></button></li>
        </ul>
      </div>
      <div class="pp-section pp-section--line">
        ${head("pp-utilities", "Utilities", false)}
        <ul class="pp-list" id="pp-utilities" hidden>
          <!-- Real photos from the device (opens the iPad's own picker) -->
          <li><label class="pp-row pp-row--plain">
            <input class="visually-hidden" type="file" id="pp-file" accept="image/*" multiple />
            <span>Import from device…</span></label></li>
        </ul>
      </div>
    </nav>

    <section class="pp-main">
      <header class="pp-top">
        <h2 class="pp-title t-subheader" id="pp-title">Photos</h2>
        <label class="pp-search">
          <img src="${ICONS}search-sm.svg" alt="" width="22" height="22" />
          <span class="visually-hidden">Search photos</span>
          <input class="t-subheader" type="search" id="pp-search" placeholder="Search" autocomplete="off" enterkeyhint="search" />
          <button class="pp-mic" type="button" id="pp-mic" aria-label="Search by voice">
            <img src="${ICONS}mic.svg" alt="" width="16" height="22" />
          </button>
        </label>
      </header>
      <div class="pp-grid" id="pp-grid" role="listbox" aria-multiselectable="true" aria-labelledby="pp-title"></div>
      <!-- Shows once something is picked -->
      <div class="pp-bar" id="pp-bar" hidden>
        <span class="t-secondary" id="pp-count"></span>
        <button class="pp-add t-subheader" type="button" id="pp-add">Add</button>
      </div>
    </section>`;

  let el = null;          // the <dialog>, built on first open
  let opts = {};
  const state = { view: "photos", picked: [] };   // picked = srcs, in the order tapped
  const $ = (id) => el.querySelector("#" + id);

  function photosInView() {
    const list = state.view === "photos" ? LIBRARY
      : state.view === "collection" ? COLLECTION
      : LIBRARY.filter((p) => p.in.includes(state.view));
    const q = $("pp-search").value.trim().toLowerCase();
    return q ? list.filter((p) => p.name.toLowerCase().includes(q)) : list;
  }

  function render() {
    $("pp-title").textContent = VIEWS[state.view];
    el.querySelectorAll(".pp-row[data-view]").forEach((b) => {
      if (b.dataset.view === state.view) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });

    const list = photosInView();
    const full = state.picked.length >= opts.max;
    let html = list.map((p) => {
      const n = state.picked.indexOf(p.src) + 1;   // 1, 2, 3… in the order you tapped
      return `
        <button class="pp-tile" type="button" role="option" aria-selected="${n > 0}" data-src="${esc(p.src)}"
          aria-label="${esc(p.name)}" ${!n && full ? 'aria-disabled="true"' : ""}>
          <img src="${esc(p.src)}" alt="" loading="lazy" />
          ${n ? `<span class="pp-check" aria-hidden="true">${n}</span>` : ""}
        </button>`;
    }).join("");

    if (!list.length) {
      const q = $("pp-search").value.trim();
      html = `<p class="pp-empty t-primary">${q ? `No photos match “${esc(q)}”.` : `No ${VIEWS[state.view].toLowerCase()} yet.`}</p>`;
    }
    // Empty grey squares fill out the last rows, like the Figma grid
    // (at least 5 rows of 3, and never a half-empty last row)
    const blanks = list.length ? Math.max(15, Math.ceil(list.length / 3) * 3) - list.length : 0;
    html += `<span class="pp-tile pp-tile--blank" aria-hidden="true"></span>`.repeat(blanks);
    $("pp-grid").innerHTML = html;

    const n = state.picked.length;
    $("pp-bar").hidden = !n;
    $("pp-count").textContent = full && opts.limitNote ? `${n} selected (${opts.limitNote})` : `${n} selected`;
    $("pp-add").textContent = n > 1 ? `Add ${n} photos` : "Add photo";
  }

  function build() {
    el = document.createElement("dialog");
    el.className = "photo-picker";
    el.setAttribute("aria-label", "Choose photos");
    el.innerHTML = MARKUP;
    document.body.appendChild(el);

    el.querySelector(".pp-close").addEventListener("click", () => el.close());
    el.addEventListener("close", () => opts.returnFocus?.focus?.());

    // Tapping the dimmed area outside closes it
    el.addEventListener("click", (e) => {
      if (e.target !== el) return;
      const r = el.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) el.close();
    });
    // Escape closes only the picker, not a pop-up underneath it
    el.addEventListener("cancel", (e) => { e.stopPropagation(); });

    // Sidebar: switch view, or open/close a section
    el.querySelector(".pp-side").addEventListener("click", (e) => {
      const r = e.target.closest(".pp-row[data-view]");
      if (r) { state.view = r.dataset.view; $("pp-search").value = ""; render(); $("pp-grid").scrollTop = 0; return; }
      const h = e.target.closest(".pp-head");
      if (h) {
        const open = h.getAttribute("aria-expanded") !== "true";
        h.setAttribute("aria-expanded", String(open));
        $(h.getAttribute("aria-controls")).hidden = !open;
      }
    });

    // Tap a photo to pick it, tap again to unpick
    $("pp-grid").addEventListener("click", (e) => {
      const tile = e.target.closest(".pp-tile[data-src]");
      if (!tile) return;
      const src = tile.dataset.src;
      const i = state.picked.indexOf(src);
      if (i >= 0) state.picked.splice(i, 1);
      else if (state.picked.length < opts.max) state.picked.push(src);
      else return;
      render();
      $("pp-grid").querySelector(`[data-src="${CSS.escape(src)}"]`)?.focus();
    });

    const search = $("pp-search");
    search.addEventListener("input", render);
    search.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); search.blur(); } });

    // Mic: voice search where the browser supports it, otherwise just the keyboard
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    $("pp-mic").addEventListener("click", (e) => {
      e.preventDefault();
      if (!Speech) { search.focus(); return; }
      const rec = new Speech();
      rec.lang = "en-US";
      rec.onresult = (ev) => { search.value = ev.results[0][0].transcript.replace(/[.?!]$/, ""); render(); };
      rec.start();
    });

    $("pp-add").addEventListener("click", () => {
      const picked = state.picked.slice(0, opts.max);
      el.close();
      opts.onAdd?.(picked);
    });

    // "Import from device…" opens the iPad's own photo chooser
    const file = $("pp-file");
    file.addEventListener("change", () => {
      const files = [...file.files].slice(0, opts.max);
      file.value = "";
      el.close();
      if (files.length) opts.onFiles?.(files);
    });
  }

  function open(options) {
    opts = { max: Infinity, ...options };
    if (!el) build();
    state.view = "photos";
    state.picked = [];
    $("pp-search").value = "";
    render();
    el.showModal();
    el.scrollTop = 0;
    $("pp-grid").scrollTop = 0;
    el.querySelector(".pp-close").focus();
  }

  return { open, close: () => el?.close() };
})();
