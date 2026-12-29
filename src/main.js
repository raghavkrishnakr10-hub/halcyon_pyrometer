const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;

let audioCtx = null;
let overheatBeepCooldown = 0;

function playSound(type) {
  try {
    if (!audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }

    const now = audioCtx.currentTime;
    const playTone = (freq, endFreq, duration, wave = "sine", gainVal = 0.08, delay = 0) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + delay);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + delay + duration);
      }
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(gainVal, now + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    if (type === "color") {
      playTone(520, 640, 0.08, "triangle", 0.06);
    } else if (type === "match") {
      playTone(523.25, 523.25, 0.14, "sine", 0.09, 0);
      playTone(783.99, 783.99, 0.22, "sine", 0.09, 0.09);
    } else if (type === "mismatch") {
      playTone(210, 150, 0.18, "sawtooth", 0.06, 0);
      playTone(170, 120, 0.18, "sawtooth", 0.05, 0.1);
    } else if (type === "dash") {
      playTone(620, 180, 0.18, "triangle", 0.08, 0);
    } else if (type === "denied") {
      playTone(190, 160, 0.09, "square", 0.04, 0);
    } else if (type === "overheat") {
      playTone(880, 660, 0.12, "triangle", 0.05, 0);
    } else if (type === "melt") {
      playTone(420, 95, 0.45, "sawtooth", 0.09, 0);
    } else if (type === "victory") {
      playTone(523.25, 523.25, 0.18, "sine", 0.09, 0);
      playTone(659.25, 659.25, 0.18, "sine", 0.09, 0.1);
      playTone(783.99, 1046.5, 0.34, "sine", 0.1, 0.2);
    }
  } catch {
    // Ignore audio errors so gameplay is never interrupted
  }
}

const input = {
  keys: new Set(),
  mouseX: 0,
  mouseY: 0,
};

const FILAMENT_COLORS = [
  { name: "AMBER", hex: "#ffb454" },
  { name: "CYAN", hex: "#4de8ff" },
  { name: "EMERALD", hex: "#4dffb5" },
  { name: "VIOLET", hex: "#c278ff" },
  { name: "CRIMSON", hex: "#ff637d" },
];

const pyrometerNodes = [
  { id: "PYR-A", x: 355, y: 515, radius: 34, colorIndex: 0, hovered: false, pulseFlash: 0, colorFlash: 0, toastTimer: 0, level: 50 },
  { id: "PYR-B", x: 925, y: 515, radius: 34, colorIndex: 1, hovered: false, pulseFlash: 0, colorFlash: 0, toastTimer: 0, level: 50 },
];

function getNodeColor(node) {
  return FILAMENT_COLORS[node.colorIndex];
}

function cycleNodeColor(index, step = 1) {
  activeNodeIndex = index;
  const node = pyrometerNodes[index];
  node.colorIndex = (node.colorIndex + step + FILAMENT_COLORS.length) % FILAMENT_COLORS.length;
  node.colorFlash = 1;
  node.toastTimer = 1.4;
  playSound("color");
  if (matchState.unlocked || matchState.status !== "idle") {
    matchState.status = "idle";
    matchState.unlocked = false;
  }
}

function setNodeColor(index, colorIndex) {
  activeNodeIndex = index;
  const node = pyrometerNodes[index];
  node.colorIndex = colorIndex;
  node.colorFlash = 1;
  node.toastTimer = 1.4;
  playSound("color");
  if (matchState.unlocked || matchState.status !== "idle") {
    matchState.status = "idle";
    matchState.unlocked = false;
  }
}

function getSwatchHit(x, y) {
  const node = pyrometerNodes[activeNodeIndex];
  const startX = node.x - ((FILAMENT_COLORS.length - 1) * 16) / 2;
  const swatchY = node.y + 49;
  for (let i = 0; i < FILAMENT_COLORS.length; i++) {
    const sx = startX + i * 16;
    if (Math.hypot(x - sx, y - swatchY) <= 8) {
      return i;
    }
  }
  return -1;
}

let activeNodeIndex = 0;

const MATCH_SEQUENCES = [
  { a: 2, b: 3 }, // EMERALD + VIOLET
  { a: 4, b: 1 }, // CRIMSON + CYAN
  { a: 0, b: 2 }, // AMBER + EMERALD
  { a: 3, b: 0 }, // VIOLET + AMBER
];

let sequenceIndex = 0;

const kilnZones = [
  { id: "KILN ZONE A", x: 300, y: 440, r: 46, temp: 620, targetTemp: 520, status: "UNREGULATED" },
  { id: "KILN ZONE B", x: 990, y: 468, r: 46, temp: 660, targetTemp: 520, status: "UNREGULATED" },
];

const fragileCores = [
  { id: "CORE 1", x: 510, y: 482, temp: 470, warnTemp: 640, meltThreshold: 760, status: "STABLE", melted: false, kilnLink: 0 },
  { id: "CORE 2", x: 640, y: 446, temp: 485, warnTemp: 640, meltThreshold: 760, status: "STABLE", melted: false, kilnLink: -1 },
  { id: "CORE 3", x: 770, y: 482, temp: 495, warnTemp: 640, meltThreshold: 760, status: "STABLE", melted: false, kilnLink: 1 },
];

const LEVELS = [
  {
    number: 1,
    name: "SHELTERED COVE",
    subtitle: "LEVEL 1 • CALM TIDEPOOL (NO EDDIES)",
    moonTideEddiesEnabled: false,
    targetMatchesToClear: 3,
    driftMultiplier: 1.0,
    transitionNote: "Learn filament matching, kiln regulation, and core protection.",
  },
  {
    number: 2,
    name: "RECEDING MOON-TIDE",
    subtitle: "LEVEL 2 • MOON-TIDE EDDIES ACTIVE",
    moonTideEddiesEnabled: true,
    targetMatchesToClear: 4,
    driftMultiplier: 1.55,
    transitionNote: "Warning: Faster kiln drift, tougher matches & moon-tide eddies!",
  },
];

let currentLevelIndex = 0;
let totalMatchesSolved = 0;
let transitionTimer = 0;

function getCurrentLevel() {
  return LEVELS[currentLevelIndex];
}

let matchesCompleted = 0;
let levelComplete = false;
let gameOutcome = null; // null | "win" | "lose"
let tutorialOpen = true;
let tutorialStep = 0;

const TUTORIAL_STEPS = [
  {
    title: "STEP 1 / 3 • MOVEMENT & DASH",
    body: "Move with WASD or Arrow Keys. Press Shift to perform a high-speed dash using one battery cell (BAT 1 / BAT 2). Batteries recharge automatically when you are not dashing.",
  },
  {
    title: "STEP 2 / 3 • FILAMENT MATCHING",
    body: "Select PYR-A or PYR-B (keys 1 / 2, Tab, or Click). Press C (or click the color swatches below the active node) to match the TARGET colors shown in the top HUD.",
  },
  {
    title: "STEP 3 / 3 • KILN REGULATION",
    body: "Press M (or Enter) to verify the match. Correct matches cool both Kiln Zones and keep all 3 Fragile Cores below 760°K. Complete 3 matches (press N for next) to clear Level 1!",
  },
];

function advanceTutorial() {
  if (!tutorialOpen) return;
  if (tutorialStep < TUTORIAL_STEPS.length - 1) {
    tutorialStep += 1;
  } else {
    tutorialOpen = false;
  }
}

let overheatRisk = 0;

function startLevelTransition(nextIndex) {
  currentLevelIndex = nextIndex;
  resetLevelVariables();
  transitionTimer = 2.6;
}

