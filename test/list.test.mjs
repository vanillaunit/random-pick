import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanItems } from '../list.js';

test('앞뒤 공백을 자르고 빈 칸은 무시한다', () => {
  const r = cleanItems(['  치킨 ', '', '   ', '피자']);
  assert.deepEqual(r.items, ['치킨', '피자']);
  assert.equal(r.ok, true);
});

test('2개 미만이면 뽑을 수 없다', () => {
  assert.equal(cleanItems(['치킨', '', '']).ok, false);
});

test('영문 대소문자를 무시하고 중복을 잡는다', () => {
  const r = cleanItems(['Pizza', '치킨', 'pizza ']);
  assert.equal(r.ok, false);
  assert.deepEqual(r.dupRows, [0, 2]);
});

test('20자를 넘으면 자른다', () => {
  const r = cleanItems(['가'.repeat(25), '나']);
  assert.equal(r.items[0].length, 20);
});

test('21개 이상이면 뽑을 수 없다', () => {
  const raw = Array.from({ length: 21 }, (_, i) => `항목${i}`);
  assert.equal(cleanItems(raw).ok, false);
  assert.equal(cleanItems(raw.slice(0, 20)).ok, true);
});
