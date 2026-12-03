import './keyring.css';

/*
 * Keyring page
 * ------------
 * 1. Deck: a centre-focus carousel of keycards (click / drag a side card or use ← → to
 *    focus it). The focused card is editable: image, title, date, caption, reaction.
 * 2. Publish → Cover: decorate the keyring. Click the cover tag or the charm to select
 *    it, then draw on it (pencil / eraser, size, colour), add a photo, or hang
 *    accessories (ribbons, tassel, petals, bow) from the ring.
 * 3. Publish → Complete: the finished keyring tilts over, "card deck complete!".
 */

const ASSET = '/assets/keyring';
const stage = document.querySelector('#kr-stage');
const view = () => stage.dataset.view;

// ---------------------------------------------------------------------------
// Responsive layout. The design is a 1366×1024 artboard: it's scaled to fit,
// then the stage is stretched to the window's shape so the side nav sits on the
// left edge and the main area (everything right of it) fills the rest. The main
// area also widens when the side nav collapses.
// ---------------------------------------------------------------------------

const photoModal = document.querySelector('.photo-modal');
const sideNav = document.querySelector('#side-nav');
const sideCollapse = document.querySelector('#side-collapse');

const NAV_OPEN = 272;
const NAV_COLLAPSED = 92; // Figma Side Nav "Collapsed": 40px icons + 26px padding
const DESIGN_MAIN_CENTRE = 272 + 1094 / 2; // where the main area's centre is in Figma
const layout = { stageW: 1366, navW: NAV_OPEN };

/** Centre of the main area, in artboard px. */
const mainCentre = () => layout.navW + (layout.stageW - layout.navW) / 2;

function layoutStage() {
  const s = Math.min(window.innerWidth / 1366, window.innerHeight / 1024);
  layout.stageW = window.innerWidth / s;
  layout.navW = sideNav.classList.contains('is-collapsed') ? NAV_COLLAPSED : NAV_OPEN;
  stage.style.setProperty('--s', String(s));
  stage.style.setProperty('--stage-w', `${layout.stageW}px`);
  stage.style.setProperty('--stage-h', `${window.innerHeight / s}px`);
  stage.style.setProperty('--nav-w', `${layout.navW}px`);
  // The keyring (and the finished title) stay centred in the main area.
  stage.style.setProperty('--scene-shift', `${mainCentre() - DESIGN_MAIN_CENTRE}px`);
  // The photo picker is outside the stage; give it a similar scale (it's 808×712).
  photoModal.style.setProperty('--s', String(Math.min(1, s * 1.15, (window.innerHeight - 24) / 712)));
}

function setNavCollapsed(collapsed) {
  sideNav.classList.toggle('is-collapsed', collapsed);
  sideCollapse.setAttribute('aria-expanded', String(!collapsed));
  const label = collapsed ? 'Expand Sidebar' : 'Collapse Sidebar';
  sideCollapse.setAttribute('aria-label', label);
  sideCollapse.querySelector('img').src = `${ASSET}/${collapsed ? 'icon-extend' : 'icon-collapse'}.svg`;
  sideCollapse.querySelector('.side-label').textContent = label;
  layoutStage();
}
sideCollapse.addEventListener('click', () => setNavCollapsed(!sideNav.classList.contains('is-collapsed')));
window.addEventListener('resize', layoutStage);

// ---------------------------------------------------------------------------
// Views: deck (card view) → Complete Deck → cover (decorate) → Complete Keyring → complete
// ---------------------------------------------------------------------------

const title = document.querySelector('#kr-title');
const completeTitle = document.querySelector('#kr-complete-title');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function setView(next) {
  stage.dataset.view = next;
  // The deck's name is edited in the card view.
  if (next === 'deck') title.setAttribute('contenteditable', 'plaintext-only');
  else title.removeAttribute('contenteditable');
  completeTitle.textContent = title.textContent.trim() || 'Untitled deck';
  closeReactions();
  closeCardMenu();
  closeAccessories();
  select(null);
  if (typeof selectAccessory === 'function') selectAccessory(null);
  // Figma: the card view has the side nav collapsed; decorating and the finished keyring have it open.
  setNavCollapsed(next === 'deck');
  document.activeElement?.blur?.();
}

title.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    title.blur();
  }
});

// ‹ goes back a step: card view → the whiteboard (draft), cover → cards, finished → cover.
document.querySelector('#kr-back').addEventListener('click', () => {
  if (view() === 'deck') window.location.href = '/whiteboard.html';
  else setView(view() === 'cover' ? 'deck' : 'cover');
});

// ---------------------------------------------------------------------------
// Card view: a row of keycards. Scroll through them (drag, wheel / trackpad,
// ← →); click one to select it, which grows it and makes it editable.
// ---------------------------------------------------------------------------

const today = () =>
  new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

