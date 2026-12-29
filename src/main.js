const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;

const input = {
  keys: new Set(),
};

const stars = Array.from({ length: 140 }, () => ({
  x: Math.random() * LOGICAL_WIDTH,
  y: Math.random() * 290,
  radius: Math.random() * 1.5 + 0.4,
  alpha: Math.random() * 0.7 + 0.25,
  twinkleSpeed: Math.random() * 1.6 + 0.5,
}));

const motes = Array.from({ length: 34 }, (_, i) => ({
  x: 240 + Math.random() * 800,
  y: 355 + Math.random() * 285,
  radius: Math.random() * 2.1 + 1.0,
  speedX: (Math.random() - 0.5) * 14,
  speedY: (Math.random() - 0.5) * 8,
  phase: i * 0.7,
  hue: Math.random() > 0.3 ? "186" : "162",
}));

const ripples = [
  { x: 640, y: 495, maxR: 72, speed: 0.45, offset: 0.0 },
  { x: 520, y: 545, maxR: 48, speed: 0.38, offset: 0.4 },
  { x: 775, y: 515, maxR: 54, speed: 0.42, offset: 0.7 },
  { x: 300, y: 435, maxR: 40, speed: 0.35, offset: 0.2 },
  { x: 995, y: 465, maxR: 44, speed: 0.36, offset: 0.55 },
];

const steppingStones = [
  { x: 430, y: 470, rx: 40, ry: 17 },
  { x: 575, y: 590, rx: 52, ry: 20 },
  { x: 735, y: 585, rx: 46, ry: 18 },
  { x: 865, y: 485, rx: 38, ry: 16 },
];

const crystalTufts = [
  { x: 165, y: 455, scale: 1.0, color: "#4ff7d2" },
  { x: 210, y: 565, scale: 0.85, color: "#3ee8ff" },
  { x: 1095, y: 520, scale: 1.05, color: "#4ff7d2" },
  { x: 1035, y: 610, scale: 0.8, color: "#3ee8ff" },
  { x: 360, y: 635, scale: 0.7, color: "#5be3ff" },
  { x: 920, y: 640, scale: 0.75, color: "#4ff7d2" },
];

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

  for (const mote of motes) {
    mote.x += mote.speedX * dt;
    mote.y += mote.speedY * dt;

    if (mote.x < 210 || mote.x > 1070) mote.speedX *= -1;
    if (mote.y < 350 || mote.y > 650) mote.speedY *= -1;
  }
}

