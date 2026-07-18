const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayText = document.getElementById("overlayText");
const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");
const resetScoresBtn = document.getElementById("resetScoresBtn");
const modeSelect = document.getElementById("modeSelect");
const speedSelect=document.getElementById("speedSelect");
const difficultySelect=document.getElementById("difficultySelect");
window.aiDifficulty="dispatcher";
const gridToggle = document.getElementById("gridToggle");
const glowToggle = document.getElementById("glowToggle");
const soundToggle = document.getElementById("soundToggle");
const p1ScoreEl = document.getElementById("p1Score");
const p2ScoreEl = document.getElementById("p2Score");
const p2Label = document.getElementById("p2Label");
const roundNumberEl = document.getElementById("roundNumber");
const bestTimeEl = document.getElementById("bestTime");
const p2Controls = document.getElementById("p2Controls");

const STORE_KEY = "loadRushNeonGrid_v1";
const CELL = 10;
const COLS = canvas.width / CELL;
const ROWS = canvas.height / CELL;

let saved = loadSaved();
let running = false;
let timer = null;
let startedAt = 0;
let round = 1;
let grid = [];
let p1, p2;
let lastAiTurn = 0;

function loadSaved() {
  try {
    return {
      p1Score: 0,
      p2Score: 0,
      bestTime: 0,
      ...JSON.parse(localStorage.getItem(STORE_KEY) || "{}")
    };
  } catch {
    return { p1Score: 0, p2Score: 0, bestTime: 0 };
  }
}

function saveSaved() {
  localStorage.setItem(STORE_KEY, JSON.stringify(saved));
  renderScore();
}

function renderScore() {
  p1ScoreEl.textContent = saved.p1Score;
  p2ScoreEl.textContent = saved.p2Score;
  bestTimeEl.textContent = saved.bestTime.toFixed(1) + "s";
  roundNumberEl.textContent = round;
}

function resetRoundState() {
  clearInterval(timer);
  running = false;
  grid = Array.from({ length: ROWS }, () => Array(COLS).fill(0));

  p1 = {
    x: 18,
    y: Math.floor(ROWS / 2),
    dx: 1,
    dy: 0,
    nextDx: 1,
    nextDy: 0,
    color: "#20e3ff",
    id: 1,
    alive: true
  };

  p2 = {
    x: COLS - 19,
    y: Math.floor(ROWS / 2),
    dx: -1,
    dy: 0,
    nextDx: -1,
    nextDy: 0,
    color: "#ff8a34",
    id: 2,
    alive: true
  };

  grid[p1.y][p1.x] = p1.id;
  grid[p2.y][p2.x] = p2.id;
  draw();
}

function startRound() {
  resetRoundState();
  overlay.classList.add("hidden");
  running = true;
  startedAt = performance.now();
  lastAiTurn = 0;
  timer = setInterval(tick, Number(speedSelect.value));
}

function endRound(message, winner) {
  if (!running) return;
  running = false;
  clearInterval(timer);

  const survival = (performance.now() - startedAt) / 1000;
  saved.bestTime = Math.max(saved.bestTime, survival);

  if (winner === 1) saved.p1Score++;
  if (winner === 2) saved.p2Score++;

  saveSaved();
  round++;
  roundNumberEl.textContent = round;

  overlayTitle.textContent = message;
  overlayText.textContent = winner
    ? `Player ${winner} wins. Survival time: ${survival.toFixed(1)} seconds.`
    : `Double crash. Survival time: ${survival.toFixed(1)} seconds.`;
  startBtn.textContent = "Next round";
  overlay.classList.remove("hidden");
}

function tick() {
  if (!running) return;

  if (modeSelect.value === "solo") {
    updateAI();
  }

  p1.dx = p1.nextDx;
  p1.dy = p1.nextDy;
  p2.dx = p2.nextDx;
  p2.dy = p2.nextDy;

  const n1 = { x: p1.x + p1.dx, y: p1.y + p1.dy };
  const n2 = { x: p2.x + p2.dx, y: p2.y + p2.dy };

  const p1Crash = crashes(n1);
  const p2Crash = crashes(n2);
  const headOn = n1.x === n2.x && n1.y === n2.y;

  if (headOn || (p1Crash && p2Crash)) {
    endRound("Double crash", 0);
    return;
  }
  if (p1Crash) {
    endRound(modeSelect.value === "solo" ? "AI wins" : "Player 2 wins", 2);
    return;
  }
  if (p2Crash) {
    endRound("Player 1 wins", 1);
    return;
  }

  p1.x = n1.x;
  p1.y = n1.y;
  p2.x = n2.x;
  p2.y = n2.y;

  grid[p1.y][p1.x] = p1.id;
  grid[p2.y][p2.x] = p2.id;

  draw();
}

function crashes(pos) {
  return (
    pos.x < 0 ||
    pos.y < 0 ||
    pos.x >= COLS ||
    pos.y >= ROWS ||
    grid[pos.y][pos.x] !== 0
  );
}

