/* =========================================================
   SNAKE GAME - Vanilla JavaScript
   Toroidal (wrap-around) board, difficulty levels, Web Audio
   ========================================================= */

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("high-score");
const statusEl = document.getElementById("game-status");
const difficultySelect = document.getElementById("difficulty-select");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlaySubtitle = document.getElementById("overlay-subtitle");
const countdownEl = document.getElementById("countdown-display");
const startBtn = document.getElementById("start-btn");

// Grid configuration
const GRID_SIZE = 20;
const TILE_COUNT = canvas.width / GRID_SIZE; // 20x20 grid

// Difficulty speed settings (milliseconds per tick)
const DIFFICULTIES = {
  easy: { baseMs: 170, minMs: 95, stepMs: 4 },
  medium: { baseMs: 125, minMs: 70, stepMs: 5 },
  hard: { baseMs: 85, minMs: 50, stepMs: 5 },
};

const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

// Game state
let snake = [];
let direction = DIRECTIONS.right;
let inputQueue = [];
let food = { x: 0, y: 0 };
let score = 0;
let highScore = Number(localStorage.getItem("snakeHighScore")) || 0;
let gameState = "ready"; // "ready" | "countdown" | "playing" | "paused" | "gameover"
let gameLoopId = null;
let countdownTimerId = null;
let eatFlashFrames = 0;

// Touch swipe tracking
let touchStartX = 0;
let touchStartY = 0;

highScoreEl.textContent = highScore;

function setGameState(nextState) {
  gameState = nextState;
  statusEl.dataset.state = nextState;
  const labels = {
    ready: "Ready",
    countdown: "Starting",
    playing: "Playing",
    paused: "Paused",
    gameover: "Game Over",
  };
  statusEl.textContent = labels[nextState] || nextState;
}

function initBoard() {
  snake = [
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
  ];
  direction = DIRECTIONS.right;
  inputQueue = [];
  score = 0;
  eatFlashFrames = 0;
  scoreEl.textContent = score;
  spawnFood();
  draw();
}

function spawnFood() {
  let valid = false;
  while (!valid) {
    food = {
      x: Math.floor(Math.random() * TILE_COUNT),
      y: Math.floor(Math.random() * TILE_COUNT),
    };
    valid = !snake.some((seg) => seg.x === food.x && seg.y === food.y);
  }
}

function getCurrentSpeedMs() {
  const cfg = DIFFICULTIES[difficultySelect.value] || DIFFICULTIES.medium;
  const reduction = Math.floor(score / 3) * cfg.stepMs;
  return Math.max(cfg.minMs, cfg.baseMs - reduction);
}

function clearTimers() {
  clearTimeout(gameLoopId);
  clearTimeout(countdownTimerId);
  gameLoopId = null;
  countdownTimerId = null;
}

function startCountdown() {
  clearTimers();
  initBoard();
  setGameState("countdown");

  let count = 3;
  overlayTitle.textContent = "Get Ready";
  overlaySubtitle.textContent = `Difficulty: ${difficultySelect.value.toUpperCase()}`;
  startBtn.classList.add("hidden");
  countdownEl.classList.remove("hidden");
  overlay.classList.remove("hidden");

  function step() {
    if (count > 0) {
      countdownEl.textContent = count;
      count -= 1;
      countdownTimerId = setTimeout(step, 650);
    } else {
      countdownEl.classList.add("hidden");
      startBtn.classList.remove("hidden");
      overlay.classList.add("hidden");
      setGameState("playing");
      scheduleNextTick();
    }
  }

  step();
}

function scheduleNextTick() {
  clearTimeout(gameLoopId);
  if (gameState !== "playing") return;
  gameLoopId = setTimeout(tick, getCurrentSpeedMs());
}

/**
 * Wraps a coordinate around the toroidal grid [0, TILE_COUNT - 1].
 */
function wrapCoordinate(value) {
  return (value + TILE_COUNT) % TILE_COUNT;
}

function tick() {
  if (gameState !== "playing") return;

  if (inputQueue.length > 0) {
    direction = inputQueue.shift();
  }

  // Wrap-around (toroidal) movement: walls never cause Game Over
  const nextHead = {
    x: wrapCoordinate(snake[0].x + direction.x),
    y: wrapCoordinate(snake[0].y + direction.y),
  };

  const willEat = nextHead.x === food.x && nextHead.y === food.y;

  // Check self-collision. If not eating, the tail tip will move away this tick.
  const bodyToCheck = willEat ? snake : snake.slice(0, -1);
  const hitSelf = bodyToCheck.some(
    (seg) => seg.x === nextHead.x && seg.y === nextHead.y
  );

  if (hitSelf) {
    endGame();
    return;
  }

  snake.unshift(nextHead);

  if (willEat) {
    score += 1;
    scoreEl.textContent = score;
    scoreEl.classList.remove("pop");
    void scoreEl.offsetWidth; // trigger reflow for animation restart
    scoreEl.classList.add("pop");

    eatFlashFrames = 4;

    if (score > highScore) {
      highScore = score;
      highScoreEl.textContent = highScore;
      localStorage.setItem("snakeHighScore", String(highScore));
    }
    spawnFood();
  } else {
    snake.pop();
  }

  draw();
  scheduleNextTick();
}

function endGame() {
  clearTimers();
  setGameState("gameover");

  overlayTitle.textContent = "Game Over";
  overlaySubtitle.textContent = `Final Score: ${score} | Best: ${highScore}`;
  startBtn.textContent = "Play Again";
  countdownEl.classList.add("hidden");
  startBtn.classList.remove("hidden");
  overlay.classList.remove("hidden");
}

