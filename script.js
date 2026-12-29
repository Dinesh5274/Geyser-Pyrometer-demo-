const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayText = document.getElementById("overlay-text");
const startBtn = document.getElementById("start-btn");

const levelStat = document.getElementById("level-stat");
const crystalsStat = document.getElementById("crystals-stat");
const scoreStat = document.getElementById("score-stat");
const tempStat = document.getElementById("temp-stat");
const livesStat = document.getElementById("lives-stat");
const muteBtn = document.getElementById("mute-btn");
const pauseBtn = document.getElementById("pause-btn");
const instructionsBtn = document.getElementById("instructions-btn");
const instructionsPanel = document.getElementById("instructions-panel");
const overlaySoundBtn = document.getElementById("overlay-sound-btn");
const menuBtn = document.getElementById("menu-btn");
const touchLeft = document.getElementById("touch-left");
const touchRight = document.getElementById("touch-right");
const touchJump = document.getElementById("touch-jump");

let audioCtx = null;
let isMuted = false;
let musicInterval = null;
let musicStep = 0;

function ensureAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) audioCtx = new AudioContextClass();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playTone(freq, duration, type = "sine", gainVal = 0.08, endFreq = null) {
  if (isMuted) return;
  ensureAudio();
  if (!audioCtx) return;

  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

function playJumpSound() {
  playTone(220, 0.14, "triangle", 0.09, 480);
}

function playCollectSound() {
  playTone(587, 0.09, "sine", 0.09, 880);
  setTimeout(() => playTone(880, 0.12, "sine", 0.08), 70);
}

function playGeyserSound() {
  playTone(130, 0.25, "sawtooth", 0.04, 260);
}

function playDamageSound() {
  playTone(190, 0.22, "sawtooth", 0.11, 75);
}

function playVictorySound() {
  [523, 659, 784, 1046].forEach((f, idx) => {
    setTimeout(() => playTone(f, 0.18, "triangle", 0.09), idx * 110);
  });
}

function playGameOverSound() {
  [330, 277, 220].forEach((f, idx) => {
    setTimeout(() => playTone(f, 0.24, "sawtooth", 0.08), idx * 150);
  });
}

function startMusic() {
  if (musicInterval) return;
  const notes = [196, 246.94, 293.66, 246.94, 220, 261.63, 329.63, 261.63];
  musicInterval = setInterval(() => {
    if (isMuted || gameState !== "playing") return;
    const freq = notes[musicStep % notes.length];
    playTone(freq, 0.28, "triangle", 0.035);
    musicStep += 1;
  }, 320);
}

function togglePause() {
  if (gameState === "playing") {
    gameState = "paused";
    pauseBtn.textContent = "▶ Resume";
    showEndScreen(
      "⏸ Game Paused",
      "Press Esc or click Resume to continue your expedition.",
      "▶ Resume"
    );
  } else if (gameState === "paused") {
    gameState = "playing";
    pauseBtn.textContent = "⏸ Pause";
    overlay.classList.add("hidden");
  }
}

function toggleMute() {
  isMuted = !isMuted;
  const label = isMuted ? "🔇 Sound: OFF" : "🔊 Sound: ON";
  muteBtn.textContent = label;
  overlaySoundBtn.textContent = label;
}

const GRAVITY = 0.55;
const MOVE_SPEED = 4.2;
const JUMP_FORCE = -11.5;

const keys = new Set();
let gameState = "start"; // "start" | "playing" | "level_complete" | "won" | "lost"
let tick = 0;
let currentLevelIndex = 0;

const player = {
  x: 60,
  y: 457,
  w: 28,
  h: 38,
  vx: 0,
  vy: 0,
  facing: 1,
  onGround: false,
  lives: 3,
  invulnTimer: 0,
};

const LEVELS = [
  {
    name: "Level 1: Geothermal Foothills",
    rockInterval: 200,
    platforms: [
      { x: 0, y: 495, w: 960, h: 45 },
      { x: 130, y: 420, w: 170, h: 20 },
      { x: 360, y: 350, w: 170, h: 20 },
      { x: 590, y: 280, w: 170, h: 20 },
      { x: 760, y: 210, w: 170, h: 20 },
    ],
    geysers: [{ x: 315, y: 495, w: 36, maxH: 170, period: 190, phase: 0 }],
    lavaPools: [{ x: 460, y: 489, w: 80, h: 12 }],
    movingHazards: [],
    collectibles: [
      { x: 215, y: 385, type: "crystal", points: 100 },
      { x: 445, y: 315, type: "crystal", points: 100 },
      { x: 675, y: 245, type: "sensor", points: 150 },
      { x: 260, y: 465, type: "sensor", points: 150 },
      { x: 800, y: 175, type: "crystal", points: 100 },
    ],
    goal: { x: 865, y: 150, w: 36, h: 60 },
  },
  {
    name: "Level 2: Boiling Ridge",
    rockInterval: 145,
    platforms: [
      { x: 0, y: 495, w: 960, h: 45 },
      { x: 120, y: 420, w: 145, h: 20 },
      { x: 335, y: 350, w: 155, h: 22 },
      { x: 125, y: 255, w: 135, h: 20 },
      { x: 365, y: 190, w: 150, h: 20 },
      { x: 585, y: 260, w: 140, h: 20 },
      { x: 760, y: 195, w: 165, h: 22 },
    ],
    geysers: [
      { x: 290, y: 495, w: 36, maxH: 195, period: 175, phase: 0 },
      { x: 530, y: 495, w: 36, maxH: 230, period: 205, phase: 80 },
    ],
    lavaPools: [
      { x: 350, y: 489, w: 95, h: 12 },
      { x: 615, y: 489, w: 80, h: 12 },
    ],
    movingHazards: [
      { x: 355, y: 320, w: 22, h: 22, minX: 335, maxX: 468, vx: 1.6 },
    ],
    collectibles: [
      { x: 190, y: 385, type: "crystal", points: 100 },
      { x: 410, y: 315, type: "crystal", points: 100 },
      { x: 185, y: 220, type: "sensor", points: 150 },
      { x: 435, y: 155, type: "crystal", points: 100 },
      { x: 650, y: 225, type: "sensor", points: 150 },
      { x: 480, y: 465, type: "sensor", points: 150 },
      { x: 800, y: 160, type: "crystal", points: 100 },
    ],
    goal: { x: 865, y: 135, w: 36, h: 60 },
  },
  {
    name: "Level 3: Magma Caldera",
    rockInterval: 95,
    platforms: [
      { x: 0, y: 495, w: 960, h: 45 },
      { x: 115, y: 420, w: 130, h: 20 },
      { x: 330, y: 355, w: 155, h: 22 },
      { x: 555, y: 285, w: 135, h: 20 },
      { x: 750, y: 205, w: 175, h: 22 },
      { x: 95, y: 235, w: 130, h: 20 },
      { x: 345, y: 165, w: 155, h: 22 },
      { x: 580, y: 140, w: 110, h: 18 },
    ],
    geysers: [
      { x: 295, y: 495, w: 36, maxH: 185, period: 175, phase: 0 },
      { x: 515, y: 495, w: 36, maxH: 230, period: 215, phase: 80 },
      { x: 710, y: 495, w: 36, maxH: 265, period: 190, phase: 135 },
    ],
    lavaPools: [
      { x: 345, y: 489, w: 105, h: 12 },
      { x: 565, y: 489, w: 70, h: 12 },
    ],
    movingHazards: [
      { x: 350, y: 325, w: 22, h: 22, minX: 330, maxX: 475, vx: 1.9 },
      { x: 760, y: 175, w: 22, h: 22, minX: 750, maxX: 895, vx: -2.1 },
    ],
    collectibles: [
      { x: 190, y: 385, type: "crystal", points: 100 },
      { x: 415, y: 320, type: "crystal", points: 100 },
      { x: 160, y: 200, type: "crystal", points: 100 },
      { x: 420, y: 130, type: "crystal", points: 100 },
      { x: 620, y: 250, type: "crystal", points: 100 },
      { x: 250, y: 465, type: "sensor", points: 150 },
      { x: 470, y: 465, type: "sensor", points: 150 },
      { x: 635, y: 105, type: "sensor", points: 150 },
      { x: 800, y: 170, type: "sensor", points: 150 },
    ],
    goal: { x: 855, y: 145, w: 36, h: 60 },
  },
];

let platforms = [];
let geysers = [];
let lavaPools = [];
let movingHazards = [];
let crystals = [];
let geyserParticles = [];
let collectEffects = [];
let fallingRocks = [];
let rockWarnings = [];
let score = 0;
let currentTemp = 32;
let damageFlashTimer = 0;
const AMBIENT_TEMP = 32;
let goal = { x: 855, y: 145, w: 36, h: 60 };

function loadLevel(index, keepScore = false) {
  currentLevelIndex = index;
  const lvl = LEVELS[currentLevelIndex];

  platforms = lvl.platforms.map((p) => ({ ...p }));
  geysers = lvl.geysers.map((g) => ({ ...g }));
  lavaPools = lvl.lavaPools.map((l) => ({ ...l }));
  movingHazards = lvl.movingHazards.map((m) => ({ ...m }));
  crystals = lvl.collectibles.map((c) => ({ ...c, r: 11, collected: false }));
  goal = { ...lvl.goal };

  player.x = 60;
  player.y = 495 - player.h;
  player.vx = 0;
  player.vy = 0;
  player.facing = 1;
  player.onGround = false;
  player.lives = 3;
  player.invulnTimer = 0;

  geyserParticles = [];
  collectEffects = [];
  fallingRocks = [];
  rockWarnings = [];
  if (!keepScore) score = 0;
  currentTemp = AMBIENT_TEMP;
  damageFlashTimer = 0;
  tick = 0;
  gameState = "playing";
  overlay.classList.add("hidden");
  ensureAudio();
  startMusic();
  updateHud();
}

function resetGame() {
  loadLevel(0, false);
}

function calculateTargetTemp() {
  const px = player.x + player.w / 2;
  const py = player.y + player.h / 2;
  let heatBonus = 0;

  for (const g of geysers) {
    const state = getGeyserState(g);
    if (state === "dormant") continue;

    const gx = g.x + g.w / 2;
    const gy = state === "erupting" ? Math.max(g.y - g.maxH, Math.min(py, g.y)) : g.y;
    const dist = Math.hypot(px - gx, py - gy);
    const maxRange = state === "erupting" ? 260 : 200;

    if (dist < maxRange) {
      const intensity = 1 - dist / maxRange;
      const peak = state === "erupting" ? 420 : 120;
      heatBonus += intensity * peak;
    }
  }

  return Math.round(AMBIENT_TEMP + heatBonus);
}

function updateHud() {
  const collected = crystals.filter((c) => c.collected).length;
  levelStat.textContent = `Level: ${currentLevelIndex + 1} / ${LEVELS.length}`;
  crystalsStat.textContent = `Items: ${collected} / ${crystals.length}`;
  scoreStat.textContent = `Score: ${score}`;
  const hearts = "♥".repeat(Math.max(0, player.lives)) + "♡".repeat(Math.max(0, 3 - player.lives));
  livesStat.textContent = `Lives: ${hearts}`;

  const displayTemp = Math.round(currentTemp);
  tempStat.textContent = `Temp: ${displayTemp}°C`;
  if (displayTemp >= 280) {
    tempStat.style.color = "#ff5c5c";
  } else if (displayTemp >= 120) {
    tempStat.style.color = "#ffb347";
  } else {
    tempStat.style.color = "#5ce1e6";
  }
}

function getGeyserState(g) {
  const ratio = ((tick + g.phase) % g.period) / g.period;
  if (ratio < 0.42) return "dormant";
  if (ratio < 0.6) return "warning";
  return "erupting";
}

function isGeyserErupting(g) {
  return getGeyserState(g) === "erupting";
}

function getGeyserPlume(g) {
  if (!isGeyserErupting(g)) return null;
  return { x: g.x + 4, y: g.y - g.maxH, w: g.w - 8, h: g.maxH };
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function damagePlayer(knockVx) {
  if (player.invulnTimer > 0) return;
  player.lives -= 1;
  player.invulnTimer = 75;
  damageFlashTimer = 14;
  player.vy = -8.5;
  player.vx = knockVx;
  player.onGround = false;
  playDamageSound();

  if (player.lives <= 0) {
    gameState = "lost";
    playGameOverSound();
    showEndScreen(
      "💥 Game Over",
      `All 3 lives lost! Final Score: ${score}`,
      "🔄 Restart",
      true
    );
  }
}

function showEndScreen(title, text, btnLabel = "🔄 Restart", showMenu = false) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  startBtn.textContent = btnLabel;
  menuBtn.classList.toggle("hidden", !showMenu);
  overlay.classList.remove("hidden");
}

function goToMainMenu() {
  gameState = "start";
  pauseBtn.textContent = "⏸ Pause";
  instructionsPanel.classList.add("hidden");
  showEndScreen(
    "🌋 Geyser Pyrometer",
    "Explore the volcanic cavern, measure geyser heat, and collect all items!",
    "▶ Play",
    false
  );
}

function update() {
  if (gameState !== "playing") return;
  tick += 1;

  if (player.invulnTimer > 0) player.invulnTimer -= 1;
  if (damageFlashTimer > 0) damageFlashTimer -= 1;

  const left = keys.has("ArrowLeft") || keys.has("KeyA");
  const right = keys.has("ArrowRight") || keys.has("KeyD");
  const jump = keys.has("ArrowUp") || keys.has("KeyW") || keys.has("Space");

  const targetVx = left && !right ? -MOVE_SPEED : right && !left ? MOVE_SPEED : 0;
  const accel = player.onGround ? 0.32 : 0.2;
  player.vx += (targetVx - player.vx) * accel;
  if (Math.abs(player.vx) < 0.05 && targetVx === 0) player.vx = 0;

  if (left && !right) player.facing = -1;
  else if (right && !left) player.facing = 1;

  if (jump && player.onGround) {
    player.vy = JUMP_FORCE;
    player.onGround = false;
    playJumpSound();
  } else if (!jump && player.vy < -4) {
    // Variable jump height for smooth short-hops when releasing key early
    player.vy *= 0.65;
  }

  player.vy += GRAVITY;
  if (player.vy > 13) player.vy = 13;

  // Horizontal movement & collision
  player.x += player.vx;
  if (player.x < 0) {
    player.x = 0;
    player.vx = 0;
  }
  if (player.x + player.w > canvas.width) {
    player.x = canvas.width - player.w;
    player.vx = 0;
  }

  for (const p of platforms) {
    if (rectsOverlap(player, p)) {
      if (player.vx > 0) player.x = p.x - player.w;
      else if (player.vx < 0) player.x = p.x + p.w;
      player.vx = 0;
    }
  }

  // Vertical movement & collision
  player.y += player.vy;
  player.onGround = false;

  for (const p of platforms) {
    if (rectsOverlap(player, p)) {
      if (player.vy > 0) {
        player.y = p.y - player.h;
        player.vy = 0;
        player.onGround = true;
      } else if (player.vy < 0) {
        player.y = p.y + p.h;
        player.vy = 0;
      }
    }
  }

  // Dangerous geyser eruption check & particle spawning
  for (const g of geysers) {
    const state = getGeyserState(g);
    if (state === "warning" && tick % 6 === 0) {
      geyserParticles.push({
        x: g.x + 8 + Math.random() * (g.w - 16),
        y: g.y - 14,
        vx: (Math.random() - 0.5) * 1.2,
        vy: -1.8 - Math.random() * 1.4,
        r: 3 + Math.random() * 3,
        life: 26,
        type: "steam",
      });
    } else if (state === "erupting" && tick % 2 === 0) {
      if ((tick + g.phase) % g.period === Math.floor(g.period * 0.6)) {
        playGeyserSound();
      }
      geyserParticles.push({
        x: g.x + 6 + Math.random() * (g.w - 12),
        y: g.y - g.maxH * (0.4 + Math.random() * 0.6),
        vx: (Math.random() - 0.5) * 3.2,
        vy: -2.5 - Math.random() * 2.5,
        r: 2.5 + Math.random() * 2.5,
        life: 32,
        type: Math.random() < 0.55 ? "water" : "steam",
      });
    }

    const plume = getGeyserPlume(g);
    if (plume && rectsOverlap(player, plume)) {
      damagePlayer(player.x < g.x ? -4.5 : 4.5);
      if (gameState === "lost") {
        updateHud();
        return;
      }
    }
  }

  // Lava pool collisions
  for (const lava of lavaPools) {
    if (rectsOverlap(player, lava)) {
      damagePlayer(player.vx >= 0 ? -3.5 : 3.5);
      if (gameState === "lost") {
        updateHud();
        return;
      }
    }
  }

  // Moving hot-steam hazards around platforms
  for (const mh of movingHazards) {
    mh.x += mh.vx;
    if (mh.x <= mh.minX || mh.x + mh.w >= mh.maxX) {
      mh.vx *= -1;
    }
    if (rectsOverlap(player, mh)) {
      damagePlayer(player.x < mh.x ? -4 : 4);
      if (gameState === "lost") {
        updateHud();
        return;
      }
    }
  }

  // Falling rock warnings & spawns
  const rockInterval = LEVELS[currentLevelIndex].rockInterval;
  if (tick % rockInterval === 30) {
    const rx = 90 + ((tick * 73) % (canvas.width - 180));
    rockWarnings.push({ x: rx, timer: 45 });
  }
  for (let i = rockWarnings.length - 1; i >= 0; i--) {
    const rw = rockWarnings[i];
    rw.timer -= 1;
    if (rw.timer <= 0) {
      fallingRocks.push({ x: rw.x - 11, y: -24, w: 22, h: 22, vy: 4.8 });
      rockWarnings.splice(i, 1);
    }
  }
  for (let i = fallingRocks.length - 1; i >= 0; i--) {
    const fr = fallingRocks[i];
    fr.y += fr.vy;
    fr.vy = Math.min(fr.vy + 0.12, 8.5);
    if (rectsOverlap(player, fr)) {
      damagePlayer(player.x < fr.x ? -3.5 : 3.5);
      fallingRocks.splice(i, 1);
      if (gameState === "lost") {
        updateHud();
        return;
      }
      continue;
    }
    if (fr.y > canvas.height) {
      fallingRocks.splice(i, 1);
    }
  }

  // Update geyser water & steam particles
  for (let i = geyserParticles.length - 1; i >= 0; i--) {
    const pt = geyserParticles[i];
    pt.x += pt.vx;
    pt.y += pt.vy;
    if (pt.type === "water") pt.vy += 0.18;
    else pt.r += 0.12;
    pt.life -= 1;
    if (pt.life <= 0) geyserParticles.splice(i, 1);
  }

  // Collect energy crystals & temperature sensors
  for (const c of crystals) {
    if (c.collected) continue;
    const dx = player.x + player.w / 2 - c.x;
    const dy = player.y + player.h / 2 - c.y;
    if (Math.hypot(dx, dy) < c.r + 16) {
      c.collected = true;
      score += c.points;
      playCollectSound();
      collectEffects.push({
        x: c.x,
        y: c.y,
        r: 8,
        life: 28,
        label: `+${c.points}`,
        color: c.type === "crystal" ? "#ffd166" : "#5ce1e6",
      });
    }
  }

  for (let i = collectEffects.length - 1; i >= 0; i--) {
    const ef = collectEffects[i];
    ef.r += 1.4;
    ef.y -= 0.9;
    ef.life -= 1;
    if (ef.life <= 0) collectEffects.splice(i, 1);
  }

  // Goal check
  const allCollected = crystals.every((c) => c.collected);
  if (allCollected && rectsOverlap(player, goal)) {
    const levelBonus = 500 + player.lives * 100;
    score += levelBonus;
    playVictorySound();
    if (currentLevelIndex < LEVELS.length - 1) {
      gameState = "level_complete";
      showEndScreen(
        `Level ${currentLevelIndex + 1} Complete!`,
        `Objective bonus: +${levelBonus} pts. Score: ${score}`,
        "Next Level"
      );
    } else {
      gameState = "won";
      showEndScreen(
        "🏆 Victory!",
        `All 3 levels conquered! Final Score: ${score}`,
        "🔄 Restart",
        true
      );
    }
  }

  // Update pyrometer temperature smoothly based on proximity to active geysers
  const targetTemp = calculateTargetTemp();
  currentTemp += (targetTemp - currentTemp) * 0.08;

  updateHud();
}

const embers = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 37) % canvas.width,
  y: (i * 53) % canvas.height,
  r: 1 + (i % 3) * 0.7,
  speed: 0.35 + (i % 5) * 0.12,
  drift: (i % 2 === 0 ? 1 : -1) * 0.25,
}));

