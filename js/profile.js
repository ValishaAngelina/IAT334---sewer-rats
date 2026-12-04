/* ==========================================================================
   Profile page: banner plus four tabs.
     Draft      -> grid of draft moodboards  -> teammate's Draft page
     Posts      -> posts the user created    -> post.html
     Keyrings   -> finished keyrings         -> teammate's Keyring page
     Favourites -> other people's posts the user favourited -> post.html
   The active tab is kept in the URL (profile.html#favourites) so the back
   button and shared links land on the same tab.
   ========================================================================== */

(function () {
  /* Whose profile is this? profile.html is your own; profile.html?user=<id>
     is someone else's: their posts plus the draft boards and keyrings they've
     made public (publicDraftsOf / publicKeyringsOf in js/data.js). */
  const requested = new URLSearchParams(location.search).get("user");
  const viewingId = requested && requested !== CURRENT_USER.id && USERS[requested] ? requested : CURRENT_USER.id;
  const isOwn = viewingId === CURRENT_USER.id;
  const viewing = getUser(viewingId);

  const TABS = isOwn
    ? {
        drafts:     { title: "My Draft Boards",      render: renderDrafts },
        posts:      { title: "My Posts",           render: renderMyPosts },
        keyrings:   { title: "Keyring collection", render: renderKeyrings },
        favourites: { title: "My Favourites",      render: renderFavourites },
      }
    : {
        // Someone else's: only what they've made public (their favourites stay private)
        drafts:   { title: `${viewing.name}'s Draft Boards`, render: () => renderDrafts(publicDraftsOf(viewingId)) },
        posts:    { title: `${viewing.name}'s Posts`,        render: renderMyPosts },
        keyrings: { title: `${viewing.name}'s Keyrings`,     render: () => renderKeyrings(publicKeyringsOf(viewingId)) },
      };
  const DEFAULT_TAB = isOwn ? "drafts" : "posts";

  const titleEl = document.getElementById("panel-title");
  const contentEl = document.getElementById("panel-content");
  const tabButtons = [...document.querySelectorAll(".profile-tab")].filter((b) => {
    if (TABS[b.dataset.tab]) return true;
    b.remove(); // other people's favourites are private
    return false;
  });

  // Profile header from data
  const actionBtn = document.getElementById("profile-action");
  if (isOwn) {
    document.getElementById("profile-name").textContent = CURRENT_USER.name;
    document.getElementById("profile-handle").textContent = CURRENT_USER.handle;
    document.getElementById("profile-avatar").src = CURRENT_USER.avatar;
  } else {
    document.title = `${viewing.name}: Profile`;
    document.getElementById("profile-name").textContent = viewing.name;
    document.getElementById("profile-handle").textContent = viewing.handle;
    document.getElementById("profile-banner").style.background = viewing.banner;
    document.querySelector(".profile-banner__avatar").innerHTML =
      `<img class="profile-banner__avatar-photo" src="${viewing.avatar}" alt="" />`;

    // Not one of the main nav pages, so nothing in the side nav is highlighted
    document.getElementById("sidenav").dataset.active = "";

    const back = document.getElementById("profile-back");
    back.hidden = false;
    // Read before this page remembers itself (show() below)
    const cameFrom = backTarget(ROUTES.explore);
    document.getElementById("back-btn").addEventListener("click", () => {
      location.href = cameFrom;
    });

    // Edit Profile becomes Follow / Following
    const renderFollow = () => {
      const on = Store.isFollowing(viewingId);
      actionBtn.classList.toggle("is-following", on);
      actionBtn.setAttribute("aria-pressed", String(on));
      actionBtn.innerHTML = `<span>${on ? "Following" : "Follow"}</span>`;
    };
    renderFollow();
    actionBtn.addEventListener("click", () => { Store.toggleFollow(viewingId); renderFollow(); });
  }

  const emptyNote = (what) => `<p class="empty t-primary">${escapeHTML(viewing.name)} hasn't shared any ${what} yet.</p>`;

  function renderDrafts(list = allDrafts()) {
    return `<div class="draft-grid">${list.length ? list.map(draftCard).join("") : emptyNote("draft boards")}</div>`;
  }

  function renderKeyrings(list = allKeyrings()) {
    if (!list.length) return `<div class="keyring-grid">${emptyNote("keyrings")}</div>`;
    return `<div class="keyring-grid">${list.map((k) => `
      <a class="keyring-card" href="${ROUTES.keyring(k.id)}">
        <img class="keyring-card__img" src="${k.image}" alt="${escapeHTML(k.title)} keyring" loading="lazy"
          style="${k.hue ? `filter: hue-rotate(${k.hue}deg)` : ""}" />
        <div class="keyring-card__meta">
          <p class="keyring-card__title">${escapeHTML(k.title)}${k.private ? privateBadge("keyring-card__lock") : ""}</p>
          <div class="keyring-card__sub t-subtext">
            <span>${k.cards} Cards</span>
            <img src="${ICON}dot.svg" alt="" />
            <span>${escapeHTML(k.time)}</span>
          </div>
        </div>
      </a>`).join("")}</div>`;
  }

  function renderMyPosts() {
    const posts = POSTS.filter((p) => p.author === viewingId);
    const empty = isOwn ? "You haven't posted anything yet." : `${escapeHTML(viewing.name)} hasn't posted anything yet.`;
    return `<div class="post-grid">${
      posts.length ? posts.map(postCard).join("") : `<p class="empty t-primary">${empty}</p>`
    }</div>`;
  }

  function renderFavourites() {
    // Every post the user has saved, their own included.
    const favs = Store.favourites().map(getPost).filter(Boolean);
    return `<div class="post-grid">${
      favs.length
        ? favs.map(postCard).join("")
        : `<p class="empty t-primary">No favourites yet. Tap the bookmark on any post to save it here.</p>`
    }</div>`;
  }

  function show(tab) {
    if (!TABS[tab]) tab = DEFAULT_TAB;
    tabButtons.forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    document.getElementById("panel").setAttribute("aria-labelledby", `tab-${tab}`);
    titleEl.textContent = TABS[tab].title;
    contentEl.innerHTML = TABS[tab].render();
    lockCountWidths(contentEl);
    rememberPage(); // a post's back button returns to this profile and tab
  }

  tabButtons.forEach((b) =>
    b.addEventListener("click", () => {
      history.replaceState(null, "", `#${b.dataset.tab}`);
      show(b.dataset.tab);
    })
  );

  // Arrow-key navigation between tabs
  document.querySelector(".profile-tabs").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const list = tabButtons;
    const i = list.findIndex((b) => b.classList.contains("is-active"));
    const next = list[(i + (e.key === "ArrowRight" ? 1 : list.length - 1)) % list.length];
    next.focus();
    next.click();
  });

  // Like / favourite / flag on post cards. Un-favouriting on the Favourites
  // tab removes the card.
  bindPostCardActions(contentEl, (action, id, on) => {
    const activeTab = document.querySelector(".profile-tab.is-active").dataset.tab;
    if (action === "favourite" && !on && activeTab === "favourites") {
      const card = contentEl.querySelector(`[data-post-id="${CSS.escape(id)}"]`);
      card.style.transition = "opacity .2s ease";
      card.style.opacity = "0";
      setTimeout(() => show("favourites"), 200);
    }
  });

  window.addEventListener("hashchange", () => show(location.hash.slice(1)));
  show(location.hash.slice(1));
})();