function resetLevelVariables() {
  // Reset player position, velocity, and dash state
  player.x = LOGICAL_WIDTH / 2;
  player.y = 590;
  player.vx = 0;
  player.vy = 0;
  player.facingAngle = -Math.PI / 2;
  player.dashTimer = 0;
  player.dashDeniedTimer = 0;

  // Reset dual batteries and recovery cooldown
  for (const bat of batteries) {
    bat.charge = bat.max;
  }
  rechargeCooldown = 0;

  // Reset pyrometer nodes
  activeNodeIndex = 0;
  pyrometerNodes[0].colorIndex = 0;
  pyrometerNodes[1].colorIndex = 1;
  for (const node of pyrometerNodes) {
    node.level = 50;
    node.pulseFlash = 0;
    node.colorFlash = 0;
    node.toastTimer = 0;
  }

  // Reset kiln temperatures & statuses
  kilnZones[0].temp = 620;
  kilnZones[0].status = "UNREGULATED";
  kilnZones[1].temp = 660;
  kilnZones[1].status = "UNREGULATED";

  // Reset fragile cores
  fragileCores[0].temp = 470;
  fragileCores[1].temp = 485;
  fragileCores[2].temp = 495;
  for (const core of fragileCores) {
    core.status = "STABLE";
    core.melted = false;
  }

  // Reset level-specific moving moon-tide eddies
  for (const e of level2Eddies) {
    e.x = e.startX;
    e.y = e.startY;
    e.hitFlash = 0;
  }

  overheatRisk = 0;
  matchesCompleted = 0;
  levelComplete = false;
  gameOutcome = null;
  sequenceIndex = currentLevelIndex % MATCH_SEQUENCES.length;
  matchState.status = "idle";
  matchState.unlocked = false;
  matchState.feedbackTimer = 0;
  matchState.shakeTimer = 0;
}

const RESTART_BTN = { x: LOGICAL_WIDTH - 284, y: 26, w: 76, h: 28 };

function isRestartButtonHit(x, y) {
  return (
    x >= RESTART_BTN.x &&
    x <= RESTART_BTN.x + RESTART_BTN.w &&
    y >= RESTART_BTN.y &&
    y <= RESTART_BTN.y + RESTART_BTN.h
  );
}

function resetSystem() {
  currentLevelIndex = 0;
  totalMatchesSolved = 0;
  transitionTimer = 0;
  resetLevelVariables();
}

const matchState = {
  status: "idle", // "idle" | "success" | "fail"
  unlocked: false,
  feedbackTimer: 0,
  shakeTimer: 0,
};

function getTargetColors() {
  const seq = MATCH_SEQUENCES[sequenceIndex];
  return {
    a: FILAMENT_COLORS[seq.a],
    b: FILAMENT_COLORS[seq.b],
    aIndex: seq.a,
    bIndex: seq.b,
  };
}

function checkFilamentMatch() {
  const target = getTargetColors();
  const isMatch =
    pyrometerNodes[0].colorIndex === target.aIndex &&
    pyrometerNodes[1].colorIndex === target.bIndex;

  if (isMatch) {
    matchState.status = "success";
    matchState.unlocked = true;
    matchState.feedbackTimer = 3.0;
    overheatRisk = 0;
    pyrometerNodes[0].colorFlash = 1;
    pyrometerNodes[1].colorFlash = 1;
    playSound("match");
  } else {
    matchState.status = "fail";
    matchState.unlocked = false;
    matchState.feedbackTimer = 2.0;
    matchState.shakeTimer = 0.35;
    overheatRisk = Math.min(3, overheatRisk + 1);
    for (const zone of kilnZones) {
      zone.temp = Math.min(920, zone.temp + 55);
    }
    if (pyrometerNodes[0].colorIndex !== target.aIndex) pyrometerNodes[0].pulseFlash = 0.9;
    if (pyrometerNodes[1].colorIndex !== target.bIndex) pyrometerNodes[1].pulseFlash = 0.9;
    playSound("mismatch");
  }
}

function advanceMatchSequence() {
  if (gameOutcome === "win") {
    if (currentLevelIndex < LEVELS.length - 1) {
      startLevelTransition(currentLevelIndex + 1);
    } else {
      resetSystem();
    }
    return;
  }
  if (!matchState.unlocked || gameOutcome !== null) return;
  matchesCompleted += 1;
  totalMatchesSolved += 1;
  const level = getCurrentLevel();
  const allCoresIntact = fragileCores.every((c) => !c.melted);
  if (matchesCompleted >= level.targetMatchesToClear && allCoresIntact) {
    levelComplete = true;
    gameOutcome = "win";
    playSound("victory");
    return;
  }
  sequenceIndex = (sequenceIndex + 1) % MATCH_SEQUENCES.length;
  matchState.status = "idle";
  matchState.unlocked = false;
  matchState.feedbackTimer = 0;
}

const batteries = [
  { id: "BAT 1", charge: 100, max: 100, rechargeRate: 14 },
  { id: "BAT 2", charge: 100, max: 100, rechargeRate: 14 },
];

const DASH_COST = 100;
const RECHARGE_DELAY = 0.45;
let rechargeCooldown = 0;

function hasDashCharge() {
  return batteries.some((b) => b.charge >= DASH_COST);
}

function consumeDashBattery() {
  const ready = batteries.find((b) => b.charge >= DASH_COST);
  if (!ready) return false;
  ready.charge = Math.max(0, ready.charge - DASH_COST);
  return true;
}

const player = {
  x: LOGICAL_WIDTH / 2,
  y: 590,
  vx: 0,
  vy: 0,
  radius: 14,
  speed: 260,
  dashSpeed: 720,
  dashDuration: 0.22,
  dashTimer: 0,
  dashDirX: 0,
  dashDirY: -1,
  dashDeniedTimer: 0,
  accel: 12,
  facingAngle: -Math.PI / 2,
};

function triggerDash() {
  if (player.dashTimer > 0) return;

  if (!consumeDashBattery()) {
    player.dashDeniedTimer = 0.5;
    playSound("denied");
    return;
  }

  let dirX = 0;
  let dirY = 0;
  if (input.keys.has("ArrowLeft") || input.keys.has("KeyA")) dirX -= 1;
  if (input.keys.has("ArrowRight") || input.keys.has("KeyD")) dirX += 1;
  if (input.keys.has("ArrowUp") || input.keys.has("KeyW")) dirY -= 1;
  if (input.keys.has("ArrowDown") || input.keys.has("KeyS")) dirY += 1;

  if (dirX !== 0 || dirY !== 0) {
    const len = Math.hypot(dirX, dirY);
    dirX /= len;
    dirY /= len;
  } else {
    dirX = Math.cos(player.facingAngle);
    dirY = Math.sin(player.facingAngle);
  }

  player.dashDirX = dirX;
  player.dashDirY = dirY;
  player.facingAngle = Math.atan2(dirY, dirX);
  player.dashTimer = player.dashDuration;
  rechargeCooldown = RECHARGE_DELAY;
  playSound("dash");
}

const PLAY_BOUNDS = {
  minX: player.radius + 16,
  maxX: LOGICAL_WIDTH - player.radius - 16,
  minY: 78 + player.radius,
  maxY: LOGICAL_HEIGHT - player.radius - 16,
};

const stars = Array.from({ length: 140 }, () => ({
  x: Math.random() * LOGICAL_WIDTH,
  y: Math.random() * 290,
  radius: Math.random() * 1.5 + 0.4,
  alpha: Math.random() * 0.7 + 0.25,
  twinkleSpeed: Math.random() * 1.6 + 0.5,
}));

const level2Eddies = [
  { x: 520, y: 545, startX: 460, startY: 550, endX: 600, endY: 505, r: 46, speed: 0.9, phase: 0.0, dir: 1, strength: 88, hitFlash: 0 },
  { x: 760, y: 525, startX: 820, startY: 550, endX: 680, endY: 505, r: 46, speed: 0.85, phase: Math.PI * 0.5, dir: -1, strength: -88, hitFlash: 0 },
  { x: 640, y: 590, startX: 520, startY: 605, endX: 760, endY: 605, r: 40, speed: 1.1, phase: Math.PI, dir: 1, strength: 76, hitFlash: 0 },
];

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

function getLogicalMousePos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
  };
}

function interactWithNode(index) {
  activeNodeIndex = index;
  const node = pyrometerNodes[index];
  node.pulseFlash = 1;
  node.level = node.level >= 100 ? 25 : node.level + 25;
}

