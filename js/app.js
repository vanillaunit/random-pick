import { shuffle, pickOne } from './pick.js';
import { cleanItems, MAX_ITEMS, MAX_LENGTH, MIN_ITEMS } from './list.js';
import { loadLists, saveLists, pushList, MAX_LISTS } from './store.js';
import { machineSVG, capsuleHalves, turnMachine } from './capsule.js';
import { play, setSound, soundOn, unlock } from './sound.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);

const screens = {
  home: $('screen-home'),
  lists: $('screen-lists'),
  write: $('screen-write'),
  pick: $('screen-pick'),
  capsule: $('screen-capsule'),
  result: $('screen-result'),
};
const CUP_COLORS = ['#ffd6e0', '#fff1b8', '#cdeccd', '#cfe6ff', '#e6d9ff', '#ffe0c2'];
const PLACEHOLDERS = ['치킨', '피자'];
const REVEAL_MS = 1300;

const state = {
  items: [], // 정리된 항목 목록
  shape: 'cup', // 홈에서 고른 뽑기 방식: 'cup' | 'capsule'
  hidden: [], // 선택지마다 숨긴 항목(섞인 순서)
  selected: -1,
  busy: false,
  lists: [], // 지난 목록들. 최근 것이 앞
  writeMode: 'play', // 적기 화면: 'play' 뽑으러 가기 | 'save' 지난 목록 관리에서 새 목록 저장
  seq: 0, // 화면을 바꿀 때마다 늘어난다. 연출 도중 화면을 떠나면 늦게 도착한 결과를 버린다
};

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function show(name) {
  state.seq++;
  closeMenu();
  hideToast();
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  window.scrollTo(0, 0);
}

/* ---------- 되돌리기 토스트 ---------- */

// 바꾼 것은 곧바로 반영하고, 잠깐 되돌리기를 띄운다. 마지막 것 하나만 되돌린다. 화면을 옮기면 사라진다.
const TOAST_MS = 4000;
const toast = $('toast');
let toastUndo = null;
let toastTimer = 0;

function showToast(text, onUndo) {
  $('toast-text').textContent = text;
  toastUndo = onUndo;
  // 지금 화면의 아래 버튼 바로 위에 띄운다
  const actions = document.querySelector('.screen:not([hidden]) .actions');
  const top = actions ? actions.getBoundingClientRect().top : document.documentElement.clientHeight - 74;
  toast.style.bottom = `${document.documentElement.clientHeight - top + 10}px`;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, TOAST_MS);
}

function hideToast() {
  clearTimeout(toastTimer);
  toast.hidden = true;
  toastUndo = null;
}

$('undo').addEventListener('click', () => {
  const undo = toastUndo;
  hideToast();
  undo?.();
});

/* ---------- 홈 ---------- */

const summary = ([a, b, ...rest]) => `${a} · ${b}${rest.length ? ` 외 ${rest.length}개` : ''}`;

// 깨졌거나 지금 규칙(2~20개 등)에 안 맞는 목록은 빼고 읽는다
function readLists() {
  return loadLists()
    .map(cleanItems)
    .filter((r) => r.ok)
    .map((r) => r.items);
}

function remember(items) {
  state.lists = pushList(readLists(), items);
  saveLists(state.lists);
}

function enterHome() {
  state.lists = readLists();
  renderLastSelect();
  show('home');
}

// 지난 목록 드롭다운. "새로 적기"면 적기 화면이 빈 칸으로 열린다 (DEC-006)
const lastSelect = $('last-select');

// 지난 목록 드롭다운(홈·적기 화면)을 채운다. 첫 칸은 placeholder, 나머지 값은 state.lists의 번호
function fillListSelect(select, placeholder) {
  select.closest('label').hidden = !state.lists.length;
  select.replaceChildren(
    new Option(placeholder, ''),
    ...state.lists.map((items, i) => new Option(summary(items), String(i))),
  );
  select.value = '';
}

function renderLastSelect() {
  fillListSelect(lastSelect, '새로 적기');
  markLastSelect();
}

const markLastSelect = () => $('last-pick').classList.toggle('on', lastSelect.value !== '');
lastSelect.addEventListener('change', markLastSelect);

document.querySelector('.modes').addEventListener('click', (e) => {
  const mode = e.target.closest('.mode');
  if (!mode) return;
  state.shape = mode.dataset.shape;
  const i = lastSelect.value;
  enterWrite(i === '' ? [] : state.lists[Number(i)]);
});

/* ---------- 앱 메뉴 ---------- */

const menu = $('app-menu');
const hasPopover = 'popover' in HTMLElement.prototype;

function closeMenu() {
  if (!hasPopover) menu.hidden = true;
  else if (menu.matches(':popover-open')) menu.hidePopover();
}

