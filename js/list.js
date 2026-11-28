// 적기 화면 입력을 뽑기용 목록으로 정리한다.

export const MIN_ITEMS = 2;
export const MAX_ITEMS = 20;
export const MAX_LENGTH = 20;

// raw: 입력칸 값 배열(빈 칸 포함).
// 돌려주는 값: items(정리된 항목), dupRows(중복인 입력칸 인덱스), ok(뽑기 가능 여부)
export function cleanItems(raw) {
  const items = [];
  const firstRowByKey = new Map();
  const dupRows = new Set();

  raw.forEach((value, row) => {
    const text = value.trim().slice(0, MAX_LENGTH);
    if (!text) return;
    const key = text.toLowerCase();
    if (firstRowByKey.has(key)) {
      dupRows.add(firstRowByKey.get(key));
      dupRows.add(row);
      return;
    }
    firstRowByKey.set(key, row);
    items.push(text);
  });

  const ok = dupRows.size === 0 && items.length >= MIN_ITEMS && items.length <= MAX_ITEMS;
  return { items, dupRows: [...dupRows].sort((a, b) => a - b), ok };
}