function bindEvents() {
  const preventKeys = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"]);

  window.addEventListener("keydown", (event) => {
    if (preventKeys.has(event.code)) {
      event.preventDefault();
    }

    if (!event.repeat) {
      if (tutorialOpen) {
        if (event.code === "Enter" || event.code === "Space") {
          advanceTutorial();
        } else if (event.code === "Escape") {
          tutorialOpen = false;
        }
        return;
      }

      if (event.code === "KeyH") {
        tutorialOpen = true;
        tutorialStep = 0;
      } else if (event.code === "Digit1") {
        activeNodeIndex = 0;
        pyrometerNodes[0].pulseFlash = 0.6;
      } else if (event.code === "Digit2") {
        activeNodeIndex = 1;
        pyrometerNodes[1].pulseFlash = 0.6;
      } else if (event.code === "Tab") {
        activeNodeIndex = (activeNodeIndex + 1) % pyrometerNodes.length;
        pyrometerNodes[activeNodeIndex].pulseFlash = 0.6;
      } else if (event.code === "KeyC") {
        cycleNodeColor(activeNodeIndex, event.shiftKey ? -1 : 1);
      } else if (event.code === "Enter" || event.code === "KeyM") {
        checkFilamentMatch();
      } else if (event.code === "KeyN") {
        advanceMatchSequence();
      } else if (event.code === "KeyR") {
        resetSystem();
      } else if (event.code === "ShiftLeft" || event.code === "ShiftRight") {
        triggerDash();
      } else if (event.code === "KeyE" || event.code === "Space") {
        // If player is close to a node, prioritize that node; otherwise use active node
        let targetIndex = activeNodeIndex;
        for (let i = 0; i < pyrometerNodes.length; i++) {
          const n = pyrometerNodes[i];
          if (Math.hypot(player.x - n.x, player.y - n.y) < 75) {
            targetIndex = i;
            break;
          }
        }
        interactWithNode(targetIndex);
      }
    }

    input.keys.add(event.code);
  });

  window.addEventListener("keyup", (event) => {
    input.keys.delete(event.code);
  });

  window.addEventListener("blur", () => {
    input.keys.clear();
  });

  canvas.addEventListener("mousemove", (event) => {
    const pos = getLogicalMousePos(event);
    input.mouseX = pos.x;
    input.mouseY = pos.y;

    let anyHover = getSwatchHit(pos.x, pos.y) !== -1 || isRestartButtonHit(pos.x, pos.y);
    for (const node of pyrometerNodes) {
      node.hovered = Math.hypot(pos.x - node.x, pos.y - (node.y - 6)) <= node.radius;
      if (node.hovered) anyHover = true;
    }
    canvas.style.cursor = anyHover ? "pointer" : "default";
  });

  canvas.addEventListener("mouseleave", () => {
    for (const node of pyrometerNodes) node.hovered = false;
    canvas.style.cursor = "default";
  });

  canvas.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    const pos = getLogicalMousePos(event);
    for (let i = 0; i < pyrometerNodes.length; i++) {
      const node = pyrometerNodes[i];
      if (Math.hypot(pos.x - node.x, pos.y - (node.y - 6)) <= node.radius) {
        cycleNodeColor(i, 1);
        break;
      }
    }
  });

  canvas.addEventListener("click", (event) => {
    const pos = getLogicalMousePos(event);
    if (isRestartButtonHit(pos.x, pos.y)) {
      resetSystem();
      return;
    }
    if (tutorialOpen) {
      advanceTutorial();
      return;
    }
    const swatchIndex = getSwatchHit(pos.x, pos.y);
    if (swatchIndex !== -1) {
      setNodeColor(activeNodeIndex, swatchIndex);
      return;
    }
    for (let i = 0; i < pyrometerNodes.length; i++) {
      const node = pyrometerNodes[i];
      if (Math.hypot(pos.x - node.x, pos.y - (node.y - 6)) <= node.radius) {
        interactWithNode(i);
        break;
      }
    }
  });

  window.addEventListener("resize", setupCanvas);
}

let lastTime = 0;
let elapsedTime = 0;

function update(dt) {
  elapsedTime += dt;

  // Keyboard-based player movement (WASD + Arrow keys)
  let moveX = 0;
  let moveY = 0;
  if (input.keys.has("ArrowLeft") || input.keys.has("KeyA")) moveX -= 1;
  if (input.keys.has("ArrowRight") || input.keys.has("KeyD")) moveX += 1;
  if (input.keys.has("ArrowUp") || input.keys.has("KeyW")) moveY -= 1;
  if (input.keys.has("ArrowDown") || input.keys.has("KeyS")) moveY += 1;

  if (moveX !== 0 || moveY !== 0) {
    const length = Math.hypot(moveX, moveY);
    moveX /= length;
    moveY /= length;
    player.facingAngle = Math.atan2(moveY, moveX);
  }

  if (player.dashDeniedTimer > 0) {
    player.dashDeniedTimer = Math.max(0, player.dashDeniedTimer - dt);
  }

  if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    player.vx = player.dashDirX * player.dashSpeed;
    player.vy = player.dashDirY * player.dashSpeed;
  } else {
    const targetVx = moveX * player.speed;
    const targetVy = moveY * player.speed;
    const blend = 1 - Math.exp(-player.accel * dt);
    player.vx += (targetVx - player.vx) * blend;
    player.vy += (targetVy - player.vy) * blend;
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Moving receding moon-tide eddies along predefined paths + solid collision in Level 2
  if (getCurrentLevel().moonTideEddiesEnabled && !tutorialOpen && gameOutcome === null && transitionTimer <= 0) {
    for (const e of level2Eddies) {
      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - dt * 3.0);
      }

      const t = 0.5 + 0.5 * Math.sin(elapsedTime * e.speed + e.phase);
      e.x = e.startX + (e.endX - e.startX) * t;
      e.y = e.startY + (e.endY - e.startY) * t;

      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy);
      const blockR = e.r * 0.72 + player.radius;
      const effectR = e.r + 34;

      if (dist > 0.001 && dist < blockR) {
        // Hard collision pushback: prevent player from passing through blocked route
        const nx = dx / dist;
        const ny = dy / dist;
        player.x = e.x + nx * blockR;
        player.y = e.y + ny * blockR;
        const vn = player.vx * nx + player.vy * ny;
        if (vn < 0) {
          player.vx -= vn * nx;
          player.vy -= vn * ny;
        }
        e.hitFlash = 1.0;
      } else if (dist > 8 && dist < effectR) {
        const pull = (1 - dist / effectR) * e.strength * dt;
        player.x += (-dy / dist) * pull;
        player.y += (dx / dist) * pull;
        // Balanced movement restriction in swirl zone (dashing overrides drag)
        if (player.dashTimer <= 0) {
          player.vx *= 1 - Math.min(0.4, 2.2 * dt);
          player.vy *= 1 - Math.min(0.4, 2.2 * dt);
        }
      }
    }
  }

  // Keep player inside canvas / gameplay boundaries
  player.x = Math.max(PLAY_BOUNDS.minX, Math.min(PLAY_BOUNDS.maxX, player.x));
  player.y = Math.max(PLAY_BOUNDS.minY, Math.min(PLAY_BOUNDS.maxY, player.y));

  // Recharge dual battery cells only when not dashing (after brief cooldown)
  if (player.dashTimer <= 0) {
    if (rechargeCooldown > 0) {
      rechargeCooldown = Math.max(0, rechargeCooldown - dt);
    } else {
      const chargingCell = batteries.find((b) => b.charge < b.max);
      if (chargingCell) {
        chargingCell.charge = Math.min(chargingCell.max, chargingCell.charge + chargingCell.rechargeRate * dt);
      }
    }
  }

  for (const node of pyrometerNodes) {
    if (node.pulseFlash > 0) {
      node.pulseFlash = Math.max(0, node.pulseFlash - dt * 2.4);
    }
    if (node.colorFlash > 0) {
      node.colorFlash = Math.max(0, node.colorFlash - dt * 2.0);
    }
    if (node.toastTimer > 0) {
      node.toastTimer = Math.max(0, node.toastTimer - dt);
    }
  }

  if (matchState.feedbackTimer > 0) {
    matchState.feedbackTimer = Math.max(0, matchState.feedbackTimer - dt);
  }
  if (matchState.shakeTimer > 0) {
    matchState.shakeTimer = Math.max(0, matchState.shakeTimer - dt);
  }

  // Handle level transition screen countdown
  if (transitionTimer > 0) {
    transitionTimer = Math.max(0, transitionTimer - dt);
    return;
  }

  // Don't drift kiln temperatures while reading the guide or after win/lose
  if (tutorialOpen || gameOutcome !== null) {
    return;
  }

  // Update kiln zone temperatures & regulation status based on pyrometer match state
  for (let i = 0; i < kilnZones.length; i++) {
    const zone = kilnZones[i];
    if (matchState.unlocked) {
      // Successful color match regulates both kiln zones toward optimal targetTemp
      const diff = zone.targetTemp - zone.temp;
      zone.temp += diff * Math.min(1, dt * 1.4);
      if (Math.abs(diff) <= 12) {
        zone.status = "REGULATED";
      } else {
        zone.status = "STABILIZING";
      }
    } else {
      // Unmatched state lets kiln temperature drift upward; incorrect matches & Level 2 multiply risk
      const driftRate = ((i === 0 ? 14 : 18) + overheatRisk * 10) * getCurrentLevel().driftMultiplier;
      zone.temp = Math.min(920, zone.temp + driftRate * dt);
      if (zone.temp >= 760) {
        zone.status = "OVERHEAT";
      } else {
        zone.status = "UNREGULATED";
      }
    }
  }

  if (overheatBeepCooldown > 0) {
    overheatBeepCooldown = Math.max(0, overheatBeepCooldown - dt);
  }

  // Update fragile cores coupled to kiln zones (cores melt when exceeding threshold)
  for (const core of fragileCores) {
    if (core.melted) {
      core.status = "MELTED";
      continue;
    }

    const linkedTemp =
      core.kilnLink === -1
        ? (kilnZones[0].temp + kilnZones[1].temp) * 0.5
        : kilnZones[core.kilnLink].temp;

    const targetCoreTemp = matchState.unlocked ? 460 : linkedTemp;
    const rate = matchState.unlocked ? 1.15 : 0.48 + overheatRisk * 0.12;
    core.temp += (targetCoreTemp - core.temp) * Math.min(1, dt * rate);
    core.temp = Math.max(400, core.temp);

    if (core.temp > core.meltThreshold) {
      core.melted = true;
      core.status = "MELTED";
      gameOutcome = "lose";
      playSound("melt");
    } else if (core.temp >= core.meltThreshold - 25) {
      core.status = "CRITICAL";
      if (overheatBeepCooldown <= 0) {
        playSound("overheat");
        overheatBeepCooldown = 1.2;
      }
    } else if (core.temp >= core.warnTemp) {
      core.status = "WARNING";
    } else {
      core.status = "STABLE";
    }
  }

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

