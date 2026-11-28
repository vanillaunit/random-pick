// 폰 안 localStorage에만 저장한다. 서버 없음.

const LISTS_KEY = 'random-pick:lists';
const OLD_LAST_KEY = 'random-pick:last'; // v0.1.x: 마지막 목록 하나만 저장하던 키
export const MAX_LISTS = 20;

// 같은 목록인지: 순서·대소문자·앞뒤 공백 무시
const sameList = (a, b) => {
  const key = (items) => items.map((x) => x.trim().toLowerCase()).sort().join('\n');
  return key(a) === key(b);
};

// 새 목록을 맨 위에 올린다. 같은 목록이 있으면 그것을 빼고 올린다. 넘치면 오래된 것부터 버린다.
export function pushList(lists, items, max = MAX_LISTS) {
  return [items, ...lists.filter((l) => !sameList(l, items))].slice(0, max);
}

const validItems = (items) =>
  Array.isArray(items) ? items.filter((x) => typeof x === 'string' && x.trim()) : [];

function readOld() {
  try {
    const items = validItems(JSON.parse(localStorage.getItem(OLD_LAST_KEY))?.items);
    return items.length ? [items] : [];
  } catch {
    return [];
  }
}

// 지난 목록들. 최근 것이 앞. 깨진 것은 건너뛴다.
export function loadLists() {
  try {
    const raw = localStorage.getItem(LISTS_KEY);
    if (raw === null) return readOld();
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.map(validItems).filter((items) => items.length).slice(0, MAX_LISTS);
  } catch {
    return [];
  }
}

export function saveLists(lists) {
  try {
    localStorage.setItem(LISTS_KEY, JSON.stringify(lists));
    localStorage.removeItem(OLD_LAST_KEY);
  } catch {
    // 저장소가 막혀 있어도(사생활 보호 모드 등) 뽑기는 계속 되게 둔다.
  }
}