// 설치 안내 배너 때문에 ☰ 위치가 바뀌므로 열 때마다 버튼 아래에 붙인다
function placeMenu() {
  const r = $('menu-btn').getBoundingClientRect();
  menu.style.top = `${r.bottom + 6}px`;
  menu.style.right = `${document.documentElement.clientWidth - r.right}px`;
}

if (hasPopover) {
  menu.addEventListener('beforetoggle', (e) => {
    if (e.newState === 'open') placeMenu();
  });
} else {
  // popover를 모르는 브라우저: hidden으로 열고 닫는다. 메뉴 밖을 누르면 닫힌다.
  menu.hidden = true;
  $('menu-btn').addEventListener('click', () => {
    placeMenu();
    menu.hidden = !menu.hidden;
  });
  document.addEventListener('click', (e) => {
    if (!menu.hidden && !e.target.closest('#app-menu, #menu-btn')) menu.hidden = true;
  });
}
$('menu-lists').addEventListener('click', () => enterLists());

function renderSound() {
  $('sound-state').textContent = soundOn() ? '켜짐' : '꺼짐';
  $('menu-sound').setAttribute('aria-checked', String(soundOn()));
}

$('menu-sound').addEventListener('click', () => {
  setSound(!soundOn());
  renderSound();
  play('pop');
});

// iOS는 화면을 누르는 순간에만 소리를 열어 준다. 모든 탭보다 먼저 받는다.
document.addEventListener('touchend', unlock, true);
document.addEventListener('click', unlock, true);

/* ---------- 지난 목록 관리 ---------- */

const savedList = $('saved-lists');

function enterLists() {
  state.lists = readLists();
  renderLists();
  show('lists');
}

function renderLists() {
  savedList.replaceChildren(
    ...state.lists.map((items, i) => {
      const li = document.createElement('li');
      li.className = 'saved-row';
      li.innerHTML = `<span class="saved-text"></span><button class="del" type="button">×</button>`;
      li.querySelector('.saved-text').textContent = items.join(' · ');
      const del = li.querySelector('.del');
      del.dataset.index = i;
      del.setAttribute('aria-label', `${summary(items)} 지우기`);
      return li;
    }),
  );
  $('lists-msg').textContent = state.lists.length
    ? `${state.lists.length}개 저장됨 (최대 ${MAX_LISTS}개, 넘치면 오래된 것부터 지워져요)`
    : '저장된 목록이 없어요';
}

savedList.addEventListener('click', (e) => {
  const del = e.target.closest('.del');
  if (!del) return;
  const index = Number(del.dataset.index);
  const [items] = state.lists.splice(index, 1);
  saveLists(state.lists);
  renderLists();
  showToast(`‘${summary(items)}’ 지웠어요`, () => {
    state.lists.splice(index, 0, items);
    saveLists(state.lists);
    renderLists();
  });
});

$('add-list').addEventListener('click', () => enterWrite([], 'save'));

for (const btn of document.querySelectorAll('[data-home]')) btn.addEventListener('click', enterHome);

/* ---------- 적기 ---------- */

const list = $('item-list');
// 적기 화면 뒤로 버튼: 평소엔 HTML에 적힌 < 홈 아이콘, 목록 저장 중엔 < 목록
const HOME_LABEL = $('write-back').innerHTML;
const LISTS_LABEL = `${$('write-back').querySelector('.back-icon').outerHTML}목록`;

function enterWrite(prefill = [], mode = 'play') {
  state.writeMode = mode;
  const save = mode === 'save';
  $('write-title').textContent = save ? '새 목록을 적어요' : '뽑을 것을 적어요';
  $('start').textContent = save ? '저장' : '뽑으러 가기';
  $('write-back').innerHTML = save ? LISTS_LABEL : HOME_LABEL;
  $('write-back').setAttribute('aria-label', save ? '지난 목록 관리로' : '홈으로');
  state.lists = readLists();
  fillListSelect(writeSelect, '불러오기');
  fillRows(prefill);
  show('write');
}

function fillRows(items) {
  list.replaceChildren();
  const rows = Math.max(MIN_ITEMS, items.length);
  for (let i = 0; i < rows; i++) addRow(items[i] ?? '');
  validate();
}

// 적기 화면에서 지난 목록을 고르면 칸을 그 목록으로 바꾼다. 같은 목록을 또 고를 수 있게 다시 "불러오기"로 돌린다.
// 적어 둔 게 있었으면 되돌리기를 띄운다.
const writeSelect = $('write-last-select');
writeSelect.addEventListener('change', () => {
  if (writeSelect.value === '') return;
  const items = state.lists[Number(writeSelect.value)];
  const before = rawValues();
  fillRows(items);
  writeSelect.value = '';
  if (before.some((v) => v.trim())) showToast(`‘${summary(items)}’ 불러왔어요`, () => fillRows(before));
});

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
    msg.textContent =
      state.writeMode === 'save' ? `${result.items.length}개를 저장해요` : `${result.items.length}개 중에서 뽑아요`;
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

