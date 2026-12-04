/* ==========================================================================
   Home page (index.html)
   Search your saved moodboards, the intro video, and your drafts.
   "New Draft" starts a draft on the teammate's Draft page; a card opens that draft.
   ========================================================================== */

(function () {
  // Intro video always plays, muted, on a loop. Browsers only allow autoplay
  // when muted, so keep it muted, and start it again if it ever stops
  // (e.g. when you come back to the tab, or the browser held it back).
  const video = document.getElementById("home-video");
  if (video) {
    video.muted = true;
    const keepPlaying = () => { if (video.paused) video.play().catch(() => {}); };
    keepPlaying();
    video.addEventListener("canplay", keepPlaying);
    video.addEventListener("pause", () => setTimeout(keepPlaying, 300));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) keepPlaying(); });
    // Some browsers (low power mode) block autoplay until the first tap anywhere
    document.addEventListener("pointerdown", keepPlaying, { once: true });
  }

  const searchEl = document.getElementById("home-search");
  const gridEl = document.getElementById("home-drafts");
  const filtersBtn = document.getElementById("filters-btn");
  const filtersMenu = document.getElementById("filters-menu");

  document.getElementById("home-welcome").textContent = `Welcome ${CURRENT_USER.name}!`;
  document.getElementById("home-new").href = ROUTES.newDraft;

  // "20 mins", "1 hr", "1.5 hrs" -> minutes, for sorting by time spent
  const minutes = (t) => {
    const n = parseFloat(t) || 0;
    return /hr/.test(t) ? n * 60 : n;
  };

  // Most recently worked on first (boards you've touched, then the examples)
  const drafts = allDrafts().map((d, i) => ({ ...d, order: i }));

  const SORTS = {
    recent:   { label: "Most recent",    fn: (a, b) => a.order - b.order },
    oldest:   { label: "Oldest",         fn: (a, b) => b.order - a.order },
    shortest: { label: "Least time",     fn: (a, b) => minutes(a.time) - minutes(b.time) },
    longest:  { label: "Most time",      fn: (a, b) => minutes(b.time) - minutes(a.time) },
    az:       { label: "A to Z",         fn: (a, b) => a.title.localeCompare(b.title) },
  };

  const state = { query: "", sort: "recent" };

  function render() {
    const words = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = drafts
      .filter((d) => words.every((w) => d.title.toLowerCase().includes(w)))
      .sort(SORTS[state.sort].fn);
    gridEl.innerHTML = list.length
      ? list.map(draftCard).join("")
      : `<p class="empty t-primary">No draft boards match “${escapeHTML(state.query.trim())}”.</p>`;
    filtersBtn.classList.toggle("is-on", state.sort !== "recent");
    clearBtn.hidden = !searchEl.value;
  }

  // × inside the search bar: empties it and shows every moodboard again.
  // Focus stays in the box so you can type something else straight away.
  const clearBtn = document.getElementById("home-search-clear");
  clearBtn.addEventListener("pointerdown", (e) => e.preventDefault()); // don't blur the box first
  clearBtn.addEventListener("click", (e) => {
    e.preventDefault();       // it's inside the <label>; don't re-trigger the input
    rememberSearch();         // keep what you'd searched before clearing it
    searchEl.value = state.query = "";
    render();
    searchEl.focus();
    showRecent();
  });

  /* ---------- Search ---------- */

  /* Recent searches: saved when you press Enter/Search, tap away after a
     search that found something, or open a moodboard from the results.
     Tapping one runs it again; × forgets it. */
  const recentEl = document.getElementById("home-recent");
  const recentList = document.getElementById("recent-list");
  let activeIndex = -1;

  const matchCount = () => gridEl.querySelectorAll(".draft-card").length;

  function rememberSearch() {
    if (state.query.trim().length >= 2 && matchCount()) Store.addRecentSearch(state.query);
  }

  // Shows recents that contain what you've typed (all of them when it's empty)
  function showRecent() {
    const typed = searchEl.value.trim().toLowerCase();
    const items = Store.recentSearches().filter((s) => s.toLowerCase().includes(typed) && s.toLowerCase() !== typed);
    activeIndex = -1;
    recentList.innerHTML = items.map((s, i) => `
      <li class="home-recent__item" role="option" id="recent-${i}" aria-selected="false" data-q="${escapeHTML(s)}">
        <img src="${ICON}clock.svg" alt="" width="20" height="20" />
        <span class="t-subheader">${escapeHTML(s)}</span>
        <button class="home-recent__remove" type="button" data-remove="${escapeHTML(s)}" aria-label="Remove ${escapeHTML(s)}">×</button>
      </li>`).join("");
    const open = items.length > 0 && document.activeElement === searchEl;
    recentEl.hidden = !open;
    searchEl.setAttribute("aria-expanded", String(open));
    searchEl.removeAttribute("aria-activedescendant");
  }

  function hideRecent() {
    recentEl.hidden = true;
    searchEl.setAttribute("aria-expanded", "false");
    searchEl.removeAttribute("aria-activedescendant");
  }

  function runSearch(q) {
    searchEl.value = state.query = q;
    render();
    Store.addRecentSearch(q);  // moves it back to the top
    hideRecent();
    searchEl.blur();           // closes the iPad keyboard
  }

  searchEl.addEventListener("input", () => { state.query = searchEl.value; render(); showRecent(); });
  searchEl.addEventListener("focus", showRecent);
  searchEl.addEventListener("blur", () => { hideRecent(); rememberSearch(); });
  searchEl.addEventListener("keydown", (e) => {
    const items = [...recentList.querySelectorAll("li")];
    if (!recentEl.hidden && items.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      // Cycles through the items and back to the box itself (-1)
      const slots = items.length + 1;
      activeIndex = ((activeIndex + 1 + (e.key === "ArrowDown" ? 1 : -1) + slots) % slots) - 1;
      items.forEach((li, i) => li.setAttribute("aria-selected", String(i === activeIndex)));
      if (activeIndex >= 0) searchEl.setAttribute("aria-activedescendant", items[activeIndex].id);
      else searchEl.removeAttribute("aria-activedescendant");
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && items[activeIndex]) return runSearch(items[activeIndex].dataset.q);
      if (state.query.trim()) Store.addRecentSearch(state.query);
      hideRecent();
      searchEl.blur();
    }
    if (e.key === "Escape") hideRecent();
  });

  // Keep focus in the box while tapping the list, so it doesn't close first
  recentEl.addEventListener("pointerdown", (e) => e.preventDefault());
  recentEl.addEventListener("click", (e) => {
    const remove = e.target.closest("[data-remove]");
    if (remove) {
      Store.removeRecentSearch(remove.dataset.remove);
      showRecent();
      return;
    }
    const item = e.target.closest("[data-q]");
    if (item) runSearch(item.dataset.q);
  });
  document.getElementById("recent-clear").addEventListener("click", () => {
    Store.clearRecentSearches();
    hideRecent();
  });

  // Opening a moodboard from your results counts as a search worth keeping
  gridEl.addEventListener("click", (e) => { if (e.target.closest(".draft-card")) rememberSearch(); });

  /* ---------- Filters (sort) menu ---------- */

  filtersMenu.innerHTML = Object.entries(SORTS).map(([key, s]) =>
    `<li class="t-subheader" role="option" data-sort="${key}" tabindex="-1">${s.label}</li>`).join("");

  function openMenu(open) {
    filtersMenu.hidden = !open;
    filtersBtn.setAttribute("aria-expanded", String(open));
    if (!open) return;
    filtersMenu.querySelectorAll("li").forEach((li) => li.setAttribute("aria-selected", String(li.dataset.sort === state.sort)));
    filtersMenu.querySelector('[aria-selected="true"]').focus();
  }

  filtersBtn.addEventListener("click", () => openMenu(filtersMenu.hidden));
  filtersMenu.addEventListener("click", (e) => {
    const li = e.target.closest("li[data-sort]");
    if (!li) return;
    state.sort = li.dataset.sort;
    openMenu(false);
    filtersBtn.focus();
    render();
  });
  filtersMenu.addEventListener("keydown", (e) => {
    const items = [...filtersMenu.querySelectorAll("li")];
    const i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === "ArrowUp")   { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); document.activeElement.click(); }
    if (e.key === "Escape") { openMenu(false); filtersBtn.focus(); }
  });
  document.addEventListener("pointerdown", (e) => {
    if (!filtersMenu.hidden && !filtersMenu.contains(e.target) && !filtersBtn.contains(e.target)) openMenu(false);
  });

  render();
})();