function updateAI() {
  const now = performance.now();
  if (now - lastAiTurn < 70) return;
  lastAiTurn = now;

  const dirs = [
    { dx: p2.dx, dy: p2.dy },
    { dx: -p2.dy, dy: p2.dx },
    { dx: p2.dy, dy: -p2.dx }
  ];

  const scored = dirs.map(d => {
    const x = p2.x + d.dx;
    const y = p2.y + d.dy;

    if (x < 0 || y < 0 || x >= COLS || y >= ROWS || grid[y][x] !== 0) {
      return { ...d, score: -9999 };
    }

    const openness = floodScore(x, y, 90);
    const chase = Math.abs(x - p1.x) + Math.abs(y - p1.y);
    const random = Math.random() * 18;

    return {
      ...d,
      score: openness*(window.aiDifficulty=="god"?1.45:window.aiDifficulty=="manager"?1.2:window.aiDifficulty=="rookie"?0.8:1) - chase*(window.aiDifficulty=="god"?0.16:window.aiDifficulty=="manager"?0.09:window.aiDifficulty=="rookie"?0.01:0.035) + Math.random()*(window.aiDifficulty=="god"?2:window.aiDifficulty=="manager"?8:window.aiDifficulty=="rookie"?55:18)
    };
  });

  scored.sort((a, b) => b.score - a.score);
  p2.nextDx = scored[0].dx;
  p2.nextDy = scored[0].dy;
}

function floodScore(startX, startY, maxVisit) {
  const queue = [[startX, startY]];
  const seen = new Set([`${startX},${startY}`]);
  let count = 0;

  while (queue.length && count < maxVisit) {
    const [x, y] = queue.shift();
    count++;

    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;

      if (
        nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS &&
        grid[ny][nx] === 0 && !seen.has(key)
      ) {
        seen.add(key);
        queue.push([nx, ny]);
      }
    }
  }

  return count;
}

function setDirection(player, dx, dy) {
  if (!running) return;
  if (player.dx + dx === 0 && player.dy + dy === 0) return;
  player.nextDx = dx;
  player.nextDy = dy;
  playTurnSound(player.id);
}

function draw() {
  ctx.fillStyle = "#020710";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (gridToggle.checked) {
    ctx.strokeStyle = "rgba(32,227,255,.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += CELL) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += CELL) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
  }

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const id = grid[y][x];
      if (!id) continue;

      const color = id === 1 ? p1.color : p2.color;
      ctx.save();

      if (glowToggle.checked) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
      }

      ctx.fillStyle = color;
      ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
      ctx.restore();
    }
  }

  drawCycle(p1);
  drawCycle(p2);
}

function drawCycle(p) {
  const px = p.x * CELL + CELL / 2;
  const py = p.y * CELL + CELL / 2;
  const angle = Math.atan2(p.dy, p.dx);

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(angle);

  if (glowToggle.checked) {
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 18;
  }

  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-5, -5);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

let audioCtx = null;
function playTurnSound(playerId) {
  if (!soundToggle.checked) return;

  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "square";
    osc.frequency.value = playerId === 1 ? 440 : 260;
    gain.gain.setValueAtTime(0.025, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.05);
  } catch {}
}

function updateModeLabels() {
  const duo = modeSelect.value === "duo";
  p2Label.textContent = duo ? "Player 2" : "AI";
  p2Controls.innerHTML = duo
    ? "<strong>Player 2</strong><br />I, J, K, L keys"
    : "<strong>AI opponent</strong><br />It tries to survive and cut you off.";
}

window.addEventListener("keydown", e => {
  const key = e.key.toLowerCase();

  const p1Map = {
    arrowup: [0,-1],
    w: [0,-1],
    arrowdown: [0,1],
    s: [0,1],
    arrowleft: [-1,0],
    a: [-1,0],
    arrowright: [1,0],
    d: [1,0]
  };

  const p2Map = {
    i: [0,-1],
    k: [0,1],
    j: [-1,0],
    l: [1,0]
  };

  if (p1Map[key]) {
    e.preventDefault();
    setDirection(p1, ...p1Map[key]);
  }

  if (modeSelect.value === "duo" && p2Map[key]) {
    e.preventDefault();
    setDirection(p2, ...p2Map[key]);
  }

  if (e.code === "Space" && !running) {
    e.preventDefault();
    startRound();
  }
});

document.querySelectorAll(".mobile-controls button").forEach(btn => {
  btn.addEventListener("click", () => {
    const map = {
      up:[0,-1],
      down:[0,1],
      left:[-1,0],
      right:[1,0]
    };
    setDirection(p1, ...map[btn.dataset.dir]);
  });
});

startBtn.addEventListener("click", startRound);
restartBtn.addEventListener("click", startRound);

resetScoresBtn.addEventListener("click", () => {
  if (!confirm("Reset all Neon Grid scores?")) return;
  saved = { p1Score:0, p2Score:0, bestTime:0 };
  round = 1;
  saveSaved();
  renderScore();
  resetRoundState();
});

modeSelect.addEventListener("change", () => {
  updateModeLabels();
  resetRoundState();
  overlay.classList.remove("hidden");
  overlayTitle.textContent = "Mode changed";
  overlayText.textContent = modeSelect.value === "duo"
    ? "Player 1 uses arrows/WASD. Player 2 uses I/J/K/L."
    : "Player 1 uses arrows/WASD against the AI.";
  startBtn.textContent = "Start round";
});

speedSelect.addEventListener("change", () => {
  if (running) {
    clearInterval(timer);
    timer = setInterval(tick, Number(speedSelect.value));
  }
});

gridToggle.addEventListener("change", draw);
glowToggle.addEventListener("change", draw);

updateModeLabels();
renderScore();
resetRoundState();

difficultySelect&&difficultySelect.addEventListener("change",()=>window.aiDifficulty=difficultySelect.value);