function drawSkyAndSpace() {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 320);
  skyGrad.addColorStop(0, "#050711");
  skyGrad.addColorStop(0.55, "#0b1428");
  skyGrad.addColorStop(1, "#10283d");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, 320);

  // Subtle nebula / aurora band
  const auroraGrad = ctx.createLinearGradient(200, 40, 1080, 230);
  auroraGrad.addColorStop(0, "rgba(30, 200, 190, 0)");
  auroraGrad.addColorStop(0.35, "rgba(42, 180, 220, 0.11)");
  auroraGrad.addColorStop(0.65, "rgba(85, 225, 195, 0.10)");
  auroraGrad.addColorStop(1, "rgba(110, 120, 255, 0)");
  ctx.fillStyle = auroraGrad;
  ctx.beginPath();
  ctx.moveTo(0, 180);
  ctx.bezierCurveTo(320, 70, 720, 210, 1280, 95);
  ctx.lineTo(1280, 260);
  ctx.bezierCurveTo(840, 280, 420, 150, 0, 260);
  ctx.closePath();
  ctx.fill();

  // Stars
  for (const star of stars) {
    const twinkle = 0.5 + 0.5 * Math.sin(elapsedTime * star.twinkleSpeed + star.x);
    ctx.fillStyle = `rgba(220, 238, 255, ${(star.alpha * (0.55 + 0.45 * twinkle)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant ringed gas giant
  const planetX = 960;
  const planetY = 128;
  const planetR = 54;

  // Back ring
  ctx.save();
  ctx.translate(planetX, planetY);
  ctx.rotate(-0.22);
  ctx.strokeStyle = "rgba(145, 205, 235, 0.28)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(0, 0, 98, 20, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Planet atmosphere glow
  const glow = ctx.createRadialGradient(planetX, planetY, planetR * 0.7, planetX, planetY, planetR * 1.9);
  glow.addColorStop(0, "rgba(95, 195, 235, 0.28)");
  glow.addColorStop(1, "rgba(95, 195, 235, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(planetX, planetY, planetR * 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Planet body
  const planetGrad = ctx.createRadialGradient(planetX - 18, planetY - 16, 8, planetX, planetY, planetR);
  planetGrad.addColorStop(0, "#7ecde8");
  planetGrad.addColorStop(0.55, "#2b5e82");
  planetGrad.addColorStop(1, "#0d1f35");
  ctx.fillStyle = planetGrad;
  ctx.beginPath();
  ctx.arc(planetX, planetY, planetR, 0, Math.PI * 2);
  ctx.fill();

  // Front ring
  ctx.save();
  ctx.translate(planetX, planetY);
  ctx.rotate(-0.22);
  ctx.strokeStyle = "rgba(175, 225, 245, 0.42)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(0, 0, 98, 20, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();

  // Small distant moon
  ctx.fillStyle = "#b8d6e8";
  ctx.beginPath();
  ctx.arc(275, 92, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(8, 16, 32, 0.55)";
  ctx.beginPath();
  ctx.arc(280, 94, 12, 0, Math.PI * 2);
  ctx.fill();
}

function drawHorizonAndCliffs() {
  // Distant cove ridge
  ctx.fillStyle = "#0e1a2b";
  ctx.beginPath();
  ctx.moveTo(0, 320);
  ctx.lineTo(0, 235);
  ctx.lineTo(140, 210);
  ctx.lineTo(295, 255);
  ctx.lineTo(490, 268);
  ctx.lineTo(640, 260);
  ctx.lineTo(800, 270);
  ctx.lineTo(990, 248);
  ctx.lineTo(1140, 208);
  ctx.lineTo(1280, 228);
  ctx.lineTo(1280, 320);
  ctx.closePath();
  ctx.fill();

  // Distant open water strip at cove mouth
  const seaGrad = ctx.createLinearGradient(0, 265, 0, 360);
  seaGrad.addColorStop(0, "#0b2a3c");
  seaGrad.addColorStop(1, "#0b1a2a");
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 268, LOGICAL_WIDTH, 92);

  // Subtle moonlight reflection on cove mouth
  const reflGrad = ctx.createLinearGradient(640, 268, 640, 350);
  reflGrad.addColorStop(0, "rgba(110, 220, 240, 0.28)");
  reflGrad.addColorStop(1, "rgba(110, 220, 240, 0)");
  ctx.fillStyle = reflGrad;
  ctx.beginPath();
  ctx.moveTo(570, 268);
  ctx.lineTo(710, 268);
  ctx.lineTo(785, 350);
  ctx.lineTo(495, 350);
  ctx.closePath();
  ctx.fill();

  // Cove ground / rocky shelf base
  const groundGrad = ctx.createLinearGradient(0, 325, 0, LOGICAL_HEIGHT);
  groundGrad.addColorStop(0, "#152130");
  groundGrad.addColorStop(0.5, "#101a26");
  groundGrad.addColorStop(1, "#0a1019");
  ctx.fillStyle = groundGrad;
  ctx.beginPath();
  ctx.moveTo(0, 350);
  ctx.quadraticCurveTo(260, 318, 480, 336);
  ctx.quadraticCurveTo(640, 348, 820, 334);
  ctx.quadraticCurveTo(1060, 318, 1280, 348);
  ctx.lineTo(1280, LOGICAL_HEIGHT);
  ctx.lineTo(0, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Left sheltering basalt cliff wall
  ctx.fillStyle = "#172334";
  ctx.beginPath();
  ctx.moveTo(0, 175);
  ctx.lineTo(115, 200);
  ctx.lineTo(185, 265);
  ctx.lineTo(220, 335);
  ctx.lineTo(175, 420);
  ctx.lineTo(125, 520);
  ctx.lineTo(145, 650);
  ctx.lineTo(195, LOGICAL_HEIGHT);
  ctx.lineTo(0, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Left cliff rim highlight
  ctx.strokeStyle = "rgba(110, 195, 230, 0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 175);
  ctx.lineTo(115, 200);
  ctx.lineTo(185, 265);
  ctx.lineTo(220, 335);
  ctx.stroke();

  // Right sheltering basalt cliff wall
  ctx.fillStyle = "#172334";
  ctx.beginPath();
  ctx.moveTo(LOGICAL_WIDTH, 185);
  ctx.lineTo(1165, 210);
  ctx.lineTo(1095, 278);
  ctx.lineTo(1065, 345);
  ctx.lineTo(1110, 435);
  ctx.lineTo(1150, 540);
  ctx.lineTo(1125, 665);
  ctx.lineTo(1080, LOGICAL_HEIGHT);
  ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Right cliff rim highlight
  ctx.strokeStyle = "rgba(110, 195, 230, 0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(LOGICAL_WIDTH, 185);
  ctx.lineTo(1165, 210);
  ctx.lineTo(1095, 278);
  ctx.lineTo(1065, 345);
  ctx.stroke();
}

function drawSurroundingStructures() {
  const pulse = 0.55 + 0.45 * Math.sin(elapsedTime * 3.0);

  // Left ledge: small domed observation pod
  ctx.save();
  ctx.translate(92, 196);
  ctx.fillStyle = "#243449";
  ctx.beginPath();
  ctx.arc(0, 0, 26, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  // Pod visor glow
  ctx.fillStyle = "#4fe6ff";
  ctx.beginPath();
  ctx.roundRect(-14, -12, 28, 6, 3);
  ctx.fill();

  // Pod base
  ctx.fillStyle = "#1d293a";
  ctx.fillRect(-30, 0, 60, 8);

  // Antenna mast & amber beacon
  ctx.strokeStyle = "#7a93b3";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(22, -2);
  ctx.lineTo(22, -46);
  ctx.stroke();

  ctx.fillStyle = `rgba(255, 178, 72, ${(0.45 + 0.55 * pulse).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(22, -48, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(255, 165, 60, ${(0.18 * pulse).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(22, -48, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Right ledge: mooring / pyrometer sensor pylon
  ctx.save();
  ctx.translate(1168, 208);
  ctx.fillStyle = "#233347";
  ctx.fillRect(-10, -44, 20, 48);
  ctx.fillStyle = "#314661";
  ctx.fillRect(-15, -8, 30, 10);

  // Sensor dish
  ctx.strokeStyle = "#8aa5c7";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(-8, -48, 11, -Math.PI * 0.15, Math.PI * 0.75);
  ctx.stroke();

  // Teal status light
  ctx.fillStyle = `rgba(70, 245, 220, ${(0.45 + 0.55 * (1 - pulse)).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, -34, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTidepool(cx, cy, rx, ry, rotation = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  // Outer rock basin lip / shadow
  ctx.fillStyle = "#0a111a";
  ctx.beginPath();
  ctx.ellipse(0, 4, rx + 12, ry + 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glowing bioluminescent aura
  const aura = ctx.createRadialGradient(0, 0, rx * 0.3, 0, 0, rx * 1.18);
  aura.addColorStop(0, "rgba(40, 235, 225, 0.24)");
  aura.addColorStop(1, "rgba(40, 235, 225, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx + 36, ry + 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Water body
  const waterGrad = ctx.createRadialGradient(-rx * 0.15, -ry * 0.2, rx * 0.1, 0, 0, rx);
  waterGrad.addColorStop(0, "#43f0e4");
  waterGrad.addColorStop(0.45, "#1199ad");
  waterGrad.addColorStop(0.85, "#0b4661");
  waterGrad.addColorStop(1, "#092c40");
  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glowing shoreline rim
  ctx.strokeStyle = "rgba(135, 252, 245, 0.65)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx - 1, ry - 1, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawTidepools() {
  // Connecting runoff channels (subtle glowing veins)
  ctx.save();
  ctx.strokeStyle = "rgba(55, 215, 220, 0.48)";
  ctx.lineWidth = 14;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(355, 455);
  ctx.quadraticCurveTo(410, 480, 465, 490);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(840, 495);
  ctx.quadraticCurveTo(895, 490, 935, 475);
  ctx.stroke();
  ctx.restore();

  // Left side tidepool
  drawTidepool(300, 440, 98, 48, -0.08);
  // Right side tidepool
  drawTidepool(990, 468, 108, 52, 0.06);
  // Main central tidepool
  drawTidepool(640, 515, 290, 118, 0);

  // Animated ripple rings
  for (const ripple of ripples) {
    const t = (elapsedTime * ripple.speed + ripple.offset) % 1;
    const r = ripple.maxR * t;
    const alpha = (1 - t) * 0.42;
    ctx.strokeStyle = `rgba(195, 255, 252, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(ripple.x, ripple.y, r, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Drifting bioluminescent motes
  for (const mote of motes) {
    const pulse = 0.45 + 0.55 * Math.sin(elapsedTime * 2.4 + mote.phase);
    ctx.fillStyle = `hsla(${mote.hue}, 95%, 72%, ${(0.3 + 0.45 * pulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(mote.x, mote.y, mote.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSteppingStones() {
  for (const stone of steppingStones) {
    // Water contact glow shadow
    ctx.fillStyle = "rgba(6, 18, 30, 0.65)";
    ctx.beginPath();
    ctx.ellipse(stone.x, stone.y + 5, stone.rx + 3, stone.ry + 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone body
    ctx.fillStyle = "#1d2b3d";
    ctx.beginPath();
    ctx.ellipse(stone.x, stone.y, stone.rx, stone.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rim light on top edge
    ctx.strokeStyle = "rgba(130, 225, 240, 0.32)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(stone.x, stone.y - 1, stone.rx - 2, stone.ry - 2, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
}

function drawCrystalTufts() {
  for (const tuft of crystalTufts) {
    ctx.save();
    ctx.translate(tuft.x, tuft.y);
    ctx.scale(tuft.scale, tuft.scale);

    // Soft base glow
    const glow = ctx.createRadialGradient(0, -6, 2, 0, -6, 26);
    glow.addColorStop(0, "rgba(75, 245, 220, 0.22)");
    glow.addColorStop(1, "rgba(75, 245, 220, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -6, 26, 0, Math.PI * 2);
    ctx.fill();

    // Three crystalline shards
    const shards = [
      { x: -7, h: 16, tilt: -0.25 },
      { x: 0, h: 24, tilt: 0.04 },
      { x: 8, h: 14, tilt: 0.3 },
    ];
    for (const s of shards) {
      ctx.save();
      ctx.translate(s.x, 0);
      ctx.rotate(s.tilt);
      ctx.fillStyle = tuft.color;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(0, -s.h);
      ctx.lineTo(4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }
}

function drawHudTitle() {
  ctx.fillStyle = "rgba(230, 242, 255, 0.85)";
  ctx.font = "600 18px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("HALCYON PYROMETER", 28, 22);

  ctx.fillStyle = "rgba(130, 215, 235, 0.65)";
  ctx.font = "400 12px system-ui, -apple-system, sans-serif";
  ctx.fillText("SHELTERED COVE • TIDEPOOL SECTOR", 28, 46);
}

function render() {
  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  drawSkyAndSpace();
  drawHorizonAndCliffs();
  drawSurroundingStructures();
  drawTidepools();
  drawSteppingStones();
  drawCrystalTufts();
  drawHudTitle();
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
