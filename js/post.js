/* ==========================================================================
   Forum post page (post.html?id=...)
   Reached from "My Posts" and "My Favourites" on the profile, and later
   from Explore.
   ========================================================================== */

(function () {
  const root = document.getElementById("post");
  const params = new URLSearchParams(location.search);
  const post = getPost(params.get("id")) || POSTS.find((p) => p.id === "post-harry-67");

  // Back to the list this post was opened from (Explore by default)
  document.getElementById("back-btn").addEventListener("click", () => {
    location.href = backTarget(ROUTES.explore);
  });

  if (!post) {
    root.innerHTML = `<p class="not-found t-primary">This post doesn't exist anymore. <a href="${ROUTES.profile}">Back to profile</a></p>`;
    return;
  }

  const author = displayUser(post.author);
  // Only shown when this project was made from a draft / turned into a keyring
  const draft = getDraft(post.draft);
  const keyringHref = postKeyringHref(post); // the keyring for this project (or a deck to make it)

  document.title = `${post.projectTitle}: Forum`;

  /* ---------- Render ---------- */

  function bigIconSet() {
    const liked = Store.isLiked(post.id);
    const fav = Store.isFavourite(post.id);
    return `
      <div class="icon-set icon-set--lg" id="post-actions">
        <button class="icon-btn ${liked ? "is-on" : ""}" data-action="like" type="button" aria-pressed="${liked}" aria-label="Like">
          ${toggleIcon("heart", liked)}<span>${post.likes + (liked ? 1 : 0)}</span>
        </button>
        <a class="icon-btn" href="#comments" aria-label="Comments">
          <img src="${ICON}comment.svg" alt="" /><span id="comment-count">${post.comments + Store.commentsFor(post.id).length}</span>
        </a>
        <button class="icon-btn" data-action="share" type="button" aria-label="Share" aria-haspopup="dialog" id="share-btn">
          <img src="${ICON}share.svg" alt="" /><span id="share-count">${post.shares + (Store.isShared(post.id) ? 1 : 0)}</span>
        </button>
        <button class="icon-btn ${fav ? "is-on" : ""}" data-action="favourite" type="button" aria-pressed="${fav}"
          aria-label="${fav ? "Remove from favourites" : "Save to favourites"}">
          ${toggleIcon("bookmark", fav)}<span>${post.saves + (fav ? 1 : 0)}</span>
        </button>
        ${keyringHref ? `
        <a class="icon-btn icon-link" href="${keyringHref}" title="Keyring"
          aria-label="Open the keyring for this project">
          <img src="${ICON}tag.svg" alt="" />
        </a>` : ""}
        ${draft ? `
        <a class="icon-moodboard icon-link" href="${ROUTES.draft(draft.id)}" title="Draft board: ${escapeHTML(draft.title)} (${escapeHTML(draft.time)})"
          aria-label="Open the draft board for this project: ${escapeHTML(draft.title)}, ${escapeHTML(draft.time)} spent">
          <img src="${ICON}moodboard.svg" alt="" />
        </a>` : ""}
        <button class="icon-btn ${Store.isFlagged(post.id) ? "is-on" : ""}" data-action="flag" type="button" aria-label="Report" aria-pressed="${Store.isFlagged(post.id)}">
          ${toggleIcon("flag", Store.isFlagged(post.id))}
        </button>
      </div>`;
  }

  function commentHTML(c) {
    // Comments saved before profiles existed were posted as "kennyween";
    // those are the signed-in user's own comments.
    const authorId = c.author === "kennyween" && c.id.startsWith("u-") ? CURRENT_USER.id : c.author;
    const user = displayUser(authorId);
    const liked = Store.isLiked(c.id);
    return `
      <div class="thread" data-comment-id="${c.id}">
        <div class="comment">
          <div class="comment__head">
            <a class="comment__who-link" href="${ROUTES.user(authorId)}" aria-label="${escapeHTML(user.name)}'s profile" tabindex="-1">
              <img src="${user.avatar}" alt="" />
            </a>
            <div class="comment__names t-subheader">
              <a class="comment__who" href="${ROUTES.user(authorId)}">${escapeHTML(user.name)}</a>
              <span class="comment__date">${escapeHTML(c.date)}</span>
            </div>
          </div>
          <p class="comment__body t-primary">${escapeHTML(c.text)}</p>
          <div class="comment__actions">
            <div class="icon-set icon-set--lg">
              <button class="icon-btn ${liked ? "is-on" : ""}" data-action="like-comment" data-likes="${c.likes}" type="button" aria-pressed="${liked}" aria-label="Like comment">
                ${toggleIcon("heart", liked)}<span>${c.likes + (liked ? 1 : 0)}</span>
              </button>
              <button class="icon-btn" data-action="reply" type="button" aria-label="Reply">
                <img src="${ICON}comment.svg" alt="" />
              </button>
              <button class="icon-btn ${Store.isFlagged(c.id) ? "is-on" : ""}" data-action="flag-comment" type="button" aria-label="Report comment" aria-pressed="${Store.isFlagged(c.id)}">
                ${toggleIcon("flag", Store.isFlagged(c.id))}
              </button>
            </div>
          </div>
        </div>
        ${(c.replies || []).map(commentHTML).join("")}
      </div>`;
  }

  /** Thread = seed comments + comments this user added (stored by parent id). */
  function buildThread() {
    const added = Store.commentsFor(post.id);
    const clone = (list) => list.map((c) => ({ ...c, replies: clone(c.replies || []) }));
    const thread = clone(post.thread);
    const index = {};
    (function walk(list) { list.forEach((c) => { index[c.id] = c; walk(c.replies); }); })(thread);
    added.forEach((c) => {
      const node = { ...c, replies: [] };
      index[c.id] = node;
      if (c.parentId && index[c.parentId]) index[c.parentId].replies.push(node);
      else thread.unshift(node);
    });
    return thread;
  }

  const isMine = post.author === CURRENT_USER.id;

  root.innerHTML = `
    ${isMine ? `
    <div class="post-options">
      <button class="post-options__btn" type="button" id="post-options-btn" aria-label="Post options" aria-haspopup="menu" aria-expanded="false">
        <img src="assets/card-ellipsis.svg" alt="" />
      </button>
      <ul class="post-options__menu t-subheader" id="post-options-menu" role="menu" hidden>
        <li role="menuitem" tabindex="-1" data-option="edit">Edit post</li>
        <li role="menuitem" tabindex="-1" data-option="delete" class="post-options__danger">Delete post</li>
      </ul>
    </div>` : ""}
    <div class="post__top">
      <div class="post__intro">
        <div class="post__meta">
          <div class="post__author">
            <a class="post__author-name t-subheader" href="${ROUTES.user(post.author)}"><img src="${author.avatar}" alt="" />${escapeHTML(author.name)}</a>
            <span class="post__date t-subheader">${escapeHTML(post.date)}</span>
          </div>
          <div class="post__title-row">
            <h2 class="t-label">${escapeHTML(post.projectTitle)}</h2>
            <span class="post__spent t-subheader">${escapeHTML(post.timeSpent)}</span>
          </div>
        </div>
        <p class="post__body t-primary">${escapeHTML(post.body)}</p>
        <div class="tags">
          ${post.tags.map(tagHTML).join("")}
        </div>
        ${bigIconSet()}
      </div>

      <div class="gallery">
        <div class="gallery__track" id="gallery-track" tabindex="0" aria-label="Project photos" aria-roledescription="carousel">
          <div class="gallery__rail" id="gallery-rail">
            ${post.gallery.map((src, i) => `<img src="${src}" alt="Project photo ${i + 1}" draggable="false" />`).join("")}
          </div>
        </div>
        <div class="gallery__dots" id="gallery-dots"></div>
      </div>
    </div>

    <section class="comments" id="comments">
      <div class="comments__head">
        <h3 class="comments__title t-label"><img src="${ICON}comments-header.svg" alt="" />Comments</h3>
        <div id="join-slot">
          <button class="join-btn t-subheader" type="button" id="join-btn">Join the conversation</button>
        </div>
      </div>
      <div class="threads" id="threads"></div>
    </section>`;

  const threadsEl = document.getElementById("threads");
  const renderThreads = () => {
    threadsEl.innerHTML = buildThread().map(commentHTML).join("");
    lockCountWidths(root); // post actions + every comment's like count
  };
  renderThreads();

  /* ---------- Gallery carousel ----------
     One gesture system for touch (iPad), mouse, Apple Pencil and trackpad:
       - the photos follow your finger 1:1 while dragging
       - letting go glides to the nearest stop, and a quick flick carries on
         to the next/previous one (both directions)
       - pulling past the first/last photo rubber-bands back
       - vertical swipes still scroll the page (touch-action: pan-y)
     Dots show one per stop and can be tapped; arrow keys work too. */

  const track = document.getElementById("gallery-track");
  const rail = document.getElementById("gallery-rail");
  const dotsEl = document.getElementById("gallery-dots");
  const slides = [...rail.children];

  let stops = [];        // x offsets (px) the rail can rest at
  let index = 0;         // current stop
  let offset = 0;        // current rail offset in px (positive = moved left)

  function measure() {
    const max = Math.max(0, rail.scrollWidth - track.clientWidth);
    const raw = slides.map((s) => Math.min(s.offsetLeft, max));
    stops = raw.filter((x, i) => i === 0 || x - raw[i - 1] > 1); // drop duplicates at the end
    if (!stops.length) stops = [0];
    dotsEl.innerHTML = stops.length > 1 ? stops.map((_, i) =>
      `<button class="gallery__dot" type="button" aria-label="Go to photo ${i + 1}"></button>`).join("") : "";
    [...dotsEl.children].forEach((d, i) => d.addEventListener("click", () => goTo(i)));
    index = Math.min(index, stops.length - 1);
    setOffset(stops[index], false);
    updateDots();
  }

  function setOffset(x, animate) {
    offset = x;
    rail.classList.toggle("is-animating", !!animate);
    rail.style.transform = `translate3d(${-x}px, 0, 0)`;
  }

  function updateDots() {
    [...dotsEl.children].forEach((d, i) => d.classList.toggle("is-active", i === index));
  }

  function goTo(i) {
    index = Math.max(0, Math.min(stops.length - 1, i));
    setOffset(stops[index], true);
    updateDots();
  }

  function nearestStop(x) {
    let best = 0;
    stops.forEach((s, i) => { if (Math.abs(s - x) < Math.abs(stops[best] - x)) best = i; });
    return best;
  }

  // Resistance when dragging past either end
  function rubberBand(x) {
    const min = stops[0], max = stops[stops.length - 1];
    if (x < min) return min - (min - x) * 0.35;
    if (x > max) return max + (x - max) * 0.35;
    return x;
  }

  let drag = null;

  track.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: offset, startIndex: index,
             locked: e.pointerType !== "touch", samples: [{ x: e.clientX, t: e.timeStamp }] };
    setOffset(offset, false);
  });

  track.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.locked) {
      // Touch: decide whether this is a horizontal swipe or a page scroll
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      drag.locked = true;
    }
    if (!track.hasPointerCapture(e.pointerId)) track.setPointerCapture(e.pointerId);
    track.classList.add("is-dragging");
    drag.samples.push({ x: e.clientX, t: e.timeStamp });
    if (drag.samples.length > 5) drag.samples.shift();
    setOffset(rubberBand(drag.start - dx), false);
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    track.classList.remove("is-dragging");
    if (!d.locked) return;

    // Velocity in px/ms from the last few samples (positive = finger moving left)
    const first = d.samples[0], last = d.samples[d.samples.length - 1];
    const dt = Math.max(1, last.t - first.t);
    const velocity = (first.x - last.x) / dt;
    const moved = e.clientX - d.x; // finger travel in px (negative = moved left)

    // Project where a flick would carry the photos, then pick the closest stop
    let target = nearestStop(offset + velocity * 180);
    // A deliberate flick or drag always moves at least one photo
    if (target === d.startIndex) {
      if (velocity > 0.3 || moved < -60) target = d.startIndex + 1;
      else if (velocity < -0.3 || moved > 60) target = d.startIndex - 1;
    }
    goTo(target);
  }
  track.addEventListener("pointerup", endDrag);
  track.addEventListener("pointercancel", endDrag);

  // Two-finger trackpad / horizontal wheel: one photo per gesture
  let wheelLock = false, wheelAccum = 0, wheelTimer;
  track.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    wheelAccum += e.deltaX;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { wheelLock = false; wheelAccum = 0; }, 180);
    if (wheelLock || Math.abs(wheelAccum) < 30) return;
    wheelLock = true;
    goTo(index + (wheelAccum > 0 ? 1 : -1));
  }, { passive: false });

  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); goTo(index + 1); }
    if (e.key === "ArrowLeft")  { e.preventDefault(); goTo(index - 1); }
  });

  window.addEventListener("resize", measure);
  slides.forEach((img) => img.complete || img.addEventListener("load", measure, { once: true }));
  measure();

  /* ---------- Post actions ---------- */

  document.getElementById("post-actions").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === "share") { openShare(btn); return; }
    let on;
    if (action === "like") {
      on = Store.toggleLike(post.id);
      btn.querySelector("span").textContent = post.likes + (on ? 1 : 0);
    } else if (action === "favourite") {
      on = Store.toggleFavourite(post.id);
      btn.querySelector("span").textContent = post.saves + (on ? 1 : 0);
      btn.setAttribute("aria-label", on ? "Remove from favourites" : "Save to favourites");
      flash(btn, on ? "Saved to Favourites" : "Removed from Favourites");
    } else if (action === "flag") {
      on = Store.toggleFlag(post.id);
      flash(btn, on ? "Reported" : "Report removed");
    }
    setToggle(btn, on);
  });

  /* ---------- Share ----------
     On iPad (served over https) this opens the native iOS share sheet:
     AirDrop, Messages, Mail, Copy, etc. Where that isn't available (e.g.
     opening the file locally, or desktop browsers without it) a small share
     menu opens under the button instead. */

  const shareUrl = () => location.href.split("#")[0];
  const shareText = () => `${post.projectTitle} by ${author.name} on the forum`;

  function markShared() {
    if (Store.isShared(post.id)) return;
    Store.markShared(post.id);
    document.getElementById("share-count").textContent = post.shares + 1;
  }

  async function openShare(btn) {
    if (navigator.share) {
      try {
        await navigator.share({ title: post.projectTitle, text: shareText(), url: shareUrl() });
        markShared();
      } catch (err) {
        if (err.name !== "AbortError") openShareMenu(btn); // cancelled = do nothing
      }
      return;
    }
    openShareMenu(btn);
  }

  function copyText(text, input) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    // Fallback for file:// and older Safari
    input.select();
    input.setSelectionRange(0, text.length);
    return document.execCommand("copy") ? Promise.resolve() : Promise.reject();
  }

  function openShareMenu(btn) {
    const existing = document.getElementById("share-menu");
    if (existing) { existing.close(); return; }

    const url = shareUrl();

    const menu = document.createElement("div");
    menu.id = "share-menu";
    menu.className = "share-menu";
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-label", "Share post");
    menu.innerHTML = `
      <div class="share-menu__preview">
        <img src="${post.cover}" alt="" />
        <div>
          <p class="t-subheader">${escapeHTML(post.projectTitle)}</p>
          <p class="t-subtext share-menu__by">by ${escapeHTML(author.name)}</p>
        </div>
      </div>
      <div class="share-menu__link">
        <input class="t-secondary" type="text" readonly value="${escapeHTML(url)}" aria-label="Post link" />
        <button class="pill-btn pill-btn--primary t-subheader" type="button" data-share="copy">Copy</button>
      </div>`;
    btn.parentElement.style.position = "relative";
    btn.parentElement.appendChild(menu);
    menu.style.left = btn.offsetLeft + "px";

    const input = menu.querySelector("input");
    const copyBtn = menu.querySelector('[data-share="copy"]');
    copyBtn.addEventListener("click", () => {
      copyText(url, input)
        .then(() => { copyBtn.textContent = "Copied!"; markShared(); setTimeout(close, 900); })
        .catch(() => { copyBtn.textContent = "Select & copy"; input.select(); });
    });

    function close() {
      menu.remove();
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", onKey);
      btn.focus();
    }
    menu.close = close;
    function outside(e) { if (!menu.contains(e.target) && !btn.contains(e.target)) close(); }
    function onKey(e) { if (e.key === "Escape") close(); }
    setTimeout(() => {
      document.addEventListener("pointerdown", outside, true);
      document.addEventListener("keydown", onKey);
    }, 0);
    copyBtn.focus();
  }

  function flash(anchor, msg) {
    const tip = document.createElement("span");
    tip.textContent = msg;
    tip.setAttribute("role", "status");
    Object.assign(tip.style, {
      position: "absolute", transform: "translate(-25%, -130%)", padding: "4px 10px",
      background: "#323232", color: "#fbfbfb", borderRadius: "8px", fontSize: "14px",
      pointerEvents: "none", whiteSpace: "nowrap", zIndex: 5,
    });
    anchor.style.position = "relative";
    anchor.appendChild(tip);
    setTimeout(() => tip.remove(), 1400);
  }

  /* ---------- Your own post: ... menu (edit / delete) ----------
     Edit turns the title and description into fields in place, with
     Cancel / Save underneath. Changes are saved in this browser (Store). */

  if (isMine) {
    const optBtn = document.getElementById("post-options-btn");
    const optMenu = document.getElementById("post-options-menu");
    const items = [...optMenu.querySelectorAll("li")];

    const setMenu = (open) => {
      optMenu.hidden = !open;
      optBtn.setAttribute("aria-expanded", String(open));
      if (open) items[0].focus();
    };
    optBtn.addEventListener("click", () => setMenu(optMenu.hidden));
    document.addEventListener("pointerdown", (e) => {
      if (!optMenu.hidden && !optMenu.contains(e.target) && !optBtn.contains(e.target)) setMenu(false);
    }, true);
    optMenu.addEventListener("keydown", (e) => {
      const i = items.indexOf(document.activeElement);
      if (e.key === "Escape") { setMenu(false); optBtn.focus(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
      } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); document.activeElement.click(); }
    });
    optMenu.addEventListener("click", (e) => {
      const li = e.target.closest("li[data-option]");
      if (!li) return;
      setMenu(false);
      if (li.dataset.option === "edit") startEdit();
      else if (confirm("Delete this post? This can't be undone.")) {
        Store.deletePost(post.id);
        location.href = backTarget(ROUTES.profile);
      }
    });

    function startEdit() {
      if (root.querySelector(".post-edit")) return;
      const titleEl = root.querySelector(".post__title-row h2");
      const bodyEl = root.querySelector(".post__body");
      const titleInput = document.createElement("input");
      titleInput.className = "post-edit__title t-label";
      titleInput.value = post.projectTitle;
      titleInput.maxLength = 80;
      titleInput.setAttribute("aria-label", "Project title");
      const bodyInput = document.createElement("textarea");
      bodyInput.className = "post-edit__body t-primary";
      bodyInput.value = post.body;
      bodyInput.maxLength = 2000;
      bodyInput.setAttribute("aria-label", "Description");
      const actions = document.createElement("div");
      actions.className = "post-edit comment-form__actions";
      actions.innerHTML = `
        <button class="pill-btn t-subheader" type="button" data-cancel>Cancel</button>
        <button class="pill-btn pill-btn--primary t-subheader" type="button" data-save>Save</button>`;

      titleEl.replaceWith(titleInput);
      bodyEl.replaceWith(bodyInput);
      bodyInput.after(actions);
      optBtn.hidden = true;
      const fit = () => { bodyInput.style.height = "auto"; bodyInput.style.height = bodyInput.scrollHeight + "px"; };
      fit();
      bodyInput.addEventListener("input", fit);
      const save = actions.querySelector("[data-save]");
      const check = () => { save.disabled = !titleInput.value.trim() || !bodyInput.value.trim(); };
      titleInput.addEventListener("input", check);
      bodyInput.addEventListener("input", check);
      titleInput.focus();

      const finish = () => {
        titleEl.textContent = post.projectTitle;
        bodyEl.textContent = post.body;
        titleInput.replaceWith(titleEl);
        bodyInput.replaceWith(bodyEl);
        actions.remove();
        optBtn.hidden = false;
        optBtn.focus();
      };
      actions.querySelector("[data-cancel]").addEventListener("click", finish);
      save.addEventListener("click", () => {
        const changes = { projectTitle: titleInput.value.trim(), body: bodyInput.value.trim() };
        // Posts made in the app use the project title as the feed title too
        if (post.title === post.projectTitle) changes.title = changes.projectTitle;
        Store.editPost(post.id, changes);
        Object.assign(post, changes);
        document.title = `${post.projectTitle}: Forum`;
        finish();
      });
    }
  }

  /* ---------- Comments ---------- */

  function today() {
    return new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  }

  function commentForm({ placeholder, onSubmit, onCancel }) {
    const form = document.createElement("form");
    form.className = "comment-form";
    form.innerHTML = `
      <label class="visually-hidden" for="cf-${Date.now()}">${placeholder}</label>
      <textarea id="cf-${Date.now()}" placeholder="${placeholder}" maxlength="1000"></textarea>
      <div class="comment-form__actions">
        <button class="pill-btn t-subheader" type="button" data-cancel>Cancel</button>
        <button class="pill-btn pill-btn--primary t-subheader" type="submit" disabled>Post</button>
      </div>`;
    const ta = form.querySelector("textarea");
    const submit = form.querySelector('[type="submit"]');
    ta.addEventListener("input", () => { submit.disabled = !ta.value.trim(); });
    form.querySelector("[data-cancel]").addEventListener("click", onCancel);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (ta.value.trim()) onSubmit(ta.value.trim());
    });
    setTimeout(() => ta.focus(), 0);
    return form;
  }

  function addComment(text, parentId) {
    Store.addComment(post.id, {
      id: `u-${Date.now()}`,
      parentId: parentId || null,
      author: CURRENT_USER.id,
      date: today(),
      likes: 0,
      text,
    });
    document.getElementById("comment-count").textContent = post.comments + Store.commentsFor(post.id).length;
    renderThreads();
  }

  const joinSlot = document.getElementById("join-slot");
  function resetJoin() {
    joinSlot.innerHTML = `<button class="join-btn t-subheader" type="button" id="join-btn">Join the conversation</button>`;
    document.getElementById("join-btn").addEventListener("click", openJoin);
  }
  function openJoin() {
    joinSlot.innerHTML = "";
    joinSlot.appendChild(commentForm({
      placeholder: "Join the conversation",
      onSubmit: (text) => { addComment(text); resetJoin(); },
      onCancel: resetJoin,
    }));
  }
  document.getElementById("join-btn").addEventListener("click", openJoin);

  threadsEl.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const thread = btn.closest(".thread");
    const id = thread.dataset.commentId;
    const action = btn.dataset.action;

    if (action === "like-comment") {
      const on = Store.toggleLike(id);
      setToggle(btn, on);
      btn.querySelector("span").textContent = Number(btn.dataset.likes) + (on ? 1 : 0);
    } else if (action === "flag-comment") {
      setToggle(btn, Store.toggleFlag(id));
    } else if (action === "reply") {
      const comment = thread.querySelector(":scope > .comment");
      const existing = comment.querySelector(".reply-form");
      if (existing) { existing.remove(); return; }
      const wrap = document.createElement("div");
      wrap.className = "reply-form";
      wrap.appendChild(commentForm({
        placeholder: "Write a reply",
        onSubmit: (text) => addComment(text, id),
        onCancel: () => wrap.remove(),
      }));
      comment.appendChild(wrap);
    }
  });

  if (location.hash === "#comments") {
    requestAnimationFrame(() => document.getElementById("comments").scrollIntoView());
  }
})();