// Card 1 is the empty card to fill in; the rest are the example deck.
const cards = [
  { title: '', date: '', caption: ['', '', ''], image: null, reaction: 'blank' },
  {
    title: 'Plan the design',
    date: 'October 4, 2026',
    caption: ['Drew a simple fish shape and picked', 'out some fabrics. I’m still figuring out', 'which colours look good together.'],
    image: `${ASSET}/photo-plan.png`,
    reaction: 'frustrated',
  },
  {
    title: 'Cut the pieces',
    date: 'October 5, 2026',
    caption: ['Cut out the fish’s body, tail, and fins.', 'The smaller pieces were a bit tricky,', 'so I took my time. It’s iffy right now.'],
    image: `${ASSET}/photo-cut.png`,
    reaction: 'unsure',
  },
  {
    title: 'Position and pin',
    date: 'October 5, 2026',
    caption: ['Placed the pieces on my shirt and', 'pinned them down. I moved the fins', 'around a few times until I was happy'],
    image: `${ASSET}/photo-pin.png`,
    reaction: 'unsure',
  },
  {
    title: 'Stitch it on',
    date: 'October 6, 2026',
    caption: ['Started sewing the fish onto my', 'shirt! My stitches aren’t very even', 'yet, but I’m getting better with it'],
    image: `${ASSET}/photo-stitch.png`,
    reaction: 'happy',
  },
  {
    title: 'Patchwork',
    date: 'October 16, 2026',
    caption: ['Very happy with how this patchwork', 'turned out! I blended a ton of extra', 'fabric I had, what a cute lil guy :)'],
    image: `${ASSET}/library-fish-shirt.png`,
    reaction: 'happy',
  },
];

// Keycard (Figma "Card" 1260:3767) is 346×642. In the row it's 0.712×; selected, 0.853×.
const CARD_W = 346;
const ROW_SCALE = 0.7118;
const SELECTED_SCALE = 0.8526;
const GAP = 24;
const TRACK_PAD = 27;

const deck = document.querySelector('#deck');
const track = document.querySelector('#deck-track');
let selectedIndex = -1;

function cardElement(card, index) {
  const slot = document.createElement('div');
  slot.className = 'deck-slot';
  slot.dataset.index = String(index);
  slot.innerHTML = `
    <article class="deck-card">
      <img class="card-bg" src="/assets/card-tag.svg" alt="" />
      <div class="card-body">
        <div class="card-heading">
          <div class="card-title-row">
            <input class="card-field card-title" type="text" placeholder="Title" aria-label="Title" />
            <button class="card-menu-button" type="button" aria-label="Card options" aria-haspopup="menu"><img src="/assets/card-ellipsis.svg" alt="" /></button>
          </div>
          <input class="card-field card-date" type="text" placeholder="Date" aria-label="Date" />
        </div>
        <button class="card-image" type="button" aria-label="Add an image">
          <img class="card-photo" alt="" hidden />
          <span class="card-image-empty"><img src="${ASSET}/icon-image.svg" alt="" /><span>Image</span></span>
        </button>
        <div class="card-captions">
          <input class="card-field card-caption" type="text" placeholder="Feel free to add a caption here" aria-label="Caption line 1" />
          <input class="card-field card-caption" type="text" aria-label="Caption line 2" />
          <input class="card-field card-caption" type="text" aria-label="Caption line 3" />
        </div>
        <div class="card-footer">
          <span class="card-number"></span>
          <button class="card-reaction" type="button" aria-label="Reaction"><img alt="" /></button>
        </div>
      </div>
    </article>`;

  const titleInput = slot.querySelector('.card-title');
  const dateInput = slot.querySelector('.card-date');
  const captions = [...slot.querySelectorAll('.card-caption')];
  titleInput.value = card.title;
  dateInput.value = card.date;
  captions.forEach((input, i) => {
    input.value = card.caption[i];
  });

  titleInput.addEventListener('input', () => {
    card.title = titleInput.value;
  });
  dateInput.addEventListener('input', () => {
    card.date = dateInput.value;
  });
  captions.forEach((input, i) => {
    input.addEventListener('input', () => {
      card.caption[i] = input.value;
    });
  });
  // Enter moves down the card like lines on paper: title → date → caption lines.
  const order = [titleInput, dateInput, ...captions];
  order.forEach((input, i) => {
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (order[i + 1]) order[i + 1].focus();
      else input.blur();
    });
  });

  // (A click that ends a drag of the row isn't a click on the card's buttons.)
  slot.querySelector('.card-image').addEventListener('click', () => {
    if (!dragMoved) openPicker({ kind: 'card', card, slot });
  });
  slot.querySelector('.card-reaction').addEventListener('click', (event) => {
    if (!dragMoved) openReactions(card, slot, event.currentTarget);
  });
  slot.querySelector('.card-menu-button').addEventListener('click', (event) => {
    if (!dragMoved) openCardMenu(card, slot, event.currentTarget);
  });
  slot.addEventListener('click', () => {
    if (dragMoved) return;
    const i = Number(slot.dataset.index);
    if (i !== selectedIndex) selectCard(i);
  });

  updateCardElement(card, slot);
  return slot;
}

function updateCardElement(card, slot) {
  const photo = slot.querySelector('.card-photo');
  photo.hidden = !card.image;
  if (card.image) photo.src = card.image;
  slot.querySelector('.card-image').classList.toggle('has-photo', !!card.image);
  slot.querySelector('.card-image-empty').hidden = !!card.image;
  slot.querySelector('.card-image').setAttribute('aria-label', card.image ? 'Change image' : 'Add an image');
  slot.querySelector('.card-reaction').setAttribute('aria-label', card.reaction === 'blank' ? 'Add a reaction' : `Reaction: ${card.reaction}`);
  slot.querySelector('.card-reaction img').src = `/assets/reaction-${card.reaction}.svg`;
}

function renderDeck() {
  track.replaceChildren(...cards.map(cardElement));
  layoutDeck();
}

