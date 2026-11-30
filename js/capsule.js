// 캡슐 기계: 그림(SVG)과 돌리기 연출. 무엇이 나올지는 pick.js가 정한다.

const INK = '#2b2b2b';
const BODY = '#ff8fab';
const KNOB_BAR = '#ffd54a';
const GLASS = '#f2f9ff';
const GLOBE = { cx: 100, cy: 100, r: 78 };

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const jitter = (n) => (Math.random() * 2 - 1) * n; // 보기용이라 Math.random으로 충분

// 유리통 안에 공 n개를 아래부터 쌓는다. 다 들어가는 가장 큰 크기를 고른다.
function packBalls(n) {
  const inner = GLOBE.r - 5;
  let pts = [];
  for (let r = 17; r >= 6; r -= 0.5) {
    const d = 2 * r + 2;
    pts = [];
    for (let k = 0; ; k++) {
      const y = GLOBE.cy + inner - r - k * d * 0.866;
      if (y < GLOBE.cy - inner + r) break;
      const off = (k % 2) * (d / 2);
      for (let j = -6; j <= 6; j++) {
        const x = GLOBE.cx + off + j * d;
        if (Math.hypot(x - GLOBE.cx, y - GLOBE.cy) <= inner - r) pts.push({ x, y, r });
      }
    }
    if (pts.length >= n) break;
  }
  // 아랫줄부터, 같은 줄에서는 가운데부터 채운다
  pts.sort((a, b) => b.y - a.y || Math.abs(a.x - GLOBE.cx) - Math.abs(b.x - GLOBE.cx));
  return pts.slice(0, n);
}

// 처음 자리(x, y)는 바깥 g가, 섞을 때 움직임은 .ball이(data-slot 기준), 처음 기울기는 안쪽 g가 맡는다
function ballSVG({ x, y, r }, color) {
  return `
    <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
      <g class="ball" data-color="${color}" data-slot="${x.toFixed(1)},${y.toFixed(1)},${r}">
        <g transform="rotate(${jitter(60).toFixed(0)})">
          <circle r="${r}" fill="${color}" />
          <path d="M${-r} 0 A${r} ${r} 0 0 0 ${r} 0 Z" fill="#fff" />
          <circle r="${r}" fill="none" />
          <path d="M${-r} 0 H${r}" fill="none" />
        </g>
      </g>
    </g>`;
}

// 뽑기 기계 그림. 유리통 속 캡슐 수 = count.
export function machineSVG(count, colors) {
  const balls = packBalls(count)
    .map((p, i) => ballSVG(p, colors[i % colors.length]))
    .join('');
  return `
<svg class="machine-svg" viewBox="0 0 200 290" aria-hidden="true">
  <g filter="url(#wobble)" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
    <rect x="89" y="10" width="22" height="18" rx="6" fill="${BODY}" />
    <circle cx="${GLOBE.cx}" cy="${GLOBE.cy}" r="${GLOBE.r}" fill="${GLASS}" />
    <g stroke-width="2.4">${balls}</g>
    <path d="M50 70 Q58 42 86 32" fill="none" stroke="#fff" stroke-width="7" opacity=".9" />
    <path d="M62 172 H138 L144 188 H56 Z" fill="${BODY}" />
    <path d="M56 188 H144 L156 278 Q100 286 44 278 Z" fill="${BODY}" />
    <rect class="chute" x="74" y="246" width="52" height="22" rx="8" fill="#5a5148" />
    <g class="knob">
      <circle cx="100" cy="216" r="18" fill="#fff" />
      <rect x="95" y="200" width="10" height="32" rx="5" fill="${KNOB_BAR}" />
    </g>
  </g>
</svg>`;
}

// 기계에서 나오는 캡슐. 윗반쪽(.lid)이 열린다.
const CAPSULE_BASE = '<path d="M10 50 A40 40 0 0 0 90 50 Z" fill="#fff" />';
const capsuleLid = (color) => `
    <g class="lid">
      <path d="M10 50 A40 40 0 0 1 90 50 Z" fill="${color}" />
      <path d="M26 36 Q34 22 50 19" fill="none" stroke="#fff" stroke-width="5" opacity=".85" />
    </g>`;
const capsuleWrap = (inner, cls = '') => `
<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true">
  <g filter="url(#wobble)" stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${inner}</g>
</svg>`;

export const capsuleSVG = (color) => capsuleWrap(CAPSULE_BASE + capsuleLid(color));

// 결과 화면용: 뚜껑과 아랫반쪽을 따로 그려 각각 벌린다
export const capsuleHalves = (color) => ({
  lid: capsuleWrap(capsuleLid(color), 'capsule-lid'),
  base: capsuleWrap(CAPSULE_BASE, 'capsule-base'),
});

/* ---------- 섞기: 작은 물리 시뮬레이션 ----------
   단위는 SVG 좌표(px)와 초. 손잡이가 딸깍할 때마다 통 바닥의 공들이 위로 차올려지고,
   중력·벽·공끼리 부딪힘으로 사방에 튀었다가 바닥에 다시 쌓인다. */
