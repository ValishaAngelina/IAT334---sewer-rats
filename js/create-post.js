/* ==========================================================================
   New Post pop-up (Explore). Opens from the New Post button, darkens the
   page, and creates a real post: it's saved in the browser and shows up at
   the top of Explore, under My Posts on the profile, and on its own post
   page.
   ========================================================================== */

(function () {
  const dialog = document.getElementById("create-post");
  const openBtn = document.getElementById("new-post");
  if (!dialog || !openBtn) return;

  const form = document.getElementById("create-form");
  const titleEl = document.getElementById("cp-title");
  const bodyEl = document.getElementById("cp-body");
  const submitBtn = document.getElementById("cp-submit");
  const tagsEl = document.getElementById("cp-tags");
  const photosEl = document.getElementById("cp-photos");
  const chipsEl = document.getElementById("cp-chips");
  const linkRow = document.getElementById("cp-link-row");
  const linkEl = document.getElementById("cp-link");

  const MAX_PHOTOS = 6;
  const EMOJI = ["🧵", "🪡", "🧶", "✂️", "📌", "🧷", "🪢", "👕", "👗", "🧥", "👜", "🎀",
                 "🌸", "🍓", "🐰", "🐱", "✨", "💖", "😊", "🥹", "😍", "🙌", "👏", "🔥"];

  let draft;               // what's in the pop-up right now
  let lastField = bodyEl;  // where an emoji gets inserted

  function emptyDraft() { return { tags: [], photos: [], link: "", board: null }; }

  /* ---------- Open / close ---------- */

  // Hang the pop-up under the New Post button, right-aligned with it (Figma:
  // 24px below the button). Small screens centre it via CSS instead.
  function position() {
    if (window.innerWidth <= 640) { dialog.style.top = dialog.style.right = ""; return; }
    const r = openBtn.getBoundingClientRect();
    dialog.style.top = Math.max(16, r.bottom + 24) + "px";
    dialog.style.right = Math.max(16, window.innerWidth - r.right) + "px";
  }

  function open() {
    draft = emptyDraft();
    form.reset();
    renderAttachments();
    closePopovers();
    linkRow.hidden = true;
    autosize();
    update();
    position();
    dialog.showModal();
    titleEl.focus();
  }

  const hasContent = () =>
    titleEl.value.trim() || bodyEl.value.trim() || draft.tags.length || draft.photos.length || draft.link || draft.board;

  function requestClose() {
    if (hasContent() && !confirm("Discard this post?")) return;
    dialog.close();
  }

  openBtn.addEventListener("click", open);
  document.getElementById("cp-close").addEventListener("click", requestClose);
  window.addEventListener("resize", () => dialog.open && position());

  // Escape: close a popover first, otherwise ask before discarding
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    if (anyPopoverOpen()) closePopovers();
    else requestClose();
  });

  // Tapping the dark area outside the panel closes it
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) requestClose();
  });

  dialog.addEventListener("close", () => openBtn.focus());

  /* ---------- Title / description ---------- */

  function autosize() {
    bodyEl.style.height = "auto";
    bodyEl.style.height = bodyEl.scrollHeight + "px";
  }

  function update() {
    submitBtn.disabled = !titleEl.value.trim();
  }

  titleEl.addEventListener("input", update);
  bodyEl.addEventListener("input", autosize);
  [titleEl, bodyEl].forEach((el) => el.addEventListener("focus", () => { lastField = el; }));
  titleEl.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); bodyEl.focus(); } });

  /* ---------- Popovers (tags, emoji, moodboards) ---------- */

  const popovers = [
    { btn: document.getElementById("cp-add-tag"),   menu: document.getElementById("cp-tag-menu"),   render: renderTagMenu },
    { btn: document.getElementById("cp-emoji-btn"), menu: document.getElementById("cp-emoji-menu"), render: renderEmojiMenu },
    { btn: document.getElementById("cp-board-btn"), menu: document.getElementById("cp-board-menu"), render: renderBoardMenu },
  ];

  const anyPopoverOpen = () => popovers.some((p) => !p.menu.hidden);

  function closePopovers(except) {
    popovers.forEach((p) => {
      if (p === except) return;
      p.menu.hidden = true;
      p.btn.setAttribute("aria-expanded", "false");
    });
  }

  /* Popovers sit on the screen, not inside the pop-up, so they're never cut
     off by its edges. Tags open below their button, emoji and drafts open
     above theirs; either flips if there isn't room. */
  function placePopover(p) {
    const m = p.menu;
    const b = p.btn.getBoundingClientRect();
    const w = m.offsetWidth, h = m.offsetHeight, gap = 8, edge = 12;
    const preferUp = p.menu.id !== "cp-tag-menu";
    const roomUp = b.top - gap - edge, roomDown = innerHeight - b.bottom - gap - edge;
    const up = preferUp ? (h <= roomUp || roomUp > roomDown) : (h > roomDown && roomUp > roomDown);
    const top = up ? Math.max(edge, b.top - gap - h) : Math.min(b.bottom + gap, innerHeight - edge - h);
    const y = Math.max(edge, top), x = Math.max(edge, Math.min(b.left, innerWidth - edge - w));
    m.style.top = y + "px";
    m.style.left = x + "px";
    // While the pop-up is still sliding in, "fixed" is measured from the
    // pop-up instead of the screen; correct for that.
    const r = m.getBoundingClientRect();
    if (r.top !== y || r.left !== x) {
      m.style.top = y - (r.top - y) + "px";
      m.style.left = x - (r.left - x) + "px";
    }
  }

  const placeOpen = () => popovers.forEach((p) => { if (!p.menu.hidden) placePopover(p); });
  window.addEventListener("resize", placeOpen);
  dialog.addEventListener("scroll", placeOpen);
  dialog.addEventListener("animationend", (e) => { if (e.target === dialog) placeOpen(); });

  popovers.forEach((p) => {
    p.btn.addEventListener("click", () => {
      const willOpen = p.menu.hidden;
      closePopovers(p);
      p.menu.hidden = !willOpen;
      p.btn.setAttribute("aria-expanded", String(willOpen));
      if (willOpen) {
        p.render();
        placePopover(p);
        p.menu.querySelector("[data-tag],[data-board],[data-emoji]")?.focus({ preventScroll: true });
      }
    });
  });

  dialog.addEventListener("pointerdown", (e) => {
    if (!popovers.some((p) => p.menu.contains(e.target) || p.btn.contains(e.target))) closePopovers();
  });

  /* Tags: the 10 tags with their colours. Tap to add/remove. */
  /* Same look as Explore's "Popular tags": the tag's icon in a white square,
     its name in the tag colour and a short line about it. */
  function renderTagMenu() {
    const menu = popovers[0].menu;
    menu.innerHTML = `
      <div class="cp-pop-head">
        <span class="t-subheader">Add tags</span>
        <button class="cp-pop-done t-secondary" type="button" data-done>Done</button>
      </div>
      <div class="cp-tag-grid">${ALL_TAGS.map((t) => `
        <button class="cp-tag-opt" type="button" data-tag="${escapeHTML(t.label)}" aria-pressed="${draft.tags.includes(t.label)}"
          style="--tag-c: var(--tag-${t.color}); --tag-bg: var(--tag-${t.color}-bg)">
          <span class="cp-tag-opt__icon">${tagGlyph(t)}</span>
          <span class="cp-tag-opt__text">
            <span class="cp-tag-opt__label t-secondary">${escapeHTML(t.label)}</span>
            <span class="cp-tag-opt__blurb">${escapeHTML(t.blurb)}</span>
          </span>
        </button>`).join("")}
      </div>`;
  }

  popovers[0].menu.addEventListener("click", (e) => {
    if (e.target.closest("[data-done]")) { closePopovers(); popovers[0].btn.focus(); return; }
    const b = e.target.closest("[data-tag]");
    if (!b) return;
    toggleTag(b.dataset.tag);
    b.setAttribute("aria-pressed", String(draft.tags.includes(b.dataset.tag)));
    placePopover(popovers[0]);   // the chosen tags push the button down, so follow it
  });

  function toggleTag(label) {
    const i = draft.tags.indexOf(label);
    if (i === -1) draft.tags.push(label); else draft.tags.splice(i, 1);
    renderAttachments();
  }

  /* Emoji: inserted where you were typing */
  function renderEmojiMenu() {
    popovers[1].menu.innerHTML = EMOJI.map((em) => `<button type="button" data-emoji="${em}" aria-label="${em}">${em}</button>`).join("");
  }

  popovers[1].menu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-emoji]");
    if (!b) return;
    const el = lastField;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    el.value = el.value.slice(0, start) + b.dataset.emoji + el.value.slice(end);
    const pos = start + b.dataset.emoji.length;
    el.focus();
    el.setSelectionRange(pos, pos);
    autosize();
    update();
    closePopovers();
  });

  /* Moodboards: attach one of your drafts (its image joins the photos) */
  // Each draft shows how long you spent on it; that becomes the post's "time spent"
  function renderBoardMenu() {
    popovers[2].menu.innerHTML = `
      <div class="cp-pop-head">
        <span class="t-subheader">Attach a draft board</span>
      </div>
      <div class="cp-board-list">${DRAFTS.map((d) => `
        <button class="cp-board" type="button" data-board="${d.id}" aria-pressed="${draft.board === d.id}"
          aria-label="${escapeHTML(d.title)}, ${escapeHTML(d.time)} spent">
          <img class="cp-board__img" src="${d.image}" alt="" />
          <span class="cp-board__text">
            <span class="cp-board__title t-secondary">${escapeHTML(d.title)}</span>
            <span class="cp-board__time"><img src="${ICON}clock.svg" alt="" width="14" height="14" />${escapeHTML(d.time)} spent</span>
          </span>
          <span class="cp-board__check" aria-hidden="true"></span>
        </button>`).join("")}
      </div>`;
  }

  popovers[2].menu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-board]");
    if (!b) return;
    draft.board = draft.board === b.dataset.board ? null : b.dataset.board;
    renderAttachments();
    closePopovers();
  });

  /* ---------- Photos ---------- */

  // Photos are shrunk before saving so they fit in the browser's storage.
  function shrink(file, max = 1000) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(); };
      img.src = url;
    });
  }

  /* ---------- Photos: the shared photo picker (js/photo-picker.js) ---------- */

  const photoBtn = document.getElementById("cp-photo-btn");
  photoBtn.addEventListener("click", () => {
    closePopovers();
    const room = MAX_PHOTOS - draft.photos.length;
    if (room <= 0) { alert(`A post can have up to ${MAX_PHOTOS} photos. Remove one to add another.`); return; }
    PhotoPicker.open({
      max: room,
      limitNote: `max ${MAX_PHOTOS} photos per post`,
      returnFocus: photoBtn,
      onAdd: (srcs) => { draft.photos.push(...srcs); renderAttachments(); },
      // "Import from device…": real photos, shrunk so they fit in storage
      onFiles: async (files) => {
        for (const f of files) {
          try { draft.photos.push(await shrink(f)); } catch (e) { /* not an image */ }
        }
        renderAttachments();
      },
    });
  });

  /* ---------- Link ---------- */

  const linkBtn = document.getElementById("cp-link-btn");
  linkBtn.addEventListener("click", () => {
    linkRow.hidden = !linkRow.hidden;
    linkBtn.setAttribute("aria-expanded", String(!linkRow.hidden));
    if (!linkRow.hidden) { linkEl.value = draft.link; linkEl.focus(); }
  });

  function addLink() {
    let url = linkEl.value.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = "https://" + url;
    draft.link = url;
    linkRow.hidden = true;
    linkBtn.setAttribute("aria-expanded", "false");
    renderAttachments();
  }

  document.getElementById("cp-link-add").addEventListener("click", addLink);
  linkEl.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } });

  /* ---------- What's attached ---------- */

  function renderAttachments() {
    tagsEl.hidden = !draft.tags.length;
    tagsEl.innerHTML = draft.tags.map((label) => {
      const t = ALL_TAGS.find((x) => x.label === label);
      return `<button class="tag tag--${t.color} t-secondary cp-tag-chip" type="button" data-remove-tag="${escapeHTML(label)}"
        aria-label="Remove ${escapeHTML(label)} tag">${escapeHTML(label)}<span aria-hidden="true">×</span></button>`;
    }).join("");

    photosEl.hidden = !draft.photos.length;
    photosEl.innerHTML = draft.photos.map((src, i) => `
      <div class="cp-photo"><img src="${src}" alt="Photo ${i + 1}" />
        <button class="cp-remove" type="button" data-remove-photo="${i}" aria-label="Remove photo ${i + 1}">×</button></div>`).join("");

    const board = DRAFTS.find((d) => d.id === draft.board);
    const chips = [];
    if (draft.link) chips.push(`<span class="cp-chip t-secondary"><img src="${ICON}link.svg" alt="" /><span>${escapeHTML(draft.link.replace(/^https?:\/\//, ""))}</span>
      <button type="button" data-remove="link" aria-label="Remove link">×</button></span>`);
    if (board) chips.push(`<span class="cp-chip t-secondary"><img src="${ICON}moodboard.svg" alt="" /><span>${escapeHTML(board.title)} · ${escapeHTML(board.time)}</span>
      <button type="button" data-remove="board" aria-label="Remove draft board">×</button></span>`);
    chipsEl.hidden = !chips.length;
    chipsEl.innerHTML = chips.join("");
  }

  dialog.addEventListener("click", (e) => {
    const t = e.target.closest("[data-remove-tag],[data-remove-photo],[data-remove]");
    if (!t) return;
    if (t.dataset.removeTag) toggleTag(t.dataset.removeTag);
    else if (t.dataset.removePhoto) { draft.photos.splice(Number(t.dataset.removePhoto), 1); renderAttachments(); }
    else { draft[t.dataset.remove] = t.dataset.remove === "board" ? null : ""; renderAttachments(); }
  });

  /* ---------- Post ---------- */

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = titleEl.value.trim();
    if (!title) return;

    const board = DRAFTS.find((d) => d.id === draft.board);
    const gallery = [...draft.photos, ...(board ? [board.image] : [])];
    const now = new Date();
    let body = bodyEl.value.trim();
    if (draft.link) body += (body ? "\n\n" : "") + draft.link;

    const saved = {
      id: `u-post-${now.getTime()}`,
      author: CURRENT_USER.id,
      title,
      projectTitle: title,
      draft: board ? board.id : undefined,     // the post page links back to this draft
      timeSpent: board ? `${board.time} spent` : "",
      date: now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
      createdAt: now.toISOString(),
      body,
      tags: draft.tags.slice(),
      cover: gallery[0] || IMG + "cover-hand-sewing.jpg",
      gallery: gallery.length ? gallery : [IMG + "cover-hand-sewing.jpg"],
      likes: 0, shares: 0, saves: 0,
    };

    if (!Store.addPost(saved)) {
      alert("Your post is too big to save. Try removing a photo or two.");
      return;
    }

    const post = hydrateUserPost(saved);
    POSTS.unshift(post);
    dialog.close();
    document.dispatchEvent(new CustomEvent("post:created", { detail: post }));
  });
})();