function layoutDeck() {
  [...track.children].forEach((slot, i) => {
    const selected = i === selectedIndex;
    slot.dataset.index = String(i);
    slot.querySelector('.card-number').textContent = String(i + 1);
    slot.querySelector('.deck-card').setAttribute('aria-label', `Card ${i + 1}`);
    slot.classList.toggle('is-selected', selected);
    slot.setAttribute('aria-current', selected ? 'true' : 'false');
    // Only the selected card's fields take keyboard focus.
    slot.querySelectorAll('input, button').forEach((el) => {
      el.tabIndex = selected ? 0 : -1;
    });
  });
}

/** Scroll so card `i` (at its selected size) sits in the middle of the row. */
function scrollToCard(i, behavior = 'smooth') {
  const rowW = CARD_W * ROW_SCALE;
  const left = TRACK_PAD + i * (rowW + GAP);
  const w = i === selectedIndex ? CARD_W * SELECTED_SCALE : rowW;
  deck.scrollTo({ left: left + w / 2 - deck.clientWidth / 2, behavior: reducedMotion.matches ? 'auto' : behavior });
}

function selectCard(index) {
  selectedIndex = index < 0 ? -1 : Math.max(0, Math.min(cards.length - 1, index));
  closeReactions();
  closeCardMenu();
  layoutDeck();
  if (selectedIndex >= 0) scrollToCard(selectedIndex);
}

// Clicking the empty part of the row puts the selected card back.
deck.addEventListener('click', (event) => {
  if (!dragMoved && !event.target.closest('.deck-slot')) selectCard(-1);
});

// Wherever a pointer is pressed on the deck: if it's a press on a link or button
// inside a card, that card handles it; otherwise it can start a drag.
const emptyCard = () => ({ title: '', date: today(), caption: ['', '', ''], image: null, reaction: 'blank' });

// ⋮ menu: add / change / remove the image, duplicate, delete (as on the whiteboard keycard)
const cardMenu = document.querySelector('#kr-card-menu');
let menuTarget = null;

function openCardMenu(card, slot, button) {
  if (menuTarget?.card === card) {
    closeCardMenu();
    return;
  }
  closeReactions();
  menuTarget = { card, slot };
  cardMenu.querySelector('[data-card-action="image"]').textContent = card.image ? 'Change image' : 'Add image';
  cardMenu.querySelector('[data-card-action="remove-image"]').hidden = !card.image;
  cardMenu.hidden = false;
  const r = button.getBoundingClientRect();
  const w = cardMenu.offsetWidth;
  cardMenu.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w))}px`;
  cardMenu.style.top = `${r.bottom + 6}px`;
}

function closeCardMenu() {
  cardMenu.hidden = true;
  menuTarget = null;
}

cardMenu.querySelectorAll('[data-card-action]').forEach((item) => {
  item.addEventListener('click', () => {
    if (!menuTarget) return;
    const { card, slot } = menuTarget;
    const index = cards.indexOf(card);
    closeCardMenu();
    switch (item.dataset.cardAction) {
      case 'image':
        openPicker({ kind: 'card', card, slot });
        break;
      case 'remove-image':
        card.image = null;
        updateCardElement(card, slot);
        break;
      case 'duplicate':
        cards.splice(index + 1, 0, { ...card, caption: [...card.caption] });
        renderDeck();
        selectCard(index + 1);
        break;
      case 'delete':
        cards.splice(index, 1);
        if (!cards.length) cards.push(emptyCard()); // the deck always has a card to fill
        selectedIndex = -1;
        renderDeck();
        break;
      default:
        break;
    }
  });
});

document.addEventListener(
  'pointerdown',
  (event) => {
    if (menuTarget && !cardMenu.contains(event.target) && !event.target.closest('.card-menu-button')) closeCardMenu();
  },
  true,
);

// Add Card: a new blank card goes in after the selected one (or at the end), selected.
document.querySelector('#add-card').addEventListener('click', () => {
  const at = selectedIndex >= 0 ? selectedIndex + 1 : cards.length;
  cards.splice(at, 0, emptyCard());
  renderDeck();
  selectCard(at);
  setTimeout(() => track.children[at]?.querySelector('.card-title').focus({ preventScroll: true }), 380);
});

// Scroll by dragging with the mouse (or a finger / pen).
let drag = null; // { x, scrollLeft, id }
let dragMoved = false;
const stageScale = () => parseFloat(stage.style.getPropertyValue('--s')) || 1;

deck.addEventListener('pointerdown', (event) => {
  // Fields stay normal text fields (select text, place the caret).
  if (event.button !== 0 || event.target.closest('input')) return;
  drag = { x: event.clientX, scrollLeft: deck.scrollLeft, id: event.pointerId };
  dragMoved = false;
});

window.addEventListener('pointermove', (event) => {
  if (!drag || event.pointerId !== drag.id) return;
  const dx = (event.clientX - drag.x) / stageScale();
  if (!dragMoved && Math.abs(dx) < 6) return;
  if (!dragMoved) {
    dragMoved = true;
    deck.classList.add('is-dragging');
    try {
      deck.setPointerCapture(drag.id); // keep following outside the deck / window
    } catch {
      // synthetic events
    }
    closeReactions();
    closeCardMenu();
  }
  deck.scrollLeft = drag.scrollLeft - dx;
});

function endDrag(event) {
  if (!drag || event.pointerId !== drag.id) return;
  drag = null;
  deck.classList.remove('is-dragging');
  // The click that follows a drag shouldn't also select / open what's under the pointer.
  setTimeout(() => {
    dragMoved = false;
  }, 0);
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

// No image ghost / text selection while dragging.
deck.addEventListener('dragstart', (event) => event.preventDefault());

// A mouse wheel scrolls the row sideways (trackpads already scroll it natively).
deck.addEventListener(
  'wheel',
  (event) => {
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    deck.scrollLeft += event.deltaY;
  },
  { passive: false },
);

deck.addEventListener('scroll', () => {
  closeReactions();
  closeCardMenu();
});

window.addEventListener('keydown', (event) => {
  if (view() !== 'deck' || !photoPicker.hidden || !rewardEl.hidden) return;
  if (event.target instanceof Element && event.target.closest('input, [contenteditable]')) return;
  if (event.key === 'ArrowLeft') selectCard(selectedIndex <= 0 ? 0 : selectedIndex - 1);
  else if (event.key === 'ArrowRight') selectCard(selectedIndex + 1);
  else if (event.key === 'Escape') selectCard(-1);
});

layoutStage();
renderDeck();

// ---------------------------------------------------------------------------
// Complete Deck: the cards fly together into a stack, then the keyring loop
// assembles around them (Figma note on 2291:25654), and decorating begins.
// ---------------------------------------------------------------------------

const completeDeckButton = document.querySelector('#complete-deck');
let transitioning = false;

async function completeDeck() {
  if (transitioning) return;
  transitioning = true;
  completeDeckButton.disabled = true;
  selectCard(-1);
  if (!reducedMotion.matches) {
    const s = stageScale();
    const box = deck.getBoundingClientRect();
    const target = { x: box.left + box.width / 2, y: box.top + box.height * 0.55 };
    const animations = [...track.children].map((slot, i) => {
      const r = slot.getBoundingClientRect();
      const onScreen = r.right > box.left && r.left < box.right;
      if (!onScreen) return slot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
      const dx = (target.x - (r.left + r.width / 2)) / s;
      const dy = (target.y - (r.top + r.height / 2)) / s;
      const tilt = (i % 2 ? 1 : -1) * (2 + (i % 3) * 2);
      return slot.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) rotate(${tilt}deg) scale(0.92)`, opacity: 1, offset: 0.72 },
          { transform: `translate(${dx}px, ${dy}px) rotate(${tilt / 3}deg) scale(0.7)`, opacity: 0 },
        ],
        { duration: 900, delay: i * 55, easing: 'cubic-bezier(0.55, 0, 0.25, 1)', fill: 'forwards' },
      );
    });
    await Promise.all(animations.map((a) => a.finished));
    setView('cover');
    animations.forEach((a) => a.cancel());
    await assembleKeyring();
  } else {
    setView('cover');
  }
  completeDeckButton.disabled = false;
  transitioning = false;
}
completeDeckButton.addEventListener('click', completeDeck);

