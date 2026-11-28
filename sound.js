// 효과음: 소리 파일 없이 Web Audio로 짧은 소리를 만든다. 켬/끔은 폰에 기억한다.

const KEY = 'random-pick:sound';
let ctx = null;
let on = readSetting();

function readSetting() {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export const soundOn = () => on;

export function setSound(value) {
  on = value;
  try {
    localStorage.setItem(KEY, value ? 'on' : 'off');
  } catch {
    // 저장이 막혀도 이번 실행 동안은 설정대로 동작한다
  }
}

// iOS는 사용자가 화면을 누르는 순간에만 소리를 열어 준다. 탭할 때마다 불러, 처음엔 만들고 멈춰 있으면 깨운다.
export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!ctx) ctx = new AC();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

// at: 지금부터 몇 초 뒤, to: 끝 음높이(미끄러지는 소리)
function tone({ freq, to, type = 'sine', at = 0, dur = 0.12, vol = 0.2 }) {
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const SOUNDS = {
  // 컵을 톡 고를 때
  pop: (at) => tone({ freq: 520, to: 900, at, dur: 0.09, vol: 0.25 }),
  // 컵을 들어 올릴 때
  lift: (at) => tone({ freq: 260, to: 720, at, dur: 0.35, vol: 0.14 }),
  // 손잡이가 한 바퀴 도는 동안 드르륵
  crank: (at) => {
    for (let i = 0; i < 7; i++) tone({ freq: 1700, type: 'square', at: at + i * 0.11, dur: 0.025, vol: 0.05 });
  },
  // 캡슐이 톡 열릴 때
  open: (at) => {
    tone({ freq: 300, to: 950, type: 'triangle', at, dur: 0.14, vol: 0.22 });
    tone({ freq: 1300, at: at + 0.06, dur: 0.07, vol: 0.12 });
  },
  // 결과: 도-미-솔-도
  tada: (at) => {
    [523, 659, 784].forEach((freq, i) => tone({ freq, type: 'triangle', at: at + i * 0.09, dur: 0.18, vol: 0.18 }));
    tone({ freq: 1047, type: 'triangle', at: at + 0.27, dur: 0.45, vol: 0.2 });
  },
};

export function play(name, at = 0) {
  if (!on || !ctx) return;
  try {
    SOUNDS[name](at);
  } catch {
    // 소리가 안 나도 뽑기는 계속된다
  }
}