function drawKilnZones() {
  const statusStyles = {
    REGULATED: { color: "#4dffb5", tint: "rgba(77, 255, 181, 0.20)" },
    STABILIZING: { color: "#4de8ff", tint: "rgba(77, 232, 255, 0.18)" },
    UNREGULATED: { color: "#ffb454", tint: "rgba(255, 165, 65, 0.16)" },
    OVERHEAT: { color: "#ff637d", tint: "rgba(255, 99, 125, 0.22)" },
  };

  for (const zone of kilnZones) {
    const style = statusStyles[zone.status];
    const tempRatio = Math.max(0, Math.min(1, (zone.temp - 400) / 520));

    ctx.save();
    ctx.translate(zone.x, zone.y);

    // Thermal tint responding to regulation status
    const tint = ctx.createRadialGradient(0, 0, 8, 0, 0, zone.r);
    tint.addColorStop(0, style.tint);
    tint.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(0, 0, zone.r, 0, Math.PI * 2);
    ctx.fill();

    // Dashed hexagonal boundary
    ctx.strokeStyle = style.color;
    ctx.globalAlpha = zone.status === "OVERHEAT" ? 0.65 + 0.35 * Math.sin(elapsedTime * 10) : 0.72;
    ctx.lineWidth = zone.status === "REGULATED" ? 2.2 : 1.6;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 6;
      const px = Math.cos(angle) * zone.r;
      const py = Math.sin(angle) * zone.r * 0.68;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Temperature readout inside the kiln zone
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 13px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${Math.round(zone.temp)}°K`, 0, -4);

    // Compact thermal gauge bar
    const barW = 54;
    const barH = 4;
    ctx.fillStyle = "rgba(8, 16, 28, 0.75)";
    ctx.beginPath();
    ctx.roundRect(-barW / 2, 7, barW, barH, 2);
    ctx.fill();

    ctx.fillStyle = style.color;
    ctx.beginPath();
    ctx.roundRect(-barW / 2, 7, barW * tempRatio, barH, 2);
    ctx.fill();

    // Zone label & regulation status below
    ctx.fillStyle = "rgba(235, 245, 255, 0.9)";
    ctx.font = "600 9.5px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "top";
    ctx.fillText(zone.id, 0, zone.r * 0.72 + 4);

    ctx.fillStyle = style.color;
    ctx.font = "700 9.5px system-ui, -apple-system, sans-serif";
    ctx.fillText(zone.status, 0, zone.r * 0.72 + 16);

    ctx.restore();
  }
}

function drawConnectingElements() {
  const pulsePos = (elapsedTime * 0.35) % 1;

  // Secondary conduits to kiln zones
  ctx.save();
  ctx.strokeStyle = "rgba(110, 185, 225, 0.42)";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(355, 515);
  ctx.quadraticCurveTo(320, 488, 300, 440);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(925, 515);
  ctx.quadraticCurveTo(960, 498, 990, 468);
  ctx.stroke();

  // Primary thermal beam conduit between PYR-A and PYR-B (blends filament colors)
  const colorA = getNodeColor(pyrometerNodes[0]).hex;
  const colorB = getNodeColor(pyrometerNodes[1]).hex;
  const grad = ctx.createLinearGradient(355, 515, 925, 515);
  grad.addColorStop(0, colorA);
  grad.addColorStop(0.5, "#e8fbff");
  grad.addColorStop(1, colorB);

  // Outer glow
  ctx.strokeStyle = "rgba(80, 225, 245, 0.2)";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(355, 515);
  ctx.quadraticCurveTo(640, 560, 925, 515);
  ctx.stroke();

  // Core line (brightens on match success, pulses crimson on mismatch)
  ctx.strokeStyle =
    matchState.status === "fail" && matchState.feedbackTimer > 0
      ? "rgba(255, 92, 110, 0.92)"
      : grad;
  ctx.lineWidth = matchState.unlocked ? 5.5 : 3;
  ctx.beginPath();
  ctx.moveTo(355, 515);
  ctx.quadraticCurveTo(640, 560, 925, 515);
  ctx.stroke();

  // Animated traveling pulse along quadratic bezier
  const bx = (1 - pulsePos) ** 2 * 355 + 2 * (1 - pulsePos) * pulsePos * 640 + pulsePos ** 2 * 925;
  const by = (1 - pulsePos) ** 2 * 515 + 2 * (1 - pulsePos) * pulsePos * 560 + pulsePos ** 2 * 515;
  ctx.fillStyle = "#eaffff";
  ctx.beginPath();
  ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
  ctx.fill();

  const bx2 = (pulsePos) ** 2 * 355 + 2 * pulsePos * (1 - pulsePos) * 640 + (1 - pulsePos) ** 2 * 925;
  const by2 = (pulsePos) ** 2 * 515 + 2 * pulsePos * (1 - pulsePos) * 560 + (1 - pulsePos) ** 2 * 515;
  ctx.fillStyle = "rgba(255, 200, 120, 0.9)";
  ctx.beginPath();
  ctx.arc(bx2, by2, 3.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawFragileCoreSockets() {
  const coreStyles = {
    STABLE: { color: "#4de8ff", glow: "rgba(77, 232, 255, 0.25)" },
    WARNING: { color: "#ffb454", glow: "rgba(255, 180, 84, 0.30)" },
    CRITICAL: { color: "#ff5c77", glow: "rgba(255, 92, 119, 0.38)" },
    MELTED: { color: "#8c4a55", glow: "rgba(180, 50, 70, 0.22)" },
  };

  // Subtle tether lines from kiln zones to connected cores
  ctx.save();
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 6]);
  for (const core of fragileCores) {
    const style = coreStyles[core.status];
    ctx.strokeStyle = style.color;
    ctx.globalAlpha = core.status === "STABLE" ? 0.22 : 0.48;
    const sources = core.kilnLink === -1 ? [kilnZones[0], kilnZones[1]] : [kilnZones[core.kilnLink]];
    for (const src of sources) {
      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.lineTo(core.x, core.y);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.restore();

  for (const core of fragileCores) {
    const style = coreStyles[core.status];
    const ratio = Math.max(0, Math.min(1, (core.temp - 400) / (core.meltThreshold - 400)));
    const isUrgent = core.status !== "STABLE";
    const pulse = isUrgent ? 0.65 + 0.35 * Math.sin(elapsedTime * (core.status === "CRITICAL" ? 12 : 6)) : 1;

    ctx.save();
    ctx.translate(core.x, core.y);

    // Glow aura
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    glow.addColorStop(0, style.glow);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();

    // Dashed circular socket ring
    ctx.strokeStyle = style.color;
    ctx.globalAlpha = 0.72 * pulse;
    ctx.lineWidth = isUrgent ? 2.2 : 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Inner diamond core
    ctx.fillStyle = style.color;
    ctx.globalAlpha = (0.35 + 0.55 * ratio) * pulse;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, 10);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Overheat / Critical / Melted warning badge above core
    if (isUrgent) {
      const warnY = -36 + (core.melted ? 0 : Math.sin(elapsedTime * 8) * 2);
      ctx.fillStyle = core.melted ? "#ff6b81" : core.status === "CRITICAL" ? "#ff5c77" : "#ffb454";
      ctx.font = "700 9px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(
        core.melted
          ? "✕ MELTED (PRESS R)"
          : core.status === "CRITICAL"
            ? "⚠ THRESHOLD!"
            : "⚠ OVERHEAT",
        0,
        warnY
      );
    }

    // Mini thermal bar below core
    const barW = 38;
    ctx.fillStyle = "rgba(8, 16, 28, 0.78)";
    ctx.beginPath();
    ctx.roundRect(-barW / 2, 26, barW, 4, 2);
    ctx.fill();

    ctx.fillStyle = style.color;
    ctx.beginPath();
    ctx.roundRect(-barW / 2, 26, barW * ratio, 4, 2);
    ctx.fill();

    // Label & live temperature
    ctx.fillStyle = "rgba(220, 240, 255, 0.9)";
    ctx.font = "600 9px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(`${core.id} • ${Math.round(core.temp)}°K`, 0, 33);

    ctx.restore();
  }
}

function drawPyrometerNodes() {
  for (let i = 0; i < pyrometerNodes.length; i++) {
    const node = pyrometerNodes[i];
    const isActive = i === activeNodeIndex;
    const filament = getNodeColor(node);

    ctx.save();
    ctx.translate(node.x, node.y);

    // Ground contact shadow
    ctx.fillStyle = "rgba(5, 10, 18, 0.7)";
    ctx.beginPath();
    ctx.ellipse(0, 12, 34, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Active / hover outer selection ring
    if (isActive || node.hovered) {
      const ringR = 32 + Math.sin(elapsedTime * 4) * 2.5 + node.pulseFlash * 10;
      ctx.strokeStyle = isActive ? filament.hex : "rgba(220, 240, 255, 0.55)";
      ctx.lineWidth = isActive ? 2.2 : 1.5;
      ctx.globalAlpha = isActive ? 0.85 : 0.6;
      ctx.setLineDash(isActive ? [8, 5] : [4, 4]);
      ctx.beginPath();
      ctx.arc(0, -6, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Interaction or color-change shockwave ring
    const flash = Math.max(node.pulseFlash, node.colorFlash);
    if (flash > 0) {
      ctx.strokeStyle = filament.hex;
      ctx.globalAlpha = flash * 0.9;
      ctx.lineWidth = node.colorFlash > 0 ? 4 : 3;
      ctx.beginPath();
      ctx.arc(0, -6, 22 + (1 - flash) * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Plinth base
    ctx.fillStyle = isActive ? "#24364c" : "#1b2838";
    ctx.strokeStyle = isActive ? filament.hex : "rgba(120, 180, 220, 0.35)";
    ctx.lineWidth = isActive ? 2 : 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 5, 30, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Outer node housing
    ctx.fillStyle = "#1f2d3f";
    ctx.strokeStyle = filament.hex;
    ctx.lineWidth = isActive ? 2.8 : 2.0;
    ctx.beginPath();
    ctx.arc(0, -6, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner glass chamber tint
    ctx.fillStyle = "#0b1422";
    ctx.beginPath();
    ctx.arc(0, -6, 15, 0, Math.PI * 2);
    ctx.fill();

    // Rotating calibration ticks (faster when active)
    ctx.save();
    ctx.translate(0, -6);
    const spinSpeed = isActive ? 1.15 : 0.4;
    ctx.rotate(elapsedTime * spinSpeed * (node.id === "PYR-A" ? 1 : -1));
    ctx.strokeStyle = isActive ? "rgba(255, 255, 255, 0.78)" : "rgba(235, 245, 255, 0.45)";
    ctx.lineWidth = 1.6;
    for (let j = 0; j < 4; j++) {
      const a = (Math.PI / 2) * j;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 16, Math.sin(a) * 16);
      ctx.lineTo(Math.cos(a) * 19.5, Math.sin(a) * 19.5);
      ctx.stroke();
    }
    ctx.restore();

    // Glowing coiled filament inside the node
    const coreScale = 0.8 + (node.level / 100) * 0.35;
    const pulse = 0.8 + 0.2 * Math.sin(elapsedTime * (isActive ? 5 : 3) + i * Math.PI);

    const glow = ctx.createRadialGradient(0, -6, 2, 0, -6, 18 * coreScale);
    glow.addColorStop(0, filament.hex);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.globalAlpha = pulse * (0.75 + node.colorFlash * 0.25);
    ctx.beginPath();
    ctx.arc(0, -6, 18 * coreScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = filament.hex;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-9, -2);
    ctx.lineTo(-5, -11);
    ctx.lineTo(-1, -2);
    ctx.lineTo(3, -11);
    ctx.lineTo(7, -2);
    ctx.lineTo(9, -8);
    ctx.stroke();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.0;
    ctx.globalAlpha = 0.78 * pulse;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Active chevron marker above node
    if (isActive) {
      const bob = Math.sin(elapsedTime * 5) * 3;
      ctx.fillStyle = filament.hex;
      ctx.beginPath();
      ctx.moveTo(-6, -48 + bob);
      ctx.lineTo(6, -48 + bob);
      ctx.lineTo(0, -40 + bob);
      ctx.closePath();
      ctx.fill();

      ctx.font = "700 9px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText("ACTIVE", 0, -51 + bob);
    }

    // Floating feedback toast on color change
    if (node.toastTimer > 0) {
      const t = node.toastTimer / 1.4;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.fillStyle = filament.hex;
      ctx.font = "700 10px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(`FILAMENT: ${filament.name}`, 0, -64 - (1 - t) * 18);
      ctx.restore();
    }

    // Label & thermal output readout
    ctx.fillStyle = isActive ? "#ffffff" : "rgba(235, 245, 255, 0.85)";
    ctx.font = "700 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(`${node.id} • ${node.level}%`, 0, 24);

    // Clickable filament color swatches under the active node
    if (isActive) {
      const startX = -((FILAMENT_COLORS.length - 1) * 16) / 2;
      for (let c = 0; c < FILAMENT_COLORS.length; c++) {
        const sx = startX + c * 16;
        const selected = c === node.colorIndex;
        ctx.fillStyle = FILAMENT_COLORS[c].hex;
        ctx.beginPath();
        ctx.arc(sx, 49, selected ? 6 : 4.5, 0, Math.PI * 2);
        ctx.fill();

        if (selected) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(sx, 49, 7.5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }
}

function drawHudTitle() {
  // Subtle reserved top HUD bar container
  ctx.fillStyle = "rgba(6, 11, 22, 0.58)";
  ctx.strokeStyle = "rgba(120, 195, 235, 0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(18, 14, LOGICAL_WIDTH - 36, 52, 10);
  ctx.fill();
  ctx.stroke();

  // Left: title & sector
  ctx.fillStyle = "rgba(230, 242, 255, 0.9)";
  ctx.font = "600 17px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("HALCYON PYROMETER", 34, 22);

  ctx.fillStyle = "rgba(130, 215, 235, 0.72)";
  ctx.font = "400 10.5px system-ui, -apple-system, sans-serif";
  const level = getCurrentLevel();
  ctx.fillText(
    `${level.subtitle}  •  MATCHES: ${matchesCompleted}/${level.targetMatchesToClear}  •  TOTAL: ${totalMatchesSolved}`,
    34,
    44
  );

  // Center: target filament match & status
  const target = getTargetColors();
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(140, 195, 230, 0.68)";
  ctx.font = "600 10px system-ui, -apple-system, sans-serif";
  ctx.fillText("TARGET MATCH (PRESS M / ENTER)", LOGICAL_WIDTH / 2, 21);

  // Target swatch pills
  const pillY = 42;
  ctx.fillStyle = target.a.hex;
  ctx.beginPath();
  ctx.arc(LOGICAL_WIDTH / 2 - 84, pillY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(232, 244, 255, 0.9)";
  ctx.font = "600 11px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`A: ${target.a.name}`, LOGICAL_WIDTH / 2 - 73, pillY);

  ctx.fillStyle = target.b.hex;
  ctx.beginPath();
  ctx.arc(LOGICAL_WIDTH / 2 + 18, pillY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(232, 244, 255, 0.9)";
  ctx.fillText(`B: ${target.b.name}`, LOGICAL_WIDTH / 2 + 29, pillY);

  // Level 1 Complete or Match feedback banner
  if (levelComplete) {
    const bannerW = 470;
    const bannerX = (LOGICAL_WIDTH - bannerW) / 2;
    const bannerY = 82;
    ctx.fillStyle = "rgba(14, 68, 56, 0.92)";
    ctx.strokeStyle = "#4dffb5";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bannerX, bannerY, bannerW, 38, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#b8ffe0";
    ctx.font = "700 13px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LEVEL 1 COMPLETE — COVE STABILIZED (PRESS R TO REPLAY)", LOGICAL_WIDTH / 2, bannerY + 19);
  } else if (matchState.status === "success" || (matchState.status === "fail" && matchState.feedbackTimer > 0)) {
    const isOk = matchState.status === "success";
    const bannerW = isOk ? 430 : 340;
    const bannerX = (LOGICAL_WIDTH - bannerW) / 2;
    const bannerY = 82;

    ctx.fillStyle = isOk ? "rgba(16, 62, 52, 0.88)" : "rgba(72, 20, 32, 0.88)";
    ctx.strokeStyle = isOk ? "#4dffb5" : "#ff637d";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bannerX, bannerY, bannerW, 34, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isOk ? "#a8ffda" : "#ffb5c1";
    ctx.font = "700 12px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      isOk
        ? "MATCH VERIFIED — NEXT ACTION UNLOCKED (PRESS N)"
        : "MISMATCH — REQUIRED COLORS NOT SET",
      LOGICAL_WIDTH / 2,
      bannerY + 17
    );
  }

  // Clickable instant restart button in HUD
  ctx.fillStyle = "rgba(255, 180, 84, 0.14)";
  ctx.strokeStyle = "rgba(255, 180, 84, 0.65)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(RESTART_BTN.x, RESTART_BTN.y, RESTART_BTN.w, RESTART_BTN.h, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ffd08a";
  ctx.font = "700 10px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("↻ RESTART", RESTART_BTN.x + RESTART_BTN.w / 2, RESTART_BTN.y + RESTART_BTN.h / 2);

  // Right: active node status pill
  const activeNode = pyrometerNodes[activeNodeIndex];
  const activeColor = getNodeColor(activeNode);
  ctx.fillStyle = "rgba(45, 215, 195, 0.14)";
  ctx.strokeStyle = activeColor.hex;
  ctx.beginPath();
  ctx.roundRect(LOGICAL_WIDTH - 196, 24, 162, 32, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = activeColor.hex;
  ctx.font = "600 11px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${activeNode.id} • ${activeColor.name}`, LOGICAL_WIDTH - 115, 40);
}