/** The tags drop into place, then the ring loop closes around them and the charm swings on. */
function assembleKeyring() {
  const keyringEl = document.querySelector('#keyring');
  const run = (el, from, options) => {
    const base = el.style.transform || 'none';
    const start = [base, from].filter((t) => t && t !== 'none').join(' ') || 'none';
    return el.animate(
      [
        { transform: start, opacity: 0 },
        { transform: base, opacity: 1 },
      ],
      { easing: 'cubic-bezier(0.34, 1.4, 0.5, 1)', fill: 'backwards', ...options },
    ).finished;
  };
  const tags = [...keyringEl.querySelectorAll('.tag')];
  const rings = [...keyringEl.querySelectorAll('.ring')];
  return Promise.all([
    ...tags.map((tag, i) => run(tag, 'translateY(70px)', { duration: 520, delay: i * 70 })),
    ...rings.map((ring) => run(ring, 'scale(0.2) rotate(-220deg)', { duration: 700, delay: 380 })),
    run(document.querySelector('#accessories'), 'translateY(-20px)', { duration: 500, delay: 760 }),
    run(parts.charm, 'translateY(-50px)', { duration: 620, delay: 820 }),
    run(document.querySelector('.charm-string'), '', { duration: 400, delay: 860, easing: 'ease-out' }),
  ]);
}

// ---------------------------------------------------------------------------
// Complete Keyring: a reward pops up, then the finished keyring.
// ---------------------------------------------------------------------------

const rewardEl = document.querySelector('#kr-reward');
let rewardTimer = 0;

function finishReward() {
  if (rewardEl.hidden) return;
  clearTimeout(rewardTimer);
  rewardEl.hidden = true;
  setView('complete');
}

document.querySelector('#complete-keyring').addEventListener('click', () => {
  select(null);
  closeAccessories();
  rewardEl.hidden = false;
  rewardTimer = setTimeout(finishReward, 2600);
});
rewardEl.addEventListener('click', finishReward);
window.addEventListener('keydown', (event) => {
  if (!rewardEl.hidden && (event.key === 'Escape' || event.key === 'Enter')) finishReward();
});

// ---------------------------------------------------------------------------
// Reactions
// ---------------------------------------------------------------------------

const reactions = document.querySelector('#kr-reactions');
let reactionTarget = null;

