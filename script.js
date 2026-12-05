// ===== NAVBAR SCROLL EFFECT =====
const navbar = document.getElementById('navbar');
window.addEventListener('scroll', () => {
  navbar.classList.toggle('scrolled', window.scrollY > 20);
});

// ===== MOBILE NAV TOGGLE =====
const navToggle = document.getElementById('navToggle');
const navLinks  = document.getElementById('navLinks');

navToggle.addEventListener('click', () => {
  navLinks.classList.toggle('open');
});
navLinks.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => navLinks.classList.remove('open'));
});

// ===== ACTIVE NAV HIGHLIGHT =====
const sections = document.querySelectorAll('section[id]');
const navItems = document.querySelectorAll('.nav-links a');

const navObserver = new IntersectionObserver(
  entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        navItems.forEach(a => {
          a.classList.remove('active');
          if (a.getAttribute('href') === `#${entry.target.id}`) {
            a.classList.add('active');
          }
        });
      }
    });
  },
  { rootMargin: `-${60}px 0px -60% 0px` }
);
sections.forEach(s => navObserver.observe(s));

// ===== FADE-IN ON SCROLL =====
const fadeEls = document.querySelectorAll(
  '.project-card, .exp-card, .education-card, .skill-group, .contact-item'
);

const fadeObserver = new IntersectionObserver(
  entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const siblings = [...entry.target.parentElement.children];
        const idx = siblings.indexOf(entry.target);
        entry.target.style.animationDelay = `${idx * 80}ms`;
        entry.target.style.animation = 'fadeInUp 0.5s ease forwards';
        fadeObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.1 }
);

fadeEls.forEach(el => {
  el.style.opacity = '0';
  fadeObserver.observe(el);
});

// ===== BALL DODGE GAME =====
const canvas   = document.getElementById('ballCanvas');
const ctx      = canvas.getContext('2d');
const codeCard = canvas.closest('.code-card');
const DPR      = window.devicePixelRatio || 1;

let W, H;
const PW = 82; // stats panel width

const ball = { x: 0, y: 0, r: 18 };
const DRAG_LERP = 0.22;

let dragging   = false;
let dragTarget = { x: 0, y: 0 };

let hintAlpha     = 1;
let hintDismissed = false;

let score        = 0;
let highScore    = 0;
let gameOver     = false;
let deathFlash   = 0;
let newBestFlash = 0;

const obstacles    = [];
const pendingSpawns = [];
const WARN_FRAMES   = 110; // ~1.8s warning before a new orb enters

// edge: 0=left, 1=right, 2=top, 3=bottom
function schedulePendingSpawn() {
  const edge  = Math.floor(Math.random() * 4);
  const r     = 13 + Math.random() * 11;
  const spd   = 1.2 + Math.random() * 1.5;
  const playW = W - PW;
  let wx, wy, vx, vy;
  switch (edge) {
    case 0: wx = 0;      wy = r + Math.random() * (H - r * 2); vx =  spd; vy = (Math.random() - 0.5) * spd * 0.8; break;
    case 1: wx = playW;  wy = r + Math.random() * (H - r * 2); vx = -spd; vy = (Math.random() - 0.5) * spd * 0.8; break;
    case 2: wx = r + Math.random() * (playW - r * 2); wy = 0;  vx = (Math.random() - 0.5) * spd * 0.8; vy =  spd; break;
    case 3: wx = r + Math.random() * (playW - r * 2); wy = H;  vx = (Math.random() - 0.5) * spd * 0.8; vy = -spd; break;
  }
  pendingSpawns.push({ wx, wy, edge, vx, vy, r, timer: WARN_FRAMES });
}

function initObstacles() {
  obstacles.length     = 0;
  pendingSpawns.length = 0;
  for (let i = 0; i < 2; i++) schedulePendingSpawn();
}

function resizeCanvas() {
  W = canvas.offsetWidth;
  H = canvas.offsetHeight;
  canvas.width  = W * DPR;
  canvas.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!ball.x) {
    ball.x = (W - PW) / 2;
    ball.y = H / 2;
  } else {
    ball.x = Math.max(ball.r, Math.min(W - PW - ball.r, ball.x));
    ball.y = Math.max(ball.r, Math.min(H - ball.r, ball.y));
  }
}