function drawPlayer() {
  const speed = Math.hypot(player.vx, player.vy);
  const speedRatio = Math.min(speed / player.speed, 1);
  const bob = Math.sin(elapsedTime * 5.2) * (1.8 + (1 - speedRatio) * 1.4);
  const pulse = 0.7 + 0.3 * Math.sin(elapsedTime * 14);
  const navBlink = Math.sin(elapsedTime * 6) > 0;

  ctx.save();
  ctx.translate(player.x, player.y);

  // Ground contact shadow for clear depth separation
  ctx.fillStyle = "rgba(3, 8, 16, 0.68)";
  ctx.beginPath();
  ctx.ellipse(0, 17, 15 - bob * 0.4, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle movement wake ring when flying
  if (speedRatio > 0.15) {
    ctx.strokeStyle = `rgba(255, 198, 115, ${(0.28 * speedRatio).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 14, 16 + speedRatio * 7, 7 + speedRatio * 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(0, bob);

  // High-contrast outer halo (warm amber rim stands out against cyan water & dark rock)
  const aura = ctx.createRadialGradient(0, 0, 5, 0, 0, 26 + speedRatio * 8);
  aura.addColorStop(0, "rgba(255, 210, 130, 0.32)");
  aura.addColorStop(0.55, "rgba(255, 165, 70, 0.12)");
  aura.addColorStop(1, "rgba(255, 165, 70, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 26 + speedRatio * 8, 0, Math.PI * 2);
  ctx.fill();

  // Rotate to face movement direction
  ctx.rotate(player.facingAngle + Math.PI / 2);

  // Subtle banking squash when turning / moving fast
  const bankScale = 1 - speedRatio * 0.06;
  ctx.scale(bankScale, 1 + speedRatio * 0.04);

  // Twin rear thruster plumes (animated with speed)
  const flameLen = 6 + speedRatio * 14 * pulse;
  const drawFlame = (fx) => {
    ctx.fillStyle = "rgba(255, 152, 56, 0.85)";
    ctx.beginPath();
    ctx.moveTo(fx - 3.2, 11);
    ctx.lineTo(fx, 11 + flameLen);
    ctx.lineTo(fx + 3.2, 11);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(255, 244, 210, 0.92)";
    ctx.beginPath();
    ctx.moveTo(fx - 1.5, 11);
    ctx.lineTo(fx, 11 + flameLen * 0.58);
    ctx.lineTo(fx + 1.5, 11);
    ctx.closePath();
    ctx.fill();
  };
  drawFlame(-6);
  drawFlame(6);

  // Swept-back wings
  ctx.fillStyle = "#c8d6e8";
  ctx.strokeStyle = "#182436";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(18, 9);
  ctx.lineTo(14, 13);
  ctx.lineTo(4, 9);
  ctx.lineTo(-4, 9);
  ctx.lineTo(-14, 13);
  ctx.lineTo(-18, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // High-contrast orange/amber wing trim stripes
  ctx.fillStyle = "#ff9a3c";
  ctx.beginPath();
  ctx.moveTo(8, 3);
  ctx.lineTo(15.5, 9.2);
  ctx.lineTo(13, 11.2);
  ctx.lineTo(6.5, 6);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-8, 3);
  ctx.lineTo(-15.5, 9.2);
  ctx.lineTo(-13, 11.2);
  ctx.lineTo(-6.5, 6);
  ctx.closePath();
  ctx.fill();

  // Wingtip navigation lights
  ctx.fillStyle = navBlink ? "#ff5c5c" : "rgba(255, 92, 92, 0.35)";
  ctx.beginPath();
  ctx.arc(-16.5, 10.5, 1.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = navBlink ? "#5cffb0" : "rgba(92, 255, 176, 0.35)";
  ctx.beginPath();
  ctx.arc(16.5, 10.5, 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Main fuselage hull (crisp ivory-white for maximum visibility)
  ctx.fillStyle = "#f4f8ff";
  ctx.strokeStyle = "#142030";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.quadraticCurveTo(8, -5, 7, 11);
  ctx.lineTo(0, 8.5);
  ctx.lineTo(-7, 11);
  ctx.quadraticCurveTo(-8, -5, 0, -17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cockpit canopy with specular glint
  ctx.fillStyle = "#132942";
  ctx.beginPath();
  ctx.ellipse(0, -3.5, 4.1, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(135, 235, 255, 0.85)";
  ctx.beginPath();
  ctx.ellipse(-1.4, -5.5, 1.3, 2.5, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Rear center engine core dot
  ctx.fillStyle = "#ffb84d";
  ctx.beginPath();
  ctx.arc(0, 7.5, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDualBatteryGauge() {
  const x = 22;
  const y = LOGICAL_HEIGHT - 68;
  const w = 258;
  const h = 50;

  ctx.save();
  ctx.fillStyle = "rgba(6, 11, 22, 0.72)";
  ctx.strokeStyle =
    player.dashDeniedTimer > 0 ? "#ff637d" : "rgba(120, 195, 235, 0.28)";
  ctx.lineWidth = player.dashDeniedTimer > 0 ? 2 : 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  // Header label with live recharge status & ETA
  const chargingCell = batteries.find((b) => b.charge < b.max);
  const etaSeconds = chargingCell
    ? ((chargingCell.max - chargingCell.charge) / chargingCell.rechargeRate).toFixed(1)
    : null;

  let headerText = "⚡ DASH (SHIFT) • FULL";
  let headerColor = "#6ff5e0";
  if (player.dashDeniedTimer > 0) {
    headerText = "⚡ LOW ENERGY • CANNOT DASH";
    headerColor = "#ff637d";
  } else if (player.dashTimer > 0 || rechargeCooldown > 0) {
    headerText = "⚡ DASH ACTIVE • RECOVERING...";
    headerColor = "#ffb454";
  } else if (chargingCell) {
    headerText = `⚡ RECHARGING ${chargingCell.id} • ${etaSeconds}s`;
    headerColor = "#4de8ff";
  }

  ctx.fillStyle = headerColor;
  ctx.font = "700 9.5px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(headerText, x + 12, y + 7);

  // Two separate battery bars
  const barW = 110;
  const barH = 12;
  const barY = y + 25;

  for (let i = 0; i < batteries.length; i++) {
    const bat = batteries[i];
    const ratio = bat.charge / bat.max;
    const bx = x + 12 + i * (barW + 14);
    const fillColor =
      ratio >= 0.6 ? "#4dffb5" : ratio >= 0.25 ? "#ffb454" : "#ff637d";

    // Battery body outline
    ctx.fillStyle = "rgba(10, 18, 30, 0.9)";
    ctx.strokeStyle = "rgba(180, 215, 240, 0.42)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, barY, barW, barH, 3);
    ctx.fill();
    ctx.stroke();

    // Terminal nub
    ctx.fillStyle = "rgba(180, 215, 240, 0.55)";
    ctx.fillRect(bx + barW + 1, barY + 3, 2.5, barH - 6);

    // Charge fill
    if (ratio > 0) {
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.roundRect(bx + 2, barY + 2, Math.max(0, (barW - 4) * ratio), barH - 4, 2);
      ctx.fill();
    }

    // Percentage label inside bar
    ctx.fillStyle = ratio > 0.45 ? "#061018" : "rgba(235, 245, 255, 0.9)";
    ctx.font = "700 8.5px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${bat.id}: ${Math.round(bat.charge)}%`, bx + barW / 2, barY + barH / 2 + 0.5);
  }

  ctx.restore();
}

