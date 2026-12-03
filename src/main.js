import './styles.css';

/*
 * Whiteboard model
 * ----------------
 * Everything on the board is kept as a list of objects (back → front):
 *   stroke: { id, type: 'stroke', points: [{x, y}], color, width }
 *   image:  { id, type: 'image', assetId, x, y, w, h, flipped }
 * The canvas is fully re-rendered from that list, which is what makes
 * undo/redo, layering, mirroring, duplicating, lasso selection and the
 * partial eraser possible. Image pixels live in `imageAssets` (keyed by
 * assetId) so history snapshots stay small.
 */

const canvas = document.querySelector('#drawing-canvas');
const ctx = canvas.getContext('2d');
const workspace = document.querySelector('#drawing-workspace');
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
let eraserSize = 'medium';
const eraserRadius = () => ERASER_RADII[eraserSize];

// Items added from the Buttons / Fabric swatches popups, at their Figma sizes.
// Placed items are image objects whose assetId is the key below.
const STAMPS = {
  button: { src: '/assets/stamp-button.svg', w: 30, h: 30 }, // as in the toolbar popup
  'fabric-herringbone': { src: '/assets/fabric-herringbone.png', w: 259.412, h: 389.495 },
  'fabric-pink': { src: '/assets/fabric-pink.png', w: 325.534, h: 311.528 },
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
  ['bg', '/assets/card-tag.svg'],
  ['imageIcon', '/assets/ad28ee96-046c-475a-9748-9148ce9d0d63.svg'],
  ['menu', '/assets/card-ellipsis.svg'],
  ['captionLine', '/assets/card-caption-line.svg'],
  ...REACTIONS.map((r) => [`reaction-${r}`, `/assets/reaction-${r}.svg`]),
].forEach(([key, src]) => {
  const img = new Image();
  img.onload = () => render();
  img.src = src;
  cardArt[key] = img;
});

const todayLabel = () =>
  new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

// Tools that actually do something on the canvas.
const DRAW_TOOLS = new Set(['pencil', 'ruler']);

let objects = [];
let selectedIds = new Set();
let activeTool = 'pencil';
let nextId = 1;

const imageAssets = new Map(); // assetId → HTMLImageElement
let nextAssetId = 1;

// Stamp artwork is loaded up front and shared by every placed stamp
// (placed stamps are image objects whose assetId is the stamp key).
Object.entries(STAMPS).forEach(([key, { src }]) => {
  const img = new Image();
  img.onload = () => render();
  img.src = src;
  imageAssets.set(key, img);
});

let editingNoteId = null; // sticky note whose text is open in the editor
let editingCardField = null; // { id, field } of the keycard field being edited

// Pointer-gesture state
let gesture = null; // { type: 'draw' | 'ruler' | 'erase' | 'lasso' | 'move', ... }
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
const isRect = (o) => o.type !== 'stroke';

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
}

function pruneSelection() {
  const ids = new Set(objects.map((o) => o.id));
  selectedIds = new Set([...selectedIds].filter((id) => ids.has(id)));
}

function restore(index) {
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
  else drawStroke(o);
}

// Delete "x" that rides along at the top-right of the selection box, just
// outside the corner so it doesn't cover the resize handle.
const deleteButton = document.querySelector('#delete-selection');
const DELETE_OFFSET = 12;

function positionDeleteButton(frame) {
  if (!frame) {
    deleteButton.hidden = true;
    return;
  }
  // Just outside the top-right corner, along the frame's own axes.
  const { u, v } = frameAxes(frame);
  const corner = framePoint(frame, 1, -1);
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

  objects.forEach(drawObject);

  // In-progress pencil / ruler stroke
  if (gesture && (gesture.type === 'draw' || gesture.type === 'ruler')) {
    drawStroke(gesture.stroke);
  }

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
  let changed = false;
  const next = [];
  objects.forEach((o) => {
    if (isRect(o)) {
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
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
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
    width: Math.max(0.5, o.width * Math.sqrt(sx * sy)),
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
  if (activeTool === 'eraser') cursor = 'eraser';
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

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  const point = pointFromEvent(event);

  const handle = handleAt(point);
  if (onRotateHandle(point)) {
    gesture = startRotate(point);
  } else if (handle) {
    // Images, buttons and fabrics keep their proportions; notes and drawings stretch freely.
    const keepRatio = selectedObjects().some((o) => o.type === 'image' || o.type === 'card');
    gesture = startResize(handle, keepRatio);
  } else if (activeTool === 'pencil') {
    clearSelection();
    gesture = { type: 'draw', stroke: makeStroke([point]) };
  } else if (activeTool === 'ruler') {
    clearSelection();
    gesture = { type: 'ruler', start: point, stroke: makeStroke([point]) };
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
    case 'draw':
      appendResampled(gesture.stroke.points, point);
      break;
    case 'ruler':
      gesture.stroke.points = resampleLine(gesture.start, point);
      break;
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
    case 'draw':
    case 'ruler':
      objects.push(g.stroke);
      commit();
      break;
    case 'erase':
      if (g.changed) commit();
      break;
    case 'lasso':
      if (g.path.length > 2) {
        selectedIds = new Set(objects.filter((o) => hitByLasso(o, g.path)).map((o) => o.id));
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
  return { x: canvas.clientWidth / 2 + step, y: canvas.clientHeight / 2 + step };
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
  const p = card.rotation ? rotatePoint(local, rectCenter(card), card.rotation) : local;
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
    transform: `rotate(${card.rotation || 0}rad) scale(${cardScale(card)})`,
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
  Object.assign(noteEditor.style, {
    left: `${note.x + offsetLeft}px`,
    top: `${note.y + offsetTop}px`,
    width: `${note.w}px`,
    height: `${note.h}px`,
    padding: `${box.top}px ${box.right}px 0 ${box.left}px`,
    color: noteTextColor(note),
    transform: note.rotation ? `rotate(${note.rotation}rad)` : '', // turns about the note's centre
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

function addImage(src) {
  const img = new Image();
  img.onload = () => {
    const assetId = nextAssetId++;
    imageAssets.set(assetId, img);
    const scale = Math.min(1, MAX_IMAGE_SIZE / img.naturalWidth, MAX_IMAGE_SIZE / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    const obj = {
      id: nextId++,
      type: 'image',
      assetId,
      x: canvas.clientWidth / 2 - w / 2,
      y: canvas.clientHeight / 2 - h / 2,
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
document.querySelector('#import-button').addEventListener('click', () => {
  closePopup();
  fileInput.click();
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
  if (tool !== 'lasso') clearSelection();
  updateCursor(hoverPoint);
  render();
}

function selectToolByName(name) {
  const button =
    name === 'lasso' ? lassoButton : currentToolSet().querySelector(`[data-tool="${name}"]`);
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
  workspace.dataset.mode = mode;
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

const galleryButton = document.querySelector('#gallery-button');
const galleryDialog = document.querySelector('#gallery-dialog');
galleryButton.addEventListener('click', () => galleryDialog.showModal());

const finishButton = document.querySelector('#finish-button');
finishButton.addEventListener('click', () => {
  finishButton.textContent = finishButton.textContent === 'Finish' ? 'Done' : 'Finish';
});

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
commit();
