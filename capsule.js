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

function ballSVG({ x, y, r }, color) {
  return `
    <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${jitter(60).toFixed(0)})">
      <g class="ball">
        <circle r="${r}" fill="${color}" />
        <path d="M${-r} 0 A${r} ${r} 0 0 0 ${r} 0 Z" fill="#fff" />
        <circle r="${r}" fill="none" />
        <path d="M${-r} 0 H${r}" fill="none" />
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
export function capsuleSVG(color) {
  return `
<svg viewBox="0 0 100 100" aria-hidden="true">
  <g filter="url(#wobble)" stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
    <path d="M10 50 A40 40 0 0 0 90 50 Z" fill="#fff" />
    <g class="lid">
      <path d="M10 50 A40 40 0 0 1 90 50 Z" fill="${color}" />
      <path d="M26 36 Q34 22 50 19" fill="none" stroke="#fff" stroke-width="5" opacity=".85" />
    </g>
  </g>
</svg>`;
}

// 손잡이 돌리기 → 캡슐이 굴러 나옴(onOut) → 잠깐 멈춤 → 윗반쪽이 열림. 끝나면 resolve.
export async function turnMachine(stage, color, onOut) {
  const svg = stage.querySelector('.machine-svg');
  const spin = svg
    .querySelector('.knob')
    .animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], {
      duration: 800,
      easing: 'cubic-bezier(.4,0,.3,1)',
    });
  for (const ball of svg.querySelectorAll('.ball')) {
    const shake = () => ({ transform: `translate(${jitter(3)}px, ${jitter(4)}px) rotate(${jitter(25)}deg)` });
    ball.animate([{ transform: 'none' }, shake(), shake(), shake(), { transform: 'none' }], { duration: 800 });
  }
  await spin.finished;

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
}
