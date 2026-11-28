// 뽑기 함수. 브라우저와 Node 양쪽에서 돈다 (crypto.getRandomValues).

function randomUint32() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0];
}

// 0 이상 n 미만의 정수를 고르게 뽑는다. 나머지 편향을 막으려고 rejection sampling.
export function randomInt(n) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`n must be a positive integer: ${n}`);
  const limit = Math.floor(0x100000000 / n) * n;
  let x;
  do {
    x = randomUint32();
  } while (x >= limit);
  return x % n;
}

// Fisher–Yates. 원본은 건드리지 않고 새 배열을 돌려준다.
export function shuffle(items) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 캡슐 기계용: 항목 하나를 같은 확률로 뽑는다.
export function pickOne(items) {
  return items[randomInt(items.length)];
}