function togglePause() {
  if (gameState === "playing") {
    clearTimeout(gameLoopId);
    setGameState("paused");
    overlayTitle.textContent = "Paused";
    overlaySubtitle.textContent = "Press Space or Resume to continue";
    startBtn.textContent = "Resume";
    countdownEl.classList.add("hidden");
    startBtn.classList.remove("hidden");
    overlay.classList.remove("hidden");
  } else if (gameState === "paused") {
    setGameState("playing");
    overlay.classList.add("hidden");
    scheduleNextTick();
  }
}

function draw() {
  // Board background
  ctx.fillStyle = "#050811";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle grid lines
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1;
  for (let i = 0; i <= TILE_COUNT; i++) {
    const pos = i * GRID_SIZE;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(canvas.width, pos);
    ctx.stroke();
  }

  // Draw food with neon red glow
  const foodCenterX = food.x * GRID_SIZE + GRID_SIZE / 2;
  const foodCenterY = food.y * GRID_SIZE + GRID_SIZE / 2;
  ctx.save();
  ctx.shadowColor = "#ff2e4c";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#ff2e4c";
  ctx.beginPath();
  ctx.arc(foodCenterX, foodCenterY, GRID_SIZE / 2 - 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Draw snake
  snake.forEach((seg, index) => {
    const x = seg.x * GRID_SIZE;
    const y = seg.y * GRID_SIZE;
    const isHead = index === 0;

    ctx.save();
    if (eatFlashFrames > 0) {
      ctx.shadowColor = "#39ff14";
      ctx.shadowBlur = 14;
    } else if (isHead) {
      ctx.shadowColor = "#39ff14";
      ctx.shadowBlur = 8;
    }

    ctx.fillStyle = isHead ? "#39ff14" : "#16a34a";
    ctx.fillRect(x + 1.5, y + 1.5, GRID_SIZE - 3, GRID_SIZE - 3);
    ctx.restore();

    // Draw eyes on the head
    if (isHead) {
      drawSnakeEyes(x, y);
    }
  });

  if (eatFlashFrames > 0) {
    eatFlashFrames -= 1;
  }
}

function drawSnakeEyes(headX, headY) {
  ctx.fillStyle = "#050811";
  const eyeSize = 3;
  let eye1 = { x: headX + 12, y: headY + 5 };
  let eye2 = { x: headX + 12, y: headY + 12 };

  if (direction === DIRECTIONS.left) {
    eye1 = { x: headX + 5, y: headY + 5 };
    eye2 = { x: headX + 5, y: headY + 12 };
  } else if (direction === DIRECTIONS.up) {
    eye1 = { x: headX + 5, y: headY + 5 };
    eye2 = { x: headX + 12, y: headY + 5 };
  } else if (direction === DIRECTIONS.down) {
    eye1 = { x: headX + 5, y: headY + 12 };
    eye2 = { x: headX + 12, y: headY + 12 };
  }

  ctx.fillRect(eye1.x, eye1.y, eyeSize, eyeSize);
  ctx.fillRect(eye2.x, eye2.y, eyeSize, eyeSize);
}

function queueDirection(nextDir) {
  if (gameState !== "playing") return;
  const lastDir = inputQueue.length > 0 ? inputQueue[inputQueue.length - 1] : direction;
  const isOpposite = lastDir.x + nextDir.x === 0 && lastDir.y + nextDir.y === 0;
  const isSame = lastDir.x === nextDir.x && lastDir.y === nextDir.y;

  if (!isOpposite && !isSame && inputQueue.length < 2) {
    inputQueue.push(nextDir);
  }
}

// Keyboard controls
document.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    e.preventDefault();
  }

  if (key === "arrowup" || key === "w") queueDirection(DIRECTIONS.up);
  else if (key === "arrowdown" || key === "s") queueDirection(DIRECTIONS.down);
  else if (key === "arrowleft" || key === "a") queueDirection(DIRECTIONS.left);
  else if (key === "arrowright" || key === "d") queueDirection(DIRECTIONS.right);
  else if (key === " " && (gameState === "playing" || gameState === "paused")) {
    togglePause();
  } else if (key === "enter") {
    if (gameState === "ready" || gameState === "gameover") {
      startCountdown();
    } else if (gameState === "paused") {
      togglePause();
    }
  }
});

// Touch swipe controls on the board
canvas.addEventListener(
  "touchstart",
  (e) => {
    if (e.touches.length > 0) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }
  },
  { passive: true }
);

canvas.addEventListener(
  "touchmove",
  (e) => {
    e.preventDefault(); // Prevent accidental page scrolling while swiping
  },
  { passive: false }
);

canvas.addEventListener("touchend", (e) => {
  if (e.changedTouches.length === 0) return;
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;
  const minSwipe = 24;

  if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

  if (Math.abs(dx) > Math.abs(dy)) {
    queueDirection(dx > 0 ? DIRECTIONS.right : DIRECTIONS.left);
  } else {
    queueDirection(dy > 0 ? DIRECTIONS.down : DIRECTIONS.up);
  }
});

// Button listeners
startBtn.addEventListener("click", () => {
  if (gameState === "paused") {
    togglePause();
  } else if (gameState === "ready" || gameState === "gameover") {
    startCountdown();
  }
});

// Initial render
setGameState("ready");
initBoard();
