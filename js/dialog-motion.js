/* ==========================================================================
   Pop-up closing animation
   Pop-ups (<dialog>) zoom in when they open (each page's CSS). This makes
   them zoom back out when they close: shrink to 95% and fade, then actually
   close. Works for every dialog without changing the code that opens and
   closes them: dialog.close() and Escape both animate first.
   The animation itself is in css/page-transitions.css (dialog.is-closing).
   Skipped for anyone with Reduce Motion turned on.
   ========================================================================== */

(function () {
  if (!window.HTMLDialogElement) return;

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const proto = HTMLDialogElement.prototype;
  const nativeClose = proto.close;
  const nativeShowModal = proto.showModal;
  const nativeShow = proto.show;
  const pending = new WeakMap(); // dialog -> function that finishes its close now

  proto.close = function (returnValue) {
    if (pending.has(this)) return;                 // already on its way out
    if (!this.open || reduceMotion.matches) return nativeClose.call(this, returnValue);

    this.classList.add("is-closing");
    let timer;
    const finish = () => {
      if (!pending.has(this)) return;
      pending.delete(this);
      clearTimeout(timer);
      this.removeEventListener("animationend", onEnd);
      this.classList.remove("is-closing");
      nativeClose.call(this, returnValue);
    };
    const onEnd = (e) => { if (e.target === this) finish(); };
    this.addEventListener("animationend", onEnd);
    timer = setTimeout(finish, 300);               // in case the animation never runs
    pending.set(this, finish);
  };

  // Opening again while it's still closing: finish the close first
  proto.showModal = function () { pending.get(this)?.(); return nativeShowModal.call(this); };
  proto.show = function () { pending.get(this)?.(); return nativeShow.call(this); };

  // Escape: let the page's own handlers run first (some ask before closing);
  // if none of them stopped it, animate the close instead of snapping shut.
  document.addEventListener("cancel", (e) => {
    const dialog = e.target;
    if (!(dialog instanceof HTMLDialogElement) || reduceMotion.matches) return;
    dialog.addEventListener("cancel", (ev) => {
      if (ev.defaultPrevented || !ev.cancelable) return;
      ev.preventDefault();
      dialog.close();
    }, { once: true });
  }, true);
})();
