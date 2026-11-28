// 폰 안 localStorage에만 저장한다. 서버 없음.

const LAST_KEY = 'random-pick:last';

// 마지막에 쓴 목록과 모양. 없거나 깨졌으면 null.
export function loadLast() {
  try {
    const data = JSON.parse(localStorage.getItem(LAST_KEY));
    if (!data || !Array.isArray(data.items)) return null;
    const items = data.items.filter((x) => typeof x === 'string' && x.trim());
    return { items, shape: typeof data.shape === 'string' ? data.shape : 'cup' };
  } catch {
    return null;
  }
}

export function saveLast({ items, shape }) {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ items, shape }));
  } catch {
    // 저장소가 막혀 있어도(사생활 보호 모드 등) 뽑기는 계속 되게 둔다.
  }
}
