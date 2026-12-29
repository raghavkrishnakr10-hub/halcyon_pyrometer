const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;

const input = {
  keys: new Set(),
};

const stars = Array.from({ length: 120 }, () => ({
  x: Math.random() * LOGICAL_WIDTH,
  y: Math.random() * LOGICAL_HEIGHT,
  radius: Math.random() * 1.6 + 0.4,
  alpha: Math.random() * 0.65 + 0.25,
  twinkleSpeed: Math.random() * 1.5 + 0.5,
}));

function setupCanvas() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = LOGICAL_WIDTH * dpr;
  canvas.height = LOGICAL_HEIGHT * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function bindEvents() {
  window.addEventListener("keydown", (event) => {
    input.keys.add(event.code);
  });

  window.addEventListener("keyup", (event) => {
    input.keys.delete(event.code);
  });

  window.addEventListener("resize", setupCanvas);
}

let lastTime = 0;
let elapsedTime = 0;

function update(dt) {
  elapsedTime += dt;
}

function render() {
  // Deep space background
  ctx.fillStyle = "#080c17";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Starfield
  for (const star of stars) {
    const twinkle = 0.5 + 0.5 * Math.sin(elapsedTime * star.twinkleSpeed + star.x);
    ctx.fillStyle = `rgba(220, 235, 255, ${(star.alpha * (0.6 + 0.4 * twinkle)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Placeholder title
  ctx.fillStyle = "#e6edf7";
  ctx.font = "600 36px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("HALCYON PYROMETER", LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 16);

  ctx.fillStyle = "rgba(155, 185, 235, 0.75)";
  ctx.font = "400 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("Single-screen 2D space game canvas initialized", LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 + 24);
}

function gameLoop(timestamp) {
  if (!lastTime) {
    lastTime = timestamp;
  }

  const dt = Math.min((timestamp - lastTime) / 1000, 0.1);
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

function init() {
  setupCanvas();
  bindEvents();
  requestAnimationFrame(gameLoop);
}

init();