function openReactions(card, slot, button) {
  if (reactionTarget?.card === card) {
    closeReactions();
    return;
  }
  reactionTarget = { card, slot };
  reactions.hidden = false;
  reactions.querySelectorAll('button').forEach((b) => b.classList.toggle('is-current', b.dataset.reaction === card.reaction));
  const r = button.getBoundingClientRect();
  const w = reactions.offsetWidth;
  reactions.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w))}px`;
  reactions.style.top = `${r.bottom + 8}px`;
}

function closeReactions() {
  reactions.hidden = true;
  reactionTarget = null;
}

reactions.querySelectorAll('button').forEach((button) => {
  button.addEventListener('click', () => {
    if (!reactionTarget) return;
    reactionTarget.card.reaction = button.dataset.reaction;
    updateCardElement(reactionTarget.card, reactionTarget.slot);
    closeReactions();
  });
});

document.addEventListener(
  'pointerdown',
  (event) => {
    if (reactionTarget && !reactions.contains(event.target) && !event.target.closest('.card-reaction')) closeReactions();
  },
  true,
);

// ---------------------------------------------------------------------------
// Photo picker (shared by cards, the cover and the charm)
// ---------------------------------------------------------------------------

const LIBRARY = [
  { name: 'Knit top', src: `${ASSET}/library-top.png` },
  { name: 'Fish shirt', src: `${ASSET}/library-fish-shirt.png` },
  { name: 'Pink glitter', src: `${ASSET}/library-pink-glitter.png` },
  { name: 'Sewing materials', src: `${ASSET}/photo-gather.png` },
  { name: 'Finished patch', src: `${ASSET}/photo-finished.png` },
];
const GRID_TILES = 15;

const photoPicker = document.querySelector('#photo-picker');
const photoGrid = document.querySelector('#photo-grid');
const photoSearch = document.querySelector('#photo-search');
const photoFile = document.querySelector('#photo-file');
let pickerTarget = null;

function renderLibrary() {
  const query = photoSearch.value.trim().toLowerCase();
  const photos = LIBRARY.filter((p) => !query || p.name.toLowerCase().includes(query));
  const tiles = photos.map((photo) => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'photo-tile';
    tile.setAttribute('aria-label', photo.name);
    tile.innerHTML = `<img src="${photo.src}" alt="" />`;
    tile.addEventListener('click', () => choosePhoto(photo.src));
    return tile;
  });
  // First free tile imports from the device; the rest stay as empty slots.
  const importTile = document.createElement('button');
  importTile.type = 'button';
  importTile.className = 'photo-tile is-import';
  importTile.innerHTML = '<span aria-hidden="true">+</span><span>From device</span>';
  importTile.addEventListener('click', () => photoFile.click());
  tiles.push(importTile);
  while (tiles.length < GRID_TILES) {
    const empty = document.createElement('button');
    empty.type = 'button';
    empty.className = 'photo-tile';
    empty.disabled = true;
    empty.setAttribute('aria-hidden', 'true');
    tiles.push(empty);
  }
  photoGrid.replaceChildren(...tiles);
}

function openPicker(target) {
  pickerTarget = target;
  photoSearch.value = '';
  renderLibrary();
  photoPicker.hidden = false;
  photoPicker.querySelector('.photo-close').focus();
}

function closePicker() {
  photoPicker.hidden = true;
  pickerTarget = null;
}

function choosePhoto(src) {
  const target = pickerTarget;
  closePicker();
  if (!target) return;
  if (target.kind === 'card') {
    target.card.image = src;
    updateCardElement(target.card, target.slot);
  } else {
    setPartPhoto(target.part, src);
  }
}

photoSearch.addEventListener('input', renderLibrary);
document.querySelector('#photo-close').addEventListener('click', closePicker);
photoPicker.addEventListener('pointerdown', (event) => {
  if (event.target === photoPicker) closePicker();
});
photoFile.addEventListener('change', () => {
  const file = photoFile.files?.[0];
  photoFile.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    LIBRARY.unshift({ name: file.name, src: reader.result });
    choosePhoto(reader.result);
  };
  reader.readAsDataURL(file);
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !photoPicker.hidden) closePicker();
});

// ---------------------------------------------------------------------------
// Keyring: select the cover or the charm, then decorate it
// ---------------------------------------------------------------------------

const parts = {
  cover: document.querySelector('#cover'),
  charm: document.querySelector('#charm'),
};
const stringPath = document.querySelector('#charm-string');
let selected = null;

// Where the charm hangs. When the cover is being edited the charm swings aside
// (Figma 1399:20132) so the whole cover is reachable.
const CHARM_HOME = { cx: 571.8, cy: 433.6, rot: 30.24 };
const CHARM_ASIDE = { cx: 470, cy: 318, rot: -58 };
const RING_KNOT = { x: 712, y: 240 }; // where the string goes round the ring
const CHARM_HOLE = { x: 0.5, y: -78.5 }; // the charm's hole, from its centre
let charmPose = { ...CHARM_HOME };
let poseAnimation = 0;

function applyCharmPose(pose) {
  charmPose = pose;
  const el = parts.charm;
  el.style.left = `${pose.cx - 110.5}px`;
  el.style.top = `${pose.cy - 110.5}px`;
  el.style.transform = `rotate(${pose.rot}deg)`;
  // Dotted string: a narrow loop from the ring knot through the charm's hole.
  const a = (pose.rot * Math.PI) / 180;
  const hole = {
    x: pose.cx + CHARM_HOLE.x * Math.cos(a) - CHARM_HOLE.y * Math.sin(a),
    y: pose.cy + CHARM_HOLE.x * Math.sin(a) + CHARM_HOLE.y * Math.cos(a),
  };
  const mid = { x: (RING_KNOT.x + hole.x) / 2, y: (RING_KNOT.y + hole.y) / 2 };
  const len = Math.hypot(hole.x - RING_KNOT.x, hole.y - RING_KNOT.y) || 1;
  const n = { x: -(hole.y - RING_KNOT.y) / len, y: (hole.x - RING_KNOT.x) / len };
  const bulge = Math.min(26, len * 0.17);
  const c1 = { x: mid.x + n.x * bulge, y: mid.y + n.y * bulge };
  const c2 = { x: mid.x - n.x * bulge, y: mid.y - n.y * bulge };
  stringPath.setAttribute(
    'd',
    `M${RING_KNOT.x} ${RING_KNOT.y}Q${c1.x} ${c1.y} ${hole.x} ${hole.y}Q${c2.x} ${c2.y} ${RING_KNOT.x} ${RING_KNOT.y}`,
  );
}

/** Swing the charm to a pose, with a little overshoot like it's hanging. */
function swingCharm(to) {
  cancelAnimationFrame(poseAnimation);
  if (reducedMotion.matches) {
    applyCharmPose(to);
    return;
  }
  const from = { ...charmPose };
  const start = performance.now();
  const duration = 520;
  const ease = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; // easeOutBack
  const step = (now) => {
    // (a frame's timestamp can be slightly before `start`)
    const t = Math.min(1, Math.max(0, (now - start) / duration));
    const k = ease(t);
    applyCharmPose({
      cx: from.cx + (to.cx - from.cx) * k,
      cy: from.cy + (to.cy - from.cy) * k,
      rot: from.rot + (to.rot - from.rot) * k,
    });
    if (t < 1) poseAnimation = requestAnimationFrame(step);
  };
  poseAnimation = requestAnimationFrame(step);
}

function select(part) {
  selected = part;
  if (part) selectAccessory(null);
  Object.entries(parts).forEach(([name, el]) => {
    el.classList.toggle('is-selected', name === part);
    el.setAttribute('aria-pressed', String(name === part));
  });
  const target = part === 'cover' ? CHARM_ASIDE : CHARM_HOME;
  if (target.cx !== charmPose.cx || target.rot !== charmPose.rot) swingCharm(target);
}

applyCharmPose(CHARM_HOME);

// Clicking empty space deselects.
document.querySelector('#keyring-scene').addEventListener('pointerdown', (event) => {
  if (view() !== 'cover') return;
  if (!event.target.closest('.accessory, #acc-frame')) selectAccessory(null);
  if (!event.target.closest('.editable, .accessory, #acc-frame')) select(null);
});

Object.entries(parts).forEach(([name, el]) => {
  el.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      select(name);
    }
  });
});

function setPartPhoto(part, src) {
  const el = parts[part];
  const photo = el.querySelector('.part-photo');
  photo.src = src;
  photo.hidden = false;
  el.classList.add('has-photo');
  select(part);
}

// ---------------------------------------------------------------------------
// Drawing (pencil / eraser) on the selected part. The canvas sits inside the
// rotated part, so pointer offsetX/offsetY are already in the part's own space.
// ---------------------------------------------------------------------------

const brush = { tool: 'pencil', size: 6, color: '#FFFFFF' };
const CANVAS_SCALE = 2;
let stroke = null;

Object.entries(parts).forEach(([name, el]) => {
  const canvas = el.querySelector('.part-canvas');
  const ctx = canvas.getContext('2d');

  canvas.addEventListener('pointerdown', (event) => {
    if (view() !== 'cover' || event.button !== 0) return;
    // The charm's empty dashed slot is a button: click it to add a photo.
    if (name === 'charm' && !el.classList.contains('has-photo') && brush.tool !== 'eraser' && inCharmSlot(event)) {
      event.preventDefault();
      select('charm');
      openPicker({ kind: 'part', part: 'charm' });
      return;
    }
    if (selected !== name) {
      select(name); // first click selects ("click to edit")
      return;
    }
    if (brush.tool !== 'pencil' && brush.tool !== 'eraser') return;
    event.preventDefault();
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // synthetic events
    }
    stroke = { canvas, ctx, last: { x: event.offsetX, y: event.offsetY } };
    drawSegment(stroke.last, stroke.last);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!stroke || stroke.canvas !== canvas) return;
    const p = { x: event.offsetX, y: event.offsetY };
    drawSegment(stroke.last, p);
    stroke.last = p;
  });

  const end = () => {
    if (stroke?.canvas === canvas) stroke = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
});

/** Is the pointer over the charm's photo slot (153×129 at 38, 65 in the charm's art)? */
function inCharmSlot(event) {
  return event.offsetX >= 38 && event.offsetX <= 191 && event.offsetY >= 65 && event.offsetY <= 194;
}

function drawSegment(a, b) {
  const { ctx } = stroke;
  ctx.save();
  ctx.scale(CANVAS_SCALE, CANVAS_SCALE);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (brush.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = brush.size * 3;
    ctx.strokeStyle = '#000';
  } else {
    ctx.lineWidth = brush.size;
    ctx.strokeStyle = brush.color;
  }
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x + 0.01, b.y);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Tool bar + brush selection
// ---------------------------------------------------------------------------

const toolButtons = [...document.querySelectorAll('.kr-toolbar [data-tool]')];
function setTool(tool) {
  brush.tool = tool;
  stage.dataset.tool = tool;
  toolButtons.forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
}
toolButtons.forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
setTool('pencil');

// Image: onto the selected part (the charm if nothing is selected — it has the "Image" slot).
document.querySelector('#tool-image').addEventListener('click', () => {
  openPicker({ kind: 'part', part: selected || 'charm' });
});

function setRadio(buttons, active) {
  buttons.forEach((b) => {
    b.classList.toggle('active', b === active);
    b.setAttribute('aria-checked', String(b === active));
  });
}

const sizeButtons = [...document.querySelectorAll('.kr-sizes [data-size]')];
sizeButtons.forEach((b) =>
  b.addEventListener('click', () => {
    brush.size = Number(b.dataset.size);
    setRadio(sizeButtons, b);
  }),
);

const swatches = [...document.querySelectorAll('.kr-swatch')];
swatches.forEach((b) =>
  b.addEventListener('click', () => {
    brush.color = b.dataset.color;
    setRadio(swatches, b);
    if (brush.tool === 'eraser') setTool('pencil'); // picking a colour means drawing
  }),
);
setRadio(swatches, swatches.find((b) => b.dataset.color === brush.color));

// ---------------------------------------------------------------------------
// Accessories (knick-knacks): ribbons / tassel / petals / bow, hung through the
// tags' hole. Click one to select it: drag to move, round handle to rotate
// (Shift snaps to 15°), corners to resize, the tiny x (or Delete) to remove.
// ---------------------------------------------------------------------------

const accessoryButton = document.querySelector('#tool-accessories');
const accessoryPanel = document.querySelector('#accessory-panel');
const accessoryList = document.querySelector('#accessory-list');
const accessoryLayer = document.querySelector('#accessories');
const KNOT = { x: 723, y: 300 }; // the tags' hole, where the keyring threads through

const ACCESSORIES = {
  // Two long ribbons, like the finished keyring (Figma 1399:20221)
  ribbons: {
    w: 120,
    h: 390,
    anchor: 'top',
    svg: (c) =>
      `<svg viewBox="0 0 120 390"><rect x="47" y="0" width="16" height="385" fill="${c}" transform="rotate(-7 55 0)"/><rect x="58" y="0" width="16" height="380" fill="${c}" transform="rotate(4 66 0)"/></svg>`,
  },
  tassel: {
    w: 40,
    h: 183,
    anchor: 'top',
    svg: (c) =>
      `<svg viewBox="0 0 24.1964 110.689"><path d="M14.2702 0.688568C7.96699 46.023 1.41573 75.0919 7.27022 105.689H14.2702C22.7014 81.5499 18.6727 50.4955 14.2702 0.688568Z" stroke-width="10" stroke="${c}" fill="${c}"/></svg>`,
  },
  petals: {
    w: 111,
    h: 103,
    anchor: 'top',
    svg: (c) =>
      `<svg viewBox="0 0 79 73.3639"><path d="M39.1219 7.36458L35.9038 11.6901M39.1219 7.36458C39.1219 7.36458 73.6163 38.074 73.976 53.2146C74.3358 68.3552 70.7226 70.984 57.6614 66.1911C44.6001 61.3982 39.1219 7.36458 39.1219 7.36458ZM35.9038 11.6901C35.9038 11.6901 4.37545 40.1297 5.00942 53.2146C5.6434 66.2996 6.50424 74.2669 20.5825 60.1354C34.6608 46.0039 35.9038 11.6901 35.9038 11.6901Z" stroke-width="10" stroke="${c}" fill="none"/></svg>`,
  },
  bow: {
    w: 112,
    h: 81,
    anchor: 'centre',
    svg: (c) =>
      `<svg viewBox="0 0 79.6801 57.7889"><path d="M39.7634 30.9485C39.7634 30.9485 19.4126 -7.09649 10.7486 8.04211C2.0846 23.1807 0.947738 32.0839 10.7486 49.2736C20.5495 66.4633 39.7634 30.9485 39.7634 30.9485Z" fill="${c}"/><path d="M69.5417 8.04211C62.1992 -8.97978 39.7634 30.9485 39.7634 30.9485C39.7634 30.9485 60.0946 64.1956 69.5417 49.2736C78.9888 34.3516 76.8841 25.064 69.5417 8.04211Z" fill="${c}"/></svg>`,
  },
};
const SWAY = [-9, 7, -15, 13, -3];
const ACC_MIN_SCALE = 0.3;
const ACC_MAX_SCALE = 3;
const ACC_PAD = 8; // frame padding around the knick-knack
const ROTATE_SNAP = 15;
let hungCount = 0;
const hung = []; // { el, type, x, y (centre), w, h, rot (deg), scale }
let accSelected = null;
let accGesture = null;

const accFrame = document.querySelector('#acc-frame');

/** Pointer position in the keyring scene's own (artboard) coordinates. */
function scenePoint(event) {
  const r = accessoryLayer.getBoundingClientRect();
  const s = stageScale();
  return { x: (event.clientX - r.left) / s, y: (event.clientY - r.top) / s };
}

function placeAccessory(a) {
  a.el.style.left = `${a.x - a.w / 2}px`;
  a.el.style.top = `${a.y - a.h / 2}px`;
  a.el.style.transform = `rotate(${a.rot}deg) scale(${a.scale})`;
  if (a === accSelected) placeAccFrame();
}

function placeAccFrame() {
  const a = accSelected;
  if (!a) {
    accFrame.hidden = true;
    return;
  }
  const w = a.w * a.scale + ACC_PAD * 2;
  const h = a.h * a.scale + ACC_PAD * 2;
  Object.assign(accFrame.style, {
    left: `${a.x - w / 2}px`,
    top: `${a.y - h / 2}px`,
    width: `${w}px`,
    height: `${h}px`,
    transform: `rotate(${a.rot}deg)`,
  });
  accFrame.style.setProperty('--rot', `${a.rot}deg`); // the x stays upright
  accFrame.hidden = false;
}

function selectAccessory(a) {
  accSelected = a;
  hung.forEach((item) => item.el.classList.toggle('is-selected', item === a));
  placeAccFrame();
}

function removeAccessory(a) {
  const i = hung.indexOf(a);
  if (i >= 0) hung.splice(i, 1);
  a.el.remove();
  if (accSelected === a) selectAccessory(null);
}

function addAccessory(type) {
  const spec = ACCESSORIES[type];
  // Dark when the colour is white, so it doesn't vanish against the tags.
  const color = brush.color.toUpperCase() === '#FFFFFF' ? '#FF6161' : brush.color;
  const el = document.createElement('div');
  el.className = 'accessory';
  el.dataset.accessory = type;
  el.style.width = `${spec.w}px`;
  el.style.height = `${spec.h}px`;
  el.innerHTML = spec.svg(color);
  const rot = SWAY[hungCount++ % SWAY.length];
  // Hung from its top through the tags' hole (the bow sits on the hole).
  const a = { el, type, w: spec.w, h: spec.h, rot, scale: 1, x: KNOT.x, y: KNOT.y };
  if (spec.anchor === 'top') {
    const t = (rot * Math.PI) / 180;
    a.x = KNOT.x - Math.sin(t) * (spec.h / 2);
    a.y = KNOT.y + Math.cos(t) * (spec.h / 2);
  }
  hung.push(a);
  accessoryLayer.append(el);
  placeAccessory(a);
  select(null);
  selectAccessory(a);

  el.addEventListener('pointerdown', (event) => {
    if (view() !== 'cover' || event.button !== 0) return;
    event.stopPropagation();
    if (brush.tool === 'eraser') {
      removeAccessory(a); // the eraser takes it off in one click
      return;
    }
    select(null);
    selectAccessory(a);
    startAccGesture(event, 'move');
  });
}

function startAccGesture(event, mode) {
  const a = accSelected;
  if (!a) return;
  event.preventDefault();
  const p = scenePoint(event);
  accGesture = {
    mode,
    id: event.pointerId,
    start: p,
    x: a.x,
    y: a.y,
    rot: a.rot,
    scale: a.scale,
    startAngle: Math.atan2(p.y - a.y, p.x - a.x),
    startDist: Math.max(1, Math.hypot(p.x - a.x, p.y - a.y)),
  };
  try {
    event.target.setPointerCapture(event.pointerId);
  } catch {
    // synthetic events
  }
}

accFrame.querySelectorAll('[data-acc-handle]').forEach((handle) => {
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    startAccGesture(event, handle.dataset.accHandle);
  });
});

window.addEventListener('pointermove', (event) => {
  const g = accGesture;
  const a = accSelected;
  if (!g || !a || event.pointerId !== g.id) return;
  const p = scenePoint(event);
  if (g.mode === 'move') {
    a.x = g.x + p.x - g.start.x;
    a.y = g.y + p.y - g.start.y;
  } else if (g.mode === 'rotate') {
    let rot = g.rot + ((Math.atan2(p.y - a.y, p.x - a.x) - g.startAngle) * 180) / Math.PI;
    if (event.shiftKey) rot = Math.round(rot / ROTATE_SNAP) * ROTATE_SNAP;
    a.rot = rot;
  } else {
    const ratio = Math.hypot(p.x - a.x, p.y - a.y) / g.startDist;
    a.scale = Math.min(ACC_MAX_SCALE, Math.max(ACC_MIN_SCALE, g.scale * ratio));
  }
  placeAccessory(a);
});

const endAccGesture = (event) => {
  if (accGesture && event.pointerId === accGesture.id) accGesture = null;
};
window.addEventListener('pointerup', endAccGesture);
window.addEventListener('pointercancel', endAccGesture);

document.querySelector('#acc-delete').addEventListener('click', () => {
  if (accSelected) removeAccessory(accSelected);
});

window.addEventListener('keydown', (event) => {
  if (view() !== 'cover' || !accSelected || !photoPicker.hidden) return;
  if (event.target instanceof Element && event.target.closest('input, [contenteditable]')) return;
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    removeAccessory(accSelected);
  } else if (event.key === 'Escape') {
    selectAccessory(null);
  }
});

function closeAccessories() {
  accessoryPanel.hidden = true;
  accessoryButton.classList.remove('active');
  accessoryButton.setAttribute('aria-expanded', 'false');
}

accessoryButton.addEventListener('click', () => {
  const open = accessoryPanel.hidden;
  accessoryPanel.hidden = !open;
  accessoryButton.classList.toggle('active', open);
  accessoryButton.setAttribute('aria-expanded', String(open));
  updateAccessoryScroll();
});

accessoryList.querySelectorAll('[data-accessory]').forEach((tile) => {
  tile.addEventListener('click', () => addAccessory(tile.dataset.accessory));
});

const scrollButtons = [...accessoryPanel.querySelectorAll('[data-scroll]')];
function updateAccessoryScroll() {
  const max = accessoryList.scrollHeight - accessoryList.clientHeight;
  scrollButtons[0].disabled = accessoryList.scrollTop <= 0;
  scrollButtons[1].disabled = accessoryList.scrollTop >= max - 1;
}
scrollButtons.forEach((b) =>
  b.addEventListener('click', () => {
    accessoryList.scrollBy({ top: Number(b.dataset.scroll) * 168 });
    setTimeout(updateAccessoryScroll, 350);
  }),
);

window.addEventListener('keydown', (event) => {
  if (view() !== 'cover' || !photoPicker.hidden || event.key !== 'Escape') return;
  if (!accessoryPanel.hidden) closeAccessories();
  else select(null);
});

setView('deck');