function drawBottomTelemetryHud() {
  const x = 294;
  const y = LOGICAL_HEIGHT - 68;
  const w = 528;
  const h = 50;

  ctx.save();
  ctx.fillStyle = "rgba(6, 11, 22, 0.72)";
  ctx.strokeStyle = "rgba(120, 195, 235, 0.28)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  // Left half: Kiln temperatures
  ctx.fillStyle = "rgba(140, 195, 230, 0.72)";
  ctx.font = "700 9px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("KILN TELEMETRY", x + 14, y + 7);

  const kilnColor = (s) =>
    s === "REGULATED" ? "#4dffb5" : s === "STABILIZING" ? "#4de8ff" : s === "OVERHEAT" ? "#ff637d" : "#ffb454";

  for (let i = 0; i < kilnZones.length; i++) {
    const z = kilnZones[i];
    const kx = x + 14 + i * 108;
    ctx.fillStyle = kilnColor(z.status);
    ctx.font = "700 11px system-ui, -apple-system, sans-serif";
    ctx.fillText(`${i === 0 ? "A" : "B"}: ${Math.round(z.temp)}°K`, kx, y + 23);
  }

  // Divider
  ctx.strokeStyle = "rgba(120, 195, 235, 0.22)";
  ctx.beginPath();
  ctx.moveTo(x + 236, y + 9);
  ctx.lineTo(x + 236, y + h - 9);
  ctx.stroke();

  // Right half: Fragile core conditions
  ctx.fillStyle = "rgba(140, 195, 230, 0.72)";
  ctx.font = "700 9px system-ui, -apple-system, sans-serif";
  ctx.fillText("CORE CONDITIONS", x + 250, y + 7);

  const coreColor = (s) =>
    s === "STABLE" ? "#4de8ff" : s === "WARNING" ? "#ffb454" : s === "CRITICAL" ? "#ff5c77" : "#a85a66";

  for (let i = 0; i < fragileCores.length; i++) {
    const c = fragileCores[i];
    const cx = x + 250 + i * 88;
    const col = coreColor(c.status);

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx + 4, y + 29, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "700 10px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#e6f2ff";
    ctx.fillText(`C${i + 1}`, cx + 12, y + 24);

    ctx.fillStyle = col;
    ctx.font = "600 9px system-ui, -apple-system, sans-serif";
    ctx.fillText(c.melted ? "MELTED" : `${Math.round(c.temp)}°K`, cx + 30, y + 25);
  }

  ctx.restore();
}