const GRAVITY = 900;
const KICKS = [0, 0.11, 0.22, 0.33, 0.44, 0.55, 0.66]; // sound.js crank 딸깍 간격과 같다
const SETTLE_AT = KICKS.at(-1) + 0.15; // 손잡이가 멈춘 뒤: 부딪힐 때 힘이 더 빠져 빨리 쌓인다
const SIM_END = 1.45; // 여기서 뽑을 공을 고른다
const SIM_TAIL = 1.2; // 고른 뒤에도 남은 공들은 계속 움직여 빈자리로 내려앉는다
const E_WALL = [0.55, 0.2]; // 벽 반발 (섞는 중, 가라앉는 중)
const E_BALL = [0.6, 0.25]; // 공끼리 반발
const REST_SPEED = 18; // 가라앉는 중, 아래가 받쳐진 공이 이보다 느리면 멈춰 세운다 (쌓인 공이 떨지 않게)
const SUPPORT = 0.5; // 닿은 방향이 이만큼 아래쪽이면 받쳐졌다고 본다
const WALL_GRIP = 0.85; // 벽에 닿을 때 접선 속도가 남는 비율
const MAX_SPEED = 520;
const SUBSTEPS = 4;
const DEG = 180 / Math.PI;

function kick(bodies, R, power) {
  for (const b of bodies) {
    const depth = (b.y - GLOBE.cy) / R; // 위 -1 … 아래 1. 바닥 쪽 공만 차올린다
    if (depth < 0.15) continue;
    const ang = -Math.PI / 2 + jitter(1); // 위쪽 ±57°
    const speed = (260 + Math.random() * 200) * Math.min(1, depth + 0.3) * power;
    b.vx += Math.cos(ang) * speed;
    b.vy += Math.sin(ang) * speed;
    const v = Math.hypot(b.vx, b.vy);
    if (v > MAX_SPEED) {
      b.vx *= MAX_SPEED / v;
      b.vy *= MAX_SPEED / v;
    }
    b.w += jitter(600);
  }
}

function step(bodies, R, dt, t) {
  const settling = t > SETTLE_AT;
  const eWall = E_WALL[+settling];
  const eBall = E_BALL[+settling];
  for (const b of bodies) {
    b.vy += GRAVITY * dt;
    // 뽑을 공을 고른 뒤(SIM_END)에는 멈춰 세우지 않는다: 빈자리 위 공이 미끄러져 내려와야 한다
    if (settling && t < SIM_END && b.supported && Math.hypot(b.vx, b.vy) < REST_SPEED) {
      b.vx *= 0.8;
      b.vy *= 0.8;
      b.w *= 0.8;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.a += b.w * dt;
    b.w *= 0.998;
    b.supported = false;
  }
  for (let pass = 0; pass < 2; pass++) {
    // 공끼리: 겹친 만큼 반씩 밀어내고, 다가오던 속도는 반발 계수만큼 되튕긴다 (질량 같음)
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const p = bodies[i];
        const q = bodies[j];
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const min = p.r + q.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const push = (min - d) / 2;
        if (ny > SUPPORT) p.supported = true; // q가 p 아래에 있다
        if (ny < -SUPPORT) q.supported = true;
        p.x -= nx * push;
        p.y -= ny * push;
        q.x += nx * push;
        q.y += ny * push;
        const vn = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        if (vn < 0) {
          const imp = (-(1 + eBall) * vn) / 2;
          p.vx -= imp * nx;
          p.vy -= imp * ny;
          q.vx += imp * nx;
          q.vy += imp * ny;
        }
      }
    }
    // 유리 벽: 안으로 되돌리고 법선 속도는 반사, 접선 속도는 마찰로 줄이며 그만큼 구른다
    for (const b of bodies) {
      const dx = b.x - GLOBE.cx;
      const dy = b.y - GLOBE.cy;
      const lim = R - b.r;
      const d = Math.hypot(dx, dy);
      if (d <= lim) continue;
      const nx = dx / d;
      const ny = dy / d;
      if (ny > SUPPORT) b.supported = true; // 통 바닥 쪽 벽
      b.x = GLOBE.cx + nx * lim;
      b.y = GLOBE.cy + ny * lim;
      const vn = b.vx * nx + b.vy * ny;
      if (vn <= 0) continue;
      const vt = b.vx * -ny + b.vy * nx;
      const vn2 = -vn * eWall;
      const vt2 = vt * WALL_GRIP;
      b.vx = nx * vn2 - ny * vt2;
      b.vy = ny * vn2 + nx * vt2;
      b.w = b.w * 0.5 - (vt2 / b.r) * DEG * 0.5; // 미끄러지지 않고 구르는 회전 쪽으로
    }
  }
}