function drawBall() {
  const { x, y, r } = ball;
  ctx.save();

  // Glow
  ctx.shadowColor = 'rgba(94, 92, 230, 0.55)';
  ctx.shadowBlur  = 14;

  // Outer ring (drawn inward so outer edge stays at r)
  ctx.beginPath();
  ctx.arc(x, y, r - 1.75, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(94, 92, 230, 0.9)';
  ctx.lineWidth   = 3.5;
  ctx.stroke();

  // Inner ring
  ctx.beginPath();
  ctx.arc(x, y, r - 7, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth   = 2;
  ctx.stroke();

  ctx.restore();
}

function drawObstacle(o) {
  const { x, y, r } = o;
  ctx.save();

  // Glow
  ctx.shadowColor = 'rgba(191, 90, 242, 0.55)';
  ctx.shadowBlur  = 14;

  // Outer ring (drawn inward so outer edge stays at r)
  ctx.beginPath();
  ctx.arc(x, y, r - 1.75, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(191, 90, 242, 0.9)';
  ctx.lineWidth   = 3.5;
  ctx.stroke();

  // Inner ring
  ctx.beginPath();
  ctx.arc(x, y, r - 7, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth   = 2;
  ctx.stroke();

  ctx.restore();
}

function drawWarnings() {
  for (const ps of pendingSpawns) {
    const progress = 1 - ps.timer / WARN_FRAMES;          // 0→1 as spawn approaches
    const pulse    = (Math.sin(progress * (4 + progress * 10) * Math.PI) + 1) / 2;
    const alpha    = (0.45 + progress * 0.4) * (0.55 + pulse * 0.45);
    const sz       = 9 + ps.r * 0.35;                     // scale arrow to orb size
    // inset from edge so the arrow is fully visible
    const inset = sz + 5;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(ps.wx, ps.wy);
    // rotate to match the actual entry angle of the incoming orb
    ctx.rotate(Math.atan2(ps.vy, ps.vx));
    ctx.translate(inset, 0);

    // Arrow pointing in local +x direction (will be rotated above)
    ctx.beginPath();
    ctx.moveTo( sz,       0);
    ctx.lineTo(-sz * 0.4, -sz * 0.65);
    ctx.lineTo(-sz * 0.1,  0);
    ctx.lineTo(-sz * 0.4,  sz * 0.65);
    ctx.closePath();
    ctx.fillStyle   = 'rgba(210, 110, 255, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth   = 1.2;
    ctx.stroke();

    ctx.restore();
  }
}

function updateObstacles() {
  // Move existing obstacles
  const s = 1 + score / 3500;
  for (const o of obstacles) {
    o.x += o.vx * s;
    o.y += o.vy * s;
    if (o.x - o.r < 0)      { o.x = o.r;          o.vx =  Math.abs(o.vx); }
    if (o.x + o.r > W - PW) { o.x = W - PW - o.r; o.vx = -Math.abs(o.vx); }
    if (o.y - o.r < 0)      { o.y = o.r;           o.vy =  Math.abs(o.vy); }
    if (o.y + o.r > H)      { o.y = H - o.r;       o.vy = -Math.abs(o.vy); }
  }

  if (gameOver) return;

  // Count down pending spawns; release them when timer hits 0
  for (let i = pendingSpawns.length - 1; i >= 0; i--) {
    const ps = pendingSpawns[i];
    ps.timer--;
    if (ps.timer <= 0) {
      obstacles.push({ x: ps.wx, y: ps.wy, vx: ps.vx, vy: ps.vy, r: ps.r });
      pendingSpawns.splice(i, 1);
    }
  }

  // Schedule the next orb when needed (every 1000 pts, max 5)
  const target = Math.min(5, 2 + Math.floor(score / 1000));
  if (obstacles.length + pendingSpawns.length < target) schedulePendingSpawn();
}

function checkCollision() {
  for (const o of obstacles) {
    if (Math.hypot(ball.x - o.x, ball.y - o.y) < ball.r + o.r - 3) return true;
  }
  return false;
}

function scoreColor(s) {
  const t = Math.min(1, s / 700);
  return `rgb(${Math.round(94 + 97 * t)},${Math.round(92 - 2 * t)},${Math.round(230 + 12 * t)})`;
}

function drawStats() {
  const PX = W - PW;
  ctx.save();

  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(PX, 0, PW, H);

  ctx.beginPath();
  ctx.moveTo(PX, 10); ctx.lineTo(PX, H - 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const cx = PX + PW / 2;

  // SCORE
  ctx.textAlign    = 'center';
  ctx.font         = '600 9px Inter, sans-serif';
  ctx.letterSpacing = '0.08em';
  ctx.fillStyle    = '#aeaeb2';
  ctx.textBaseline = 'top';
  ctx.fillText('SCORE', cx, H * 0.18);

  const ss = score >= 1000 ? `${(score / 1000).toFixed(1)}k` : String(score);
  ctx.font          = `800 ${ss.length > 3 ? 22 : 28}px Inter, sans-serif`;
  ctx.letterSpacing = '-0.02em';
  ctx.fillStyle     = (dragging && !gameOver) ? scoreColor(score) : '#aeaeb2';
  ctx.fillText(ss, cx, H * 0.18 + 16);

  // Divider
  ctx.beginPath();
  ctx.moveTo(PX + 10, H / 2); ctx.lineTo(W - 10, H / 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  ctx.lineWidth   = 1;
  ctx.stroke();

  // BEST
  ctx.font          = '600 9px Inter, sans-serif';
  ctx.letterSpacing = '0.08em';
  ctx.fillStyle     = newBestFlash > 0 ? '#bf5af2' : '#aeaeb2';
  ctx.textBaseline  = 'top';
  ctx.fillText(newBestFlash > 0 ? 'NEW BEST' : 'BEST', cx, H * 0.55);

  const bs = highScore >= 1000 ? `${(highScore / 1000).toFixed(1)}k` : String(highScore);
  ctx.font          = `800 ${bs.length > 3 ? 22 : 28}px Inter, sans-serif`;
  ctx.letterSpacing = '-0.02em';
  ctx.fillStyle     = scoreColor(highScore);
  ctx.fillText(bs, cx, H * 0.55 + 16);

  if (newBestFlash > 0) newBestFlash--;
  ctx.restore();
}

function drawGameOver() {
  const elapsed = 30 - deathFlash;
  const alpha   = Math.min(1, elapsed / 20);
  if (alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(0, 0, W - PW, H);

  const midX = (W - PW) / 2;
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  ctx.font          = '700 17px Inter, sans-serif';
  ctx.letterSpacing = '0.06em';
  ctx.fillStyle     = '#5e5ce6';
  ctx.fillText('GAME OVER', midX, H / 2 - 14);

  ctx.font          = '400 11px Inter, sans-serif';
  ctx.letterSpacing = '0.02em';
  ctx.fillStyle     = '#6e6e73';
  ctx.fillText('hold ball to retry', midX, H / 2 + 10);

  ctx.restore();
}

function drawHint() {
  if (hintAlpha <= 0) return;
  if (hintDismissed) hintAlpha = Math.max(0, hintAlpha - 0.025);

  const label  = 'hold me';
  const bx     = ball.x;
  const above  = ball.y - ball.r > 48;
  const ly     = above ? ball.y - ball.r - 30 : ball.y + ball.r + 30;

  ctx.save();
  ctx.globalAlpha = hintAlpha;
  ctx.font = '500 11px Inter, sans-serif';
  const tw = ctx.measureText(label).width;
  const pw = tw + 18, ph = 22, pr = 11;
  const rx = Math.max(4, Math.min(W - PW - pw - 4, bx - pw / 2));
  const ry = ly - ph / 2;

  ctx.beginPath();
  ctx.roundRect(rx, ry, pw, ph, pr);
  ctx.fillStyle   = 'rgba(255,255,255,0.65)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth   = 1;
  ctx.stroke();

  ctx.fillStyle    = '#5e5ce6';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rx + pw / 2, ry + ph / 2);

  const arrowFrom = above ? ry + ph               : ry;
  const arrowTo   = above ? ball.y - ball.r - 4   : ball.y + ball.r + 4;
  const acx = Math.min(rx + pw - 4, Math.max(rx + 4, bx));
  ctx.beginPath();
  ctx.moveTo(acx, arrowFrom);
  ctx.lineTo(acx, arrowTo);
  ctx.strokeStyle = 'rgba(94,92,230,0.45)';
  ctx.lineWidth   = 1.5;
  ctx.stroke();
  const dir = above ? -1 : 1;
  ctx.beginPath();
  ctx.moveTo(acx - 4, arrowTo - dir * 6);
  ctx.lineTo(acx,     arrowTo);
  ctx.lineTo(acx + 4, arrowTo - dir * 6);
  ctx.stroke();

  ctx.restore();
}

function ballLoop() {
  ctx.clearRect(0, 0, W, H);

  updateObstacles();

  // Red flash on death
  if (deathFlash > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(255,70,70,${(deathFlash / 30) * 0.28})`;
    ctx.fillRect(0, 0, W - PW, H);
    ctx.restore();
    deathFlash--;
  }

  drawWarnings();
  obstacles.forEach(drawObstacle);

  // Move ball toward cursor while held
  if (dragging && !gameOver) {
    ball.x += (dragTarget.x - ball.x) * DRAG_LERP;
    ball.y += (dragTarget.y - ball.y) * DRAG_LERP;
    if (checkCollision()) {
      gameOver   = true;
      dragging   = false;
      deathFlash = 30;
      if (score > highScore) { highScore = score; newBestFlash = 90; }
      codeCard.style.animationPlayState = '';
    } else {
      score++;
    }
  }

  drawStats();
  drawBall();
  if (gameOver) drawGameOver();
  if (!hintDismissed || hintAlpha > 0) drawHint();

  requestAnimationFrame(ballLoop);
}

function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  const src  = e.touches ? e.touches[0] : e;
  return { x: src.clientX - rect.left, y: src.clientY - rect.top };
}

function tryGrab(p) {
  const dx = p.x - ball.x, dy = p.y - ball.y;
  if (Math.sqrt(dx * dx + dy * dy) < ball.r + 12) {
    if (gameOver) {
      score    = 0;
      gameOver = false;
      ball.x   = p.x;
      ball.y   = p.y;
      initObstacles();
    }
    dragging      = true;
    hintDismissed = true;
    dragTarget.x  = ball.x;
    dragTarget.y  = ball.y;
    codeCard.style.animationPlayState = 'paused';
    return true;
  }
  return false;
}

canvas.addEventListener('mousedown', e => tryGrab(canvasPos(e)));
canvas.addEventListener('touchstart', e => {
  if (tryGrab(canvasPos(e))) e.preventDefault();
}, { passive: false });

window.addEventListener('mousemove', e => {
  if (!dragging) return;
  const p = canvasPos(e);
  dragTarget.x = Math.max(ball.r, Math.min(W - PW - ball.r, p.x));
  dragTarget.y = Math.max(ball.r, Math.min(H - ball.r, p.y));
});

window.addEventListener('touchmove', e => {
  if (!dragging) return;
  const p = canvasPos(e);
  dragTarget.x = Math.max(ball.r, Math.min(W - PW - ball.r, p.x));
  dragTarget.y = Math.max(ball.r, Math.min(H - ball.r, p.y));
  e.preventDefault();
}, { passive: false });

function releaseBall() {
  if (!dragging) return;
  dragging = false;
  codeCard.style.animationPlayState = '';
}

window.addEventListener('mouseup',  releaseBall);
window.addEventListener('touchend', releaseBall);
window.addEventListener('resize',   resizeCanvas);

resizeCanvas();
initObstacles();
ballLoop();

// ===== HEADING PROXIMITY EFFECT =====
const PROXIMITY_RANGE = 150;
const TEXT_RGB   = [29, 29, 31];
const ACCENT1_RGB = [94, 92, 230];
const ACCENT2_RGB = [191, 90, 242];

function lerpRGB(a, b, t) {
  return `rgb(${Math.round(a[0]+(b[0]-a[0])*t)},${Math.round(a[1]+(b[1]-a[1])*t)},${Math.round(a[2]+(b[2]-a[2])*t)})`;
}

function distToRect(mx, my, r) {
  const dx = Math.max(r.left - mx, 0, mx - r.right);
  const dy = Math.max(r.top  - my, 0, my - r.bottom);
  return Math.sqrt(dx * dx + dy * dy);
}

const headings = [...document.querySelectorAll('.section-title, .hero-name')].map(el => ({
  el,
  intensity: 0, targetIntensity: 0,
  currentX: 50,  targetX: 50,
}));

let lastMx = -9999, lastMy = -9999;

function updateTargets(mx, my) {
  headings.forEach(h => {
    const r = h.el.getBoundingClientRect();
    const dist = distToRect(mx, my, r);
    h.targetIntensity = Math.max(0, 1 - dist / PROXIMITY_RANGE);
    // Project mouse X onto the element's horizontal span
    h.targetX = ((Math.max(r.left, Math.min(r.right, mx)) - r.left) / r.width) * 100;
  });
}

document.addEventListener('mousemove', e => {
  lastMx = e.clientX; lastMy = e.clientY;
  updateTargets(lastMx, lastMy);
});

window.addEventListener('scroll', () => updateTargets(lastMx, lastMy), { passive: true });

(function animateHeadings() {
  headings.forEach(h => {
    h.intensity = h.intensity + (h.targetIntensity - h.intensity) * 0.07;
    h.currentX  = h.currentX  + (h.targetX  - h.currentX)  * 0.07;

    const i = h.intensity;
    if (i < 0.004) {
      h.el.classList.remove('is-hovered');
      return;
    }
    h.el.classList.add('is-hovered');
    h.el.style.setProperty('--title-mx',        `${h.currentX.toFixed(2)}%`);
    h.el.style.setProperty('--title-intensity',  i.toFixed(4));
    h.el.style.setProperty('--title-c1', lerpRGB(TEXT_RGB, ACCENT1_RGB, i));
    h.el.style.setProperty('--title-c2', lerpRGB(TEXT_RGB, ACCENT2_RGB, i));
  });
  requestAnimationFrame(animateHeadings);
})();

// ── Project screenshot viewer (click to enlarge) ──
(function initLightbox() {
  const imgs = document.querySelectorAll('.project-img');
  if (!imgs.length) return;

  const box = document.createElement('div');
  box.className = 'lightbox';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = `
    <button class="lightbox-close" type="button" aria-label="Close">&times;</button>
    <img alt="" />
    <span class="lightbox-caption"></span>`;
  document.body.appendChild(box);

  const big = box.querySelector('img');
  const caption = box.querySelector('.lightbox-caption');
  const closeBtn = box.querySelector('.lightbox-close');
  let opener = null;

  function open(img) {
    opener = img;
    big.src = img.dataset.full || img.currentSrc || img.src;
    big.alt = img.alt;
    caption.textContent = img.closest('.project-card')?.querySelector('.project-title')?.textContent || img.alt;
    box.classList.add('open');
    box.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    closeBtn.focus();
  }

  function close() {
    if (!box.classList.contains('open')) return;
    box.classList.remove('open');
    box.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (opener) opener.focus();
  }

  const hintText = window.matchMedia('(hover: none)').matches ? 'Tap to enlarge' : 'Click to enlarge';

  imgs.forEach(img => {
    const hint = document.createElement('span');
    hint.className = 'img-hint';
    hint.setAttribute('aria-hidden', 'true');
    hint.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>${hintText}`;
    img.after(hint);

    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', `Enlarge ${img.alt}`);
    img.addEventListener('click', () => open(img));
    img.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(img); }
    });
  });

  box.addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
})();