function drawControlsHud() {
  const x = 836;
  const y = LOGICAL_HEIGHT - 68;
  const w = LOGICAL_WIDTH - x - 22;
  const h = 50;

  ctx.save();
  ctx.fillStyle = "rgba(6, 11, 22, 0.72)";
  ctx.strokeStyle = "rgba(120, 195, 235, 0.28)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "rgba(140, 195, 230, 0.72)";
  ctx.font = "700 9px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("CONTROLS", x + 12, y + 7);

  ctx.fillStyle = "rgba(230, 242, 255, 0.88)";
  ctx.font = "500 9.5px system-ui, -apple-system, sans-serif";
  ctx.fillText("WASD/Arrows: Move  •  Shift: Dash  •  C: Color", x + 12, y + 21);
  ctx.fillText("1/2 or Click: Node  •  M: Match  •  N: Next  •  R: Reset", x + 12, y + 34);

  ctx.restore();
}

function drawTutorialOverlay() {
  if (!tutorialOpen) return;

  const step = TUTORIAL_STEPS[tutorialStep];
  const cardW = 540;
  const cardH = 178;
  const x = (LOGICAL_WIDTH - cardW) / 2;
  const y = 175;

  ctx.save();

  // Dim backdrop slightly for readability
  ctx.fillStyle = "rgba(4, 8, 16, 0.52)";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Card
  ctx.fillStyle = "rgba(8, 16, 30, 0.94)";
  ctx.strokeStyle = "#4de8ff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, cardW, cardH, 14);
  ctx.fill();
  ctx.stroke();

  // Step title
  ctx.fillStyle = "#6ff5e0";
  ctx.font = "700 13px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(step.title, LOGICAL_WIDTH / 2, y + 20);

  // Wrapped body copy
  ctx.fillStyle = "rgba(232, 244, 255, 0.92)";
  ctx.font = "400 13.5px system-ui, -apple-system, sans-serif";
  const words = step.body.split(" ");
  let line = "";
  let lineY = y + 54;
  const maxWidth = cardW - 56;
  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth) {
      ctx.fillText(line, LOGICAL_WIDTH / 2, lineY);
      line = word;
      lineY += 22;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, LOGICAL_WIDTH / 2, lineY);
  }

  // Step indicator dots
  const dotY = y + cardH - 50;
  for (let i = 0; i < TUTORIAL_STEPS.length; i++) {
    const dx = LOGICAL_WIDTH / 2 + (i - 1) * 18;
    ctx.fillStyle = i === tutorialStep ? "#4de8ff" : "rgba(140, 190, 220, 0.3)";
    ctx.beginPath();
    ctx.arc(dx, dotY, i === tutorialStep ? 4.5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Action prompt
  ctx.fillStyle = "#ffb454";
  ctx.font = "700 11.5px system-ui, -apple-system, sans-serif";
  const actionLabel =
    tutorialStep < TUTORIAL_STEPS.length - 1
      ? "CLICK OR PRESS ENTER FOR NEXT STEP →"
      : "CLICK OR PRESS ENTER TO BEGIN LEVEL 1";
  ctx.fillText(actionLabel, LOGICAL_WIDTH / 2, y + cardH - 28);

  ctx.restore();
}

function drawVictoryScreen() {
  const isFinalLevel = currentLevelIndex >= LEVELS.length - 1;
  const level = getCurrentLevel();
  const intactCores = fragileCores.filter((c) => !c.melted).length;
  const pulse = 0.65 + 0.35 * Math.sin(elapsedTime * 3.5);

  ctx.save();
  // Celebratory emerald/cyan vignette
  const bgGrad = ctx.createRadialGradient(
    LOGICAL_WIDTH / 2,
    LOGICAL_HEIGHT / 2,
    120,
    LOGICAL_WIDTH / 2,
    LOGICAL_HEIGHT / 2,
    LOGICAL_WIDTH * 0.65
  );
  bgGrad.addColorStop(0, "rgba(12, 58, 48, 0.72)");
  bgGrad.addColorStop(1, "rgba(4, 14, 22, 0.90)");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Subtle floating celebratory sparkles
  for (let i = 0; i < 18; i++) {
    const sx = (i * 79 + elapsedTime * (22 + (i % 4) * 9)) % LOGICAL_WIDTH;
    const sy = 160 + ((i * 53) % 380) + Math.sin(elapsedTime * 2 + i) * 18;
    ctx.fillStyle = i % 2 === 0 ? "rgba(77, 255, 181, 0.65)" : "rgba(77, 232, 255, 0.65)";
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  const cardW = 540;
  const cardH = 228;
  const x = (LOGICAL_WIDTH - cardW) / 2;
  const y = (LOGICAL_HEIGHT - cardH) / 2;

  ctx.fillStyle = "rgba(8, 34, 30, 0.94)";
  ctx.strokeStyle = `rgba(77, 255, 181, ${(0.7 + 0.3 * pulse).toFixed(3)})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, cardW, cardH, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  ctx.fillStyle = "#6ff5e0";
  ctx.font = "700 11px system-ui, -apple-system, sans-serif";
  ctx.fillText(`SECTOR CLEARED • LEVEL ${level.number}`, LOGICAL_WIDTH / 2, y + 24);

  ctx.fillStyle = "#b8ffe0";
  ctx.font = "700 26px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    isFinalLevel ? "VICTORY — ALL SECTORS STABILIZED" : "VICTORY — LEVEL COMPLETE",
    LOGICAL_WIDTH / 2,
    y + 46
  );

  ctx.fillStyle = "rgba(230, 248, 245, 0.9)";
  ctx.font = "400 13.5px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "Kiln zones regulated and fragile cores protected successfully!",
    LOGICAL_WIDTH / 2,
    y + 88
  );

  // Summary stats row
  ctx.fillStyle = "rgba(18, 66, 56, 0.72)";
  ctx.beginPath();
  ctx.roundRect(x + 42, y + 122, cardW - 84, 42, 8);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "600 12px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `MATCHES: ${matchesCompleted}/${level.targetMatchesToClear}    •    CORES INTACT: ${intactCores}/3    •    TOTAL: ${totalMatchesSolved}`,
    LOGICAL_WIDTH / 2,
    y + 137
  );

  ctx.fillStyle = "#ffb454";
  ctx.font = "700 12px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    isFinalLevel
      ? "PRESS R TO PLAY AGAIN"
      : "PRESS N TO ENTER LEVEL 2   •   PRESS R TO RESTART",
    LOGICAL_WIDTH / 2,
    y + 186
  );

  ctx.restore();
}

function drawDefeatScreen() {
  const level = getCurrentLevel();
  const meltedList = fragileCores.filter((c) => c.melted).map((c) => c.id).join(", ") || "CORE";
  const pulse = 0.55 + 0.45 * Math.sin(elapsedTime * 5.0);

  ctx.save();
  // Pulsing crimson overheat vignette
  const bgGrad = ctx.createRadialGradient(
    LOGICAL_WIDTH / 2,
    LOGICAL_HEIGHT / 2,
    100,
    LOGICAL_WIDTH / 2,
    LOGICAL_HEIGHT / 2,
    LOGICAL_WIDTH * 0.65
  );
  bgGrad.addColorStop(0, "rgba(38, 10, 18, 0.72)");
  bgGrad.addColorStop(1, `rgba(92, 16, 28, ${(0.76 + 0.16 * pulse).toFixed(3)})`);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  const cardW = 540;
  const cardH = 228;
  const x = (LOGICAL_WIDTH - cardW) / 2;
  const y = (LOGICAL_HEIGHT - cardH) / 2;

  ctx.fillStyle = "rgba(42, 12, 20, 0.95)";
  ctx.strokeStyle = `rgba(255, 99, 125, ${(0.68 + 0.32 * pulse).toFixed(3)})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, cardW, cardH, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  ctx.fillStyle = "#ff8da1";
  ctx.font = "700 11px system-ui, -apple-system, sans-serif";
  ctx.fillText(`CRITICAL FAILURE • LEVEL ${level.number}`, LOGICAL_WIDTH / 2, y + 24);

  ctx.fillStyle = "#ffb5c1";
  ctx.font = "700 26px system-ui, -apple-system, sans-serif";
  ctx.fillText("DEFEAT — CORE MELTED", LOGICAL_WIDTH / 2, y + 46);

  ctx.fillStyle = "rgba(255, 235, 238, 0.9)";
  ctx.font = "400 13.5px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `${meltedList} exceeded the 760°K melting threshold.`,
    LOGICAL_WIDTH / 2,
    y + 88
  );

  // Summary stats row
  ctx.fillStyle = "rgba(74, 22, 34, 0.78)";
  ctx.beginPath();
  ctx.roundRect(x + 42, y + 122, cardW - 84, 42, 8);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "600 12px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `MATCHES: ${matchesCompleted}/${level.targetMatchesToClear}    •    OVERHEAT RISK: ${overheatRisk}/3    •    TOTAL: ${totalMatchesSolved}`,
    LOGICAL_WIDTH / 2,
    y + 137
  );

  ctx.fillStyle = "#ffb454";
  ctx.font = "700 12px system-ui, -apple-system, sans-serif";
  ctx.fillText("PRESS R TO RESTART", LOGICAL_WIDTH / 2, y + 186);

  ctx.restore();
}