// 손잡이를 돌리는 동안 공들을 섞는다. SIM_END에 공들의 상태를 돌려주고, 시뮬레이션은 SIM_TAIL만큼 더 돈다.
// 돌려받은 쪽이 공에 gone을 표시하면 그 공은 시뮬레이션에서 빠진다.
function shuffleBalls(svg) {
  const R = GLOBE.r - 5;
  const bodies = [...svg.querySelectorAll('.ball')].map((el) => {
    const [x, y, r] = el.dataset.slot.split(',').map(Number);
    return { el, hx: x, hy: y, x, y, r, vx: 0, vy: 0, a: 0, w: 0 };
  });
  const live = () => bodies.filter((b) => !b.gone);
  const draw = () => {
    for (const b of live()) {
      b.el.setAttribute('transform', `translate(${(b.x - b.hx).toFixed(2)} ${(b.y - b.hy).toFixed(2)}) rotate(${b.a.toFixed(1)})`);
    }
  };
  return new Promise((resolve, reject) => {
    let t = 0;
    let k = 0;
    let last = null;
    const tick = (now) => {
      if (!svg.isConnected) return reject(new Error('machine removed')); // 이미 resolve됐으면 무시된다
      // 탭이 잠깐 멈췄다 돌아와도 한 번에 크게 건너뛰지 않게 1/30초로 자른다
      const dt = last === null ? 0 : Math.min((now - last) / 1000, 1 / 30);
      last = now;
      const moving = live();
      for (let i = 0; i < SUBSTEPS; i++) {
        t += dt / SUBSTEPS;
        while (k < KICKS.length && t >= KICKS[k]) {
          kick(moving, R, 1 - (k / KICKS.length) * 0.5); // 손잡이가 느려지며 차는 힘도 준다
          k++;
        }
        step(moving, R, dt / SUBSTEPS, t);
      }
      draw();
      if (t >= SIM_END) resolve(bodies);
      if (t < SIM_END + SIM_TAIL) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// 손잡이 돌리기(공이 섞임) → 출구에 가장 가까운 공이 통에서 빠짐 → 캡슐이 굴러 나옴(onOut) → 잠깐 멈춤 → 윗반쪽이 열림.
// 끝나면 나온 캡슐의 색을 돌려준다.
export async function turnMachine(stage, onOut) {
  const svg = stage.querySelector('.machine-svg');
  const spin = svg
    .querySelector('.knob')
    .animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], {
      duration: 800,
      easing: 'cubic-bezier(.4,0,.3,1)',
    });
  // 기계도 같이 들썩인다
  const rattle = () => ({ transform: `translate(${jitter(1.5)}px, ${jitter(1.2)}px) rotate(${jitter(0.8)}deg)` });
  svg.animate([{ transform: 'none' }, rattle(), rattle(), rattle(), rattle(), { transform: 'none' }], {
    duration: 800,
  });
  const bodies = await shuffleBalls(svg);
  await spin.finished;

  // 출구에 가장 가까운 공(가장 아래, 같으면 가운데)이 통 아래로 빠져 사라진다
  const exit = { x: GLOBE.cx, y: GLOBE.cy + GLOBE.r };
  const b = bodies.reduce((best, c) =>
    Math.hypot(c.x - exit.x, c.y - exit.y) < Math.hypot(best.x - exit.x, best.y - exit.y) ? c : best,
  );
  const color = b.el.dataset.color;
  b.gone = true;
  const at = (x, y) => `translate(${(x - b.hx).toFixed(2)}px, ${(y - b.hy).toFixed(2)}px) rotate(${b.a.toFixed(1)}deg)`;
  const fall = b.el.animate(
    [{ transform: at(b.x, b.y) }, { transform: `${at(exit.x, exit.y)} scale(.4)`, opacity: 0 }],
    { duration: 220, easing: 'cubic-bezier(.5,0,1,1)', fill: 'forwards' },
  );
  await fall.finished;
  b.el.remove();

  const out = document.createElement('div');
  out.className = 'out-capsule';
  out.innerHTML = capsuleSVG(color);
  stage.append(out);
  const s = stage.getBoundingClientRect();
  const c = svg.querySelector('.chute').getBoundingClientRect();
  const size = Math.round(Math.min(110, s.width * 0.3));
  out.style.width = out.style.height = `${size}px`;
  const fromX = c.left - s.left + c.width / 2 - size / 2;
  const fromY = c.top - s.top + c.height / 2 - size / 2;
  const toX = Math.min(s.width - size - 4, c.right - s.left + 4);
  const toY = s.height - size - 2;
  await out.animate(
    [
      { transform: `translate(${fromX}px, ${fromY}px) scale(.3) rotate(0deg)`, opacity: 0 },
      { transform: `translate(${fromX}px, ${fromY + 6}px) scale(.45) rotate(40deg)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${toX}px, ${toY}px) scale(1) rotate(360deg)`, opacity: 1 },
    ],
    { duration: 700, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' },
  ).finished;
  onOut?.();

  await wait(800);
  await out
    .querySelector('.lid')
    .animate([{ transform: 'none' }, { transform: 'translate(-4px, -16px) rotate(38deg)' }], {
      duration: 500,
      easing: 'cubic-bezier(.3,1.4,.5,1)',
      fill: 'forwards',
    }).finished;
  await wait(250);
  return color;
}
