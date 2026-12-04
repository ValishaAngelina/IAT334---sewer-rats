/* ==========================================================================
   Shared UI pieces: side nav and forum post card.
   ========================================================================== */

const ICON = "assets/icons/";

/**
 * Renders the side nav into <aside id="sidenav" data-active="...">.
 * data-active: "home" | "drafts" | "explore" | "profile"
 */
function renderSidenav() {
  const el = document.getElementById("sidenav");
  if (!el) return;
  // Someone else's profile isn't one of the nav's pages: nothing highlighted
  const otherUser = new URLSearchParams(location.search).get("user");
  const onOtherProfile = /profile(\.html)?$/.test(location.pathname) && otherUser && otherUser !== CURRENT_USER.id;
  const active = onOtherProfile ? "" : el.dataset.active === "from" ? navFromBack() : el.dataset.active;
  const item = (key, href, icon, label) => `
    <a class="nav-item t-subheader ${active === key ? "is-active" : ""}" href="${href}" ${active === key ? 'aria-current="page"' : ""}>
      <img src="${ICON + icon}" alt="" />
      <span class="nav-label">${label}</span>
    </a>`;

  el.className = "sidenav";
  el.innerHTML = `
    <div class="sidenav__top">
      <a href="${ROUTES.home}" aria-label="Home"><img class="sidenav__logo" src="${ICON}logo-rat.svg" alt="" /></a>
      <div class="sidenav__body">
        <button class="sidenav__collapse t-subheader" type="button" aria-expanded="true">
          <img src="${ICON}collapse.svg" alt="" />
          <span class="nav-label">Collapse Sidebar</span>
        </button>
        <nav class="sidenav__group" aria-label="Main">
          <p class="sidenav__group-label t-subheader">Main</p>
          ${item("home", ROUTES.home, active === "home" ? "home-active.svg" : "home.svg", "Home")}
          ${item("drafts", ROUTES.drafts, active === "drafts" ? "draft-active.svg" : "draft.svg", "Draft Board")}
          ${item("explore", ROUTES.explore, active === "explore" ? "explore-active.svg" : "explore.svg", "Explore")}
        </nav>
      </div>
    </div>
    <a class="nav-item nav-item--profile t-subheader ${active === "profile" ? "is-active" : ""}" href="${ROUTES.profile}">
      <span class="nav-avatar"><span><img src="${CURRENT_USER.sidebarAvatar}" alt="" /></span></span>
      <span class="nav-label">${escapeHTML(CURRENT_USER.sidebarName)}</span>
    </a>`;

  const btn = el.querySelector(".sidenav__collapse");
  const KEY = "sewer-rats:sidenav-collapsed";
  const apply = (collapsed) => {
    el.classList.toggle("is-collapsed", collapsed);
    document.documentElement.classList.toggle("nav-collapsed", collapsed);
    btn.setAttribute("aria-expanded", String(!collapsed));
    btn.querySelector(".nav-label").textContent = collapsed ? "Expand Sidebar" : "Collapse Sidebar";
  };
  // Your own choice wins; otherwise start collapsed on narrow screens
  // (iPad portrait) so the content gets the room.
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  // Set the starting state without the slide animation (it should only
  // animate when you press the button, not on every page load).
  document.documentElement.classList.add("nav-init");
  apply(saved === null ? window.innerWidth < 1024 : saved === "1");
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove("nav-init")));
  btn.addEventListener("click", () => {
    const next = !el.classList.contains("is-collapsed");
    apply(next);
    try { localStorage.setItem(KEY, next ? "1" : "0"); } catch (e) {}
  });
}

/* ---------- Back navigation ----------
   Pages you can open a post from (Explore, profiles) remember themselves,
   so the post's back button returns to the exact list you came from,
   including its tag filter or tab. This works even when the browser
   doesn't report a referrer (e.g. files opened locally). */

const BACK_KEY = "sewer-rats:back";

/** Call on a list page whenever its URL (filter, tab) changes. */
function rememberPage() {
  try { sessionStorage.setItem(BACK_KEY, location.pathname.split("/").pop() + location.search + location.hash); } catch (e) {}
}

/** Where a back button should go: the last remembered list page, else `fallback`. */
function backTarget(fallback) {
  try { return sessionStorage.getItem(BACK_KEY) || fallback; } catch (e) { return fallback; }
}

/** data-active="from" (the post page): highlight the nav page the post was
    opened from. Explore -> Explore, your profile (My Posts, Favourites) ->
    Profile, someone else's profile -> nothing (like that profile page).
    Opened directly: Profile for your own post, else Explore. */
