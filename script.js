const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayText = document.getElementById("overlay-text");
const startBtn = document.getElementById("start-btn");

const crystalsStat = document.getElementById("crystals-stat");
const tempStat = document.getElementById("temp-stat");
const livesStat = document.getElementById("lives-stat");

const GRAVITY = 0.55;
const MOVE_SPEED = 4.2;
const JUMP_FORCE = -11.5;

const keys = new Set();
let gameState = "start"; // "start" | "playing" | "won" | "lost"
let tick = 0;

const player = {
  x: 60,
  y: 420,
  w: 28,
  h: 38,
  vx: 0,
  vy: 0,
  onGround: false,
  lives: 3,
  invulnTimer: 0,
};

const platforms = [
  { x: 0, y: 495, w: 960, h: 45 },
  { x: 140, y: 410, w: 150, h: 18 },
  { x: 350, y: 340, w: 150, h: 18 },
  { x: 560, y: 270, w: 140, h: 18 },
  { x: 760, y: 205, w: 160, h: 18 },
  { x: 120, y: 220, w: 130, h: 18 },
  { x: 360, y: 155, w: 140, h: 18 },
];

const geysers = [
  { x: 295, y: 495, w: 36, maxH: 185, period: 160, phase: 0 },
  { x: 515, y: 495, w: 36, maxH: 230, period: 180, phase: 70 },
  { x: 710, y: 495, w: 36, maxH: 270, period: 170, phase: 110 },
];

const initialCrystals = [
  { x: 205, y: 375 },
  { x: 415, y: 305 },
  { x: 175, y: 185 },
  { x: 420, y: 120 },
  { x: 620, y: 235 },
];

let crystals = [];
const goal = { x: 855, y: 145, w: 36, h: 60 };

function resetGame() {
  player.x = 60;
  player.y = 420;
  player.vx = 0;
  player.vy = 0;
  player.onGround = false;
  player.lives = 3;
  player.invulnTimer = 0;

  crystals = initialCrystals.map((c) => ({ ...c, r: 11, collected: false }));
  tick = 0;
  gameState = "playing";
  overlay.classList.add("hidden");
  updateHud();
}

function updateHud() {
  const collected = crystals.filter((c) => c.collected).length;
  crystalsStat.textContent = `Crystals: ${collected} / ${crystals.length}`;
  livesStat.textContent = `Shield: ${player.lives}`;

  const activeGeyser = geysers.some((g) => isGeyserErupting(g));
  const temp = activeGeyser ? 540 : 320;
  tempStat.textContent = `Temp: ${temp}°C`;
}

function isGeyserErupting(g) {
  const cycle = (tick + g.phase) % g.period;
  return cycle < g.period * 0.55;
}

function getGeyserPlume(g) {
  if (!isGeyserErupting(g)) return null;
  return { x: g.x, y: g.y - g.maxH, w: g.w, h: g.maxH };
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function showEndScreen(title, text) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  startBtn.textContent = "Play Again";
  overlay.classList.remove("hidden");
}

function update() {
  if (gameState !== "playing") return;
  tick += 1;

  if (player.invulnTimer > 0) player.invulnTimer -= 1;

  const left = keys.has("ArrowLeft") || keys.has("KeyA");
  const right = keys.has("ArrowRight") || keys.has("KeyD");
  const jump = keys.has("ArrowUp") || keys.has("KeyW") || keys.has("Space");

  if (left && !right) player.vx = -MOVE_SPEED;
  else if (right && !left) player.vx = MOVE_SPEED;
  else player.vx *= 0.78;

  if (jump && player.onGround) {
    player.vy = JUMP_FORCE;
    player.onGround = false;
  }

  player.vy += GRAVITY;
  if (player.vy > 13) player.vy = 13;

  // Horizontal movement & collision
  player.x += player.vx;
  if (player.x < 0) player.x = 0;
  if (player.x + player.w > canvas.width) player.x = canvas.width - player.w;

  for (const p of platforms) {
    if (rectsOverlap(player, p)) {
      if (player.vx > 0) player.x = p.x - player.w;
      else if (player.vx < 0) player.x = p.x + p.w;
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

  // Geyser steam boost
  for (const g of geysers) {
    const plume = getGeyserPlume(g);
    if (plume && rectsOverlap(player, plume)) {
      player.vy = -12.5;
      player.onGround = false;
    }
  }

  // Collect thermal crystals
  for (const c of crystals) {
    if (c.collected) continue;
    const dx = player.x + player.w / 2 - c.x;
    const dy = player.y + player.h / 2 - c.y;
    if (Math.hypot(dx, dy) < c.r + 16) {
      c.collected = true;
    }
  }

  // Goal check
  const allCollected = crystals.every((c) => c.collected);
  if (allCollected && rectsOverlap(player, goal)) {
    gameState = "won";
    showEndScreen(
      "Survey Complete!",
      "All thermal crystals measured and you reached the exit beacon."
    );
  }

  updateHud();
}

function drawBackground() {
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, "#171d33");
  grad.addColorStop(1, "#2a1621");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawPlatforms() {
  for (const p of platforms) {
    ctx.fillStyle = "#353c57";
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = "#ff914d";
    ctx.fillRect(p.x, p.y, p.w, 4);
  }
}

function drawGeysers() {
  for (const g of geysers) {
    // Vent base
    ctx.fillStyle = "#5c2e2e";
    ctx.fillRect(g.x - 4, g.y - 10, g.w + 8, 10);

    const plume = getGeyserPlume(g);
    if (plume) {
      const grad = ctx.createLinearGradient(0, plume.y, 0, g.y);
      grad.addColorStop(0, "rgba(180, 235, 255, 0.15)");
      grad.addColorStop(1, "rgba(140, 220, 255, 0.7)");
      ctx.fillStyle = grad;
      ctx.fillRect(plume.x, plume.y, plume.w, plume.h);
    }
  }
}

function drawCrystals() {
  for (const c of crystals) {
    if (c.collected) continue;
    ctx.save();
    ctx.translate(c.x, c.y + Math.sin(tick * 0.08) * 3);
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.moveTo(0, -c.r);
    ctx.lineTo(c.r * 0.8, 0);
    ctx.lineTo(0, c.r);
    ctx.lineTo(-c.r * 0.8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawGoal() {
  const ready = crystals.every((c) => c.collected);
  ctx.fillStyle = ready ? "#38ef7d" : "#55607d";
  ctx.fillRect(goal.x, goal.y, goal.w, goal.h);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.strokeRect(goal.x, goal.y, goal.w, goal.h);
}

function drawPlayer() {
  ctx.fillStyle = "#4cc9f0";
  ctx.fillRect(player.x, player.y, player.w, player.h);
  // Pyrometer visor
  ctx.fillStyle = "#ff914d";
  ctx.fillRect(player.x + 6, player.y + 8, player.w - 12, 8);
}

function render() {
  drawBackground();
  drawGeysers();
  drawPlatforms();
  drawCrystals();
  drawGoal();
  drawPlayer();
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
  if (e.code === "KeyR" && gameState !== "start") {
    resetGame();
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
});

startBtn.addEventListener("click", resetGame);

loop();
