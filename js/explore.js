/* ==========================================================================
   Explore page (explore.html, explore.html?tag=Embroidery)
   A feed of everyone's posts with search, sort and tag filtering.
   Tapping a card opens the post, the author opens their profile and a tag
   filters the feed to that tag.
   ========================================================================== */

(function () {
  const feedEl = document.getElementById("feed");
  const filterEl = document.getElementById("filter");
  const searchEl = document.getElementById("search");
  const sortBtn = document.getElementById("sort-btn");
  const sortMenu = document.getElementById("sort-menu");

  const SORTS = {
    newest:    { label: "Newest",         fn: (a, b) => b.time - a.time },
    oldest:    { label: "Oldest",         fn: (a, b) => a.time - b.time },
    liked:     { label: "Most liked",     fn: (a, b) => likes(b.post) - likes(a.post) || b.time - a.time },
    commented: { label: "Most commented", fn: (a, b) => comments(b.post) - comments(a.post) || b.time - a.time },
    saved:     { label: "Most saved",     fn: (a, b) => saves(b.post) - saves(a.post) || b.time - a.time },
  };

  const likes = (p) => p.likes + (Store.isLiked(p.id) ? 1 : 0);
  const saves = (p) => p.saves + (Store.isFavourite(p.id) ? 1 : 0);
  const comments = (p) => p.comments + Store.commentsFor(p.id).length;

  const params = new URLSearchParams(location.search);
  const state = {
    // Tags stack: explore.html?tag=Embroidery&tag=Beginner-Friendly shows posts with both
    tags: ALL_TAGS.filter((t) => params.getAll("tag").some((p) => p.toLowerCase() === t.label.toLowerCase())),
    query: "",
    sort: "newest",
  };

  // Each post with its date parsed once (posts you made have an exact time)
  const withTime = (p) => ({ post: p, time: p.createdAt ? Date.parse(p.createdAt) : parseDate(p.date).getTime() });
  const posts = POSTS.map(withTime);

  // A post made with the New Post pop-up (js/create-post.js) goes straight
  // to the top of the feed.
  document.addEventListener("post:created", (e) => {
    posts.unshift(withTime(e.detail));
    state.sort = "newest";
    state.tags = [];
    state.query = "";
    searchEl.value = "";
    history.replaceState(null, "", location.pathname.split("/").pop());
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
    const card = feedEl.querySelector(`[data-post-id="${CSS.escape(e.detail.id)}"]`);
    if (card) card.classList.add("is-new");
  });

  /* ---------- Render ---------- */

  function bigIconSet(post) {
    const liked = Store.isLiked(post.id);
    const fav = Store.isFavourite(post.id);
    const flagged = Store.isFlagged(post.id);
    // Straight to this project's keyring / draft board, without opening the post
    const keyringHref = postKeyringHref(post);
    const draft = getDraft(post.draft);
    return `
      <div class="icon-set icon-set--lg">
        <button class="icon-btn ${liked ? "is-on" : ""}" type="button" data-action="like" aria-pressed="${liked}" aria-label="Like">
          ${toggleIcon("heart", liked)}<span>${likes(post)}</span>
        </button>
        <a class="icon-btn" href="${ROUTES.post(post.id)}#comments" aria-label="Comments">
          <img src="${ICON}comment.svg" alt="" /><span>${comments(post)}</span>
        </a>
        <button class="icon-btn ${fav ? "is-on" : ""}" type="button" data-action="favourite" aria-pressed="${fav}"
          aria-label="${fav ? "Remove from favourites" : "Save to favourites"}">
          ${toggleIcon("bookmark", fav)}<span>${saves(post)}</span>
        </button>
        ${keyringHref ? `
        <a class="icon-btn icon-link" href="${keyringHref}" title="Keyring" aria-label="Open the keyring for this project">
          <img src="${ICON}tag.svg" alt="" />
        </a>` : ""}
        ${draft ? `
        <a class="icon-moodboard icon-link" href="${ROUTES.draft(draft.id)}" title="Draft board: ${escapeHTML(draft.title)}"
          aria-label="Open the draft board for this project: ${escapeHTML(draft.title)}">
          <img src="${ICON}moodboard.svg" alt="" />
        </a>` : ""}
        <button class="icon-btn ${flagged ? "is-on" : ""}" type="button" data-action="flag" aria-pressed="${flagged}" aria-label="Report">
          ${toggleIcon("flag", flagged)}
        </button>
      </div>`;
  }

  function feedCard({ post, time }) {
    const author = displayUser(post.author);
    return `
      <article class="feed-card" data-post-id="${post.id}">
        <div class="feed-card__text">
          <div class="feed-card__head">
            <div class="feed-card__user t-secondary">
              <a class="feed-card__author" href="${ROUTES.user(post.author)}">
                <img src="${author.avatar}" alt="" /><span>${escapeHTML(author.name)}</span>
              </a>
              <span aria-hidden="true">•</span>
              <time datetime="${new Date(time).toISOString().slice(0, 10)}">${timeAgo(new Date(time))}</time>
            </div>
            <h2 class="feed-card__title t-heading"><a href="${ROUTES.post(post.id)}">${escapeHTML(post.title)}</a></h2>
          </div>
          <div class="feed-card__info">
            <p class="feed-card__body t-primary">${escapeHTML(post.body)}</p>
            <div class="tags">${post.tags.map(tagHTML).join("")}</div>
          </div>
          ${bigIconSet(post)}
        </div>
        <div class="feed-card__media"><img src="${post.cover}" alt="" loading="lazy" /></div>
      </article>`;
  }

  function matches({ post }) {
    if (!state.tags.every((t) => post.tags.includes(t))) return false; // has every chosen tag
    const q = state.query.trim().toLowerCase();
    if (!q) return true;
    const haystack = [
      post.title, post.projectTitle, post.body, getUser(post.author).name,
      displayUser(post.author).name, ...post.tags.map((t) => t.label),
    ].join(" ").toLowerCase();
    return q.split(/\s+/).every((word) => haystack.includes(word));
  }

  function renderFilter(count) {
    const parts = [];
    if (state.tags.length) {
      parts.push(`<span>Tagged</span>` + state.tags.map((t) => `
        <span class="tag tag--${t.color} t-subheader">${escapeHTML(t.label)}
          <button class="filter-clear" type="button" data-clear="${escapeHTML(t.label)}" aria-label="Remove ${escapeHTML(t.label)} filter">×</button>
        </span>`).join(""));
    }
    if (state.query.trim()) parts.push(`<span>matching “${escapeHTML(state.query.trim())}”</span>`);
    filterEl.hidden = !parts.length;
    if (!parts.length) return;
    filterEl.innerHTML = `
      <span class="t-subheader">${count} post${count === 1 ? "" : "s"}</span>
      ${parts.join("")}
      <button class="filter-reset t-subheader" type="button" data-clear="all">Clear</button>`;
  }

  function render() {
    const list = posts.filter(matches).sort(SORTS[state.sort].fn);
    renderFilter(list.length);
    feedEl.innerHTML = list.length
      ? list.map(feedCard).join("")
      : `<p class="feed-empty t-primary">No posts found. Try a different search or tag.</p>`;
    // Outline the tags on cards that are part of the current filter
    feedEl.querySelectorAll("[data-tag]").forEach((el) =>
      el.classList.toggle("is-active", state.tags.some((t) => t.label === el.dataset.tag)));
    lockCountWidths(feedEl);
    rememberPage(); // a post's back button returns here, with this tag filter
  }

  function setTags(tags) {
    state.tags = tags;
    const url = tags.length
      ? "?" + tags.map((t) => `tag=${encodeURIComponent(t.label)}`).join("&")
      : location.pathname.split("/").pop();
    history.replaceState(null, "", url);
    render();
    window.scrollTo({ top: 0 });
  }

  // Tapping a tag adds it to the stack, or takes it off if it's already on
  const toggleTag = (tag) =>
    setTags(state.tags.includes(tag) ? state.tags.filter((t) => t !== tag) : [...state.tags, tag]);

  /* ---------- Search ---------- */

  // Tapping the search box opens the search panel (below). Its input does the
  // typing and this box mirrors the query once the panel closes.
  const panel = document.getElementById("search-panel");
  const spInput = document.getElementById("sp-input");
  const spTags = document.getElementById("sp-tags");
  const spPopular = document.getElementById("sp-popular");
  const spTiles = document.getElementById("sp-tiles");
  const spViewAll = document.getElementById("sp-view-all");
  const spResults = document.getElementById("sp-results");
  const spResultsTitle = document.getElementById("sp-results-title");
  const spResultsList = document.getElementById("sp-results-list");
  const spShowAll = document.getElementById("sp-show-all");
  let showAllTiles = false;
  let closing = false;

  const tagCount = (tag) => posts.filter(({ post }) => post.tags.includes(tag)).length;

  // Sit the panel over the search box so its own search field lines up with it
  function placePanel() {
    if (matchMedia("(max-width: 640px)").matches) {
      panel.style.left = panel.style.top = panel.style.width = "";
      return;
    }
    const r = searchEl.closest(".explore-search").getBoundingClientRect();
    // Starts just left of the search box and stops short of the Sort Posts
    // button, so it doesn't run into it (unless the box is very narrow).
    const left = Math.max(16, r.left - 16);
    const right = sortBtn.getBoundingClientRect().left - 12;
    const width = Math.min(Math.max(right - left, 440), innerWidth - 32);
    panel.style.width = `${width}px`;
    panel.style.left = `${Math.min(left, innerWidth - width - 16)}px`;
    panel.style.top = `${Math.max(16, r.top - 16)}px`;
  }

  function tagButton(tag) {
    return `<button class="tag tag--${tag.color} t-subheader" type="button" data-sp-tag="${escapeHTML(tag.label)}"
      aria-pressed="${state.tags.includes(tag)}">${escapeHTML(tag.label)}</button>`;
  }

  function tile(tag) {
    const n = tagCount(tag);
    return `
      <button class="sp-tile" type="button" data-sp-tag="${escapeHTML(tag.label)}" style="--tag-c: var(--tag-${tag.color})"
        aria-pressed="${state.tags.includes(tag)}"
        aria-label="${escapeHTML(tag.label)}, ${n} post${n === 1 ? "" : "s"}">
        <span class="sp-tile__icon">${tagGlyph(tag)}</span>
        <span class="sp-tile__label t-secondary">${escapeHTML(tag.label)}</span>
        <span class="sp-tile__blurb">${escapeHTML(tag.blurb)}</span>
      </button>`;
  }

  function resultRow({ post }) {
    const author = displayUser(post.author);
    return `
      <li>
        <a class="sp-result" href="${ROUTES.post(post.id)}">
          <img src="${post.cover}" alt="" loading="lazy" />
          <span class="sp-result__text">
            <span class="sp-result__title t-secondary">${escapeHTML(post.title)}</span>
            <span class="sp-result__meta">${escapeHTML(author.name)} · ${post.tags.map((t) => escapeHTML(t.label)).join(", ")}</span>
          </span>
        </a>
      </li>`;
  }

  function renderPanel() {
    const q = state.query.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);

    // Tag row: every tag, or the ones matching what you've typed
    const tags = words.length ? ALL_TAGS.filter((t) => words.some((w) => t.label.toLowerCase().includes(w))) : ALL_TAGS;
    spTags.hidden = !tags.length;
    spTags.innerHTML = tags.map(tagButton).join("");
    spTags.scrollLeft = 0;

    spPopular.hidden = !!words.length;
    spResults.hidden = !words.length;

    if (!words.length) {
      // Most-used tags first
      const ranked = [...ALL_TAGS].sort((a, b) => tagCount(b) - tagCount(a));
      spTiles.innerHTML = (showAllTiles ? ranked : ranked.slice(0, 4)).map(tile).join("");
      spViewAll.textContent = showAllTiles ? "Show less" : "View all";
      spViewAll.setAttribute("aria-expanded", String(showAllTiles));
      return;
    }

    const list = posts.filter(matches).sort(SORTS[state.sort].fn);
    spResultsTitle.textContent = list.length ? "Posts" : "No posts found";
    spResultsList.innerHTML = list.slice(0, 4).map(resultRow).join("");
    spShowAll.hidden = list.length <= 4;
    spShowAll.textContent = `Show all ${list.length} posts`;
  }

  function openPanel() {
    if (closing || panel.open) return;
    showAllTiles = false;
    spInput.value = searchEl.value;
    renderPanel();
    placePanel();
    panel.showModal();
    spInput.focus();
    spInput.setSelectionRange(spInput.value.length, spInput.value.length);
  }

  function closePanel() {
    if (!panel.open) return;
    closing = true;          // closing hands focus back to the search box; don't reopen
    panel.close();           // finishes after its zoom-out (js/dialog-motion.js), then "close" below
    searchEl.blur();         // and put the iPad keyboard away
  }

  // Once it has really closed (focus is back on the search box), put the
  // keyboard away again and allow reopening
  panel.addEventListener("close", () => {
    searchEl.blur();
    closing = false;
  });

  searchEl.addEventListener("focus", openPanel);
  searchEl.addEventListener("pointerdown", (e) => { e.preventDefault(); openPanel(); });
  addEventListener("resize", () => { if (panel.open) placePanel(); });

  spInput.addEventListener("input", () => {
    state.query = searchEl.value = spInput.value;
    render();               // the feed behind updates as you type
    renderPanel();
  });
  spInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); closePanel(); } });

  panel.addEventListener("cancel", (e) => { e.preventDefault(); closePanel(); }); // Escape
  document.getElementById("sp-close").addEventListener("click", closePanel);
  panel.addEventListener("click", (e) => {
    // Tap on the darkened page
    if (e.target === panel) {
      const r = panel.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closePanel();
      return;
    }
    const tagEl = e.target.closest("[data-sp-tag]");
    if (tagEl) {
      const tag = ALL_TAGS.find((t) => t.label === tagEl.dataset.spTag);
      if (tagEl.classList.contains("sp-tile")) {
        // A Popular tags tile adds that tag and shows the feed
        state.query = searchEl.value = spInput.value = "";
        closePanel();
        if (!state.tags.includes(tag)) toggleTag(tag);
      } else {
        // The tag row toggles tags in place, so you can stack several
        const x = spTags.scrollLeft;
        toggleTag(tag);
        renderPanel();
        spTags.scrollLeft = x;   // stay where you'd swiped to
      }
    }
  });

  /* Tag row swipes sideways. Fingers scroll it natively; a mouse can drag it
     or use the scroll wheel. */
  let drag = null;
  let dragged = false;

  spTags.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag = { x: e.clientX, left: spTags.scrollLeft };
    dragged = false;
  });
  addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 4) { dragged = true; spTags.classList.add("is-dragging"); }
    if (dragged) spTags.scrollLeft = drag.left - dx;
  });
  addEventListener("pointerup", () => { drag = null; spTags.classList.remove("is-dragging"); });
  // A drag shouldn't also count as tapping the tag it ended on
  spTags.addEventListener("click", (e) => {
    if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; }
  }, true);
  spTags.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    spTags.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });

  spViewAll.addEventListener("click", () => { showAllTiles = !showAllTiles; renderPanel(); });
  spShowAll.addEventListener("click", () => { closePanel(); window.scrollTo({ top: 0 }); });

  // Clearing the box with its × (or anything else that changes it directly)
  searchEl.addEventListener("input", () => { state.query = searchEl.value; render(); });

  /* ---------- Sort ---------- */

  sortMenu.innerHTML = Object.entries(SORTS).map(([key, s]) =>
    `<li class="t-subheader" role="option" data-sort="${key}" tabindex="-1">${s.label}</li>`).join("");

  function syncSortMenu() {
    sortMenu.querySelectorAll("li").forEach((li) => li.setAttribute("aria-selected", String(li.dataset.sort === state.sort)));
  }

  function openSort(open) {
    sortMenu.hidden = !open;
    sortBtn.setAttribute("aria-expanded", String(open));
    if (open) { syncSortMenu(); sortMenu.querySelector('[aria-selected="true"]').focus(); }
  }

  sortBtn.addEventListener("click", () => openSort(sortMenu.hidden));
  sortMenu.addEventListener("click", (e) => {
    const li = e.target.closest("li[data-sort]");
    if (!li) return;
    state.sort = li.dataset.sort;
    openSort(false);
    sortBtn.focus();
    render();
  });
  sortMenu.addEventListener("keydown", (e) => {
    const items = [...sortMenu.querySelectorAll("li")];
    const i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === "ArrowUp")   { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); document.activeElement.click(); }
    if (e.key === "Escape") { openSort(false); sortBtn.focus(); }
  });
  document.addEventListener("pointerdown", (e) => {
    if (!sortMenu.hidden && !sortMenu.contains(e.target) && !sortBtn.contains(e.target)) openSort(false);
  });

  /* ---------- Tags and filters ---------- */

  // Tags on cards filter the feed in place instead of reloading the page
  feedEl.addEventListener("click", (e) => {
    const tagEl = e.target.closest("[data-tag]");
    if (!tagEl) return;
    e.preventDefault();
    const tag = ALL_TAGS.find((t) => t.label === tagEl.dataset.tag);
    toggleTag(tag);
  });

  // Tapping anywhere on a card (text, photo, gaps) opens the post. The author,
  // tags and like/comment/save/flag buttons keep their own actions.
  feedEl.addEventListener("click", (e) => {
    const card = e.target.closest(".feed-card");
    if (!card || e.defaultPrevented || e.target.closest("a, button, [data-tag]")) return;
    if (String(window.getSelection())) return;   // selecting text isn't a tap
    location.href = ROUTES.post(card.dataset.postId);
  });

  filterEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-clear]");
    if (!btn) return;
    if (btn.dataset.clear === "all") {
      searchEl.value = "";
      state.query = "";
      setTags([]);
    } else {
      setTags(state.tags.filter((t) => t.label !== btn.dataset.clear));
    }
  });

  /* ---------- Like / save / flag ---------- */

  bindPostCardActions(feedEl);

  render();
})();
