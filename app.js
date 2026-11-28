import { shuffle } from './pick.js';
import { cleanItems, MAX_ITEMS, MAX_LENGTH, MIN_ITEMS } from './list.js';
import { loadLast, saveLast } from './store.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);

const screens = { write: $('screen-write'), pick: $('screen-pick'), result: $('screen-result') };
const CUP_COLORS = ['#ffd6e0', '#fff1b8', '#cdeccd', '#cfe6ff', '#e6d9ff', '#ffe0c2'];
const PLACEHOLDERS = ['치킨', '피자'];
const REVEAL_MS = 1300;

const state = {
  items: [], // 정리된 항목 목록
  shape: 'cup',
  hidden: [], // 선택지마다 숨긴 항목(섞인 순서)
  selected: -1,
  busy: false,
};

function show(name) {
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  window.scrollTo(0, 0);
}

/* ---------- 적기 ---------- */

const list = $('item-list');

function enterWrite(prefill = []) {
  list.replaceChildren();
  const rows = Math.max(MIN_ITEMS, prefill.length);
  for (let i = 0; i < rows; i++) addRow(prefill[i] ?? '');
  validate();
  show('write');
}

function addRow(value = '') {
  const li = document.createElement('li');
  li.className = 'item-row';
  li.innerHTML = `
    <span class="num"></span>
    <input type="text" maxlength="${MAX_LENGTH}" enterkeyhint="next" autocomplete="off" autocapitalize="off" spellcheck="false" />
    <button class="del" type="button" aria-label="이 칸 지우기">×</button>`;
  const input = li.querySelector('input');
  input.value = value;
  list.append(li);
  renumber();
  return input;
}

function renumber() {
  const rows = [...list.children];
  rows.forEach((li, i) => {
    li.querySelector('.num').textContent = `${i + 1}.`;
    const input = li.querySelector('input');
    input.placeholder = PLACEHOLDERS[i] ?? '';
    input.setAttribute('aria-label', `${i + 1}번 항목`);
    li.querySelector('.del').disabled = rows.length <= MIN_ITEMS;
  });
  $('add-item').hidden = rows.length >= MAX_ITEMS;
}

function rawValues() {
  return [...list.querySelectorAll('input')].map((input) => input.value);
}

function validate() {
  const result = cleanItems(rawValues());
  const rows = [...list.children];
  rows.forEach((li, i) => li.classList.toggle('dup', result.dupRows.includes(i)));

  const msg = $('write-msg');
  if (result.dupRows.length) {
    msg.textContent = '같은 항목이 있어요';
  } else if (result.items.length < MIN_ITEMS) {
    msg.textContent = `${MIN_ITEMS}개 이상 적으면 뽑을 수 있어요`;
  } else {
    msg.textContent = `${result.items.length}개 중에서 뽑아요`;
  }
  msg.classList.toggle('error', result.dupRows.length > 0);
  $('start').disabled = !result.ok;
  return result;
}

list.addEventListener('input', validate);

list.addEventListener('click', (e) => {
  const del = e.target.closest('.del');
  if (!del || del.disabled) return;
  del.closest('li').remove();
  renumber();
  validate();
});

// 키보드의 "다음"을 누르면 다음 칸으로. 마지막 칸이면 칸을 하나 더 만든다.
list.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  const inputs = [...list.querySelectorAll('input')];
  const i = inputs.indexOf(e.target);
  if (i < inputs.length - 1) inputs[i + 1].focus();
  else if (inputs.length < MAX_ITEMS && e.target.value.trim()) addRow().focus();
  else e.target.blur();
});

$('add-item').addEventListener('click', () => {
  if (list.children.length >= MAX_ITEMS) return;
  addRow().focus();
  list.scrollTop = list.scrollHeight;
});

$('start').addEventListener('click', () => {
  const result = validate();
  if (!result.ok) return;
  state.items = result.items;
  saveLast({ items: state.items, shape: state.shape });
  enterPick();
});

/* ---------- 고르기 ---------- */

const board = $('board');

function enterPick() {
  state.hidden = shuffle(state.items);
  state.selected = -1;
  state.busy = false;
  board.classList.remove('revealing');
  board.replaceChildren(...state.hidden.map((_, i) => makeChoice(i)));
  $('choose').disabled = true;
  show('pick');
  layoutBoard();
}

function makeChoice(i) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'choice';
  btn.setAttribute('role', 'radio');
  btn.setAttribute('aria-checked', 'false');
  btn.setAttribute('aria-label', `${i + 1}번 컵`);
  btn.dataset.index = i;
  // 손으로 늘어놓은 느낌: 살짝 기울이고 어긋나게 (보기용이라 Math.random으로 충분)
  const jitter = (n) => `${((Math.random() * 2 - 1) * n).toFixed(1)}`;
  btn.style.setProperty('--rot', `${jitter(7)}deg`);
  btn.style.setProperty('--dx', `${jitter(5)}%`);
  btn.style.setProperty('--dy', `${jitter(5)}%`);
  btn.innerHTML = `<span class="slip"></span><span class="cup">${cupSVG(CUP_COLORS[i % CUP_COLORS.length])}</span>`;
  return btn;
}

