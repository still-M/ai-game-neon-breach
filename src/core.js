(function attachCore(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.PB_CORE = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createCore() {
  const TAU = Math.PI * 2;

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function lerp(start, end, amount) {
    return start + (end - start) * amount;
  }

  function distanceSquared(ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    return dx * dx + dy * dy;
  }

  function distance(ax, ay, bx, by) {
    return Math.sqrt(distanceSquared(ax, ay, bx, by));
  }

  function length(x, y) {
    return Math.hypot(x, y);
  }

  function normalize(x, y) {
    const magnitude = Math.hypot(x, y);
    if (magnitude < 0.00001) return { x: 0, y: 0, length: 0 };
    return { x: x / magnitude, y: y / magnitude, length: magnitude };
  }

  function randomRange(minimum, maximum, random = Math.random) {
    return minimum + (maximum - minimum) * random();
  }

  function randomInt(minimum, maximum, random = Math.random) {
    return Math.floor(randomRange(minimum, maximum + 1, random));
  }

  function angleDifference(from, to) {
    let difference = (to - from + Math.PI) % TAU;
    if (difference < 0) difference += TAU;
    return difference - Math.PI;
  }

  function circleRect(cx, cy, radius, rect) {
    const nearestX = clamp(cx, rect.x, rect.x + rect.w);
    const nearestY = clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - nearestX;
    const dy = cy - nearestY;
    return dx * dx + dy * dy < radius * radius;
  }

  function pointInRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  function circleBlocked(x, y, radius, obstacles, arena) {
    if (
      x - radius < arena.x ||
      x + radius > arena.x + arena.w ||
      y - radius < arena.y ||
      y + radius > arena.y + arena.h
    ) {
      return { hit: true, bounds: true, obstacle: null };
    }
    for (const obstacle of obstacles) {
      if (circleRect(x, y, radius, obstacle)) {
        return { hit: true, bounds: false, obstacle };
      }
    }
    return { hit: false, bounds: false, obstacle: null };
  }

  function moveCircle(entity, dx, dy, radius, obstacles, arena) {
    const result = { x: false, y: false };
    if (dx !== 0) {
      const probeX = entity.x + dx;
      if (!circleBlocked(probeX, entity.y, radius, obstacles, arena).hit) {
        entity.x = probeX;
      } else {
        result.x = true;
      }
    }
    if (dy !== 0) {
      const probeY = entity.y + dy;
      if (!circleBlocked(entity.x, probeY, radius, obstacles, arena).hit) {
        entity.y = probeY;
      } else {
        result.y = true;
      }
    }
    entity.x = clamp(entity.x, arena.x + radius, arena.x + arena.w - radius);
    entity.y = clamp(entity.y, arena.y + radius, arena.y + arena.h - radius);
    return result;
  }

  function chooseWeighted(items, count, options = {}) {
    const random = options.random || Math.random;
    const weightOf = options.weightOf || ((item) => (item.weight ?? 1));
    const pool = items.slice();
    const chosen = [];
    while (chosen.length < count && pool.length > 0) {
      const weights = pool.map((item) => Math.max(0, weightOf(item)));
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      if (total <= 0) break;
      let roll = random() * total;
      let index = 0;
      for (; index < pool.length; index += 1) {
        roll -= weights[index];
        if (roll < 0) break;
      }
      index = Math.min(index, pool.length - 1);
      chosen.push(pool.splice(index, 1)[0]);
    }
    return chosen;
  }

  function iterateCircle(x, y, radius, callback) {
    const minimumX = Math.floor(x - radius);
    const maximumX = Math.ceil(x + radius);
    const minimumY = Math.floor(y - radius);
    const maximumY = Math.ceil(y + radius);
    for (let row = minimumY; row <= maximumY; row += 1) {
      for (let column = minimumX; column <= maximumX; column += 1) {
        const dx = column + 0.5 - x;
        const dy = row + 0.5 - y;
        if (dx * dx + dy * dy <= radius * radius) callback(column, row);
      }
    }
  }

  function formatTime(seconds) {
    const safe = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(safe / 60).toString().padStart(2, "0");
    const remainder = (safe % 60).toString().padStart(2, "0");
    return `${minutes}:${remainder}`;
  }

  function formatScore(value) {
    return Math.max(0, Math.floor(value)).toString().padStart(6, "0");
  }

  return {
    TAU,
    clamp,
    lerp,
    distanceSquared,
    distance,
    length,
    normalize,
    randomRange,
    randomInt,
    angleDifference,
    circleRect,
    pointInRect,
    circleBlocked,
    moveCircle,
    chooseWeighted,
    iterateCircle,
    formatTime,
    formatScore,
  };
});
