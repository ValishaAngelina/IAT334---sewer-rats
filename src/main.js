import './styles.css';

const canvas = document.querySelector('#drawing-canvas');
const ctx = canvas.getContext('2d');
const workspace = document.querySelector('#drawing-workspace');
let activeTool = 'pen';
let drawing = false;
let lastPoint = null;

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function pointFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  };
}

canvas.addEventListener('pointerdown', (event) => {
  if (activeTool === 'select') return;
  drawing = true;
  canvas.setPointerCapture(event.pointerId);
  lastPoint = pointFromEvent(event);
});

canvas.addEventListener('pointermove', (event) => {
  if (!drawing || activeTool === 'select') return;
  const nextPoint = pointFromEvent(event);
  ctx.beginPath();
  ctx.moveTo(lastPoint.x, lastPoint.y);
  ctx.lineTo(nextPoint.x, nextPoint.y);
  ctx.strokeStyle = activeTool === 'pattern' ? '#539eff' : '#494949';
  ctx.lineWidth = activeTool === 'text' ? 3 : 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  lastPoint = nextPoint;
});

canvas.addEventListener('pointerup', () => {
  drawing = false;
  lastPoint = null;
});

canvas.addEventListener('pointerleave', () => {
  drawing = false;
  lastPoint = null;
});

document.querySelectorAll('[data-tool]').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-tool]').forEach((item) => item.classList.remove('active'));
    button.classList.add('active');
    activeTool = button.dataset.tool;
  });
});

document.querySelectorAll('[data-mode]').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-mode]').forEach((item) => item.classList.remove('active'));
    button.classList.add('active');
    workspace.dataset.mode = button.dataset.mode;
  });
});

const galleryButton = document.querySelector('#gallery-button');
const galleryDialog = document.querySelector('#gallery-dialog');
galleryButton.addEventListener('click', () => galleryDialog.showModal());

const finishButton = document.querySelector('#finish-button');
finishButton.addEventListener('click', () => {
  finishButton.textContent = finishButton.textContent === 'Finish' ? 'Done' : 'Finish';
});

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