const hotSprings = [
  { x: 105, y: 495, w: 120, h: 16 },
  { x: 775, y: 495, w: 135, h: 16 },
];

const rocks = [
  { x: 40, y: 495, w: 34, h: 20 },
  { x: 245, y: 495, w: 26, h: 15 },
  { x: 455, y: 495, w: 38, h: 22 },
  { x: 640, y: 495, w: 30, h: 17 },
  { x: 925, y: 495, w: 28, h: 18 },
];

function drawBackground() {
  // Colourful volcanic twilight sky
  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, "#19163a");
  sky.addColorStop(0.38, "#4b245c");
  sky.addColorStop(0.72, "#b8454b");
  sky.addColorStop(1, "#f28b49");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle stars in upper sky
  ctx.fillStyle = "rgba(255, 245, 230, 0.55)";
  for (let i = 0; i < 24; i++) {
    const sx = (i * 97 + 23) % canvas.width;
    const sy = (i * 41 + 15) % 165;
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Glowing sun / geothermal moon near horizon
  const sunGrad = ctx.createRadialGradient(740, 260, 12, 740, 260, 110);
  sunGrad.addColorStop(0, "rgba(255, 224, 130, 0.95)");
  sunGrad.addColorStop(0.4, "rgba(255, 138, 76, 0.45)");
  sunGrad.addColorStop(1, "rgba(255, 100, 60, 0)");
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(740, 260, 110, 0, Math.PI * 2);
  ctx.fill();

  drawMountains();
  drawEmbers();
}