function navFromBack() {
  let from = "";
  try { from = sessionStorage.getItem(BACK_KEY) || ""; } catch (e) {}
  if (/^explore/.test(from)) return "explore";
  if (/^profile/.test(from)) {
    const user = new URLSearchParams(from.split("?")[1] || "").get("user");
    return !user || user === CURRENT_USER.id ? "profile" : "";
  }
  const post = typeof getPost === "function" && getPost(new URLSearchParams(location.search).get("id"));
  return post && post.author === CURRENT_USER.id ? "profile" : "explore";
}

/* ---------- Toggle icons (like / save / flag) ----------
   Each toggle icon has an outline SVG (e.g. heart.svg) and a filled blue
   one (heart-filled.svg). */

/** <img> for a toggle icon in its on/off state. */
function toggleIcon(name, on) {
  return `<img src="${ICON}${name}${on ? "-filled" : ""}.svg" alt="" data-icon="${name}" />`;
}

/** Updates a toggle button's state: class, aria-pressed and filled icon. */
function setToggle(btn, on) {
  btn.classList.toggle("is-on", on);
  btn.setAttribute("aria-pressed", String(on));
  const img = btn.querySelector("img[data-icon]");
  if (img) img.src = ICON + img.dataset.icon + (on ? "-filled" : "") + ".svg";
}

/**
 * Stops icon rows from shifting when a count changes (47 -> 48, 99 -> 100).
 * Each count reserves room for its current number of digits plus whatever a
 * +1 would need. Call after rendering anything with an icon set.
 */
function lockCountWidths(root = document) {
  root.querySelectorAll(".icon-btn > span:not([role])").forEach((s) => {
    const n = parseInt(s.textContent, 10);
    if (isNaN(n)) return;
    const digits = Math.max(String(n).length, String(n + 1).length);
    s.style.minWidth = digits + "ch";
  });
}

/* ---------- Tags and dates ---------- */

/** Tag pill. Tapping it opens Explore filtered to that tag. */
function tagHTML(tag) {
  return `<a class="tag tag--${tag.color} t-subheader" href="${ROUTES.explore}?tag=${encodeURIComponent(tag.label)}" data-tag="${escapeHTML(tag.label)}">${escapeHTML(tag.label)}</a>`;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july",
  "august", "september", "october", "november", "december"];

/** "October 16, 2026" -> Date (parsed by hand so every browser agrees). */
function parseDate(str) {
  const m = /^(\w+)\s+(\d+),\s*(\d{4})$/.exec(String(str).trim());
  if (!m) return new Date(str);
  return new Date(Number(m[3]), MONTHS.indexOf(m[1].toLowerCase()), Number(m[2]));
}

/** "2 hrs ago", "3 days ago", "1 month ago"... */
function timeAgo(date, now = new Date()) {
  const mins = Math.max(0, Math.round((now - date) / 60000));
  const unit = (n, word) => `${n} ${word}${n === 1 ? "" : "s"} ago`;
  if (mins < 60) return mins < 1 ? "just now" : unit(mins, "min");
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return unit(hrs, "hr");
  const days = Math.round(hrs / 24);
  if (days < 7) return unit(days, "day");
  if (days < 30) return unit(Math.round(days / 7), "week");
  if (days < 365) return unit(Math.round(days / 30), "month");
  return unit(Math.round(days / 365), "year");
}

/** Small icon set used on post cards: like, comment, save (favourite), keyring (tag), flag. */
function smallIconSet(post) {
  const liked = Store.isLiked(post.id);
  const fav = Store.isFavourite(post.id);
  const keyringHref = postKeyringHref(post); // tag icon: this project's keyring (none: no icon)
  const draft = getDraft(post.draft);        // draft board icon: this project's board (none: no icon)
  return `
    <div class="icon-set icon-set--sm">
      <button class="icon-btn ${liked ? "is-on" : ""}" type="button" data-action="like" aria-pressed="${liked}" aria-label="Like">
        ${toggleIcon("heart-sm", liked)}<span>${post.likes + (liked ? 1 : 0)}</span>
      </button>
      <a class="icon-btn" href="${ROUTES.post(post.id)}#comments" aria-label="Comments">
        <img src="${ICON}comment-sm.svg" alt="" /><span>${post.comments}</span>
      </a>
      <button class="icon-btn ${fav ? "is-on" : ""}" type="button" data-action="favourite" aria-pressed="${fav}"
        aria-label="${fav ? "Remove from favourites" : "Save to favourites"}">
        ${toggleIcon("bookmark-sm", fav)}<span>${post.saves + (fav ? 1 : 0)}</span>
      </button>
      ${keyringHref ? `
      <a class="icon-btn icon-link" href="${keyringHref}" aria-label="Open the keyring for this project" title="Keyring">
        <img src="${ICON}tag-sm.svg" alt="" />
      </a>` : ""}
      ${draft ? `
      <a class="icon-btn icon-link icon-moodboard icon-moodboard--sm" href="${ROUTES.draft(draft.id)}" title="Draft board: ${escapeHTML(draft.title)}"
        aria-label="Open the draft board for this project: ${escapeHTML(draft.title)}">
        <img src="${ICON}moodboard.svg" alt="" />
      </a>` : ""}
      <button class="icon-btn ${Store.isFlagged(post.id) ? "is-on" : ""}" type="button" data-action="flag" aria-label="Report" aria-pressed="${Store.isFlagged(post.id)}">
        ${toggleIcon("flag-sm", Store.isFlagged(post.id))}
      </button>
    </div>`;
}

