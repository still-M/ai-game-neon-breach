const test = require("node:test");
const assert = require("node:assert/strict");
const data = require("../src/data.js");
const core = require("../src/core.js");

test("all three weapons are complete and distinct", () => {
  assert.deepEqual(data.WEAPON_ORDER, ["pulse", "scatter", "rail"]);
  for (const id of data.WEAPON_ORDER) {
    const weapon = data.WEAPONS[id];
    assert.equal(weapon.id, id);
    for (const property of ["name", "description", "damage", "cooldown", "speed", "life", "color"]) {
      assert.ok(weapon[property] !== undefined, `${id} is missing ${property}`);
    }
    assert.ok(weapon.damage > 0);
    assert.ok(weapon.cooldown > 0);
  }
  assert.ok(data.WEAPONS.scatter.pellets > data.WEAPONS.pulse.pellets);
  assert.ok(data.WEAPONS.rail.pierce > data.WEAPONS.pulse.pierce);
});

test("upgrade pool contains twelve valid upgrades", () => {
  assert.equal(data.UPGRADES.length, 12);
  assert.equal(new Set(data.UPGRADES.map((upgrade) => upgrade.id)).size, 12);
  for (const upgrade of data.UPGRADES) {
    assert.ok(upgrade.name);
    assert.ok(upgrade.description);
    assert.ok(upgrade.max >= 1);
    assert.ok(data.RARITIES[upgrade.rarity]);
    assert.equal(typeof upgrade.apply, "function");
  }
});

test("every upgrade changes its run or player state", () => {
  for (const weaponId of data.WEAPON_ORDER) {
    for (const upgrade of data.UPGRADES) {
      const run = {
        stats: data.createRunStats(weaponId),
        upgradeLevels: {},
      };
      const player = { shield: 0, shieldMax: 0 };
      const before = JSON.stringify({ stats: run.stats, player });
      upgrade.apply(run, player);
      const after = JSON.stringify({ stats: run.stats, player });
      assert.notEqual(after, before, `${upgrade.id} had no effect for ${weaponId}`);
    }
  }
});

test("upgrade selection returns three unique, eligible choices", () => {
  const run = {
    stats: data.createRunStats("pulse"),
    upgradeLevels: {},
  };
  const choices = data.buildUpgradeChoices(run, () => 0.37, core);
  assert.equal(choices.length, 3);
  assert.equal(new Set(choices.map((choice) => choice.id)).size, 3);
});

test("maxed upgrades are removed from the pool", () => {
  const run = {
    stats: data.createRunStats("pulse"),
    upgradeLevels: Object.fromEntries(data.UPGRADES.map((upgrade) => [upgrade.id, upgrade.max])),
  };
  run.upgradeLevels.damage = 0;
  run.upgradeLevels.rate = 0;
  run.upgradeLevels.pierce = 0;
  const choices = data.buildUpgradeChoices(run, () => 0.1, core);
  assert.deepEqual(
    choices.map((choice) => choice.id).sort(),
    ["damage", "pierce", "rate"],
  );
});

test("waves only reference known enemies and valid timing", () => {
  assert.equal(data.WAVES.length, 3);
  for (const wave of data.WAVES) {
    assert.ok(data.THEMES[wave.theme]);
    assert.ok(wave.groups.length >= 3);
    let previous = -1;
    for (const group of wave.groups) {
      assert.ok(data.ENEMIES[group.type]);
      assert.ok(group.count >= 1);
      assert.ok(group.at >= previous);
      assert.ok(group.gap > 0);
      previous = group.at;
    }
  }
});

test("obstacles stay inside the arena with room to navigate", () => {
  for (const obstacle of data.OBSTACLES) {
    assert.ok(obstacle.x >= data.ARENA.x);
    assert.ok(obstacle.y >= data.ARENA.y);
    assert.ok(obstacle.x + obstacle.w <= data.ARENA.x + data.ARENA.w);
    assert.ok(obstacle.y + obstacle.h <= data.ARENA.y + data.ARENA.h);
    assert.ok(obstacle.w <= 60);
    assert.ok(obstacle.h <= 40);
  }
});

test("boss and all run stats have valid baseline values", () => {
  assert.equal(data.BOSS_WAVE.id, "boss");
  assert.ok(data.ENEMIES.boss.hp >= 1000);
  for (const weaponId of data.WEAPON_ORDER) {
    const stats = data.createRunStats(weaponId);
    assert.equal(stats.weaponId, weaponId);
    assert.equal(stats.damage, 1);
    assert.ok(stats.critChance > 0);
    assert.ok(stats.empDamage > 0);
  }
});