function drawMountains() {
  // Far mountain ridge
  ctx.fillStyle = "#2d1d3e";
  ctx.beginPath();
  ctx.moveTo(0, 495);
  ctx.lineTo(0, 320);
  ctx.lineTo(130, 235);
  ctx.lineTo(270, 330);
  ctx.lineTo(420, 200);
  ctx.lineTo(560, 325);
  ctx.lineTo(720, 215);
  ctx.lineTo(870, 310);
  ctx.lineTo(960, 260);
  ctx.lineTo(960, 495);
  ctx.closePath();
  ctx.fill();

  // Midground volcanic cones
  ctx.fillStyle = "#1f152c";
  ctx.beginPath();
  ctx.moveTo(0, 495);
  ctx.lineTo(90, 355);
  ctx.lineTo(155, 290);
  ctx.lineTo(205, 290);
  ctx.lineTo(310, 410);
  ctx.lineTo(480, 305);
  ctx.lineTo(535, 305);
  ctx.lineTo(660, 420);
  ctx.lineTo(820, 325);
  ctx.lineTo(960, 405);
  ctx.lineTo(960, 495);
  ctx.closePath();
  ctx.fill();

  // Subtle crater glow on main volcano
  const craterGlow = ctx.createRadialGradient(180, 290, 4, 180, 290, 48);
  craterGlow.addColorStop(0, "rgba(255, 110, 50, 0.7)");
  craterGlow.addColorStop(1, "rgba(255, 80, 30, 0)");
  ctx.fillStyle = craterGlow;
  ctx.beginPath();
  ctx.arc(180, 290, 48, 0, Math.PI * 2);
  ctx.fill();
}