/** Padlock, for draft boards / keyrings set to private. `withLabel` adds the word "Private". */
const LOCK_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
function privateBadge(cls, withLabel = false) {
  return `<span class="private-badge ${cls}" title="Private: only you can see this">${LOCK_SVG}${withLabel ? "<span>Private</span>" : `<span class="visually-hidden">Private</span>`}</span>`;
}

/** Draft board card (Home and the Profile Draft Boards tab). Opens that
    draft board. */
function draftCard(d) {
  return `
    <a class="draft-card" href="${ROUTES.draft(d.id)}">
      <div class="draft-card__media">
        ${d.image
          ? `<img src="${d.image}" alt="${escapeHTML(d.title)}" loading="lazy" />`
          : `<span class="draft-card__blank" aria-hidden="true"></span>`}
        ${d.private ? privateBadge("draft-card__private", true) : ""}
        <span class="draft-card__badge"><img src="${ICON}tag-white.svg" alt="" /></span>
      </div>
      <div class="draft-card__footer">
        <div class="draft-card__name">
          <span class="icon-moodboard"><img src="${ICON}moodboard.svg" alt="" /></span>
          <p class="t-subheader">${escapeHTML(d.title)}</p>
        </div>
        <span class="draft-card__time t-secondary">${escapeHTML(d.time)}</span>
      </div>
    </a>`;
}

/** Forum post card. The author opens their profile; the title or image
    opens the post page. */
function postCard(post) {
  const user = getUser(post.author);
  const href = ROUTES.post(post.id);
  return `
    <article class="post-card" data-post-id="${post.id}">
      <div class="post-card__inner">
        <div class="post-card__link">
          <div class="post-card__head">
            <a class="post-card__user t-secondary" href="${ROUTES.user(post.author)}">
              <img src="${user.avatar}" alt="" />
              <span>${escapeHTML(user.name)}</span>
            </a>
            <a class="post-card__title t-subheader" href="${href}">${escapeHTML(post.title)}</a>
          </div>
          <a class="post-card__media" href="${href}" tabindex="-1" aria-hidden="true"><img src="${post.cover}" alt="" loading="lazy" /></a>
        </div>
        ${smallIconSet(post)}
      </div>
    </article>`;
}

/**
 * Click handling for post-card icon buttons inside `container`.
 * onChange(action, postId, isOn) runs after each toggle.
 */
function bindPostCardActions(container, onChange) {
  container.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const card = btn.closest("[data-post-id]");
    const id = card.dataset.postId;
    const post = getPost(id);
    const action = btn.dataset.action;
    let on;
    if (action === "like") {
      on = Store.toggleLike(id);
      btn.querySelector("span").textContent = post.likes + (on ? 1 : 0);
    } else if (action === "favourite") {
      on = Store.toggleFavourite(id);
      btn.querySelector("span").textContent = post.saves + (on ? 1 : 0);
      btn.setAttribute("aria-label", on ? "Remove from favourites" : "Save to favourites");
    } else if (action === "flag") {
      on = Store.toggleFlag(id);
    }
    setToggle(btn, on);
    if (onChange) onChange(action, id, on);
  });
}

// Draw the side nav straight away (this script loads after the page's
// <aside id="sidenav">), instead of waiting for every other script on the
// page to load and run first. Falls back to waiting if the nav isn't there yet.
if (document.getElementById("sidenav")) renderSidenav();
else document.addEventListener("DOMContentLoaded", renderSidenav);
