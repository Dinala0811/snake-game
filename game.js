(() => {
  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context not available");

  const elScore = document.getElementById("score");
  const elBest = document.getElementById("best");
  const elSpeed = document.getElementById("speed");
  const elHint = document.getElementById("hint");
  const btnPause = document.getElementById("btnPause");
  const btnRestart = document.getElementById("btnRestart");

  const GRID = 28; // 28x28 grid on 560px canvas => 20px per cell
  const CELL = Math.floor(canvas.width / GRID);
  const PADDING = (canvas.width - GRID * CELL) / 2;

  const DIRS = {
    Up: { x: 0, y: -1 },
    Down: { x: 0, y: 1 },
    Left: { x: -1, y: 0 },
    Right: { x: 1, y: 0 },
  };

  const keyToDir = new Map([
    ["ArrowUp", "Up"],
    ["ArrowDown", "Down"],
    ["ArrowLeft", "Left"],
    ["ArrowRight", "Right"],
    ["w", "Up"],
    ["s", "Down"],
    ["a", "Left"],
    ["d", "Right"],
    ["W", "Up"],
    ["S", "Down"],
    ["A", "Left"],
    ["D", "Right"],
  ]);

  const BEST_KEY = "snake_best_v1";

  /** @typedef {{x:number, y:number}} Point */

  /** @returns {number} */
  function clampInt(n, min, max) {
    return Math.max(min, Math.min(max, n | 0));
  }

  /** @returns {number} */
  function randInt(min, maxExclusive) {
    return (Math.random() * (maxExclusive - min) + min) | 0;
  }

  /** @param {Point} p */
  function keyOf(p) {
    return `${p.x},${p.y}`;
  }

  /** @param {string} text */
  function hint(text) {
    elHint.textContent = text || "";
  }

  function loadBest() {
    const raw = localStorage.getItem(BEST_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? clampInt(n, 0, 999999) : 0;
  }

  function saveBest(n) {
    localStorage.setItem(BEST_KEY, String(clampInt(n, 0, 999999)));
  }

  function drawGrid() {
    ctx.save();
    ctx.translate(PADDING, PADDING);
    ctx.clearRect(-PADDING, -PADDING, canvas.width, canvas.height);

    // subtle grid
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID; i++) {
      const p = i * CELL + 0.5;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, GRID * CELL);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(GRID * CELL, p);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** @param {Point} p */
  function cellRect(p) {
    const x = PADDING + p.x * CELL;
    const y = PADDING + p.y * CELL;
    return { x, y, w: CELL, h: CELL };
  }

  /** @param {Point} p */
  function drawFood(p) {
    const r = cellRect(p);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const rad = Math.max(5, r.w * 0.26);

    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad * 2.2);
    g.addColorStop(0, "rgba(255,77,109,0.95)");
    g.addColorStop(1, "rgba(255,77,109,0.20)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 1.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.arc(cx - rad * 0.35, cy - rad * 0.35, rad * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  /** @param {Point[]} snake */
  function drawSnake(snake) {
    for (let i = 0; i < snake.length; i++) {
      const p = snake[i];
      const r = cellRect(p);
      const inset = Math.max(2, Math.floor(CELL * 0.1));
      const x = r.x + inset;
      const y = r.y + inset;
      const w = r.w - inset * 2;
      const h = r.h - inset * 2;

      const t = i / Math.max(1, snake.length - 1);
      const alpha = 0.92 - t * 0.35;
      ctx.fillStyle = `rgba(98,230,165,${alpha.toFixed(3)})`;
      roundRect(ctx, x, y, w, h, Math.max(6, Math.floor(CELL * 0.25)));
      ctx.fill();
    }

    // head highlight
    const head = snake[0];
    const rr = cellRect(head);
    ctx.fillStyle = "rgba(255,255,255,0.20)";
    roundRect(
      ctx,
      rr.x + Math.floor(CELL * 0.18),
      rr.y + Math.floor(CELL * 0.18),
      Math.floor(CELL * 0.28),
      Math.floor(CELL * 0.28),
      Math.max(4, Math.floor(CELL * 0.15))
    );
    ctx.fill();
  }

  function roundRect(ctx2d, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx2d.beginPath();
    ctx2d.moveTo(x + rr, y);
    ctx2d.arcTo(x + w, y, x + w, y + h, rr);
    ctx2d.arcTo(x + w, y + h, x, y + h, rr);
    ctx2d.arcTo(x, y + h, x, y, rr);
    ctx2d.arcTo(x, y, x + w, y, rr);
    ctx2d.closePath();
  }

  /** @param {Point[]} snake */
  function spawnFood(snake) {
    const occupied = new Set(snake.map(keyOf));
    for (let tries = 0; tries < 4000; tries++) {
      const p = { x: randInt(0, GRID), y: randInt(0, GRID) };
      if (!occupied.has(keyOf(p))) return p;
    }
    // fallback (shouldn't happen)
    return { x: 0, y: 0 };
  }

  function createInitialSnake() {
    const cx = (GRID / 2) | 0;
    const cy = (GRID / 2) | 0;
    return [
      { x: cx, y: cy },
      { x: cx - 1, y: cy },
      { x: cx - 2, y: cy },
    ];
  }

  let snake = createInitialSnake();
  let dir = "Right";
  let nextDir = dir;
  let food = spawnFood(snake);
  let score = 0;
  let best = loadBest();
  let paused = false;
  let gameOver = false;
  let speed = 10; // cells per second

  elBest.textContent = String(best);
  elSpeed.textContent = String(speed);

  function setSpeedFromScore() {
    // gentle ramp: +1 speed every 6 points, capped
    const s = clampInt(10 + Math.floor(score / 6), 10, 20);
    speed = s;
    elSpeed.textContent = String(speed);
  }

  function setScore(n) {
    score = clampInt(n, 0, 999999);
    elScore.textContent = String(score);
    setSpeedFromScore();
    if (score > best) {
      best = score;
      elBest.textContent = String(best);
      saveBest(best);
    }
  }

  function reset() {
    snake = createInitialSnake();
    dir = "Right";
    nextDir = "Right";
    food = spawnFood(snake);
    paused = false;
    gameOver = false;
    setScore(0);
    hint("按任意方向键开始移动。空格暂停。");
    draw();
  }

  function togglePause() {
    if (gameOver) return;
    paused = !paused;
    hint(paused ? "已暂停（空格继续）" : "");
  }

  function isOpposite(a, b) {
    return (
      (a === "Up" && b === "Down") ||
      (a === "Down" && b === "Up") ||
      (a === "Left" && b === "Right") ||
      (a === "Right" && b === "Left")
    );
  }

  function step() {
    if (paused || gameOver) return;

    if (!isOpposite(dir, nextDir)) dir = nextDir;
    const d = DIRS[dir];
    const head = snake[0];
    const newHead = { x: head.x + d.x, y: head.y + d.y };

    // wall collision
    if (newHead.x < 0 || newHead.x >= GRID || newHead.y < 0 || newHead.y >= GRID) {
      gameOver = true;
      hint(`游戏结束。按 R 重新开始（得分 ${score}）`);
      return;
    }

    // self collision (allow moving into tail if tail will move away)
    const tail = snake[snake.length - 1];
    const willGrow = newHead.x === food.x && newHead.y === food.y;
    const bodySet = new Set(snake.slice(0, -1).map(keyOf));
    if (bodySet.has(keyOf(newHead))) {
      gameOver = true;
      hint(`游戏结束。按 R 重新开始（得分 ${score}）`);
      return;
    }

    snake.unshift(newHead);

    if (willGrow) {
      setScore(score + 1);
      food = spawnFood(snake);
    } else {
      // move tail
      snake.pop();
      // suppress unused warning if any (tail variable used above)
      void tail;
    }
  }

  function draw() {
    drawGrid();
    drawFood(food);
    drawSnake(snake);
  }

  // Fixed timestep loop
  let last = performance.now();
  let acc = 0;

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    acc += dt;

    const stepTime = 1 / speed;
    while (acc >= stepTime) {
      step();
      acc -= stepTime;
    }

    draw();
    requestAnimationFrame(loop);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      togglePause();
      return;
    }
    if (e.key === "r" || e.key === "R") {
      reset();
      return;
    }
    const d = keyToDir.get(e.key);
    if (d) {
      nextDir = d;
      if (!gameOver) hint("");
    }
  });

  btnPause?.addEventListener("click", togglePause);
  btnRestart?.addEventListener("click", reset);

  reset();
  requestAnimationFrame(loop);
})();