function drawEmbers() {
  for (const e of embers) {
    const ey = (e.y - tick * e.speed + canvas.height * 10) % canvas.height;
    const ex = (e.x + Math.sin(tick * 0.03 + e.y) * 8 + canvas.width) % canvas.width;
    ctx.fillStyle = "rgba(255, 185, 95, 0.55)";
    ctx.beginPath();
    ctx.arc(ex, ey, e.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHotSprings() {
  for (const hs of hotSprings) {
    // Mineral rim
    ctx.fillStyle = "#5b4a42";
    ctx.beginPath();
    ctx.ellipse(hs.x + hs.w / 2, hs.y, hs.w / 2 + 8, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing turquoise hot spring water
    const poolGrad = ctx.createLinearGradient(hs.x, hs.y - 6, hs.x + hs.w, hs.y + 6);
    poolGrad.addColorStop(0, "#1ecbe1");
    poolGrad.addColorStop(0.5, "#5ce1e6");
    poolGrad.addColorStop(1, "#189ab4");
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.ellipse(hs.x + hs.w / 2, hs.y, hs.w / 2, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rising steam wisps
    for (let i = 0; i < 3; i++) {
      const offset = ((tick * 0.6 + i * 28) % 45);
      const alpha = Math.max(0, 0.35 - offset / 130);
      ctx.fillStyle = `rgba(215, 248, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(hs.x + 25 + i * 35 + Math.sin(tick * 0.04 + i) * 5, hs.y - 10 - offset, 7 + offset * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRocks() {
  for (const r of rocks) {
    ctx.fillStyle = "#2b2533";
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x + r.w * 0.2, r.y - r.h);
    ctx.lineTo(r.x + r.w * 0.72, r.y - r.h * 0.85);
    ctx.lineTo(r.x + r.w, r.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(255, 145, 77, 0.25)";
    ctx.beginPath();
    ctx.moveTo(r.x + r.w * 0.2, r.y - r.h);
    ctx.lineTo(r.x + r.w * 0.48, r.y - r.h * 0.92);
    ctx.lineTo(r.x + r.w * 0.35, r.y);
    ctx.lineTo(r.x, r.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPlatforms() {
  for (const p of platforms) {
    // Basalt rock body
    ctx.fillStyle = "#272134";
    ctx.fillRect(p.x, p.y, p.w, p.h);

    // Volcanic rock facets / jagged underside on elevated platforms
    if (p.h <= 30) {
      ctx.fillStyle = "#1d1828";
      for (let rx = p.x + 8; rx < p.x + p.w - 12; rx += 28) {
        ctx.beginPath();
        ctx.moveTo(rx, p.y + p.h);
        ctx.lineTo(rx + 10, p.y + p.h + 6);
        ctx.lineTo(rx + 20, p.y + p.h);
        ctx.closePath();
        ctx.fill();
      }
      // Subtle rock highlights
      ctx.fillStyle = "#3a314d";
      for (let hx = p.x + 12; hx < p.x + p.w - 20; hx += 36) {
        ctx.fillRect(hx, p.y + 7, 16, 4);
      }
    }

    // Warm mineral / magma crust on top surface
    ctx.fillStyle = "#ff8547";
    ctx.fillRect(p.x, p.y, p.w, 4);
    ctx.fillStyle = "rgba(255, 210, 120, 0.45)";
    ctx.fillRect(p.x, p.y, p.w, 1.5);

    // Subtle magma veins on ground
    if (p.h > 30) {
      ctx.strokeStyle = "rgba(255, 105, 45, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(60, 520);
      ctx.lineTo(140, 512);
      ctx.lineTo(210, 528);
      ctx.moveTo(590, 518);
      ctx.lineTo(680, 510);
      ctx.lineTo(760, 526);
      ctx.stroke();
    }
  }
}

function drawGeysers() {
  for (const g of geysers) {
    const state = getGeyserState(g);

    // Rocky geyser cone
    ctx.fillStyle = "#4a3338";
    ctx.beginPath();
    ctx.moveTo(g.x - 10, g.y);
    ctx.lineTo(g.x + 2, g.y - 14);
    ctx.lineTo(g.x + g.w - 2, g.y - 14);
    ctx.lineTo(g.x + g.w + 10, g.y);
    ctx.closePath();
    ctx.fill();

    // Warning glow & bubbling before eruption
    if (state === "warning") {
      const pulse = 0.5 + 0.5 * Math.sin(tick * 0.45);
      ctx.fillStyle = `rgba(255, 110, 45, ${0.45 + pulse * 0.45})`;
      ctx.fillRect(g.x + 2, g.y - 16, g.w - 4, 4);
    }

    const plume = getGeyserPlume(g);
    if (plume) {
      // Outer steam column
      const steamGrad = ctx.createLinearGradient(0, plume.y, 0, g.y);
      steamGrad.addColorStop(0, "rgba(215, 248, 255, 0.12)");
      steamGrad.addColorStop(0.6, "rgba(155, 225, 255, 0.5)");
      steamGrad.addColorStop(1, "rgba(255, 255, 255, 0.8)");
      ctx.fillStyle = steamGrad;
      ctx.fillRect(plume.x - 4, plume.y, plume.w + 8, plume.h);

      // Inner pressurized hot water jet
      const waterGrad = ctx.createLinearGradient(0, plume.y + 18, 0, g.y);
      waterGrad.addColorStop(0, "rgba(120, 235, 255, 0.25)");
      waterGrad.addColorStop(1, "rgba(76, 201, 240, 0.9)");
      ctx.fillStyle = waterGrad;
      ctx.fillRect(plume.x + 5, plume.y + 18, plume.w - 10, plume.h - 18);
    }
  }

  // Draw water droplets & steam particles
  for (const pt of geyserParticles) {
    const alpha = Math.max(0, pt.life / 32);
    ctx.fillStyle =
      pt.type === "water"
        ? `rgba(110, 228, 255, ${alpha * 0.85})`
        : `rgba(235, 248, 255, ${alpha * 0.55})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCrystals() {
  for (const c of crystals) {
    if (c.collected) continue;
    ctx.save();
    ctx.translate(c.x, c.y + Math.sin(tick * 0.08 + c.x * 0.02) * 3);

    if (c.type === "crystal") {
      // Energy crystal
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.moveTo(0, -c.r);
      ctx.lineTo(c.r * 0.8, 0);
      ctx.lineTo(0, c.r);
      ctx.lineTo(-c.r * 0.8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      ctx.fillRect(-2, -6, 3, 6);
    } else {
      // Temperature sensor probe
      ctx.fillStyle = "#5ce1e6";
      ctx.beginPath();
      ctx.roundRect(-7, -9, 14, 18, 4);
      ctx.fill();
      ctx.fillStyle = "#ff914d";
      ctx.fillRect(-2, -13, 4, 5);
      ctx.fillStyle = "#121624";
      ctx.fillRect(-4, -4, 8, 6);
    }

    ctx.restore();
  }

  // Collection ring & floating score effects
  for (const ef of collectEffects) {
    const alpha = Math.max(0, ef.life / 28);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = ef.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ef.x, ef.y, ef.r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = ef.color;
    ctx.font = "bold 13px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(ef.label, ef.x, ef.y - 10);
    ctx.restore();
  }
}

function drawGoal() {
  const ready = crystals.every((c) => c.collected);
  ctx.fillStyle = ready ? "#38ef7d" : "#55607d";
  ctx.fillRect(goal.x, goal.y, goal.w, goal.h);
  if (ready) {
    ctx.strokeStyle = `rgba(56, 239, 125, ${0.4 + 0.4 * Math.sin(tick * 0.15)})`;
    ctx.lineWidth = 4;
    ctx.strokeRect(goal.x - 3, goal.y - 3, goal.w + 6, goal.h + 6);
  }
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.strokeRect(goal.x, goal.y, goal.w, goal.h);
}

function drawHazards() {
  // Lava pools
  for (const lava of lavaPools) {
    const grad = ctx.createLinearGradient(0, lava.y, 0, lava.y + lava.h);
    grad.addColorStop(0, "#ff9f1c");
    grad.addColorStop(1, "#d90429");
    ctx.fillStyle = grad;
    ctx.fillRect(lava.x, lava.y, lava.w, lava.h);

    // Bubbling magma highlight
    const bx = lava.x + 12 + ((tick * 1.5) % (lava.w - 24));
    ctx.fillStyle = "#ffe66d";
    ctx.beginPath();
    ctx.arc(bx, lava.y + 4, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Moving hot-steam hazards
  for (const mh of movingHazards) {
    ctx.save();
    ctx.translate(mh.x + mh.w / 2, mh.y + mh.h / 2);
    const pulse = 1 + Math.sin(tick * 0.25) * 0.12;
    ctx.fillStyle = "rgba(255, 92, 92, 0.35)";
    ctx.beginPath();
    ctx.arc(0, 0, 15 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ff5c5c";
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe5d9";
    ctx.beginPath();
    ctx.arc(-2, -2, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Falling rock warnings
  for (const rw of rockWarnings) {
    const alpha = 0.4 + 0.6 * Math.abs(Math.sin(tick * 0.35));
    ctx.save();
    ctx.strokeStyle = `rgba(255, 92, 92, ${alpha * 0.5})`;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(rw.x, 28);
    ctx.lineTo(rw.x, 495);
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 92, 92, ${alpha})`;
    ctx.font = "bold 18px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("!", rw.x, 24);
    ctx.restore();
  }

  // Falling volcanic rocks
  for (const fr of fallingRocks) {
    ctx.fillStyle = "#4a3b47";
    ctx.beginPath();
    ctx.moveTo(fr.x + fr.w / 2, fr.y);
    ctx.lineTo(fr.x + fr.w, fr.y + fr.h * 0.4);
    ctx.lineTo(fr.x + fr.w * 0.75, fr.y + fr.h);
    ctx.lineTo(fr.x + fr.w * 0.2, fr.y + fr.h * 0.9);
    ctx.lineTo(fr.x, fr.y + fr.h * 0.35);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#ff7b3b";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawPlayer() {
  if (player.invulnTimer > 0 && Math.floor(player.invulnTimer / 5) % 2 === 0) {
    return;
  }
  const isWalking = player.onGround && Math.abs(player.vx) > 0.35;
  const walkCycle = isWalking ? Math.sin(tick * 0.35) : 0;
  const idleBob = !isWalking && player.onGround ? Math.sin(tick * 0.08) * 1.2 : 0;

  ctx.save();
  ctx.translate(player.x + player.w / 2, player.y + player.h / 2 + idleBob);
  ctx.scale(player.facing, 1);

  // Thermal backpack / oxygen tank
  ctx.fillStyle = "#d9534f";
  ctx.fillRect(-14, -7, 6, 15);
  ctx.fillStyle = "#f0ad4e";
  ctx.fillRect(-13, -5, 4, 4);

  // Legs & protective boots (walking stride)
  const legSwing = walkCycle * 4;
  ctx.fillStyle = "#2b3248";
  ctx.fillRect(-7 + legSwing, 8, 5, 8);
  ctx.fillRect(2 - legSwing, 8, 5, 8);
  ctx.fillStyle = "#ff914d";
  ctx.fillRect(-8 + legSwing, 15, 7, 4);
  ctx.fillRect(1 - legSwing, 15, 7, 4);

  // Heat-resistant suit torso
  ctx.fillStyle = "#e6eef8";
  ctx.fillRect(-9, -6, 18, 15);
  // Utility belt
  ctx.fillStyle = "#3b4259";
  ctx.fillRect(-9, 4, 18, 3);

  // Arm with slight swing
  ctx.fillStyle = "#c9d6e8";
  ctx.fillRect(-2 - legSwing * 0.6, -4, 5, 10);

  // Protective helmet
  ctx.fillStyle = "#f4f6fb";
  ctx.beginPath();
  ctx.roundRect(-10, -19, 20, 14, 5);
  ctx.fill();

  // Glowing pyrometer visor
  ctx.fillStyle = "#4cc9f0";
  ctx.fillRect(0, -15, 9, 6);
  ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
  ctx.fillRect(2, -14, 4, 2);

  ctx.restore();
}

function drawPyrometerDisplay() {
  const displayTemp = Math.round(currentTemp);
  const color =
    displayTemp >= 280 ? "#ff5c5c" : displayTemp >= 120 ? "#ffb347" : "#5ce1e6";

  ctx.save();
  ctx.fillStyle = "rgba(12, 16, 28, 0.82)";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(canvas.width - 156, 14, 142, 42, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#9cb0d9";
  ctx.font = "10px system-ui, sans-serif";
  ctx.fillText("PYROMETER", canvas.width - 144, 30);

  ctx.fillStyle = color;
  ctx.font = "bold 16px Consolas, monospace";
  ctx.fillText(`${displayTemp} °C`, canvas.width - 144, 48);
  ctx.restore();
}

function drawLivesOnCanvas() {
  ctx.save();
  ctx.fillStyle = "rgba(12, 16, 28, 0.78)";
  ctx.beginPath();
  ctx.roundRect(14, 14, 116, 36, 8);
  ctx.fill();

  ctx.font = "20px system-ui, sans-serif";
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < player.lives ? "#ff4d6d" : "#4a5168";
    ctx.fillText(i < player.lives ? "♥" : "♡", 26 + i * 32, 39);
  }
  ctx.restore();

  if (damageFlashTimer > 0) {
    ctx.fillStyle = `rgba(255, 45, 45, ${(damageFlashTimer / 14) * 0.28})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function drawScoreOnCanvas() {
  ctx.save();
  ctx.fillStyle = "rgba(12, 16, 28, 0.78)";
  ctx.beginPath();
  ctx.roundRect(142, 14, 150, 36, 8);
  ctx.fill();

  ctx.fillStyle = "#9cb0d9";
  ctx.font = "10px system-ui, sans-serif";
  ctx.fillText("SCORE", 154, 28);

  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 16px Consolas, monospace";
  ctx.fillText(`${score}`, 154, 44);
  ctx.restore();
}

function render() {
  drawBackground();
  drawGeysers();
  drawPlatforms();
  drawHotSprings();
  drawRocks();
  drawHazards();
  drawCrystals();
  drawGoal();
  drawPlayer();
  drawLivesOnCanvas();
  drawScoreOnCanvas();
  drawPyrometerDisplay();
}

function loop() {
  update();
  render();
  requestAnimationFrame(loop);
}

window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
    e.preventDefault();
  }
  keys.add(e.code);
  if (e.code === "Escape") {
    togglePause();
  }
  if (e.code === "KeyR" && gameState !== "start") {
    resetGame();
  }
  if (e.code === "KeyM") {
    toggleMute();
  }
});

muteBtn.addEventListener("click", toggleMute);
pauseBtn.addEventListener("click", togglePause);
menuBtn.addEventListener("click", goToMainMenu);

function bindTouchControl(btn, keyCode) {
  if (!btn) return;
  const press = (e) => {
    e.preventDefault();
    keys.add(keyCode);
  };
  const release = (e) => {
    e.preventDefault();
    keys.delete(keyCode);
  };
  btn.addEventListener("pointerdown", press);
  btn.addEventListener("pointerup", release);
  btn.addEventListener("pointercancel", release);
  btn.addEventListener("pointerleave", release);
}

bindTouchControl(touchLeft, "ArrowLeft");
bindTouchControl(touchRight, "ArrowRight");
bindTouchControl(touchJump, "Space");
overlaySoundBtn.addEventListener("click", toggleMute);
instructionsBtn.addEventListener("click", () => {
  instructionsPanel.classList.toggle("hidden");
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
});

window.addEventListener("blur", () => {
  keys.clear();
});

startBtn.addEventListener("click", () => {
  if (gameState === "paused") {
    togglePause();
  } else if (gameState === "level_complete") {
    loadLevel(currentLevelIndex + 1, true);
  } else {
    resetGame();
  }
});

loadLevel(0, false);
gameState = "start";
overlay.classList.remove("hidden");
loop();
