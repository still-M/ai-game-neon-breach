const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../src/core.js");

test("normalize returns a unit vector and preserves magnitude", () => {
  const vector = core.normalize(3, 4);
  assert.equal(vector.x, 0.6);
  assert.equal(vector.y, 0.8);
  assert.equal(vector.length, 5);
});

test("normalize handles a zero vector", () => {
  assert.deepEqual(core.normalize(0, 0), { x: 0, y: 0, length: 0 });
});

test("circleRect detects overlap and clear space", () => {
  const rect = { x: 10, y: 10, w: 20, h: 10 };
  assert.equal(core.circleRect(8, 8, 3, rect), true);
  assert.equal(core.circleRect(0, 0, 3, rect), false);
  assert.equal(core.circleRect(15, 15, 2, rect), true);
});

test("moveCircle slides along an obstacle instead of entering it", () => {
  const arena = { x: 0, y: 0, w: 100, h: 100 };
  const obstacles = [{ x: 20, y: 10, w: 20, h: 40 }];
  const entity = { x: 15, y: 8 };
  const result = core.moveCircle(entity, 8, 8, 3, obstacles, arena);
  assert.equal(result.x, true);
  assert.equal(result.y, false);
  assert.equal(entity.x, 15);
  assert.equal(entity.y, 16);
  assert.equal(core.circleRect(entity.x, entity.y, 3, obstacles[0]), false);
});

test("moveCircle keeps entities inside the arena", () => {
  const arena = { x: 10, y: 20, w: 100, h: 80 };
  const entity = { x: 15, y: 25 };
  core.moveCircle(entity, -100, -100, 5, [], arena);
  assert.equal(entity.x, 15);
  assert.equal(entity.y, 25);
});

test("chooseWeighted returns unique items and respects count", () => {
  const items = [
    { id: "a", weight: 1 },
    { id: "b", weight: 3 },
    { id: "c", weight: 2 },
  ];
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const chosen = core.chooseWeighted(items, 2, { random });
  assert.equal(chosen.length, 2);
  assert.notEqual(chosen[0].id, chosen[1].id);
});

test("chooseWeighted never chooses zero-weight items", () => {
  const items = [
    { id: "zero", weight: 0 },
    { id: "one", weight: 1 },
  ];
  const chosen = core.chooseWeighted(items, 2, { random: () => 0.2 });
  assert.deepEqual(chosen.map((item) => item.id), ["one"]);
});

test("formatting helpers produce stable strings", () => {
  assert.equal(core.formatTime(125), "02:05");
  assert.equal(core.formatScore(42), "000042");
});
