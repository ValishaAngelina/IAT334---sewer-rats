
/*
 * Whiteboard model
 * ----------------
 * Everything on the board is kept as a list of objects (back → front):
 *   stroke: { id, type: 'stroke', points: [{x, y}], color, width }
 *   image:  { id, type: 'image', assetId, x, y, w, h, flipped }
 *   measure: { id, type: 'measure', points, width, name, value } (draft mode only:
 *            a measuring line drawn with the pen or along the curved ruler)
 * The canvas is fully re-rendered from that list, which is what makes
 * undo/redo, layering, mirroring, duplicating, lasso selection and the
 * partial eraser possible. Image pixels live in `imageAssets` (keyed by
 * assetId) so history snapshots stay small.
 */

const canvas = document.querySelector('#drawing-canvas');
const ctx = canvas.getContext('2d');
const workspace = document.querySelector('#drawing-workspace');

// Zoom / pan: board (world) coordinates → canvas pixels are  screen = world × k + (x, y).
const view = { x: 0, y: 0, k: 1 };
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 4;
const toScreen = (p) => ({ x: p.x * view.k + view.x, y: p.y * view.k + view.y });
const toWorld = (p) => ({ x: (p.x - view.x) / view.k, y: (p.y - view.y) / view.k });
const leftToolbar = document.querySelector('.left-toolbar');

const POINT_SPACING = 2; // px between stored points; keeps the eraser precise
const DUPLICATE_OFFSET = 24;
const SELECTION_PADDING = 8;
const ACCENT = '#539eff';
const HISTORY_LIMIT = 200;
const MAX_IMAGE_SIZE = 320;

// Size presets for the Brush / Eraser popups (thin · medium · thick).
const BRUSH_WIDTHS = { thin: 2, medium: 4, thick: 8 };
const ERASER_RADII = { thin: 6, medium: 12, thick: 24 };

const brush = { size: 'medium', color: '#242424' };
// Measuring lines (draft mode pen): always blue until a value is entered, then dark grey.
const MEASURE_WIDTHS = { thin: 1.5, medium: 2.5, thick: 4 };
const MEASURE_DEFINED = '#494949';
let measureSize = 'medium';
let eraserSize = 'medium';
const eraserRadius = () => ERASER_RADII[eraserSize];

// Items added from the Buttons / Fabric swatches popups, at their Figma sizes.
// Placed items are image objects whose assetId is the key below.
// `cover`: the photo is centre-cropped to the w × h shape (like CSS object-fit: cover).
const STAMPS = {
  button: { src: 'assets/stamp-button.svg', w: 30, h: 30 }, // old grey button, kept for boards that already have it
  // Sewing buttons (Figma 2614:22379, 22377, 22388, 22376, 22382), same size as the old button
  'button-pink': { src: 'assets/buttons/button-pink.png', w: 30, h: 30, cover: true },
  'button-black': { src: 'assets/buttons/button-black.png', w: 30, h: 30, cover: true },
  'button-blue': { src: 'assets/buttons/button-blue.png', w: 30, h: 30, cover: true },
  'button-green': { src: 'assets/buttons/button-green.png', w: 30, h: 30, cover: true },
  'button-white': { src: 'assets/buttons/button-white.png', w: 30, h: 30, cover: true },
  'fabric-herringbone': { src: 'assets/fabric-herringbone.png', w: 259.412, h: 389.495 },
  'fabric-pink': { src: 'assets/fabric-pink.png', w: 325.534, h: 311.528 },
  // More swatches (Figma 2614:22396 denim, 2614:22393 cream, 2614:22391 rust)
  'fabric-denim': { src: 'assets/fabric-denim.png', w: 259.412, h: 389.495 },
  'fabric-cream': { src: 'assets/fabric-cream.png', w: 325.534, h: 311.528 },
  'fabric-rust': { src: 'assets/fabric-rust.png', w: 325.534, h: 311.528 },
};

// Sticky note (Figma "Sticky Note": 264×264, radius 4, Delight Light 18 / tracking 0.36,
// text inset 8.58% left, 8.22% top, 11.4% right).
const NOTE_SIZE = 264;
const NOTE_INSET = { left: 0.0858, top: 0.0822, right: 0.114 };
const NOTE_FONT = '300 18px "Delight", "Trebuchet MS", Arial, sans-serif';
const NOTE_LINE_HEIGHT = 22;
const NOTE_PLACEHOLDER = 'Type anything here';
const noteTextColor = (o) => (o.color.toUpperCase() === '#FBFBFB' ? '#494949' : '#FBFBFB');

// Keycard (Figma "card" 1375:27433). All layout numbers are in the card's
// own design space (346×642); the card is drawn scaled to its current size.
const CARD = {
  w: 346,
  h: 642,
  bg: { x: -4, y: 0, w: 354, h: 650 }, // tag artwork incl. its drop shadow
  font: '"Delight", "Trebuchet MS", Arial, sans-serif',
  title: { x: 20, y: 98, w: 246, h: 40 },
  menu: { x: 294, y: 98, w: 32, h: 32 },
  date: { x: 20, y: 138, w: 306, h: 23 },
  image: { x: 20, y: 179, w: 306, h: 286, r: 8 },
  imageIcon: { cx: 173, cy: 314.4, w: 96.57, h: 80.475 }, // 24×20 icon at the instance's 4.02× scale
  imageLabel: { cx: 173, y: 363.98 },
  caption: { x: 20, y: 483, w: 306, h: 85, rows: [483, 514, 545], rowH: 23 },
  number: { x: 20, y: 586 },
  reaction: { x: 294, y: 586, w: 32, h: 32 },
};
const CARD_PLACEHOLDER = { title: 'Title', date: 'Date', caption: 'Feel free to add a caption here' };
const REACTIONS = ['happy', 'sad', 'unsure', 'frustrated', 'inlove', 'blank'];

const cardArt = {};
[
  ['bg', 'assets/card-tag.svg'],
  ['imageIcon', 'assets/ad28ee96-046c-475a-9748-9148ce9d0d63.svg'],
  ['menu', 'assets/card-ellipsis.svg'],
  ['captionLine', 'assets/card-caption-line.svg'],
  ...REACTIONS.map((r) => [`reaction-${r}`, `assets/reaction-${r}.svg`]),
].forEach(([key, src]) => {
  const img = new Image();
  img.onload = () => render();
  img.src = src;
  cardArt[key] = img;
});

const todayLabel = () =>
  new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

// Tools that actually do something on the canvas.
const DRAW_TOOLS = new Set(['pencil', 'pen', 'ruler']);
const isDraft = () => workspace.dataset.mode === 'draft';
// Measuring lines only exist in draft mode; elsewhere they're hidden and untouchable.
const isVisible = (o) => o.type !== 'measure' || isDraft();

let objects = [];
let selectedIds = new Set();
let activeTool = 'pencil';
let nextId = 1;

const imageAssets = new Map(); // assetId → HTMLImageElement
// Where each photo came from, so a saved board can load it again. Photos from
// the device (blob: URLs) are copied into a smaller JPEG, since blob URLs
// only last until the page closes.
const assetSrc = new Map(); // assetId → URL or data URL
function rememberAsset(assetId, img) {
  const src = img.currentSrc || img.src;
  if (!src.startsWith('blob:')) { assetSrc.set(assetId, src); return; }
  const s = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s);
  c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  assetSrc.set(assetId, c.toDataURL('image/jpeg', 0.8));
}
let nextAssetId = 1;

// Stamp artwork is loaded up front and shared by every placed stamp
// (placed stamps are image objects whose assetId is the stamp key).
Object.entries(STAMPS).forEach(([key, spec]) => {
  const img = new Image();
  img.onload = () => {
    // Cropped (and shrunk, so big photos stay quick to draw) once, when it loads
    if (spec.cover) imageAssets.set(key, coverCrop(img, spec.w / spec.h));
    render();
  };
  img.src = spec.src;
  if (!spec.cover) imageAssets.set(key, img);
});

/** The middle of `img` cut to the given width / height ratio, at most 240px wide. */
function coverCrop(img, aspect) {
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  let sw = nw;
  let sh = nh;
  if (nw / nh > aspect) sw = nh * aspect;
  else sh = nw / aspect;
  const c = document.createElement('canvas');
  c.width = Math.round(Math.min(sw, 240));
  c.height = Math.round(c.width / aspect);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, (nw - sw) / 2, (nh - sh) / 2, sw, sh, 0, 0, c.width, c.height);
  return c;
}

let editingNoteId = null; // sticky note whose text is open in the editor
let editingCardField = null; // { id, field } of the keycard field being edited

// Pointer-gesture state
let gesture = null; // { type: 'draw' | 'erase' | 'lasso' | 'move' | 'resize' | 'rotate' | 'ruler-*', ... }
let hoverPoint = null;

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Append `p` to `points`, inserting intermediate points so spacing ≤ POINT_SPACING. */
function appendResampled(points, p) {
  const last = points[points.length - 1];
  if (!last) {
    points.push({ x: p.x, y: p.y });
    return;
  }
  const d = dist(last, p);
  if (d < POINT_SPACING) return;
  const steps = Math.ceil(d / POINT_SPACING);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    points.push({ x: last.x + (p.x - last.x) * t, y: last.y + (p.y - last.y) * t });
  }
}

function resampleLine(a, b) {
  const points = [{ x: a.x, y: a.y }];
  appendResampled(points, b);
  return points;
}

