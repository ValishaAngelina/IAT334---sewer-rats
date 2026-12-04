/* ==========================================================================
   Public / Private toggle for a draft board or keyring (top bar of
   whiteboard.html and keyring.html). Saved with Boards (js/data.js).
   Styled by css/visibility-toggle.css.

   const toggle = VisibilityToggle.create(() => currentId);
   container.prepend(toggle.el);
   toggle.refresh();   // after the id changes
   container.prepend(VisibilityToggle.owner(userId));  // someone else's: who made it
   ========================================================================== */

const VisibilityToggle = (() => {
  const GLOBE = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>`;
  const LOCK = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;

  function create(getId, { onChange } = {}) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "vis-toggle";

    function refresh() {
      const priv = Boards.isPrivate(getId());
      el.classList.toggle("is-private", priv);
      el.setAttribute("aria-pressed", String(priv));
      el.setAttribute("aria-label", priv ? "Private: only you can see this. Tap to make it public." : "Public: anyone can see this. Tap to make it private.");
      el.title = priv ? "Only you can see this" : "Anyone can see this";
      el.innerHTML = `${priv ? LOCK : GLOBE}<span>${priv ? "Private" : "Public"}</span>`;
    }

    el.addEventListener("click", () => {
      Boards.setPrivate(getId(), !Boards.isPrivate(getId()));
      refresh();
      onChange?.(Boards.isPrivate(getId()));
    });
    refresh();
    return { el, refresh };
  }

  /** "By @user" pill, in place of the toggle on someone else's board or keyring. Opens their profile. */
  function owner(userId) {
    const user = getUser(userId);
    const el = document.createElement("a");
    el.className = "owner-chip";
    el.href = ROUTES.user(userId);
    el.title = `Made by ${user.name}. View only.`;
    el.innerHTML = `<img src="${user.avatar}" alt="" /><span>${escapeHTML(user.name)}</span>`;
    return el;
  }

  return { create, owner };
})();