function cupSVG(color) {
  return `
<svg viewBox="0 0 100 110" aria-hidden="true">
  <g filter="url(#wobble)" stroke="#2b2b2b" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
    <path d="M26 20 L13 88 Q50 104 87 88 L74 20 Z" fill="${color}" />
    <ellipse cx="50" cy="20" rx="24" ry="7.5" fill="#fff" />
    <path d="M13 88 Q50 104 87 88" fill="none" />
    <path d="M31 33 L24 76" stroke="#fff" stroke-width="4.5" opacity=".75" />
  </g>
  <g class="check" filter="url(#wobble)">
    <circle cx="50" cy="60" r="15" fill="#fff" stroke="#2b2b2b" stroke-width="3" />
    <path d="M42 59 L48 67 L59 52" fill="none" stroke="#2b2b2b" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" />
  </g>
</svg>`;
}

// 항목 수와 남은 공간에 맞춰 컵이 가장 크게 들어가는 열 수를 고른다.
const CELL_RATIO = 1.1; // 세로/가로
const MAX_CELL = 150;

function layoutBoard() {
  const n = board.children.length;
  if (!n || screens.pick.hidden) return;
  const { width: W, height: H } = board.getBoundingClientRect();
  let best = { cols: 1, size: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const size = Math.min(W / cols, H / (rows * CELL_RATIO), MAX_CELL);
    // 크기가 같으면 열이 많은 쪽(옆으로 늘어놓기)을 고른다
    if (size >= best.size - 0.5) best = { cols, size };
  }
  const size = Math.floor(best.size);
  board.style.maxWidth = `${size * best.cols}px`;
  board.style.setProperty('--cell', `${size}px`);
  for (const el of board.children) {
    el.style.width = `${size}px`;
    el.style.height = `${Math.floor(size * CELL_RATIO)}px`;
  }
}

new ResizeObserver(() => layoutBoard()).observe(board);

board.addEventListener('click', (e) => {
  const choice = e.target.closest('.choice');
  if (!choice || state.busy) return;
  state.selected = Number(choice.dataset.index);
  for (const el of board.children) {
    const on = el === choice;
    el.classList.toggle('selected', on);
    el.setAttribute('aria-checked', String(on));
  }
  $('choose').disabled = false;
});

$('choose').addEventListener('click', () => {
  if (state.selected < 0 || state.busy) return;
  state.busy = true;
  $('choose').disabled = true;
  const item = state.hidden[state.selected];
  const choice = board.children[state.selected];
  choice.querySelector('.slip').textContent = item;
  board.classList.add('revealing');
  setTimeout(() => showResult(item), REVEAL_MS);
});

/* ---------- 결과 ---------- */

function showResult(item) {
  // 다시 뽑기마다 등장 애니메이션을 처음부터 돌리려고 무대를 새로 갈아 끼운다
  const stage = $('result-stage');
  const fresh = stage.cloneNode(true);
  stage.replaceWith(fresh);
  $('result-text').textContent = item;
  show('result');
  burstConfetti(fresh);
}

function burstConfetti(container) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const { width, height } = container.getBoundingClientRect();
  const originX = width / 2;
  const originY = height * 0.62;
  const colors = ['#ffd54a', '#ff8fab', '#7fd1ae', '#7ab8ff', '#b79cff', '#ffa94d'];
  for (let i = 0; i < 42; i++) {
    const piece = document.createElement('span');
    piece.className = 'confetti';
    piece.style.background = colors[i % colors.length];
    container.append(piece);
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
    const dist = 140 + Math.random() * 180;
    const x = Math.cos(angle) * dist;
    const y = Math.sin(angle) * dist;
    const spin = (Math.random() - 0.5) * 900;
    const anim = piece.animate(
      [
        { transform: `translate(${originX}px, ${originY}px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${originX + x}px, ${originY + y}px) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${originX + x * 1.2}px, ${originY + y + 260}px) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: 1500 + Math.random() * 900, easing: 'cubic-bezier(.2,.7,.4,1)', delay: 150 + Math.random() * 120, fill: 'both' },
    );
    anim.onfinish = () => piece.remove();
  }
}

$('again').addEventListener('click', enterPick);
$('result-edit').addEventListener('click', () => enterWrite(state.items));
$('pick-edit').addEventListener('click', () => enterWrite(state.items));

/* ---------- 시작 ---------- */

function setupBanner() {
  // iOS 사파리 탭에서만 false. 홈 화면 앱은 true, 다른 브라우저는 undefined.
  if (navigator.standalone !== false) return;
  const banner = $('install-banner');
  banner.hidden = false;
  $('banner-close').addEventListener('click', () => {
    banner.hidden = true;
    layoutBoard();
  });
}

function start() {
  $('version').textContent = `v${VERSION}`;
  setupBanner();
  const last = loadLast();
  if (last) state.shape = last.shape;
  const restored = last ? cleanItems(last.items) : null;
  if (restored?.ok) {
    state.items = restored.items;
    enterPick();
  } else {
    enterWrite(last?.items ?? []);
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

start();