function pointInPolygon(p, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function inRect(p, r) {
  return r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

// Images, stamps, sticky notes and keycards are rectangles that can be rotated
// about their centre (`rotation`, radians). Strokes are rotated by moving their points.
const isRect = (o) => o.type !== 'stroke' && o.type !== 'measure';

function rotatePoint(p, c, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
}

const rectCenter = (o) => ({ x: o.x + o.w / 2, y: o.y + o.h / 2 });

/** The four corners of a (possibly rotated) rectangle object. */
function rectCorners(o) {
  const c = rectCenter(o);
  const r = o.rotation || 0;
  return [
    { x: o.x, y: o.y },
    { x: o.x + o.w, y: o.y },
    { x: o.x + o.w, y: o.y + o.h },
    { x: o.x, y: o.y + o.h },
  ].map((p) => rotatePoint(p, c, r));
}

/** A board point expressed in a rect object's own unrotated frame. */
function toRectLocal(o, p) {
  return o.rotation ? rotatePoint(p, rectCenter(o), -o.rotation) : p;
}

/** Is `p` inside a rect object (honouring its rotation)? */
function inObject(o, p) {
  return inRect(toRectLocal(o, p), o);
}

function objectBounds(o) {
  if (isRect(o)) {
    if (!o.rotation) return { x: o.x, y: o.y, w: o.w, h: o.h };
    const pts = rectCorners(o);
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const half = o.width / 2;
  o.points.forEach((p) => {
    minX = Math.min(minX, p.x - half);
    minY = Math.min(minY, p.y - half);
    maxX = Math.max(maxX, p.x + half);
    maxY = Math.max(maxY, p.y + half);
  });
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function boundsOf(list) {
  if (!list.length) return null;
  const all = list.map(objectBounds);
  const x = Math.min(...all.map((b) => b.x));
  const y = Math.min(...all.map((b) => b.y));
  const right = Math.max(...all.map((b) => b.x + b.w));
  const bottom = Math.max(...all.map((b) => b.y + b.h));
  return { x, y, w: right - x, h: bottom - y };
}

function selectedObjects() {
  return objects.filter((o) => selectedIds.has(o.id));
}

/*
 * Selection frame: the dashed box with its handles, as { cx, cy, w, h, rot }
 * (content size, without padding). A single rotated shape gets a box that
 * turns with it; anything else gets an upright box around everything.
 */
function selectionFrame() {
  if (gesture?.type === 'rotate') {
    return { ...gesture.frame, rot: gesture.frame.rot + gesture.delta };
  }
  const sel = selectedObjects();
  if (!sel.length) return null;
  if (sel.length === 1 && isRect(sel[0])) {
    const o = sel[0];
    const c = rectCenter(o);
    return { cx: c.x, cy: c.y, w: o.w, h: o.h, rot: o.rotation || 0 };
  }
  const b = boundsOf(sel);
  return { cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: b.w, h: b.h, rot: 0 };
}

const frameAxes = (f) => ({
  u: { x: Math.cos(f.rot), y: Math.sin(f.rot) },
  v: { x: -Math.sin(f.rot), y: Math.cos(f.rot) },
});

/** Point on the frame: sx/sy in [-1, 1] across its width/height, plus padding. */
function framePoint(f, sx, sy, pad = SELECTION_PADDING) {
  const { u, v } = frameAxes(f);
  const ax = sx * (f.w / 2 + pad);
  const ay = sy * (f.h / 2 + pad);
  return { x: f.cx + u.x * ax + v.x * ay, y: f.cy + u.y * ax + v.y * ay };
}

function inFrame(f, p, pad = SELECTION_PADDING) {
  if (!f) return false;
  const { u, v } = frameAxes(f);
  const dx = p.x - f.cx;
  const dy = p.y - f.cy;
  return (
    Math.abs(dx * u.x + dy * u.y) <= f.w / 2 + pad && Math.abs(dx * v.x + dy * v.y) <= f.h / 2 + pad
  );
}

function translated(o, dx, dy) {
  if (isRect(o)) return { ...o, x: o.x + dx, y: o.y + dy };
  return { ...o, points: o.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
}

/** Rotate an object by `angle` about the point `c`. */
function rotated(o, c, angle) {
  if (isRect(o)) {
    const nc = rotatePoint(rectCenter(o), c, angle);
    return { ...o, x: nc.x - o.w / 2, y: nc.y - o.h / 2, rotation: (o.rotation || 0) + angle };
  }
  return { ...o, points: o.points.map((p) => rotatePoint(p, c, angle)) };
}

/** Mirror horizontally around the vertical line x = cx. Note/card text stays readable. */
function mirrored(o, cx) {
  if (isRect(o)) {
    const out = { ...o, x: 2 * cx - (o.x + o.w), rotation: -(o.rotation || 0) };
    if (o.type === 'image') out.flipped = !o.flipped;
    return out;
  }
  return { ...o, points: o.points.map((p) => ({ x: 2 * cx - p.x, y: p.y })) };
}

/** Lasso hit test: any part of the object inside the loop selects it. */
function hitByLasso(o, path) {
  if (isRect(o)) {
    const samples = [...rectCorners(o), rectCenter(o)];
    return samples.some((p) => pointInPolygon(p, path)) || path.some((p) => inObject(o, p));
  }
  return o.points.some((p) => pointInPolygon(p, path));
}

function makeStroke(points, color = brush.color, width = BRUSH_WIDTHS[brush.size]) {
  return { id: nextId++, type: 'stroke', points, color, width };
}

function makeMeasure(points) {
  return { id: nextId++, type: 'measure', points, color: ACCENT, width: MEASURE_WIDTHS[measureSize], name: '', value: '' };
}

// ---------------------------------------------------------------------------
// History (undo / redo)
// ---------------------------------------------------------------------------

let history = [];
let historyIndex = -1;

function commit() {
  history = history.slice(0, historyIndex + 1);
  history.push(JSON.stringify(objects));
  if (history.length > HISTORY_LIMIT) history.shift();
  historyIndex = history.length - 1;
  updateToolbar();
  boardChanged(); // saves the board (see "Saving draft boards" at the end)
}

function pruneSelection() {
  const ids = new Set(objects.map((o) => o.id));
  selectedIds = new Set([...selectedIds].filter((id) => ids.has(id)));
}

function restore(index) {
  closeMeasureEditor({ cancel: true });
  historyIndex = index;
  objects = JSON.parse(history[index]);
  nextId = objects.reduce((max, o) => Math.max(max, o.id), 0) + 1;
  pruneSelection();
  render();
  updateToolbar();
}

function undo() {
  if (historyIndex > 0) restore(historyIndex - 1);
}

function redo() {
  if (historyIndex < history.length - 1) restore(historyIndex + 1);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(canvas.clientWidth * ratio);
  canvas.height = Math.round(canvas.clientHeight * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  render();
}

function drawStroke(stroke) {
  const p = stroke.points;
  if (!p.length) return;
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (p.length === 1) {
    ctx.beginPath();
    ctx.arc(p[0].x, p[0].y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Smooth the polyline with quadratic curves through segment midpoints.
  ctx.beginPath();
  ctx.moveTo(p[0].x, p[0].y);
  for (let i = 1; i < p.length - 1; i += 1) {
    const mx = (p[i].x + p[i + 1].x) / 2;
    const my = (p[i].y + p[i + 1].y) / 2;
    ctx.quadraticCurveTo(p[i].x, p[i].y, mx, my);
  }
  const last = p[p.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function drawImageObject(o) {
  const img = imageAssets.get(o.assetId);
  if (!img) return;
  ctx.save();
  if (o.flipped) {
    ctx.translate(o.x + o.w, o.y);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0, o.w, o.h);
  } else {
    ctx.drawImage(img, o.x, o.y, o.w, o.h);
  }
  ctx.restore();
}

/** Split text into lines that fit `maxWidth`, honouring explicit newlines. */
function wrapText(text, maxWidth) {
  const lines = [];
  text.split('\n').forEach((paragraph) => {
    let line = '';
    paragraph.split(/(\s+)/).forEach((word) => {
      const candidate = line + word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line.trimEnd());
        line = word.trimStart();
      } else {
        line = candidate;
      }
    });
    lines.push(line);
  });
  return lines;
}

function noteTextBox(o) {
  const left = o.w * NOTE_INSET.left;
  const top = o.h * NOTE_INSET.top;
  const right = o.w * NOTE_INSET.right;
  return { left, top, right, width: o.w - left - right };
}

function drawNote(o) {
  ctx.save();
  ctx.fillStyle = o.color;
  ctx.beginPath();
  ctx.roundRect(o.x, o.y, o.w, o.h, 4);
  ctx.fill();
  if (o.color.toUpperCase() === '#FBFBFB') {
    // White would vanish on the board; give it the #DADADA border from the colour picker.
    ctx.strokeStyle = '#DADADA';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(o.x + 0.5, o.y + 0.5, o.w - 1, o.h - 1, 4);
    ctx.stroke();
  }

  if (o.id !== editingNoteId) {
    const box = noteTextBox(o);
    ctx.beginPath();
    ctx.rect(o.x, o.y, o.w, o.h);
    ctx.clip();
    ctx.font = NOTE_FONT;
    ctx.letterSpacing = '0.36px';
    ctx.fillStyle = noteTextColor(o);
    ctx.textBaseline = 'top';
    if (!o.text) ctx.globalAlpha = 0.7; // placeholder
    wrapText(o.text || NOTE_PLACEHOLDER, box.width).forEach((line, i) => {
      ctx.fillText(line, o.x + box.left, o.y + box.top + i * NOTE_LINE_HEIGHT);
    });
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Keycard drawing
// ---------------------------------------------------------------------------

function cardFont(weight, size) {
  return `${weight} ${size}px ${CARD.font}`;
}

/** Draw text, shortening it with "…" so it fits `maxWidth`. */
function fitText(text, x, y, maxWidth) {
  let t = text;
  if (ctx.measureText(t).width > maxWidth) {
    while (t.length && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
    t = `${t}…`;
  }
  ctx.fillText(t, x, y);
}

function drawCardImage(o) {
  const a = CARD.image;
  const img = o.imageAssetId != null ? imageAssets.get(o.imageAssetId) : null;
  if (img) {
    // Cover-fit the photo into the rounded image area.
    const s = Math.max(a.w / img.naturalWidth, a.h / img.naturalHeight);
    const w = img.naturalWidth * s;
    const h = img.naturalHeight * s;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(a.x, a.y, a.w, a.h, a.r);
    ctx.clip();
    ctx.drawImage(img, a.x + (a.w - w) / 2, a.y + (a.h - h) / 2, w, h);
    ctx.restore();
    return;
  }
  // Empty state: dashed frame, picture icon and "Image" label.
  ctx.save();
  ctx.strokeStyle = '#494949';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.roundRect(a.x + 0.5, a.y + 0.5, a.w - 1, a.h - 1, a.r);
  ctx.stroke();
  ctx.restore();
  const ic = CARD.imageIcon;
  if (cardArt.imageIcon.complete) {
    // The icon is mirrored in the design (rotate 180° + flip Y).
    ctx.save();
    ctx.translate(ic.cx + ic.w / 2, ic.cy - ic.h / 2);
    ctx.scale(-1, 1);
    ctx.drawImage(cardArt.imageIcon, 0, 0, ic.w, ic.h);
    ctx.restore();
  }
  ctx.font = cardFont(500, 24);
  ctx.letterSpacing = '0.48px';
  ctx.fillStyle = '#494949';
  ctx.textAlign = 'center';
  ctx.fillText('Image', CARD.imageLabel.cx, CARD.imageLabel.y + 3);
  ctx.textAlign = 'left';
}

function drawCard(o) {
  const editing = editingCardField && editingCardField.id === o.id ? editingCardField.field : null;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(o.w / CARD.w, o.h / CARD.h);
  ctx.textBaseline = 'top';

  if (cardArt.bg.complete) ctx.drawImage(cardArt.bg, CARD.bg.x, CARD.bg.y, CARD.bg.w, CARD.bg.h);

  // Title + ⋮
  if (editing !== 'title') {
    ctx.font = cardFont(600, 32);
    ctx.letterSpacing = '0px';
    ctx.fillStyle = '#141414';
    fitText(o.title || CARD_PLACEHOLDER.title, CARD.title.x, CARD.title.y + 2, CARD.title.w);
  }
  const m = CARD.menu;
  if (cardArt.menu.complete) ctx.drawImage(cardArt.menu, m.x, m.y, m.w, m.h);

  // Date
  if (editing !== 'date') {
    ctx.font = cardFont(400, 18);
    ctx.letterSpacing = '0.36px';
    ctx.fillStyle = '#494949';
    fitText(o.date || CARD_PLACEHOLDER.date, CARD.date.x, CARD.date.y + 2, CARD.date.w);
  }

  drawCardImage(o);

  // Caption: up to three ruled lines.
  const c = CARD.caption;
  if (editing !== 'caption') {
    ctx.font = cardFont(300, 18);
    ctx.letterSpacing = '0.36px';
    ctx.fillStyle = '#141414';
    const lines = wrapText(o.caption || CARD_PLACEHOLDER.caption, c.w);
    c.rows.forEach((rowY, i) => {
      if (lines[i]) {
        const last = i === c.rows.length - 1 && lines.length > c.rows.length;
        fitText(last ? `${lines[i]}…` : lines[i], c.x, rowY + 2, c.w);
      }
    });
  }
  if (cardArt.captionLine.complete) {
    c.rows.forEach((rowY) => ctx.drawImage(cardArt.captionLine, c.x, rowY + c.rowH, c.w, 1));
  }

  // Footer: card number + reaction (blank = "+").
  ctx.font = cardFont(500, 24);
  ctx.letterSpacing = '0.48px';
  ctx.fillStyle = '#494949';
  ctx.fillText(String(o.number), CARD.number.x, CARD.number.y + 2);
  const r = CARD.reaction;
  const face = cardArt[`reaction-${o.reaction || 'blank'}`];
  if (face?.complete) ctx.drawImage(face, r.x, r.y, r.w, r.h);

  ctx.restore();
}

function drawObject(o) {
  if (isRect(o) && o.rotation) {
    // Draw in the shape's own frame, turned about its centre.
    const c = rectCenter(o);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(o.rotation);
    ctx.translate(-c.x, -c.y);
    drawObject({ ...o, rotation: 0 });
    ctx.restore();
    return;
  }
  if (o.type === 'image') drawImageObject(o);
  else if (o.type === 'note') drawNote(o);
  else if (o.type === 'card') drawCard(o);
  else if (o.type === 'measure') drawMeasure(o);
  else drawStroke(o);
}

// Measuring lines: solid, blue until a valid value is
// entered (or while being edited), then dark grey. A label sits above the middle.
const measureLabelBoxes = new Map(); // id → label rect, for clicking the label
const MEASURE_LABEL_FONT = '"Delight", "Trebuchet MS", Arial, sans-serif';

function drawMeasure(o) {
  const editing = measureEdit?.id === o.id;
  const color = o.value && !editing ? MEASURE_DEFINED : ACCENT;
  drawStroke({ ...o, color });
  // The editor replaces the label; no label while the line is still being drawn.
  if (editing || gesture?.stroke === o) measureLabelBoxes.delete(o.id);
  else drawMeasureLabel(o, color);
}

const measureAnchor = (o) => o.points[Math.floor(o.points.length / 2)];

function drawMeasureLabel(o, color) {
  const a = measureAnchor(o);
  if (!a) return;
  const name = o.name || 'Unlabelled';
  const value = o.value ? ` ${o.value}` : '';
  ctx.save();
  ctx.font = `300 16px ${MEASURE_LABEL_FONT}`;
  const nameW = ctx.measureText(name).width;
  ctx.font = `600 16px ${MEASURE_LABEL_FONT}`;
  const valueW = value ? ctx.measureText(value).width : 0;
  // Once measured, the "?" goes: the label + value itself is clicked to edit.
  const chip = value ? 0 : 22;
  const gap = value ? 0 : 5;
  const h = 26;
  const w = chip + gap + nameW + valueW + 6;
  const x = a.x - w / 2;
  const y = a.y - 10 - h;
  // Soft backdrop so the text reads over pattern lines.
  ctx.fillStyle = 'rgba(254, 253, 252, 0.88)';
  ctx.beginPath();
  ctx.roundRect(x + chip + gap - 3, y + 1, nameW + valueW + 9, h - 2, 4);
  ctx.fill();
  ctx.textBaseline = 'middle';
  if (chip) {
    // "?" chip, like the pattern's own measurement labels.
    ctx.beginPath();
    ctx.arc(x + chip / 2, y + h / 2, chip / 2, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `300 16px ${MEASURE_LABEL_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('?', x + chip / 2, y + h / 2 + 0.5);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = o.name ? '#222222' : '#727272';
  ctx.font = `300 16px ${MEASURE_LABEL_FONT}`;
  ctx.fillText(name, x + chip + gap, y + h / 2 + 0.5);
  if (value) {
    ctx.fillStyle = MEASURE_DEFINED;
    ctx.font = `600 16px ${MEASURE_LABEL_FONT}`;
    ctx.fillText(value, x + chip + gap + nameW, y + h / 2 + 0.5);
  }
  ctx.restore();
  measureLabelBoxes.set(o.id, { x, y, w, h });
}

/** The measuring line whose label is under `point`, if any. */
function measureLabelAt(point) {
  if (!isDraft()) return null;
  for (let i = objects.length - 1; i >= 0; i -= 1) {
    const o = objects[i];
    const box = o.type === 'measure' && measureLabelBoxes.get(o.id);
    if (box && inRect(point, { x: box.x - 3, y: box.y - 3, w: box.w + 6, h: box.h + 6 })) return o;
  }
  return null;
}

// Delete "x" that rides along at the top-right of the selection box, just
// outside the corner so it doesn't cover the resize handle.
const deleteButton = document.querySelector('#delete-selection');
const DELETE_OFFSET = 18; // room for the 24px x so it clears the corner handle

function positionDeleteButton(frame) {
  if (!frame) {
    deleteButton.hidden = true;
    return;
  }
  // Just outside the top-right corner, along the frame's own axes.
  const { u, v } = frameAxes(frame);
  const corner = toScreen(framePoint(frame, 1, -1));
  deleteButton.style.left = `${canvas.offsetLeft + corner.x + (u.x - v.x) * DELETE_OFFSET}px`;
  deleteButton.style.top = `${canvas.offsetTop + corner.y + (u.y - v.y) * DELETE_OFFSET}px`;
  deleteButton.hidden = false;
}

// Rotate handle: a small circle on a stem above the top edge of the frame.
const ROTATE_HANDLE_DIST = 26;
const ROTATE_HANDLE_R = 6;

function rotateHandlePoint(frame) {
  const { v } = frameAxes(frame);
  const top = framePoint(frame, 0, -1);
  return { x: top.x - v.x * ROTATE_HANDLE_DIST, y: top.y - v.y * ROTATE_HANDLE_DIST };
}

function drawSelectionFrame(f) {
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => framePoint(f, sx, sy));
  ctx.save();
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Stem + rotate handle
  const top = framePoint(f, 0, -1);
  const rh = rotateHandlePoint(f);
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(rh.x, rh.y);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(rh.x, rh.y, ROTATE_HANDLE_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Corner (resize) handles, turned with the frame.
  corners.forEach((p) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(f.rot);
    ctx.fillRect(-4.5, -4.5, 9, 9);
    ctx.strokeRect(-4.5, -4.5, 9, 9);
    ctx.restore();
  });
  ctx.restore();
}

deleteButton.addEventListener('click', () => deleteSelection());

function render() {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
  const ratio = canvas.width / (canvas.clientWidth || 1);
  ctx.setTransform(ratio * view.k, 0, 0, ratio * view.k, ratio * view.x, ratio * view.y);

  objects.filter(isVisible).forEach(drawObject);

  // Curved ruler (draft mode, ruler tool) sits on top of the board.
  if (rulerShown()) drawRuler();
  positionRulerRemove();

  // In-progress pencil / pen / ruler line
  if (gesture?.type === 'draw') drawObject(gesture.stroke);

  // Selection box
  const frame = selectionFrame();
  if (frame) drawSelectionFrame(frame);
  positionDeleteButton(frame);

  // Lasso path
  if (gesture && gesture.type === 'lasso' && gesture.path.length > 1) {
    ctx.save();
    ctx.beginPath();
    gesture.path.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(83, 158, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.restore();
  }

  // Eraser cursor
  if (activeTool === 'eraser' && hoverPoint) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(hoverPoint.x, hoverPoint.y, eraserRadius(), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fill();
    ctx.strokeStyle = '#727272';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Eraser: removes only the parts of strokes under the eraser, splitting
// strokes into pieces (not whole-path erase). Images are left untouched.
// ---------------------------------------------------------------------------

function eraseAt(center) {
  const radius = eraserRadius();
  if (isDraft()) {
    // Draft mode: touching a measuring line removes all of it. Drawings,
    // notes, keycards and the pattern itself are left alone.
    const before = objects.length;
    objects = objects.filter(
      (o) => o.type !== 'measure' || !o.points.some((p) => dist(p, center) <= radius + o.width / 2 + 2),
    );
    if (objects.length === before) return false;
    pruneSelection();
    return true;
  }
  let changed = false;
  const next = [];
  objects.forEach((o) => {
    if (isRect(o) || o.type === 'measure') {
      next.push(o);
      return;
    }
    const reach = radius + o.width / 2;
    if (!o.points.some((p) => dist(p, center) <= reach)) {
      next.push(o);
      return;
    }
    changed = true;
    let piece = [];
    const flush = () => {
      if (piece.length > 1) next.push(makeStroke(piece, o.color, o.width));
      piece = [];
    };
    o.points.forEach((p) => {
      if (dist(p, center) <= reach) flush();
      else piece.push(p);
    });
    flush();
  });
  if (changed) {
    objects = next;
    pruneSelection();
  }
  return changed;
}

/** Erase along the segment a → b so fast pointer moves don't skip. */
function eraseAlong(a, b) {
  const steps = Math.max(1, Math.ceil(dist(a, b) / (eraserRadius() / 2)));
  let changed = false;
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    changed = eraseAt({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }) || changed;
  }
  return changed;
}

// ---------------------------------------------------------------------------
// Selection actions
// ---------------------------------------------------------------------------

function bringToFront() {
  if (!selectedIds.size) return;
  objects = [...objects.filter((o) => !selectedIds.has(o.id)), ...selectedObjects()];
  commit();
  render();
}

function sendToBack() {
  if (!selectedIds.size) return;
  objects = [...selectedObjects(), ...objects.filter((o) => !selectedIds.has(o.id))];
  commit();
  render();
}

function mirror() {
  const b = boundsOf(selectedObjects());
  if (!b) return;
  const cx = b.x + b.w / 2;
  objects = objects.map((o) => (selectedIds.has(o.id) ? mirrored(o, cx) : o));
  commit();
  render();
}

function duplicate() {
  if (!selectedIds.size) return;
  const copies = selectedObjects().map((o) => ({
    ...translated(o, DUPLICATE_OFFSET, DUPLICATE_OFFSET),
    id: nextId++,
  }));
  objects = [...objects, ...copies];
  selectedIds = new Set(copies.map((o) => o.id));
  commit();
  render();
}

function deleteSelection() {
  if (!selectedIds.size) return;
  objects = objects.filter((o) => !selectedIds.has(o.id));
  selectedIds = new Set();
  commit();
  render();
}

function clearSelection() {
  if (!selectedIds.size) return;
  selectedIds = new Set();
  updateToolbar();
  render();
}

// ---------------------------------------------------------------------------
// Pointer handling
// ---------------------------------------------------------------------------

function pointFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  return toWorld({ x: event.clientX - rect.left, y: event.clientY - rect.top });
}

// ---------------------------------------------------------------------------
// Resizing: drag a corner handle of the selection box.
// ---------------------------------------------------------------------------

const HANDLE_HIT = 9; // px around a corner handle that grabs it
const MIN_SIZE = 12;

/** Corner handles of the selection frame, with their outward direction (frame axes). */
function selectionHandles() {
  const f = selectionFrame();
  if (!f) return [];
  return [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([dx, dy]) => ({ ...framePoint(f, dx, dy), dx, dy }));
}

function handleAt(point) {
  if (activeTool !== 'lasso' || !selectedIds.size) return null;
  return selectionHandles().find((h) => dist(point, h) <= HANDLE_HIT * 1.3) || null;
}

function onRotateHandle(point) {
  if (activeTool !== 'lasso' || !selectedIds.size) return false;
  const f = selectionFrame();
  return !!f && dist(point, rotateHandlePoint(f)) <= ROTATE_HANDLE_R + 5;
}

function startResize(handle, keepRatioDefault) {
  const f = selectionFrame();
  // The corner opposite the grabbed handle stays put (content corner, no padding).
  const anchor = framePoint(f, -handle.dx, -handle.dy, 0);
  return {
    type: 'resize',
    handle,
    anchor,
    axes: frameAxes(f),
    width: f.w,
    height: f.h,
    originals: new Map(selectedObjects().map((o) => [o.id, o])),
    keepRatioDefault,
    changed: false,
  };
}

/** Scale an object by sx/sy along the axes u/v, about the fixed point `anchor`. */
function scaledObject(o, anchor, { u, v }, sx, sy) {
  const map = (p) => {
    const lx = (p.x - anchor.x) * u.x + (p.y - anchor.y) * u.y;
    const ly = (p.x - anchor.x) * v.x + (p.y - anchor.y) * v.y;
    return { x: anchor.x + u.x * lx * sx + v.x * ly * sy, y: anchor.y + u.y * lx * sx + v.y * ly * sy };
  };
  if (isRect(o)) {
    const c = map(rectCenter(o));
    const w = o.w * sx;
    const h = o.h * sy;
    return { ...o, x: c.x - w / 2, y: c.y - h / 2, w, h };
  }
  return {
    ...o,
    points: o.points.map(map),
    width: o.type === 'measure' ? o.width : Math.max(0.5, o.width * Math.sqrt(sx * sy)),
  };
}

function applyResize(g, point, shiftKey) {
  const { u, v } = g.axes;
  // Where the grabbed corner of the content (not the padded box) should be.
  const corner = {
    x: point.x - (u.x * g.handle.dx + v.x * g.handle.dy) * SELECTION_PADDING,
    y: point.y - (u.y * g.handle.dx + v.y * g.handle.dy) * SELECTION_PADDING,
  };
  const dx = corner.x - g.anchor.x;
  const dy = corner.y - g.anchor.y;
  const newW = Math.max(MIN_SIZE, (dx * u.x + dy * u.y) * g.handle.dx);
  const newH = Math.max(MIN_SIZE, (dx * v.x + dy * v.y) * g.handle.dy);
  let sx = g.width ? newW / g.width : 1;
  let sy = g.height ? newH / g.height : 1;
  if (g.keepRatioDefault || shiftKey) {
    const s = Math.max(sx, sy);
    sx = s;
    sy = s;
  }
  objects = objects.map((o) =>
    g.originals.has(o.id) ? scaledObject(g.originals.get(o.id), g.anchor, g.axes, sx, sy) : o,
  );
  g.changed = true;
}

// ---------------------------------------------------------------------------
// Rotating: drag the round handle above the selection. Shift snaps to 15°.
// ---------------------------------------------------------------------------

const ROTATE_SNAP = Math.PI / 12;

function startRotate(point) {
  const frame = selectionFrame();
  const center = { x: frame.cx, y: frame.cy };
  return {
    type: 'rotate',
    frame,
    center,
    startAngle: Math.atan2(point.y - center.y, point.x - center.x),
    delta: 0,
    originals: new Map(selectedObjects().map((o) => [o.id, o])),
  };
}

function applyRotate(g, point, shiftKey) {
  let delta = Math.atan2(point.y - g.center.y, point.x - g.center.x) - g.startAngle;
  if (shiftKey) {
    // Snap the resulting angle (frame rotation + delta) to 15° steps.
    const total = Math.round((g.frame.rot + delta) / ROTATE_SNAP) * ROTATE_SNAP;
    delta = total - g.frame.rot;
  }
  g.delta = delta;
  objects = objects.map((o) =>
    g.originals.has(o.id) ? rotated(g.originals.get(o.id), g.center, delta) : o,
  );
}

function updateCursor(point) {
  let cursor = 'crosshair';
  const handle = point && handleAt(point);
  const rulerPart = gesture?.type?.startsWith('ruler-') ? gesture.type.slice(6) : point && rulerPartAt(point);
  if (activeTool === 'eraser') cursor = 'eraser';
  else if (rulerPart === 'rotate') cursor = 'rotate';
  else if (rulerPart === 'resize') cursor = 'nwse';
  else if (rulerPart === 'move') cursor = 'move';
  else if (point && !gesture && measureLabelAt(point)) cursor = 'pointer';
  else if (gesture?.type === 'rotate' || (point && onRotateHandle(point))) cursor = 'rotate';
  else if (handle) {
    // Pick the diagonal cursor that matches the handle's on-screen direction.
    const f = selectionFrame();
    const a = Math.atan2(handle.y - f.cy, handle.x - f.cx);
    cursor = Math.sin(2 * a) > 0 ? 'nwse' : 'nesw';
  } else if (activeTool === 'lasso' && point && inFrame(selectionFrame(), point)) cursor = 'move';
  else if (!DRAW_TOOLS.has(activeTool) && activeTool !== 'lasso') cursor = 'default';
  canvas.dataset.cursor = cursor;
}

// ---------------------------------------------------------------------------
// Hold to straighten: pause at the end of a freehand line (without letting go)
// and it snaps into a straight line from where it started; keep dragging to
// aim it. Works for the pencil and the draft pen.
// ---------------------------------------------------------------------------

const STRAIGHTEN_DELAY = 550; // ms held still
const HOLD_TOLERANCE = 4; // px of hand jitter that still counts as "still"

function armStraighten(g, point) {
  clearTimeout(g.timer);
  g.holdAt = point;
  g.timer = setTimeout(() => {
    const pts = g.stroke.points;
    if (gesture !== g || g.snap || g.straight || dist(pts[0], g.holdAt) < 12) return;
    g.straight = true;
    g.stroke.points = resampleLine(pts[0], g.holdAt);
    render();
  }, STRAIGHTEN_DELAY);
}

// ---------------------------------------------------------------------------
// Curved ruler (Figma "Curved RUler" 2273:25915), draft mode. Drag its body to
// move it, the round handle to rotate (Shift snaps 15°), a corner to resize.
// Drawing that starts near its edge follows the edge, like tracing a real one.
// ---------------------------------------------------------------------------

// The artwork's size and its outer edge, in its own SVG coordinates.
const RULER_SIZE = { w: 278.549, h: 657.602 };
const RULER_EDGE =
  'M118.954 0.00742606C173.932 0.0075204 217.914 29.997 243.903 81.9781C284.887 163.949 281.888 309.896 251.9 479.835' +
  'C241.405 539.313 224.911 606.788 215.915 643.775C214.116 651.172 213.416 651.172 207.918 645.774' +
  'C189.925 628.108 182.928 607.788 182.928 582.797C182.928 552.808 190.925 511.823 197.922 463.84' +
  'C208.418 391.866 216.415 314.894 215.415 264.412C214.415 213.93 199.921 174.345 170.383 145.055' +
  'C155.939 130.733 137.946 120.164 125.951 118.964C120.953 118.465 119.454 119.964 118.454 125.962' +
  'C115.455 143.955 108.408 155.501 94.3037 163.098C80.1994 170.696 64.4756 171.696 51.9307 168.027' +
  'C26.9907 160.735 4 130.96 4 99.9713C4.00005 48.9897 56.979 0.00742606 118.954 0.00742606Z';
const RULER_MIN_SCALE = 0.3;
const RULER_MAX_SCALE = 2;
const RULER_SNAP_DIST = 28; // px from the edge where a line "catches" the ruler
const RULER_TRACK_WINDOW = 30; // edge samples searched either side while tracing

const rulerImg = new Image();
rulerImg.onload = () => render();
rulerImg.src = 'assets/curved-ruler.svg';

/** Sample the edge (M + cubic C commands) every ~2 units, with outward normals. */
const RULER_OUTLINE = (() => {
  const nums = RULER_EDGE.match(/-?\d*\.?\d+(?:e-?\d+)?/gi).map(Number);
  let [x, y] = nums;
  const raw = [{ x, y }];
  for (let i = 2; i + 5 < nums.length; i += 6) {
    const [x1, y1, x2, y2, x3, y3] = nums.slice(i, i + 6);
    for (let t = 1; t <= 40; t += 1) {
      const u = t / 40;
      const m = 1 - u;
      raw.push({
        x: m * m * m * x + 3 * m * m * u * x1 + 3 * m * u * u * x2 + u * u * u * x3,
        y: m * m * m * y + 3 * m * m * u * y1 + 3 * m * u * u * y2 + u * u * u * y3,
      });
    }
    [x, y] = [x3, y3];
  }
  const pts = [raw[0]];
  raw.forEach((p) => {
    if (dist(p, pts[pts.length - 1]) >= 2) pts.push(p);
  });
  return pts.map((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let nx = -(b.y - a.y) / len;
    let ny = (b.x - a.x) / len;
    if (pointInPolygon({ x: p.x + nx * 1.5, y: p.y + ny * 1.5 }, pts)) {
      nx = -nx;
      ny = -ny;
    }
    return { x: p.x, y: p.y, nx, ny };
  });
})();

let ruler = null; // { cx, cy, angle, scale } while it's on the board
let rulerSelected = false; // selected = frame, handles and the remove x show

/** The ruler tool puts the ruler on the board (if it isn't already) and selects it. */
function ensureRuler() {
  rulerSelected = true;
  if (ruler) return;
  const scale = Math.min(1, (canvas.clientHeight * 0.7) / RULER_SIZE.h);
  // Starts in the gap between the two bodice pieces.
  const c = toWorld({ x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 });
  ruler = { cx: c.x, cy: c.y + 30, angle: 0, scale: scale / view.k };
}

// Once placed it stays (in draft mode) whatever tool is picked, until its x is clicked.
const rulerShown = () => !!ruler && isDraft();

const rulerFrame = () => ({
  cx: ruler.cx,
  cy: ruler.cy,
  w: RULER_SIZE.w * ruler.scale,
  h: RULER_SIZE.h * ruler.scale,
  rot: ruler.angle,
});

function rulerToBoard(p) {
  const lx = (p.x - RULER_SIZE.w / 2) * ruler.scale;
  const ly = (p.y - RULER_SIZE.h / 2) * ruler.scale;
  const cos = Math.cos(ruler.angle);
  const sin = Math.sin(ruler.angle);
  return { x: ruler.cx + lx * cos - ly * sin, y: ruler.cy + lx * sin + ly * cos };
}

function boardToRuler(q) {
  const dx = q.x - ruler.cx;
  const dy = q.y - ruler.cy;
  const cos = Math.cos(ruler.angle);
  const sin = Math.sin(ruler.angle);
  return {
    x: (dx * cos + dy * sin) / ruler.scale + RULER_SIZE.w / 2,
    y: (-dx * sin + dy * cos) / ruler.scale + RULER_SIZE.h / 2,
  };
}

/** Point `i` of the edge (any integer; wraps around) on the board, pushed `offset` px outward. */
function rulerEdgePoint(i, offset = 0) {
  const n = RULER_OUTLINE.length;
  const e = RULER_OUTLINE[((i % n) + n) % n];
  const p = rulerToBoard(e);
  const cos = Math.cos(ruler.angle);
  const sin = Math.sin(ruler.angle);
  return { x: p.x + (e.nx * cos - e.ny * sin) * offset, y: p.y + (e.nx * sin + e.ny * cos) * offset };
}

function nearestEdgeIndex(point, from, to) {
  let best = from;
  let bestD = Infinity;
  for (let i = from; i <= to; i += 1) {
    const d = dist(rulerEdgePoint(i), point);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { i: best, d: bestD };
}

const insideRuler = (p) => pointInPolygon(boardToRuler(p), RULER_OUTLINE);

function segmentHitsRuler(a, b) {
  const steps = Math.ceil(dist(a, b) / 3);
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    if (insideRuler({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })) return true;
  }
  return false;
}

/**
 * The ruler is a rigid body. When a measuring line runs into it, the pen stops
 * at the edge on the side it came from and slides along that edge (even if the
 * pointer carries on through or past the ruler). It lets go once the way from
 * the pen to the pointer is clear again. Adjusts g.stroke.points[from…] in place.
 */
function keepOutsideRuler(g, from) {
  if (!rulerShown()) return;
  const pts = g.stroke.points;
  const offset = g.stroke.width / 2 + 1.5;
  for (let k = Math.max(1, from); k < pts.length; k += 1) {
    const prev = pts[k - 1];
    const p = pts[k];
    if (!insideRuler(p) && !segmentHitsRuler(prev, p)) {
      g.contact = null; // free again
      continue;
    }
    // First contact: the edge point nearest where the pen was (its side).
    if (g.contact == null) g.contact = nearestEdgeIndex(prev, 0, RULER_OUTLINE.length - 1).i;
    // Slide along that edge toward the pointer, never jumping across.
    g.contact = nearestEdgeIndex(p, g.contact - RULER_TRACK_WINDOW, g.contact + RULER_TRACK_WINDOW).i;
    pts[k] = rulerEdgePoint(g.contact, offset);
  }
}

function rulerSnapStart(point) {
  if (!rulerShown()) return null;
  const { i, d } = nearestEdgeIndex(point, 0, RULER_OUTLINE.length - 1);
  return d <= RULER_SNAP_DIST ? { start: i, cur: i } : null;
}

function rulerSnapMove(snap, point) {
  // Only look near where the pen already is, so it slides along the edge
  // instead of jumping across the ruler.
  snap.cur = nearestEdgeIndex(point, snap.cur - RULER_TRACK_WINDOW, snap.cur + RULER_TRACK_WINDOW).i;
}

/** The traced line: the edge from where it started to where the pen is now, just outside it. */
function rulerEdgePath(snap, width) {
  const offset = width / 2 + 1.5;
  const step = snap.cur >= snap.start ? 1 : -1;
  const pts = [];
  for (let i = snap.start; i !== snap.cur + step; i += step) pts.push(rulerEdgePoint(i, offset));
  return pts;
}

/** Which part of the ruler is under `point`: 'rotate' | 'resize' | 'move' | null. */
function rulerPartAt(point) {
  if (!rulerShown()) return null;
  const f = rulerFrame();
  if (rulerSelected) {
    if (dist(point, rotateHandlePoint(f)) <= ROTATE_HANDLE_R + 5) return 'rotate';
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => framePoint(f, sx, sy));
    if (corners.some((c) => dist(point, c) <= HANDLE_HIT * 1.3)) return 'resize';
  }
  if (pointInPolygon(boardToRuler(point), RULER_OUTLINE)) return 'move';
  return null;
}

function startRulerGesture(part, point) {
  const c = { x: ruler.cx, y: ruler.cy };
  if (part === 'rotate') {
    return { type: 'ruler-rotate', angle: ruler.angle, startAngle: Math.atan2(point.y - c.y, point.x - c.x) };
  }
  if (part === 'resize') return { type: 'ruler-resize', scale: ruler.scale, startDist: Math.max(1, dist(point, c)) };
  return { type: 'ruler-move', last: point };
}

function drawRuler() {
  const f = rulerFrame();
  ctx.save();
  ctx.translate(ruler.cx, ruler.cy);
  ctx.rotate(ruler.angle);
  ctx.scale(ruler.scale, ruler.scale);
  ctx.globalAlpha = 0.92; // a touch see-through, like acrylic
  if (rulerImg.complete) ctx.drawImage(rulerImg, -RULER_SIZE.w / 2, -RULER_SIZE.h / 2, RULER_SIZE.w, RULER_SIZE.h);
  ctx.restore();
  if (rulerSelected) drawSelectionFrame(f);
}

// Tiny x at the top-right of the selected ruler takes it off the board.
const rulerRemoveButton = document.querySelector('#ruler-remove');

function positionRulerRemove() {
  if (!rulerShown() || !rulerSelected) {
    rulerRemoveButton.hidden = true;
    return;
  }
  const f = rulerFrame();
  const { u, v } = frameAxes(f);
  const corner = toScreen(framePoint(f, 1, -1));
  rulerRemoveButton.style.left = `${canvas.offsetLeft + corner.x + (u.x - v.x) * DELETE_OFFSET}px`;
  rulerRemoveButton.style.top = `${canvas.offsetTop + corner.y + (u.y - v.y) * DELETE_OFFSET}px`;
  rulerRemoveButton.hidden = false;
}

rulerRemoveButton.addEventListener('click', () => {
  ruler = null;
  rulerSelected = false;
  render();
});

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  const point = pointFromEvent(event);

  // Clicking a measuring line's label (any tool but the eraser) re-opens its editor.
  const label = activeTool !== 'eraser' && measureLabelAt(point);
  if (label) {
    event.preventDefault();
    openMeasureEditor(label);
    return;
  }

  const handle = handleAt(point);
  const rulerPart = activeTool !== 'eraser' && rulerPartAt(point);
  if (rulerSelected && !rulerPart) rulerSelected = false; // clicking off deselects (it stays put)
  if (onRotateHandle(point)) {
    gesture = startRotate(point);
  } else if (handle) {
    // Images, buttons and fabrics keep their proportions; notes and drawings stretch freely.
    const keepRatio = selectedObjects().some((o) => o.type === 'image' || o.type === 'card');
    gesture = startResize(handle, keepRatio);
  } else if (rulerPart) {
    clearSelection();
    rulerSelected = true;
    gesture = startRulerGesture(rulerPart, point);
  } else if (DRAW_TOOLS.has(activeTool)) {
    clearSelection();
    // Design pencil draws ink; the draft pen and ruler draw measuring lines,
    // which follow the ruler's edge when started next to it.
    const stroke = activeTool === 'pencil' ? makeStroke([point]) : makeMeasure([point]);
    gesture = { type: 'draw', stroke, start: point };
    const snap = stroke.type === 'measure' && rulerSnapStart(point);
    if (snap) {
      gesture.snap = snap;
      stroke.points = rulerEdgePath(snap, stroke.width);
    } else {
      armStraighten(gesture, point);
    }
  } else if (activeTool === 'eraser') {
    gesture = { type: 'erase', last: point, changed: eraseAt(point) };
  } else if (activeTool === 'lasso') {
    const insideSelection = inFrame(selectionFrame(), point);
    // Clicking an already-selected sticky note (without dragging) re-opens its text.
    const note = noteAt(point);
    const editOnClick =
      insideSelection && note && selectedIds.size === 1 && selectedIds.has(note.id) ? note.id : null;
    // Clicking a part of a keycard (title, image, caption, ⋮, +) runs that part.
    const top = objectAt(point);
    const cardAction =
      top && top.type === 'card' ? { id: top.id, part: cardPartAt(top, point) } : null;
    const hit = insideSelection ? null : top;
    if (hit) {
      // Clicking straight on an object selects it and lets you drag it.
      selectedIds = new Set([hit.id]);
      updateToolbar();
    }
    if (hit || insideSelection) {
      gesture = { type: 'move', start: point, last: point, moved: false, editOnClick, cardAction };
    } else {
      selectedIds = new Set();
      updateToolbar();
      gesture = { type: 'lasso', path: [point] };
    }
  } else {
    return;
  }

  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {
    // pointer already released (e.g. synthetic events)
  }
  render();
});

canvas.addEventListener('pointermove', (event) => {
  const point = pointFromEvent(event);
  hoverPoint = point;
  updateCursor(point);

  if (!gesture) {
    if (activeTool === 'eraser') render();
    return;
  }

  switch (gesture.type) {
    case 'draw': {
      const g = gesture;
      if (g.snap) {
        // Along the ruler: the line follows its edge as the pointer slides.
        rulerSnapMove(g.snap, point);
        g.stroke.points = rulerEdgePath(g.snap, g.stroke.width);
      } else if (g.straight) {
        // Held still → straightened: now the end follows the pointer in a straight line.
        g.stroke.points = resampleLine(g.stroke.points[0], point);
        if (g.stroke.type === 'measure') {
          g.contact = null;
          keepOutsideRuler(g, 1);
        }
      } else {
        const from = g.stroke.points.length;
        appendResampled(g.stroke.points, point);
        // The ruler is solid: a measuring line can't cross it, it slides along its edge.
        if (g.stroke.type === 'measure') keepOutsideRuler(g, from);
        if (dist(point, g.holdAt) > HOLD_TOLERANCE) armStraighten(g, point);
      }
      break;
    }
    case 'ruler-move':
      ruler.cx += point.x - gesture.last.x;
      ruler.cy += point.y - gesture.last.y;
      gesture.last = point;
      break;
    case 'ruler-rotate': {
      let angle = gesture.angle + Math.atan2(point.y - ruler.cy, point.x - ruler.cx) - gesture.startAngle;
      if (event.shiftKey) angle = Math.round(angle / ROTATE_SNAP) * ROTATE_SNAP;
      ruler.angle = angle;
      break;
    }
    case 'ruler-resize': {
      const ratio = dist(point, { x: ruler.cx, y: ruler.cy }) / gesture.startDist;
      ruler.scale = Math.min(RULER_MAX_SCALE, Math.max(RULER_MIN_SCALE, gesture.scale * ratio));
      break;
    }
    case 'erase':
      gesture.changed = eraseAlong(gesture.last, point) || gesture.changed;
      gesture.last = point;
      break;
    case 'lasso':
      if (dist(gesture.path[gesture.path.length - 1], point) >= 3) gesture.path.push(point);
      break;
    case 'move': {
      const dx = point.x - gesture.last.x;
      const dy = point.y - gesture.last.y;
      objects = objects.map((o) => (selectedIds.has(o.id) ? translated(o, dx, dy) : o));
      gesture.last = point;
      if (dist(point, gesture.start) > 3) gesture.moved = true;
      break;
    }
    case 'resize':
      applyResize(gesture, point, event.shiftKey);
      break;
    case 'rotate':
      applyRotate(gesture, point, event.shiftKey);
      break;
    default:
      break;
  }
  render();
});

function endGesture() {
  if (!gesture) return;
  const g = gesture;
  gesture = null;

  switch (g.type) {
    case 'draw': {
      clearTimeout(g.timer);
      const pts = g.stroke.points;
      const length = pts.reduce((sum, p, i) => (i ? sum + dist(pts[i - 1], p) : 0), 0);
      if (g.stroke.type === 'measure') {
        // A click (no real line) isn't a measurement.
        if (length < 6) break;
        objects.push(g.stroke);
        commit();
        render();
        openMeasureEditor(g.stroke); // name it and enter the measurement straight away
        return;
      }
      objects.push(g.stroke);
      commit();
      break;
    }
    case 'erase':
      if (g.changed) commit();
      break;
    case 'lasso':
      if (g.path.length > 2) {
        selectedIds = new Set(objects.filter((o) => isVisible(o) && hitByLasso(o, g.path)).map((o) => o.id));
      }
      updateToolbar();
      break;
    case 'move':
      if (g.moved) {
        commit();
      } else {
        // A tiny jitter isn't a move: put things back exactly.
        if (g.last !== g.start) {
          const dx = g.start.x - g.last.x;
          const dy = g.start.y - g.last.y;
          objects = objects.map((o) => (selectedIds.has(o.id) ? translated(o, dx, dy) : o));
        }
        if (g.editOnClick !== null) {
          const note = objects.find((o) => o.id === g.editOnClick);
          if (note) startEditingNote(note);
        } else if (g.cardAction?.part) {
          runCardPart(g.cardAction.id, g.cardAction.part);
        }
      }
      break;
    case 'resize':
      if (g.changed) commit();
      break;
    case 'rotate':
      if (g.delta) commit();
      break;
    default:
      break;
  }
  render();
}

// Double-click a sticky note (with any tool) to edit its text.
canvas.addEventListener('dblclick', (event) => {
  const hit = objectAt(pointFromEvent(event));
  if (hit?.type === 'measure') {
    gesture = null;
    openMeasureEditor(hit);
    return;
  }
  const note = noteAt(pointFromEvent(event));
  if (!note) return;
  gesture = null;
  if (activeTool !== 'lasso') selectTool(lassoButton);
  selectedIds = new Set([note.id]);
  updateToolbar();
  startEditingNote(note);
});

canvas.addEventListener('pointerup', endGesture);
canvas.addEventListener('pointercancel', endGesture);
canvas.addEventListener('pointerleave', () => {
  hoverPoint = null;
  if (!gesture) render();
});

// ---------------------------------------------------------------------------
// Buttons, fabric swatches and sticky notes: click an item in its popup to
// add it to the middle of the board, or drag it and drop it where you want.
// ---------------------------------------------------------------------------

/** What a popup item adds: { kind, w, h, color? } */
function itemSpec(button) {
  const kind = button.dataset.add;
  if (kind === 'note') return { kind, w: NOTE_SIZE, h: NOTE_SIZE, color: button.dataset.noteColor };
  if (kind === 'card') return { kind, w: CARD.w, h: CARD.h };
  const { w, h } = STAMPS[kind];
  return { kind, w, h };
}

let clickAddCount = 0;

/** Centre of the visible board, nudged each time so repeated clicks don't stack exactly. */
function boardCenter() {
  const step = (clickAddCount++ % 6) * 20;
  const c = toWorld({ x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 });
  return { x: c.x + step, y: c.y + step };
}

function addItem(spec, center) {
  const base = {
    id: nextId++,
    x: center.x - spec.w / 2,
    y: center.y - spec.h / 2,
    w: spec.w,
    h: spec.h,
  };
  let obj;
  if (spec.kind === 'note') {
    obj = { ...base, type: 'note', color: spec.color, text: '' };
  } else if (spec.kind === 'card') {
    const number = objects.filter((o) => o.type === 'card').reduce((n, o) => Math.max(n, o.number), 0) + 1;
    obj = {
      ...base,
      type: 'card',
      title: '',
      date: todayLabel(),
      caption: '',
      imageAssetId: null,
      reaction: 'blank',
      number,
    };
  } else {
    obj = { ...base, type: 'image', assetId: spec.kind, flipped: false };
  }
  objects.push(obj);
  commit();
  // Select the new item with the lasso so it can be moved straight away.
  selectTool(lassoButton);
  selectedIds = new Set([obj.id]);
  updateToolbar();
  render();
  if (obj.type === 'note') {
    closePopup();
    startEditingNote(obj);
  }
}

// ---------------------------------------------------------------------------
// Keycard interactions: edit title / date / caption, add an image, react,
// and the ⋮ menu.
// ---------------------------------------------------------------------------

const cardScale = (card) => card.w / CARD.w;

/** Which part of a keycard is under `point` (board coords), if any. */
function cardPartAt(card, point) {
  const p = toRectLocal(card, point);
  const lx = (p.x - card.x) / (card.w / CARD.w);
  const ly = (p.y - card.y) / (card.h / CARD.h);
  const inside = (r) => lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h;
  if (inside(CARD.menu)) return 'menu';
  if (inside(CARD.reaction)) return 'reaction';
  if (inside(CARD.title)) return 'title';
  if (inside(CARD.date)) return 'date';
  if (inside(CARD.image)) return 'image';
  if (inside(CARD.caption)) return 'caption';
  return null;
}

/** Board → workspace (page) position of a point in a card's design space. */
function cardToPage(card, x, y) {
  const local = { x: card.x + x * (card.w / CARD.w), y: card.y + y * (card.h / CARD.h) };
  const p = toScreen(card.rotation ? rotatePoint(local, rectCenter(card), card.rotation) : local);
  return { left: canvas.offsetLeft + p.x, top: canvas.offsetTop + p.y };
}

function updateCard(id, changes) {
  objects = objects.map((o) => (o.id === id ? { ...o, ...changes } : o));
  commit();
  render();
}

function runCardPart(id, part) {
  const card = objects.find((o) => o.id === id);
  if (!card) return;
  if (part === 'title' || part === 'date' || part === 'caption') editCardField(card, part);
  else if (part === 'image') pickCardImage(card);
  else if (part === 'reaction') openCardPopup('reaction', card);
  else if (part === 'menu') openCardPopup('menu', card);
}

// --- text fields -----------------------------------------------------------

const cardTextInput = document.querySelector('#card-text-input');
const cardCaptionInput = document.querySelector('#card-caption-input');

function editCardField(card, field) {
  finishCardField();
  closeCardPopup();
  const el = field === 'caption' ? cardCaptionInput : cardTextInput;
  const box = field === 'caption' ? { ...CARD.caption, y: CARD.caption.y - 4, h: 93 } : CARD[field];
  const pos = cardToPage(card, box.x, box.y);
  el.className = `card-field${field === 'caption' ? ' card-caption-field' : ` is-${field}`}`;
  Object.assign(el.style, {
    left: `${pos.left}px`,
    top: `${pos.top}px`,
    width: `${field === 'title' ? CARD.title.w : box.w}px`,
    height: `${box.h}px`,
    // Turned with the card (about the field's top-left corner, which cardToPage placed).
    transform: `rotate(${card.rotation || 0}rad) scale(${cardScale(card) * view.k})`,
  });
  el.placeholder = CARD_PLACEHOLDER[field];
  el.value = card[field] || '';
  editingCardField = { id: card.id, field, el };
  el.hidden = false;
  render();
  el.focus();
  el.select();
}

function finishCardField() {
  if (!editingCardField) return;
  const { id, field, el } = editingCardField;
  editingCardField = null;
  el.hidden = true;
  const card = objects.find((o) => o.id === id);
  const value = field === 'caption' ? el.value : el.value.trim();
  if (card && (card[field] || '') !== value) updateCard(id, { [field]: value });
  else render();
}

[cardTextInput, cardCaptionInput].forEach((el) => {
  el.addEventListener('blur', finishCardField);
  el.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' || (event.key === 'Enter' && el === cardTextInput)) {
      event.preventDefault();
      el.blur();
    }
  });
});

// --- image -----------------------------------------------------------------

const cardImageInput = document.querySelector('#card-image-input');
let cardImageTarget = null;

function pickCardImage(card) {
  cardImageTarget = card.id;
  cardImageInput.click();
}

cardImageInput.addEventListener('change', () => {
  const file = cardImageInput.files[0];
  cardImageInput.value = '';
  const id = cardImageTarget;
  cardImageTarget = null;
  if (!file || id === null) return;
  const img = new Image();
  img.onload = () => {
    const assetId = nextAssetId++;
    imageAssets.set(assetId, img);
    rememberAsset(assetId, img);
    updateCard(id, { imageAssetId: assetId });
  };
  img.src = URL.createObjectURL(file);
});

// --- ⋮ menu and reaction picker ---------------------------------------------

const cardMenu = document.querySelector('#card-menu');
const reactionPicker = document.querySelector('#reaction-picker');
let openCard = null; // { kind: 'menu' | 'reaction', id, el }

function closeCardPopup() {
  if (!openCard) return;
  openCard.el.hidden = true;
  openCard = null;
}

function openCardPopup(kind, card) {
  closeCardPopup();
  const el = kind === 'menu' ? cardMenu : reactionPicker;
  if (kind === 'menu') {
    const hasImage = card.imageAssetId != null;
    el.querySelector('[data-card-action="image"]').textContent = hasImage ? 'Change image' : 'Add image';
    el.querySelector('[data-card-action="remove-image"]').hidden = !hasImage;
  } else {
    el.querySelectorAll('[data-reaction]').forEach((b) => {
      b.classList.toggle('active', b.dataset.reaction === (card.reaction || 'blank'));
    });
  }
  el.hidden = false;
  // Open just to the right of the button that was clicked, kept on screen.
  const anchor = kind === 'menu' ? CARD.menu : CARD.reaction;
  const pos = cardToPage(card, anchor.x + anchor.w, anchor.y + anchor.h / 2);
  const ws = workspace.getBoundingClientRect();
  const left = Math.min(pos.left + 10, ws.width - el.offsetWidth - 10);
  const top = Math.min(Math.max(pos.top - el.offsetHeight / 2, 77), ws.height - el.offsetHeight - 10);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  openCard = { kind, id: card.id, el };
}

reactionPicker.querySelectorAll('[data-reaction]').forEach((button) => {
  button.addEventListener('click', () => {
    const id = openCard?.id;
    closeCardPopup();
    if (id != null) updateCard(id, { reaction: button.dataset.reaction });
  });
});

cardMenu.querySelectorAll('[data-card-action]').forEach((button) => {
  button.addEventListener('click', () => {
    const id = openCard?.id;
    closeCardPopup();
    const card = objects.find((o) => o.id === id);
    if (!card) return;
    const action = button.dataset.cardAction;
    if (action === 'image') pickCardImage(card);
    else if (action === 'remove-image') updateCard(id, { imageAssetId: null });
    else {
      selectTool(lassoButton);
      selectedIds = new Set([id]);
      if (action === 'duplicate') duplicate();
      else deleteSelection();
    }
  });
});

// Close the ⋮ menu / reaction picker when clicking anywhere else.
document.addEventListener(
  'pointerdown',
  (event) => {
    if (openCard && !openCard.el.contains(event.target)) closeCardPopup();
  },
  true,
);

const dragGhost = document.querySelector('#drag-ghost');
let itemDrag = null; // { spec, startX, startY, dragging }

function showGhost(spec) {
  dragGhost.replaceChildren();
  dragGhost.className = 'drag-ghost';
  dragGhost.style.width = `${spec.w}px`;
  dragGhost.style.height = `${spec.h}px`;
  dragGhost.style.background = '';
  dragGhost.style.border = '';
  if (spec.kind === 'note') {
    dragGhost.classList.add('is-note');
    dragGhost.style.background = spec.color;
    if (spec.color.toUpperCase() === '#FBFBFB') dragGhost.style.border = '1px solid #dadada';
  } else {
    const img = document.createElement('img');
    img.src = spec.kind === 'card' ? cardArt.bg.src : STAMPS[spec.kind].src;
    img.alt = '';
    dragGhost.append(img);
  }
  dragGhost.hidden = false;
  document.body.classList.add('is-dragging-item');
}

function moveGhost(event) {
  const { w, h } = itemDrag.spec;
  dragGhost.style.transform = `translate(${event.clientX - w / 2}px, ${event.clientY - h / 2}px)`;
}

function endItemDrag() {
  itemDrag = null;
  dragGhost.hidden = true;
  document.body.classList.remove('is-dragging-item');
}

document.querySelectorAll('[data-add]').forEach((button) => {
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault(); // no focus change / text selection while dragging
    itemDrag = { spec: itemSpec(button), startX: event.clientX, startY: event.clientY, dragging: false };
  });
  // Keyboard activation (Enter / Space) adds to the middle of the board.
  button.addEventListener('click', (event) => {
    if (event.detail === 0) addItem(itemSpec(button), boardCenter());
  });
});

window.addEventListener('pointermove', (event) => {
  if (!itemDrag) return;
  if (!itemDrag.dragging) {
    const moved = Math.hypot(event.clientX - itemDrag.startX, event.clientY - itemDrag.startY);
    if (moved < 5) return;
    itemDrag.dragging = true;
    showGhost(itemDrag.spec);
  }
  moveGhost(event);
});

window.addEventListener('pointerup', (event) => {
  if (!itemDrag) return;
  const { spec, dragging } = itemDrag;
  endItemDrag();
  if (!dragging) {
    // A plain click on the item.
    addItem(spec, boardCenter());
    return;
  }
  // Dropped: only counts when released over the board itself.
  if (document.elementFromPoint(event.clientX, event.clientY) === canvas) {
    if (spec.kind !== 'note') closePopup();
    addItem(spec, pointFromEvent(event));
  }
});

window.addEventListener('pointercancel', () => {
  if (itemDrag) endItemDrag();
});

/** Topmost object under `point` (strokes count within a few px of the line). */
function objectAt(point) {
  for (let i = objects.length - 1; i >= 0; i -= 1) {
    const o = objects[i];
    if (!isVisible(o)) continue;
    if (isRect(o)) {
      if (inObject(o, point)) return o;
    } else if (o.points.some((p) => dist(p, point) <= o.width / 2 + 4)) {
      return o;
    }
  }
  return null;
}

function noteAt(point) {
  for (let i = objects.length - 1; i >= 0; i -= 1) {
    const o = objects[i];
    if (o.type === 'note' && inObject(o, point)) return o;
  }
  return null;
}

const noteEditor = document.querySelector('#note-editor');

function startEditingNote(note) {
  finishEditingNote();
  editingNoteId = note.id;
  const offsetTop = canvas.offsetTop;
  const offsetLeft = canvas.offsetLeft;
  const box = noteTextBox(note);
  const c = toScreen({ x: note.x + note.w / 2, y: note.y + note.h / 2 });
  Object.assign(noteEditor.style, {
    left: `${c.x - note.w / 2 + offsetLeft}px`,
    top: `${c.y - note.h / 2 + offsetTop}px`,
    width: `${note.w}px`,
    height: `${note.h}px`,
    padding: `${box.top}px ${box.right}px 0 ${box.left}px`,
    color: noteTextColor(note),
    transform: `scale(${view.k}) rotate(${note.rotation || 0}rad)`, // zoomed, turned about the note's centre
  });
  noteEditor.placeholder = NOTE_PLACEHOLDER;
  noteEditor.value = note.text;
  noteEditor.hidden = false;
  render();
  noteEditor.focus();
  noteEditor.setSelectionRange(note.text.length, note.text.length);
}

function finishEditingNote() {
  if (editingNoteId === null) return;
  const id = editingNoteId;
  editingNoteId = null;
  noteEditor.hidden = true;
  const note = objects.find((o) => o.id === id);
  if (note && note.text !== noteEditor.value) {
    objects = objects.map((o) => (o.id === id ? { ...o, text: noteEditor.value } : o));
    commit();
  }
  render();
}

noteEditor.addEventListener('blur', finishEditingNote);
noteEditor.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    noteEditor.blur();
  }
});

// ---------------------------------------------------------------------------
// Images (camera / import)
// ---------------------------------------------------------------------------

// `nudge` offsets each of several images added at once, so they don't stack exactly.
function addImage(src, nudge = 0) {
  const img = new Image();
  img.onload = () => {
    const assetId = nextAssetId++;
    imageAssets.set(assetId, img);
    rememberAsset(assetId, img);
    const scale = Math.min(1, MAX_IMAGE_SIZE / img.naturalWidth, MAX_IMAGE_SIZE / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    const obj = {
      id: nextId++,
      type: 'image',
      assetId,
      x: toWorld({ x: canvas.clientWidth / 2 + nudge * 40, y: 0 }).x - w / 2,
      y: toWorld({ x: 0, y: canvas.clientHeight / 2 + nudge * 40 }).y - h / 2,
      w,
      h,
      flipped: false,
    };
    objects.push(obj);
    // Select the new image with the lasso so it can be moved straight away.
    selectTool(lassoButton);
    selectedIds = new Set([obj.id]);
    commit();
    render();
  };
  img.src = src;
}

const fileInput = document.querySelector('#image-file-input');
// Import opens the app's photo picker (js/photo-picker.js, the same one as
// New Post). Its "Import from device…" row still opens the device's own chooser.
const importButton = document.querySelector('#import-button');
importButton.addEventListener('click', () => {
  closePopup();
  PhotoPicker.open({
    returnFocus: importButton,
    onAdd: (srcs) => srcs.forEach((src, i) => addImage(src, i)),
    onFiles: (files) => files.forEach((file, i) => addImage(URL.createObjectURL(file), i)),
  });
});
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (file) addImage(URL.createObjectURL(file));
  fileInput.value = '';
});

const cameraDialog = document.querySelector('#camera-dialog');
const cameraVideo = document.querySelector('#camera-video');
const cameraMessage = document.querySelector('#camera-message');
const cameraCapture = document.querySelector('#camera-capture');
let cameraStream = null;

function showCameraError(text) {
  cameraVideo.hidden = true;
  cameraMessage.hidden = false;
  cameraMessage.textContent = text;
  cameraCapture.disabled = true;
}

document.querySelector('#camera-button').addEventListener('click', async () => {
  closePopup();
  cameraVideo.hidden = false;
  cameraMessage.hidden = true;
  cameraCapture.disabled = true;
  cameraDialog.showModal();

  if (!navigator.mediaDevices?.getUserMedia) {
    showCameraError('Camera is not available in this browser. Use Import instead.');
    return;
  }
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' },
      audio: false,
    });
    if (!cameraDialog.open) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
      return;
    }
    cameraVideo.srcObject = cameraStream;
    cameraCapture.disabled = false;
  } catch {
    showCameraError("Couldn't access the camera. Check the permission, or use Import instead.");
  }
});

cameraCapture.addEventListener('click', () => {
  const { videoWidth: w, videoHeight: h } = cameraVideo;
  if (!w || !h) return;
  const snap = document.createElement('canvas');
  snap.width = w;
  snap.height = h;
  snap.getContext('2d').drawImage(cameraVideo, 0, 0, w, h);
  snap.toBlob((blob) => {
    if (blob) addImage(URL.createObjectURL(blob));
  }, 'image/png');
  cameraDialog.close();
});

cameraDialog.addEventListener('close', () => {
  cameraStream?.getTracks().forEach((t) => t.stop());
  cameraStream = null;
  cameraVideo.srcObject = null;
});

// ---------------------------------------------------------------------------
// Tool option popups (Brush / Eraser / Image)
// ---------------------------------------------------------------------------

let openPopup = null; // { popup, opener }

function positionPopup(popup) {
  const ws = workspace.getBoundingClientRect();
  const bar = leftToolbar.getBoundingClientRect();
  popup.style.left = `${bar.right + 10 - ws.left}px`;
  // Always vertically centred on the left toolbar (kept on screen).
  const centre = bar.top + bar.height / 2 - ws.top;
  const minTop = 77;
  const maxTop = Math.max(minTop, ws.height - popup.offsetHeight - 10);
  const top = Math.min(Math.max(centre - popup.offsetHeight / 2, minTop), maxTop);
  popup.style.top = `${top}px`;
}

function closePopup() {
  if (!openPopup) return;
  openPopup.popup.hidden = true;
  openPopup.opener.classList.remove('popup-open');
  openPopup.opener.setAttribute('aria-expanded', 'false');
  openPopup = null;
}

function openPopupFor(opener) {
  closePopup();
  const popup = document.getElementById(opener.dataset.popup);
  if (!popup) return;
  popup.hidden = false;
  positionPopup(popup, opener);
  opener.classList.add('popup-open');
  opener.setAttribute('aria-expanded', 'true');
  openPopup = { popup, opener };
}

// Close when clicking anywhere outside the popup and its button.
document.addEventListener(
  'pointerdown',
  (event) => {
    if (!openPopup) return;
    const { popup, opener } = openPopup;
    if (!popup.contains(event.target) && !opener.contains(event.target)) closePopup();
  },
  true,
);

window.addEventListener('resize', () => {
  if (openPopup) positionPopup(openPopup.popup, openPopup.opener);
});

function setRadio(group, selected) {
  group.querySelectorAll('[role="radio"]').forEach((item) => {
    const on = item === selected;
    item.classList.toggle('active', on);
    item.setAttribute('aria-checked', String(on));
  });
}

document.querySelectorAll('[data-size-group]').forEach((group) => {
  group.querySelectorAll('[data-size]').forEach((button) => {
    button.addEventListener('click', () => {
      setRadio(group, button);
      if (group.dataset.sizeGroup === 'brush') brush.size = button.dataset.size;
      else if (group.dataset.sizeGroup === 'measure') measureSize = button.dataset.size;
      else eraserSize = button.dataset.size;
      render();
    });
  });
});


const swatchGroup = document.querySelector('.swatches');
swatchGroup.querySelectorAll('[data-color]').forEach((button) => {
  button.addEventListener('click', () => {
    setRadio(swatchGroup, button);
    brush.color = button.dataset.color;
  });
});

// ---------------------------------------------------------------------------
// Toolbars
// ---------------------------------------------------------------------------

const actionButtons = Object.fromEntries(
  [...document.querySelectorAll('[data-action]')].map((b) => [b.dataset.action, b]),
);
const lassoButton = document.querySelector('.top-toolbar [data-tool="lasso"]');

function updateToolbar() {
  const hasSelection = selectedIds.size > 0;
  actionButtons.undo.disabled = historyIndex <= 0;
  actionButtons.redo.disabled = historyIndex >= history.length - 1;
  ['front', 'back', 'mirror', 'duplicate'].forEach((name) => {
    actionButtons[name].disabled = !hasSelection;
  });
}

function currentToolSet() {
  return document.querySelector(`[data-tool-set="${workspace.dataset.mode}"]`);
}

function selectTool(button) {
  const tool = button.dataset.tool;
  // Only one tool is highlighted: picking lasso clears the left toolbar,
  // picking a left tool clears lasso and the rest of its own set.
  document.querySelectorAll('[data-tool].active').forEach((item) => {
    const set = item.closest('[data-tool-set]');
    if (!set || button === lassoButton || set === button.closest('[data-tool-set]')) {
      item.classList.remove('active');
    }
  });
  button.classList.add('active');
  activeTool = tool;
  if (tool === 'ruler') ensureRuler();
  if (tool !== 'lasso') clearSelection();
  updateCursor(hoverPoint);
  render();
}

function selectToolByName(name) {
  const set = currentToolSet();
  const button =
    name === 'lasso'
      ? lassoButton
      : set.querySelector(`[data-tool="${name}"]`) || (name === 'pencil' && set.querySelector('[data-tool="pen"]'));
  if (!button) return;
  closePopup();
  selectTool(button);
}

// Tool buttons select their tool; buttons with a popup also toggle it.
document.querySelectorAll('[data-tool], [data-popup]').forEach((button) => {
  if (button.dataset.popup) button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => {
    const wasOpen = openPopup?.opener === button;
    if (button.dataset.tool) selectTool(button);
    if (wasOpen) closePopup();
    else if (button.dataset.popup) openPopupFor(button);
    else closePopup();
  });
});

// ---------------------------------------------------------------------------
// Tool tutorials (Figma 2638:23534): hover a tool (or press and hold it on a
// touch screen, or tab to it) and a card pops up beside it, its arrow pointing
// at the tool, playing a short clip of what the tool does. Any tool with
// data-tip-image gets one; data-tip-gif is the clip (loaded on first show, the
// still image shows until it's ready). The card is only a picture: nothing on it is clickable.
// ---------------------------------------------------------------------------

const tipPanel = document.querySelector('#tool-tip');
const tipImage = document.querySelector('#tool-tip-image');
const TIP_HOVER_DELAY = 400; // ms of hovering before it shows
const TIP_HOLD_DELAY = 450; // ms of holding (touch) before it shows
const TIP_HIDE_DELAY = 250; // time to move the mouse from the tool onto the card
const TIP_GAP = 22; // from the toolbar's edge to the card (room for the arrow)
const loadedClips = new Set(); // clips already downloaded
let tipFor = null; // the tool the card is showing
let tipShowTimer = null;
let tipHideTimer = null;

/** Put the card beside the toolbar, its arrow level with the tool's middle. */
function placeTip(tool) {
  const t = tool.getBoundingClientRect();
  const bar = tool.closest('.left-toolbar')?.getBoundingClientRect() || t;
  const h = tipPanel.offsetHeight;
  const middle = t.top + t.height / 2;
  const top = Math.min(Math.max(8, middle - h * 0.566), window.innerHeight - h - 8); // arrow sits 56.6% down in the design
  tipPanel.style.left = `${bar.right + TIP_GAP}px`;
  tipPanel.style.top = `${top}px`;
  tipPanel.style.setProperty('--arrow-y', `${Math.min(Math.max(16, middle - top), h - 16)}px`);
}

function showTip(tool) {
  clearTimeout(tipShowTimer);
  clearTimeout(tipHideTimer);
  if (tipFor === tool) return;
  tipFor = tool;
  const { tipImage: still, tipGif: clip, tipAlt } = tool.dataset;
  tipImage.src = clip && loadedClips.has(clip) ? clip : still;
  tipImage.alt = tipAlt || '';
  if (clip && !loadedClips.has(clip)) {
    // The clip is big: fetch it in the background and swap it in when it's ready
    const pre = new Image();
    pre.onload = () => {
      loadedClips.add(clip);
      if (tipFor === tool) tipImage.src = clip;
    };
    pre.src = clip;
  }
  tipPanel.hidden = false;
  placeTip(tool);
  requestAnimationFrame(() => requestAnimationFrame(() => tipPanel.classList.add('is-shown')));
}

function hideTip() {
  clearTimeout(tipShowTimer);
  clearTimeout(tipHideTimer);
  if (!tipFor) return;
  tipFor = null;
  tipPanel.classList.remove('is-shown');
  const done = () => { if (!tipFor) tipPanel.hidden = true; };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) done();
  else setTimeout(done, 180); // after the fade
}

const hideTipSoon = () => {
  clearTimeout(tipHideTimer);
  tipHideTimer = setTimeout(hideTip, TIP_HIDE_DELAY);
};

window.addEventListener('resize', () => { if (tipFor) placeTip(tipFor); });

document.querySelectorAll('[data-tip-image]').forEach((tool) => {
  let heldOpen = false; // a long press opened the tip: don't also open the tool's popup

  tool.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(tipHideTimer);
    if (tipFor && tipFor !== tool) showTip(tool); // already showing one: switch straight away
    else if (!tipFor) tipShowTimer = setTimeout(() => showTip(tool), TIP_HOVER_DELAY);
  });
  tool.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(tipShowTimer);
    hideTipSoon();
  });

  // Touch / pen: press and hold
  tool.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    heldOpen = false;
    tipShowTimer = setTimeout(() => { heldOpen = true; showTip(tool); }, TIP_HOLD_DELAY);
  });
  ['pointerup', 'pointercancel'].forEach((type) => tool.addEventListener(type, () => clearTimeout(tipShowTimer)));
  tool.addEventListener('contextmenu', (event) => { if (heldOpen) event.preventDefault(); });
  // Runs before the tool's own click handler (capture), so a long press doesn't open the popup
  tool.addEventListener('click', (event) => {
    if (heldOpen) { heldOpen = false; event.stopImmediatePropagation(); }
  }, true);

  // Keyboard
  // focusin/focusout so a group (the mode toggle) works too: its buttons take the focus
  tool.addEventListener('focusin', (event) => { if (event.target.matches(':focus-visible')) showTip(tool); });
  tool.addEventListener('focusout', (event) => {
    if (!tipPanel.contains(event.relatedTarget) && !tool.contains(event.relatedTarget)) hideTipSoon();
  });
});

// Moving onto the panel (to press Learn more) keeps it open
tipPanel.addEventListener('pointerenter', () => clearTimeout(tipHideTimer));
tipPanel.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') hideTipSoon(); });
tipPanel.addEventListener('focusout', (event) => { if (!tipPanel.contains(event.relatedTarget) && event.relatedTarget !== tipFor) hideTipSoon(); });

// Touch: tapping anywhere else closes it. Escape closes it too.
document.addEventListener('pointerdown', (event) => {
  if (tipFor && !tipPanel.contains(event.target) && !tipFor.contains(event.target)) hideTip();
});
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && tipFor) hideTip(); });

// ---------------------------------------------------------------------------
// Tutorials button (bottom-left): one panel with every tool's tutorial clip.
// Built from the same data-tip-* attributes, so a new tool tutorial shows up
// here automatically. The clips only download once the panel is opened.
// ---------------------------------------------------------------------------

const tutorialsButton = document.querySelector('#tutorials-button');
const tutorialsPanel = document.querySelector('#tutorials-panel');
const tutorialsList = document.querySelector('#tutorials-list');

const listedTips = new Set(); // a tool in both toolbars (the keycard) is listed once
document.querySelectorAll('[data-tip-image]').forEach((tool) => {
  const { tipImage: still, tipGif: clip, tipAlt } = tool.dataset;
  if (listedTips.has(still)) return;
  listedTips.add(still);
  const item = document.createElement('li');
  const img = document.createElement('img');
  img.src = still;
  img.alt = tipAlt || '';
  img.loading = 'lazy';
  if (clip) img.dataset.clip = clip;
  item.append(img);
  tutorialsList.append(item);
});

function openTutorials() {
  hideTip();
  tutorialsPanel.hidden = false;
  tutorialsButton.setAttribute('aria-expanded', 'true');
  tutorialsList.querySelectorAll('img[data-clip]').forEach((img) => {
    const clip = img.dataset.clip;
    if (loadedClips.has(clip)) { img.src = clip; return; }
    const pre = new Image();
    pre.onload = () => { loadedClips.add(clip); img.src = clip; };
    pre.src = clip;
  });
  document.querySelector('#tutorials-close').focus();
}

function closeTutorials({ returnFocus = false } = {}) {
  if (tutorialsPanel.hidden) return;
  tutorialsPanel.hidden = true;
  tutorialsButton.setAttribute('aria-expanded', 'false');
  if (returnFocus) tutorialsButton.focus();
}

tutorialsButton.addEventListener('click', () => {
  if (tutorialsPanel.hidden) openTutorials();
  else closeTutorials();
});
document.querySelector('#tutorials-close').addEventListener('click', () => closeTutorials({ returnFocus: true }));
document.addEventListener('pointerdown', (event) => {
  if (!tutorialsPanel.contains(event.target) && !tutorialsButton.contains(event.target)) closeTutorials();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !tutorialsPanel.hidden) closeTutorials({ returnFocus: true });
});

const actions = {
  undo,
  redo,
  front: bringToFront,
  back: sendToBack,
  mirror,
  duplicate,
};

Object.entries(actionButtons).forEach(([name, button]) => {
  button.addEventListener('click', () => actions[name]());
});

function setMode(mode) {
  closePopup();
  closeMeasureEditor();
  workspace.dataset.mode = mode;
  // Measuring lines hide outside draft mode, so they can't stay selected.
  selectedIds = new Set(selectedObjects().filter(isVisible).map((o) => o.id));
  updateToolbar();
  document.querySelectorAll('.mode-button[data-mode]').forEach((item) => {
    const isActive = item.dataset.mode === mode;
    item.classList.toggle('active', isActive);
    item.setAttribute('aria-pressed', String(isActive));
  });
  document.querySelectorAll('[data-tool-set]').forEach((set) => {
    set.hidden = set.dataset.toolSet !== mode;
  });
  if (activeTool !== 'lasso') {
    const set = currentToolSet();
    const current = set.querySelector('[data-tool].active') || set.querySelector('[data-tool]');
    selectTool(current);
  }
  render(); // measuring lines show / hide with the mode
}

document.querySelectorAll('.mode-button[data-mode]').forEach((button) => {
  button.addEventListener('click', () => setMode(button.dataset.mode));
});

// ---------------------------------------------------------------------------
// Keyboard shortcuts
// ---------------------------------------------------------------------------

window.addEventListener('keydown', (event) => {
  if (document.querySelector('dialog[open]')) return;
  const { target } = event;
  if (target instanceof Element && target.closest('input, textarea, [contenteditable="true"]')) return;
  if (gesture) return;

  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();

  if (mod && key === 'z') {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  } else if (mod && key === 'y') {
    event.preventDefault();
    redo();
  } else if (mod && key === 'd') {
    event.preventDefault();
    duplicate();
  } else if (mod) {
    // leave other browser shortcuts alone
  } else if (event.key === 'Delete' || event.key === 'Backspace') {
    deleteSelection();
  } else if (event.key === 'Escape') {
    if (openPopup) closePopup();
    else if (openCard) closeCardPopup();
    else clearSelection();
  } else if (event.key === ']') {
    bringToFront();
  } else if (event.key === '[') {
    sendToBack();
  } else if (event.shiftKey && key === 'h') {
    mirror();
  } else if (key === 'p') {
    selectToolByName('pencil');
  } else if (key === 'e') {
    selectToolByName('eraser');
  } else if (key === 'l') {
    selectToolByName('lasso');
  }
});

// ---------------------------------------------------------------------------
// Other UI
// ---------------------------------------------------------------------------

// Back (same arrow as the post page): wherever you came from, or Home if
// the board was opened directly.
document.querySelector('.back-button').addEventListener('click', () => {
  if (window.history.length > 1) window.history.back();
  else window.location.href = 'index.html';
});

// Keycard Gallery opens this draft board's keyring (keyringHref, at the end).
document.querySelector('#gallery-button').addEventListener('click', () => {
  window.location.href = keyringHref();
});

const finishButton = document.querySelector('#finish-button');
const finishDialog = document.querySelector('#finish-dialog');
finishButton.addEventListener('click', () => {
  // Finishing saves the board as done, and the Keyring button opens its keyring.
  saveBoardNow({ finished: true });
  finishDialog.querySelector('.finish-keyring').href = keyringHref();
  finishDialog.showModal();
  finishDialog.focus(); // not the button, so it shows no focus ring until tabbed to
});
// Click the dimmed board around the pop-up to go back to the draft (Esc works too).
finishDialog.addEventListener('click', (event) => {
  if (event.target === finishDialog) finishDialog.close();
});
document.querySelector('#finish-close').addEventListener('click', () => finishDialog.close());

// ---------------------------------------------------------------------------
// Bodice pattern: fit the 1366×1024 design artboard into the window, and let
// the "?" chips explain each measurement.
// ---------------------------------------------------------------------------

function fitPattern() {
  const scale = Math.min(1, window.innerWidth / 1366, window.innerHeight / 1024);
  workspace.style.setProperty('--pattern-scale', String(scale));
}

// What each measurement means (Figma "3D VIEW + CONTEXT"). Only Bust has a
// 3D view in the design so far; the others show title + text.
const MEASUREMENTS = {
  bust: {
    title: 'Bust',
    media: 'assets/measure-bust.gif',
    text: 'The distance around the fullest part of your chest. In sewing, this is the main measurement for fitting tops, dresses, and jackets.',
  },
  neckline: {
    title: 'Neckline',
    text: 'The distance around the base of your neck, where a necklace would rest. In sewing, it sets the size of the neck opening and collar.',
  },
  waist: {
    title: 'Waist',
    text: 'The distance around the narrowest part of your torso, usually just above the belly button. In sewing, it sets where skirts, trousers, and fitted tops sit.',
  },
  hip: {
    title: 'Hip',
    text: 'The distance around the fullest part of your hips and seat. In sewing, it makes sure skirts, trousers, and dresses have room to move.',
  },
};

const measureValues = {}; // key → what the person typed, e.g. "50cm"
const measureCard = document.querySelector('#measure-card');
const measureCardImg = measureCard.querySelector('img');
let openMeasure = null; // the open .measure-label

function showMeasureValue(label) {
  const name = label.querySelector('.measure-name');
  const key = label.dataset.measure;
  name.textContent = MEASUREMENTS[key].title;
  if (measureValues[key]) {
    const value = document.createElement('span');
    value.className = 'measure-value';
    value.textContent = measureValues[key];
    name.append(value);
  }
}

/**
 * Sit the open input just above its measuring line (above the whole curve
 * for the neckline), nudged sideways if it would collide with the top toolbar.
 */
function placeMeasureInput(label) {
  const field = label.querySelector(".measure-input");
  const line = measureLine(label.dataset.measure);
  if (!field || field.hidden || !line) return;
  field.style.transform = "";
  const input = field.querySelector("input");
  const inputRect = input.getBoundingClientRect();
  const fieldRect = field.getBoundingClientRect();
  const lineRect = line.getBoundingClientRect();
  const scale = inputRect.height / input.offsetHeight || 1; // the pattern artboard is scaled
  const GAP = 8;
  const dy = lineRect.top - GAP - inputRect.bottom;
  let dx = 0;
  const bar = document.querySelector(".top-toolbar")?.getBoundingClientRect();
  const top = fieldRect.top + dy;
  const bottom = fieldRect.bottom + dy;
  if (bar && top < bar.bottom + GAP && bottom > bar.top && fieldRect.right > bar.left - GAP && fieldRect.left < bar.right) {
    dx = bar.left - GAP - fieldRect.right;
  }
  field.style.transform = `translate(${dx / scale}px, ${dy / scale}px)`;
}

/** Keep the card fully inside the workspace (and below the top toolbar). */
function clampMeasureCard() {
  const ws = workspace.getBoundingClientRect();
  const bar = document.querySelector(".top-toolbar")?.getBoundingClientRect();
  const minTop = bar ? bar.bottom - ws.top + 10 : 77;
  const maxW = Math.max(240, ws.width - 20);
  if (measureCard.offsetWidth > maxW) measureCard.style.width = `${maxW}px`;
  const left = Math.min(Math.max(measureCard.offsetLeft, 10), ws.width - measureCard.offsetWidth - 10);
  const top = Math.min(Math.max(measureCard.offsetTop, minTop), Math.max(minTop, ws.height - measureCard.offsetHeight - 10));
  measureCard.style.left = `${left}px`;
  measureCard.style.top = `${top}px`;
}

// The 3D view card can be dragged anywhere and resized from its corner grip.
// Its size is remembered between measurements; its position resets when a
// different measurement opens it.
let cardGesture = null;
measureCard.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  event.preventDefault(); // keep focus in the measurement input
  const resizing = event.target.closest(".measure-card-resize");
  cardGesture = {
    mode: resizing ? "resize" : "move",
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    left: measureCard.offsetLeft,
    top: measureCard.offsetTop,
    width: measureCard.offsetWidth,
  };
  try { measureCard.setPointerCapture(event.pointerId); } catch {}
  if (!resizing) measureCard.classList.add("is-dragging");
});
measureCard.addEventListener("pointermove", (event) => {
  if (!cardGesture || event.pointerId !== cardGesture.id) return;
  const dx = event.clientX - cardGesture.x;
  const dy = event.clientY - cardGesture.y;
  if (cardGesture.mode === "move") {
    measureCard.style.left = `${cardGesture.left + dx}px`;
    measureCard.style.top = `${cardGesture.top + dy}px`;
  } else {
    // Height follows the width, since the 3D view keeps its aspect ratio.
    const ws = workspace.getBoundingClientRect();
    const maxW = Math.min(720, ws.width - cardGesture.left - 10);
    const width = Math.min(Math.max(cardGesture.width + Math.max(dx, dy), 240), maxW);
    measureCard.style.width = `${width}px`;
  }
  clampMeasureCard();
});
const endCardGesture = (event) => {
  if (!cardGesture || event.pointerId !== cardGesture.id) return;
  cardGesture = null;
  measureCard.classList.remove("is-dragging");
};
measureCard.addEventListener("pointerup", endCardGesture);
measureCard.addEventListener("pointercancel", endCardGesture);

function positionMeasureCard(label) {
  const ws = workspace.getBoundingClientRect();
  const field = label.querySelector(".measure-input");
  const r = (field && !field.hidden ? field : label).getBoundingClientRect();
  const cardW = measureCard.offsetWidth;
  const cardH = measureCard.offsetHeight;
  // To the right of the input; flip to the left if there's no room.
  let left = r.right - ws.left + 16;
  if (left + cardW > ws.width - 10) left = r.left - ws.left - cardW - 16;
  // Stay clear of the top toolbar.
  const bar = document.querySelector(".top-toolbar")?.getBoundingClientRect();
  const minTop = bar ? bar.bottom - ws.top + 10 : 77;
  const top = Math.min(Math.max(r.top - ws.top - 20, minTop), ws.height - cardH - 10);
  measureCard.style.left = `${Math.max(10, left)}px`;
  measureCard.style.top = `${top}px`;
  clampMeasureCard();
}

/**
 * A valid measurement is a positive number with an optional unit
 * (cm by default; mm and inches also accepted), eg. "50", "50cm", "19.5 in".
 * Returns the tidy value ("50 cm") or null if it isn't valid.
 */
function parseMeasurement(text) {
  const m = text.trim().match(/^(\d+(?:[.,]\d+)?)\s*(cm|mm|in|inch|inches|")?$/i);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  if (!(n > 0)) return null;
  const unit = (m[2] || 'cm').toLowerCase();
  return `${n} ${unit === 'mm' || unit === 'cm' ? unit : 'in'}`;
}

const measureLine = (key) => document.querySelector(`.measure-line[data-line="${key}"]`);

// Where each measurement runs on the front bodice (bodice coordinates, traced
// from the outline artwork). Each path starts at its label's side so the
// highlight extends out from the label.
const MEASURE_PATHS = {
  neckline:
    'M156 2 L166 14 L174 22 L182 28 L190 34 L198 38 L206 41 L214 44 L222 45 L230 46 L238 47 ' +
    'L246 47 L254 46 L262 45 L270 42 L278 39 L286 36 L294 31 L302 25 L310 17 L318 8 L324 2',
  bust: 'M1 236 L480 236',
  waist: 'M47 457 L435 457',
  hip: 'M0 667.5 L480.7 667.5',
};
// The visible line is dashed, so it can't animate its own dash offset to grow.
// Instead each line is masked by a solid copy of the path that "draws" itself.
const SVG_NS = 'http://www.w3.org/2000/svg';
const measureReveal = (key) => document.getElementById(`measure-reveal-${key}`);
Object.entries(MEASURE_PATHS).forEach(([key, d]) => {
  const line = measureLine(key);
  if (!line) return;
  line.setAttribute('d', d);
  const svg = line.ownerSVGElement;
  let defs = svg.querySelector('defs');
  if (!defs) defs = svg.insertBefore(document.createElementNS(SVG_NS, 'defs'), svg.firstChild);
  const mask = document.createElementNS(SVG_NS, 'mask');
  mask.id = `measure-mask-${key}`;
  // Default mask bounds are the path's bounding box, which is zero-height for straight lines.
  mask.setAttribute('maskUnits', 'userSpaceOnUse');
  mask.setAttribute('x', '-20');
  mask.setAttribute('y', '-20');
  mask.setAttribute('width', '540');
  mask.setAttribute('height', '720');
  const reveal = document.createElementNS(SVG_NS, 'path');
  reveal.id = `measure-reveal-${key}`;
  reveal.setAttribute('class', 'measure-reveal');
  reveal.setAttribute('d', d);
  reveal.setAttribute('pathLength', '1');
  mask.appendChild(reveal);
  defs.appendChild(mask);
  line.setAttribute('mask', `url(#${mask.id})`);
});

/** Toggle a state class on a measurement's line and its reveal mask together. */
function setLineState(key, cls, on) {
  measureLine(key)?.classList.toggle(cls, on);
  measureReveal(key)?.classList.toggle(cls, on);
}

/** Reflect a measurement's state on its label and line: blue until defined, then dark grey. */
function syncMeasureState(label) {
  const key = label.dataset.measure;
  const defined = !!measureValues[key];
  label.classList.toggle('is-defined', defined);
  // Defined: the "?" is hidden and the label + value is the button that re-opens it.
  const name = label.querySelector('.measure-name');
  if (defined) {
    name.setAttribute('role', 'button');
    name.tabIndex = 0;
    name.setAttribute('aria-label', `${MEASUREMENTS[key].title} ${measureValues[key]}: edit measurement`);
  } else {
    name.removeAttribute('role');
    name.removeAttribute('tabindex');
    name.removeAttribute('aria-label');
  }
  setLineState(key, 'is-defined', defined);
  showMeasureValue(label);
}

function setMeasureError(label, show) {
  label.querySelector('.measure-error').hidden = !show;
  const input = label.querySelector('input');
  input.classList.remove('is-invalid');
  if (show) {
    void input.offsetWidth; // restart the shake
    input.classList.add('is-invalid');
  }
}

/**
 * Close the open measurement. `commit` = the person confirmed (Enter): an
 * invalid value keeps the field open with an error. Otherwise (click away /
 * Esc) an invalid edit is simply discarded.
 */
function closeMeasure({ commit = false } = {}) {
  if (!openMeasure) return true;
  const label = openMeasure;
  const key = label.dataset.measure;
  const raw = label.querySelector('input').value;
  const parsed = parseMeasurement(raw);
  if (raw.trim() === '') {
    delete measureValues[key];
  } else if (parsed) {
    measureValues[key] = parsed;
  } else if (commit) {
    setMeasureError(label, true);
    return false;
  }
  openMeasure = null;
  setMeasureError(label, false);
  label.classList.remove('is-open');
  label.querySelector('.measure-input').hidden = true;
  label.querySelector('.measure-chip').setAttribute('aria-expanded', 'false');
  setLineState(key, 'is-active', false);
  syncMeasureState(label);
  measureCard.hidden = true;
  return true;
}

function openMeasureLabel(label) {
  closeMeasure();
  const info = MEASUREMENTS[label.dataset.measure];
  openMeasure = label;
  label.classList.add('is-open');
  label.querySelector('.measure-chip').setAttribute('aria-expanded', 'true');
  const field = label.querySelector('.measure-input');
  field.hidden = false;
  const input = field.querySelector('input');
  input.value = measureValues[label.dataset.measure] || '';
  setMeasureError(label, false);

  // Highlight the measurement on the pattern: the blue line extends out from the label.
  const key = label.dataset.measure;
  setLineState(key, 'is-active', false);
  void measureLine(key)?.getBoundingClientRect(); // restart the extend animation
  setLineState(key, 'is-active', true);

  measureCard.querySelector('.measure-card-title').textContent = info.title;
  measureCard.querySelector('.measure-card-text').textContent = info.text;
  measureCard.classList.toggle('no-media', !info.media);
  if (info.media) {
    // The 3D view is a large animated GIF, so it's only loaded when first needed.
    if (measureCardImg.getAttribute('src') !== info.media) measureCardImg.src = info.media;
    measureCardImg.alt = `${info.title} measurement on a 3D figure`;
    measureCardImg.hidden = false;
  } else {
    measureCardImg.hidden = true;
  }
  measureCard.hidden = false;
  placeMeasureInput(label);
  positionMeasureCard(label);
  input.focus();
}

document.querySelectorAll('.measure-label').forEach((label) => {
  label.querySelector('.measure-chip').addEventListener('click', () => openMeasureLabel(label));
  const name = label.querySelector('.measure-name');
  name.addEventListener('click', () => {
    if (label.classList.contains('is-defined')) openMeasureLabel(label);
  });
  name.addEventListener('keydown', (event) => {
    if (label.classList.contains('is-defined') && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openMeasureLabel(label);
    }
  });
  const input = label.querySelector('input');
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      closeMeasure({ commit: true });
    } else if (event.key === 'Escape') {
      event.preventDefault();
      input.value = measureValues[label.dataset.measure] || ''; // cancel the edit
      closeMeasure();
    }
  });
  input.addEventListener('input', () => setMeasureError(label, false));
});

// Clicking anywhere except the open input or its card closes it.
document.addEventListener('pointerdown', (event) => {
  if (!openMeasure) return;
  if (openMeasure.contains(event.target) || measureCard.contains(event.target)) return;
  closeMeasure();
});

// Leaving draft mode hides the labels, so close any open one.
document.querySelectorAll('.mode-button[data-mode]').forEach((button) => {
  button.addEventListener('click', closeMeasure);
});

// ---------------------------------------------------------------------------
// Measuring-line editor: name the line (blank = "Unlabelled") and enter its
// measurement. Same states as the pattern's measurements: blue until a valid
// value is entered, then dark grey; an invalid value shows an error.
// ---------------------------------------------------------------------------

const measureEditor = document.querySelector('#measure-editor');
const measureEditorName = measureEditor.querySelector('[name="measure-name"]');
const measureEditorValue = measureEditor.querySelector('[name="measure-value"]');
const measureEditorError = measureEditor.querySelector('.measure-error');
let measureEdit = null; // { id } of the measuring line being edited

function showMeasureEditorError(show) {
  measureEditorError.hidden = !show;
  measureEditorValue.classList.remove('is-invalid');
  if (show) {
    void measureEditorValue.offsetWidth; // restart the shake
    measureEditorValue.classList.add('is-invalid');
  }
}

/** Sit the editor just above the line (or below it if there's no room), inside the window. */
function positionMeasureEditor(o) {
  const wb = objectBounds(o);
  const tl = toScreen(wb);
  const b = { x: tl.x, y: tl.y, w: wb.w * view.k, h: wb.h * view.k };
  const a = toScreen(measureAnchor(o));
  const ws = workspace.getBoundingClientRect();
  const bar = document.querySelector('.top-toolbar').getBoundingClientRect();
  const w = measureEditor.offsetWidth;
  const h = measureEditor.offsetHeight;
  const minTop = bar.bottom - ws.top + 10;
  let top = canvas.offsetTop + b.y - 10 - h;
  if (top < minTop) top = canvas.offsetTop + b.y + b.h + 10;
  top = Math.min(Math.max(top, minTop), ws.height - h - 10);
  const left = Math.min(Math.max(canvas.offsetLeft + a.x - w / 2, 10), ws.width - w - 10);
  measureEditor.style.left = `${left}px`;
  measureEditor.style.top = `${top}px`;
}

function openMeasureEditor(o) {
  closeMeasureEditor();
  closeMeasure();
  measureEdit = { id: o.id };
  measureEditorName.value = o.name;
  measureEditorValue.value = o.value;
  showMeasureEditorError(false);
  measureEditor.hidden = false;
  positionMeasureEditor(o);
  render();
  measureEditorValue.focus();
}

/**
 * Close the editor. `confirm` = Enter: an invalid value keeps it open with an
 * error. Clicking away saves the name and drops an invalid value; `cancel`
 * (Esc) drops every change.
 */
function closeMeasureEditor({ confirm = false, cancel = false } = {}) {
  if (!measureEdit) return true;
  const o = objects.find((item) => item.id === measureEdit.id);
  if (o && !cancel) {
    const raw = measureEditorValue.value;
    const parsed = parseMeasurement(raw);
    let { value } = o;
    if (raw.trim() === '') value = '';
    else if (parsed) value = parsed;
    else if (confirm) {
      showMeasureEditorError(true);
      return false;
    }
    const name = measureEditorName.value.trim();
    if (name !== o.name || value !== o.value) {
      objects = objects.map((item) => (item.id === o.id ? { ...item, name, value } : item));
      measureEdit = null;
      commit();
    }
  }
  measureEdit = null;
  measureEditor.hidden = true;
  showMeasureEditorError(false);
  render();
  return true;
}

measureEditorName.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    measureEditorValue.focus(); // renamed: on to the measurement
  } else if (event.key === 'Escape') {
    event.preventDefault();
    closeMeasureEditor({ cancel: true });
  }
});
measureEditorValue.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    closeMeasureEditor({ confirm: true });
  } else if (event.key === 'Escape') {
    event.preventDefault();
    closeMeasureEditor({ cancel: true });
  }
});
measureEditorValue.addEventListener('input', () => showMeasureEditorError(false));

// Clicking anywhere else closes it (capture, so a click that opens another
// line's editor closes this one first).
document.addEventListener(
  'pointerdown',
  (event) => {
    if (measureEdit && !measureEditor.contains(event.target)) closeMeasureEditor();
  },
  true,
);

window.addEventListener('resize', () => {
  resizeCanvas();
  fitPattern();
  if (measureEdit) {
    const o = objects.find((item) => item.id === measureEdit.id);
    if (o) positionMeasureEditor(o);
  }
  if (openMeasure) {
    placeMeasureInput(openMeasure);
    clampMeasureCard(); // keep wherever it was moved, just inside the window
  }
});
resizeCanvas();
fitPattern();
commit();

// ---------------------------------------------------------------------------
// Zoom: scroll the mouse wheel (or pinch a trackpad) over the board, or pinch with two
// fingers on a touchscreen. Zooms about the pointer / between the fingers; two fingers
// also pan. The pattern, its labels and the dotted background zoom with the drawings.
// ---------------------------------------------------------------------------

const patternLayers = [...document.querySelectorAll('.pattern-layer')];
const zoomButton = document.querySelector('#zoom-reset');

function applyView() {
  const ox = canvas.offsetLeft;
  const oy = canvas.offsetTop;
  patternLayers.forEach((el) => {
    el.style.transformOrigin = `${ox}px ${oy}px`;
    el.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`;
  });
  workspace.style.backgroundSize = `${24 * view.k}px ${24 * view.k}px`;
  workspace.style.backgroundPosition = `${ox + view.x + view.k * (3 - ox)}px ${oy + view.y + view.k * (2 - oy)}px`;
  zoomButton.textContent = `${Math.round(view.k * 100)}%`;
  zoomButton.hidden = Math.abs(view.k - 1) < 0.005 && Math.abs(view.x) < 0.5 && Math.abs(view.y) < 0.5;
  // In-place editors would drift: close them; the measuring-line editor follows its line.
  finishEditingNote();
  finishCardField();
  closeCardPopup();
  render();
  if (measureEdit) {
    const o = objects.find((item) => item.id === measureEdit.id);
    if (o) positionMeasureEditor(o);
  }
}

function panBy(dx, dy) {
  view.x += dx;
  view.y += dy;
  applyView();
}

/** Wheel notches come in big whole steps with no sideways part; trackpads send small, smooth ones. */
let wheelIsMouse = false;
let wheelSeenAt = 0;
function looksLikeMouseWheel(event) {
  if (event.deltaMode !== 0) return true; // line / page steps = a wheel
  const now = performance.now();
  // decide at the start of each scroll and keep that for the rest of it
  if (now - wheelSeenAt > 250) {
    wheelIsMouse = event.deltaX === 0 && Math.abs(event.deltaY) >= 50 && Number.isInteger(event.deltaY);
  }
  wheelSeenAt = now;
  return wheelIsMouse;
}

/** Zoom to `k`, keeping the canvas point `at` (canvas pixels) still. */
function zoomAt(at, k) {
  const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, k));
  const w = toWorld(at);
  view.k = next;
  view.x = at.x - w.x * next;
  view.y = at.y - w.y * next;
  applyView();
}

workspace.addEventListener(
  'wheel',
  (event) => {
    if (!(event.target instanceof Element) || !event.target.closest('#drawing-canvas, .pattern-layer')) return;
    event.preventDefault(); // no page zoom / scroll
    const rect = canvas.getBoundingClientRect();
    const lines = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
    const dx = event.deltaX * lines;
    const dy = event.deltaY * lines;
    // Mouse wheel notches (and trackpad pinches, which arrive as ctrl + wheel) zoom;
    // a two-finger trackpad scroll (small, smooth deltas, often sideways) pans.
    if (event.ctrlKey || looksLikeMouseWheel(event)) {
      const speed = event.ctrlKey ? 0.01 : 0.0015;
      zoomAt({ x: event.clientX - rect.left, y: event.clientY - rect.top }, view.k * Math.exp(-dy * speed));
    } else {
      panBy(event.shiftKey && !dx ? -dy : -dx, event.shiftKey && !dx ? 0 : -dy);
    }
  },
  { passive: false },
);

// Two-finger pinch (touch). Runs before the drawing handlers (capture) and swallows
// the events while pinching, so the fingers never draw.
const touches = new Map(); // pointerId → { x, y } (canvas pixels)
let pinch = null; // { dist, mid, view }

function touchPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}
function pinchState() {
  const [a, b] = [...touches.values()];
  return { dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
}

canvas.addEventListener(
  'pointerdown',
  (event) => {
    if (event.pointerType !== 'touch') return;
    touches.set(event.pointerId, touchPoint(event));
    if (touches.size !== 2) return;
    // The first finger may have started a stroke: a pinch isn't a drawing.
    if (gesture?.type === 'draw' || gesture?.type === 'lasso') gesture = null;
    else if (gesture) endGesture();
    pinch = { ...pinchState(), view: { ...view } };
    event.stopImmediatePropagation();
    render();
  },
  true,
);
canvas.addEventListener(
  'pointermove',
  (event) => {
    if (!touches.has(event.pointerId)) return;
    touches.set(event.pointerId, touchPoint(event));
    if (!pinch || touches.size < 2) return;
    event.stopImmediatePropagation();
    const now = pinchState();
    const k = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, pinch.view.k * (now.dist / pinch.dist)));
    // the board point that was under the fingers' midpoint stays under it (pinch + pan)
    const w = { x: (pinch.mid.x - pinch.view.x) / pinch.view.k, y: (pinch.mid.y - pinch.view.y) / pinch.view.k };
    view.k = k;
    view.x = now.mid.x - w.x * k;
    view.y = now.mid.y - w.y * k;
    applyView();
  },
  true,
);
function liftTouch(event) {
  if (!touches.delete(event.pointerId)) return;
  if (pinch) {
    event.stopImmediatePropagation();
    if (touches.size < 2) pinch = null;
  }
}
canvas.addEventListener('pointerup', liftTouch, true);
canvas.addEventListener('pointercancel', liftTouch, true);

// Middle mouse button (wheel click): drag to move around the board.
let midPan = null; // { x, y } last pointer position
canvas.addEventListener(
  'pointerdown',
  (event) => {
    if (event.button !== 1) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    midPan = { x: event.clientX, y: event.clientY };
    canvas.dataset.cursor = 'grabbing';
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // synthetic events
    }
  },
  true,
);
canvas.addEventListener(
  'pointermove',
  (event) => {
    if (!midPan) return;
    event.stopImmediatePropagation();
    panBy(event.clientX - midPan.x, event.clientY - midPan.y);
    midPan = { x: event.clientX, y: event.clientY };
  },
  true,
);
function endMidPan(event) {
  if (!midPan || (event.type === 'pointerup' && event.button !== 1)) return;
  event.stopImmediatePropagation();
  midPan = null;
  delete canvas.dataset.cursor;
}
canvas.addEventListener('pointerup', endMidPan, true);
canvas.addEventListener('pointercancel', endMidPan, true);
// no autoscroll compass on middle-click
canvas.addEventListener('mousedown', (event) => {
  if (event.button === 1) event.preventDefault();
});

// The zoom level shows bottom-right once you've zoomed; click it to go back to 100%.
zoomButton.addEventListener('click', () => {
  view.x = 0;
  view.y = 0;
  view.k = 1;
  applyView();
});
window.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === '0') {
    event.preventDefault();
    zoomButton.click();
  }
});
applyView();

// ---------------------------------------------------------------------------
// Saving draft boards (Boards in js/data.js)
// whiteboard.html?id=… opens that board: what you saved last time, or one of
// the example drafts laid out with its photo, sticky notes and a keycard.
// Without an id it's a new board; it gets an id straight away so it can be saved.
// Every change saves (a moment later), so the board you touched last is first
// on Home and in Profile → Draft Boards, finished or not.
// ---------------------------------------------------------------------------

var boardReady = false; // `var`: commit() can run before this line, and must not save yet
let saveTimer = null;
let warnedFull = false;

let boardId = new URLSearchParams(location.search).get('id');
if (!boardId) {
  boardId = `board-${Date.now().toString(36)}`;
  window.history.replaceState(null, '', `?id=${boardId}`); // `history` here is the undo list
}
const exampleDraft = getDraft(boardId);
const savedBoard = Boards.board(boardId);
const boardOpenedAt = Date.now();
const boardBaseMinutes = savedBoard ? savedBoard.minutes || 0 : exampleDraft ? minutesOf(exampleDraft.time) : 0;

/** This board's keyring: the finished one if there is one, otherwise a new deck for it. */
function keyringHref() {
  const id = keyringIdForDraft(boardId);
  // via=board: its back button steps back into the keyring's views, not out to the last page
  return id ? `${ROUTES.keyring(id)}&via=board` : `keyring.html?draft=${encodeURIComponent(boardId)}`;
}

// Board name, next to the home button. Tap it to rename the board.
const boardTitle = document.querySelector('#board-title');
boardTitle.textContent = savedBoard?.title || exampleDraft?.title || '';
boardTitle.hidden = false;
const showTitle = () => {
  document.title = `${boardTitle.textContent.trim() || 'Untitled draft board'} · Draft Board`;
};
showTitle();
boardTitle.addEventListener('input', () => { showTitle(); boardChanged(); });
boardTitle.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') { event.preventDefault(); boardTitle.blur(); }
});

// Someone else's board (from their post) is view only: nothing you do is saved,
// and the top bar shows who made it instead of Public / Private.
const boardOwnerId = boardOwner(boardId);
// Someone else's private board can't be opened, even with a link: go to their profile
if (boardOwnerId && exampleDraft?.private) location.replace(ROUTES.user(boardOwnerId));
if (boardOwnerId) {
  boardTitle.contentEditable = 'false';
  boardTitle.removeAttribute('role');
  document.querySelector('.topbar-actions').prepend(VisibilityToggle.owner(boardOwnerId));
  document.querySelector('#finish-button').style.display = 'none';
  if (!keyringIdForDraft(boardId)) document.querySelector('#gallery-button').style.display = 'none';
} else {
  // Public / Private, in the top bar before Keycard Gallery
  document.querySelector('.topbar-actions').prepend(VisibilityToggle.create(() => boardId).el);
}

function boardCover() {
  const photo = objects.find((o) => o.type === 'image' && assetSrc.has(o.assetId));
  if (photo) return assetSrc.get(photo.assetId);
  const card = objects.find((o) => o.type === 'card' && assetSrc.has(o.imageAssetId));
  if (card) return assetSrc.get(card.imageAssetId);
  return exampleDraft?.image || '';
}

function saveBoardNow(extra = {}) {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (boardOwnerId) return; // not yours: view only
  const assets = {};
  objects.forEach((o) => {
    const id = o.type === 'card' ? o.imageAssetId : o.assetId;
    if (assetSrc.has(id)) assets[id] = assetSrc.get(id);
  });
  const ok = Boards.saveBoard({
    id: boardId,
    title: boardTitle.textContent.trim(),
    image: boardCover(),
    minutes: boardBaseMinutes + (Date.now() - boardOpenedAt) / 60000,
    objects,
    assets,
    nextAssetId,
    ...extra,
  });
  if (!ok && !warnedFull) {
    warnedFull = true;
    alert("This draft board couldn't be saved because the browser's storage is full. Removing some large photos will help.");
  }
}

function boardChanged() {
  if (!boardReady || boardOwnerId) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveBoardNow, 400);
}
// Leaving with a change not saved yet: save it now
window.addEventListener('pagehide', () => { if (saveTimer) saveBoardNow(); });

/** Makes the current objects the starting point (undo won't remove them). */
function startHistory() {
  history = [];
  historyIndex = -1;
  commit();
  render();
  boardReady = true;
}

if (savedBoard?.objects) {
  // A board you've worked on: put back what you left
  Object.entries(savedBoard.assets || {}).forEach(([key, src]) => {
    const id = Number(key);
    const img = new Image();
    img.onload = () => render();
    img.src = src;
    imageAssets.set(id, img);
    assetSrc.set(id, src);
  });
  nextAssetId = Math.max(nextAssetId, savedBoard.nextAssetId || 1);
  objects = savedBoard.objects;
  nextId = objects.reduce((max, o) => Math.max(max, o.id), 0) + 1;
  startHistory();
} else if (exampleDraft) {
  // An example draft: its photo, two sticky notes and a keycard
  const draft = exampleDraft;
  const photo = new Image();
  photo.onload = () => {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    const at = (fx, fy) => toWorld({ x: W * fx, y: H * fy });
    const place = (o, c) => ({ ...o, x: c.x - o.w / 2, y: c.y - o.h / 2 });

    const assetId = nextAssetId++;
    imageAssets.set(assetId, photo);
    assetSrc.set(assetId, draft.image);
    const s = Math.min(320 / photo.naturalWidth, 320 / photo.naturalHeight);
    const photoObj = place({ id: nextId++, type: 'image', assetId, w: photo.naturalWidth * s, h: photo.naturalHeight * s, flipped: false }, at(0.33, 0.47));

    const NOTE = 200;
    const notes = (draft.notes || []).slice(0, 2).map((text, i) =>
      place({ id: nextId++, type: 'note', w: NOTE, h: NOTE, color: i ? '#539EFF' : '#E67F59', text }, at(0.58, i ? 0.66 : 0.34)));

    const CARD_SCALE = 0.5;
    const card = place({
      id: nextId++,
      type: 'card',
      w: CARD.w * CARD_SCALE,
      h: CARD.h * CARD_SCALE,
      title: draft.title,
      date: `${draft.time} spent`,
      caption: (draft.notes || [])[0] || '',
      imageAssetId: assetId,
      reaction: 'happy',
      number: 1,
    }, at(0.82, 0.5));

    objects = [photoObj, ...notes, card];
    startHistory(); // just opening it doesn't save; your first change does
  };
  photo.src = draft.image;
} else {
  // A new, empty board. It's saved (and shows on Home / Profile) after your first change.
  boardReady = true;
}

// Pasting into the board name keeps just the text
boardTitle.addEventListener('paste', (event) => {
  event.preventDefault();
  document.execCommand('insertText', false, event.clipboardData.getData('text/plain').replace(/\s+/g, ' '));
});