function drawOutcomeOverlay() {
  if (gameOutcome === "win") {
    drawVictoryScreen();
  } else if (gameOutcome === "lose") {
    drawDefeatScreen();
  }
}

function drawTransitionOverlay() {
  if (transitionTimer <= 0) return;

  const level = getCurrentLevel();
  const alpha = Math.min(1, transitionTimer / 0.5);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(5, 10, 20, 0.88)";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#4de8ff";
  ctx.font = "700 13px system-ui, -apple-system, sans-serif";
  ctx.fillText(`ENTERING LEVEL ${level.number}`, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 44);

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 34px system-ui, -apple-system, sans-serif";
  ctx.fillText(level.name, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 6);

  ctx.fillStyle = "#ffb454";
  ctx.font = "500 14px system-ui, -apple-system, sans-serif";
  ctx.fillText(level.transitionNote, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 + 38);

  ctx.fillStyle = "rgba(180, 220, 245, 0.72)";
  ctx.font = "600 11px system-ui, -apple-system, sans-serif";
  ctx.fillText(`TOTAL MATCHES SOLVED: ${totalMatchesSolved}`, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 + 72);

  ctx.restore();
}

function drawMoonTideEddies() {
  if (!getCurrentLevel().moonTideEddiesEnabled) return;

  ctx.save();
  // Predefined route guide lines
  ctx.strokeStyle = "rgba(110, 235, 255, 0.22)";
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 6]);
  for (const e of level2Eddies) {
    ctx.beginPath();
    ctx.moveTo(e.startX, e.startY);
    ctx.lineTo(e.endX, e.endY);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Swirling moving eddies
  for (const e of level2Eddies) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(1, 0.56);
    ctx.rotate(elapsedTime * 2.5 * e.dir);

    for (let ring = 0; ring < 3; ring++) {
      const rr = e.r - ring * 11;
      ctx.strokeStyle =
        e.hitFlash > 0
          ? `rgba(255, 110, 125, ${(0.55 + 0.45 * e.hitFlash).toFixed(3)})`
          : ring === 0
            ? "rgba(145, 252, 255, 0.72)"
            : "rgba(70, 215, 245, 0.48)";
      ctx.lineWidth = e.hitFlash > 0 ? 3.2 : ring === 0 ? 2.6 : 1.7;
      ctx.beginPath();
      ctx.arc(0, 0, rr, ring * 1.4, ring * 1.4 + Math.PI * 1.25);
      ctx.stroke();
    }
    ctx.restore();

    if (e.hitFlash > 0) {
      ctx.save();
      ctx.globalAlpha = e.hitFlash;
      ctx.fillStyle = "#ff9fb0";
      ctx.font = "700 9.5px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText("BLOCKED", e.x, e.y - e.r * 0.65 - (1 - e.hitFlash) * 10);
      ctx.restore();
    }
  }
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  drawSkyAndSpace();
  drawHorizonAndCliffs();
  drawSurroundingStructures();
  drawTidepools();
  drawMoonTideEddies();
  drawSteppingStones();
  drawKilnZones();
  drawConnectingElements();
  drawFragileCoreSockets();
  drawPyrometerNodes();
  drawCrystalTufts();
  drawPlayer();
  drawHudTitle();
  drawDualBatteryGauge();
  drawBottomTelemetryHud();
  drawControlsHud();
  drawTutorialOverlay();
  drawOutcomeOverlay();
  drawTransitionOverlay();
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