$('write-back').addEventListener('click', () => (state.writeMode === 'save' ? enterLists() : enterHome()));

$('add-item').addEventListener('click', () => {
  if (list.children.length >= MAX_ITEMS) return;
  addRow().focus();
  list.scrollTop = list.scrollHeight;
});

$('start').addEventListener('click', () => {
  const result = validate();
  if (!result.ok) return;
  remember(result.items);
  if (state.writeMode === 'save') return enterLists();
  state.items = result.items;
  enterPlay();
});

function enterPlay() {
  if (state.shape === 'capsule') enterCapsule();
  else enterPick();
}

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
  play('pop');
});

$('choose').addEventListener('click', () => {
  if (state.selected < 0 || state.busy) return;
  state.busy = true;
  $('choose').disabled = true;
  const item = state.hidden[state.selected];
  const choice = board.children[state.selected];
  choice.querySelector('.slip').textContent = item;
  board.classList.add('revealing');
  play('lift');
  const seq = state.seq;
  setTimeout(() => {
    if (seq === state.seq) showResult(item);
  }, REVEAL_MS);
});

/* ---------- 캡슐 기계 ---------- */

const machineStage = $('machine-stage');
const machineMsg = $('machine-msg');

function enterCapsule() {
  state.busy = false;
  for (const el of machineStage.querySelectorAll('.machine-svg, .out-capsule')) el.remove();
  machineStage.insertAdjacentHTML('afterbegin', machineSVG(state.items.length, CUP_COLORS));
  machineMsg.textContent = '';
  machineMsg.classList.remove('on');
  $('turn').disabled = false;
  show('capsule');
}

async function turn() {
  if (state.busy) return;
  state.busy = true;
  $('turn').disabled = true;
  const seq = state.seq;
  const item = pickOne(state.items);
  // 캡슐 색은 장식. 연출이 돌면 통에서 빠진 공의 색을 쓴다
  let color = CUP_COLORS[Math.floor(Math.random() * CUP_COLORS.length)];
  play('crank');
  if (!reducedMotion()) {
    try {
      color = await turnMachine(machineStage, () => {
        machineMsg.textContent = '우와 나왔다!';
        machineMsg.classList.add('on');
        play('pop');
        play('open', 0.8); // 잠깐 멈춘 뒤 뚜껑이 열린다 (turnMachine)
      });
    } catch {
      // 연출이 끊겨도 결과는 보여 준다
    }
  }
  if (seq === state.seq) showResult(item, color);
}

$('turn').addEventListener('click', turn);
machineStage.addEventListener('click', (e) => {
  if (e.target.closest('.machine-svg')) turn();
});

/* ---------- 결과 ---------- */

function showResult(item, capsuleColor) {
  // 다시 뽑기마다 등장 애니메이션을 처음부터 돌리려고 무대를 새로 갈아 끼운다
  const stage = $('result-stage');
  const fresh = stage.cloneNode(true);
  stage.replaceWith(fresh);
  const capsule = state.shape === 'capsule';
  fresh.classList.toggle('capsule', capsule);
  $('result-text').textContent = item;
  $('paper-text').textContent = item;
  // 캡슐: 동그란 캡슐의 뚜껑이 열리고 결과가 적힌 종이가 올라온다
  const art = $('result-capsule');
  for (const svg of art.querySelectorAll('svg')) svg.remove();
  if (capsule) {
    const { lid, base } = capsuleHalves(capsuleColor ?? CUP_COLORS[0]);
    art.insertAdjacentHTML('afterbegin', lid);
    art.insertAdjacentHTML('beforeend', base);
  }
  show('result');
  burstConfetti(fresh);
  // 캡슐은 결과 화면에서 뚜껑이 열리고(0.35초) 종이가 올라온 뒤에 빵빠레
  if (capsule) play('open', 0.35);
  play('tada', capsule ? 1.1 : 0.15);
}

function burstConfetti(container) {
  if (reducedMotion()) return;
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

$('again').addEventListener('click', enterPlay);
for (const id of ['result-edit', 'pick-edit', 'capsule-edit']) {
  $(id).addEventListener('click', () => enterWrite(state.items));
}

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
  renderSound();
  setupBanner();
  $('art-cup').innerHTML = cupSVG(CUP_COLORS[0]);
  $('art-capsule').innerHTML = machineSVG(7, CUP_COLORS);
  // 저장된 목록이 있어도 항상 홈부터 (DEC-006)
  enterHome();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

start();
