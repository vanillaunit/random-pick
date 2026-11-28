import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shuffle, pickOne, randomInt } from '../pick.js';

const RUNS = 30_000;
const TOL = 0.015; // 33.3% ± 1.5%p
const ITEMS = ['A', 'B', 'C'];

test('shuffle: 항목마다 각 위치에 같은 확률로 온다', () => {
  const counts = ITEMS.map(() => ITEMS.map(() => 0)); // counts[item][pos]
  for (let r = 0; r < RUNS; r++) {
    shuffle(ITEMS).forEach((item, pos) => {
      counts[ITEMS.indexOf(item)][pos]++;
    });
  }
  for (const [i, row] of counts.entries()) {
    for (const [pos, c] of row.entries()) {
      const ratio = c / RUNS;
      assert.ok(Math.abs(ratio - 1 / 3) <= TOL, `${ITEMS[i]}@${pos} = ${(ratio * 100).toFixed(2)}%`);
    }
  }
});

test('shuffle: 원본을 바꾸지 않고 같은 항목을 돌려준다', () => {
  const src = ['치킨', '피자', '떡볶이'];
  const out = shuffle(src);
  assert.deepEqual(src, ['치킨', '피자', '떡볶이']);
  assert.deepEqual([...out].sort(), [...src].sort());
});

test('pickOne: 항목마다 같은 확률로 나온다', () => {
  const counts = new Map(ITEMS.map((x) => [x, 0]));
  for (let r = 0; r < RUNS; r++) {
    const x = pickOne(ITEMS);
    counts.set(x, counts.get(x) + 1);
  }
  for (const [item, c] of counts) {
    const ratio = c / RUNS;
    assert.ok(Math.abs(ratio - 1 / 3) <= TOL, `${item} = ${(ratio * 100).toFixed(2)}%`);
  }
});

test('randomInt: 범위를 벗어나지 않는다', () => {
  for (let r = 0; r < 5_000; r++) {
    const x = randomInt(20);
    assert.ok(Number.isInteger(x) && x >= 0 && x < 20);
  }
  assert.throws(() => randomInt(0), RangeError);
});
