(function attachRender(root) {
  const DATA = root.PB_DATA;
  const CORE = root.PB_CORE;
  const { VIEW, ARENA, COLORS, WEAPONS, ENEMIES, THEMES, SCORE } = DATA;
  const TAU = Math.PI * 2;
  const CN_FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';

  const FONT = {
    "0": "01110/10001/10011/10101/11001/10001/01110",
    "1": "00100/01100/00100/00100/00100/00100/01110",
    "2": "01110/10001/00001/00010/00100/01000/11111",
    "3": "11110/00001/00001/01110/00001/00001/11110",
    "4": "00010/00110/01010/10010/11111/00010/00010",
    "5": "11111/10000/10000/11110/00001/00001/11110",
    "6": "01110/10000/10000/11110/10001/10001/01110",
    "7": "11111/00001/00010/00100/01000/01000/01000",
    "8": "01110/10001/10001/01110/10001/10001/01110",
    "9": "01110/10001/10001/01111/00001/00001/01110",
    A: "01110/10001/10001/11111/10001/10001/10001",
    B: "11110/10001/10001/11110/10001/10001/11110",
    C: "01111/10000/10000/10000/10000/10000/01111",
    D: "11110/10001/10001/10001/10001/10001/11110",
    E: "11111/10000/10000/11110/10000/10000/11111",
    F: "11111/10000/10000/11110/10000/10000/10000",
    G: "01111/10000/10000/10111/10001/10001/01111",
    H: "10001/10001/10001/11111/10001/10001/10001",
    I: "01110/00100/00100/00100/00100/00100/01110",
    J: "00111/00010/00010/00010/10010/10010/01100",
    K: "10001/10010/10100/11000/10100/10010/10001",
    L: "10000/10000/10000/10000/10000/10000/11111",
    M: "10001/11011/10101/10101/10001/10001/10001",
    N: "10001/11001/10101/10011/10001/10001/10001",
    O: "01110/10001/10001/10001/10001/10001/01110",
    P: "11110/10001/10001/11110/10000/10000/10000",
    Q: "01110/10001/10001/10001/10101/10010/01101",
    R: "11110/10001/10001/11110/10100/10010/10001",
    S: "01111/10000/10000/01110/00001/00001/11110",
    T: "11111/00100/00100/00100/00100/00100/00100",
    U: "10001/10001/10001/10001/10001/10001/01110",
    V: "10001/10001/10001/10001/10001/01010/00100",
    W: "10001/10001/10001/10101/10101/10101/01010",
    X: "10001/10001/01010/00100/01010/10001/10001",
    Y: "10001/10001/01010/00100/00100/00100/00100",
    Z: "11111/00001/00010/00100/01000/10000/11111",
    ":": "00000/00100/00100/00000/00100/00100/00000",
    "-": "00000/00000/00000/11111/00000/00000/00000",
    "/": "00001/00001/00010/00100/01000/10000/10000",
    ".": "00000/00000/00000/00000/00000/00100/00100",
    "+": "00000/00100/00100/11111/00100/00100/00000",
    "%": "11001/11010/00010/00100/01000/01011/10011",
    ">": "10000/01000/00100/00010/00100/01000/10000",
    "<": "00001/00010/00100/01000/00100/00010/00001",
    "!": "00100/00100/00100/00100/00100/00000/00100",
    "?": "01110/10001/00001/00010/00100/00000/00100",
    "[": "01110/01000/01000/01000/01000/01000/01110",
    "]": "01110/00010/00010/00010/00010/00010/01110",
    "=": "00000/00000/11111/00000/11111/00000/00000",
    "_": "00000/00000/00000/00000/00000/00000/11111",
  };

  const SPRITES = {
    crawler: [
      [
        "1........1",
        ".11111111.",
        "1223323221",
        "1222222221",
        "1223323221",
        ".12222221.",
        "..11..11..",
        ".1......1.",
      ],
      [
        "1........1",
        ".11111111.",
        "1223223321",
        "1222222221",
        "1223223321",
        ".12222221.",
        "..11..11..",
        "..1....1..",
      ],
    ],
    sentinel: [
      [
        "...111...",
        "..12221..",
        ".1222221.",
        "122232221",
        "122333221",
        "122232221",
        ".1222221.",
        "..12221..",
        "...111...",
      ],
      [
        "...111...",
        "..12221..",
        ".1232321.",
        "122222221",
        "123333321",
        "122222221",
        ".1232321.",
        "..12221..",
        "...111...",
      ],
    ],
    dasher: [
      "........111.",
      "..1111111221",
      ".12222222331",
      "122222222231",
      ".12222222331",
      "..1111111221",
      "........111.",
    ],
    bomber: [
      "...11111...",
      "..1222221..",
      ".122222221.",
      "12222332221",
      "12223333221",
      "12223333221",
      "12222332221",
      ".122222221.",
      "..1222221..",
      "...11111...",
    ],
  };

  function seededRandom(seed) {
    let state = seed >>> 0;
    return function next() {
      state += 0x6d2b79f5;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function drawPixelText(ctx, text, x, y, options = {}) {
    const content = String(text).toUpperCase();
    const scale = options.scale || 1;
    const color = options.color || COLORS.ink;
    const gap = options.gap === undefined ? 1 : options.gap;
    const lineGap = options.lineGap === undefined ? 3 : options.lineGap;
    const align = options.align || "left";
    const lines = content.split("\n");
    let maxWidth = 0;
    for (const line of lines) {
      const width = line.length * (5 + gap) * scale - gap * scale;
      if (width > maxWidth) maxWidth = width;
    }
    let startX = x;
    if (align === "center") startX -= maxWidth / 2;
    if (align === "right") startX -= maxWidth;
    ctx.save();
    for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
      const line = lines[lineIndex];
      let cursorX = Math.round(startX);
      const lineY = Math.round(y + lineIndex * (7 + lineGap) * scale);
      for (const character of line) {
        const glyph = FONT[character] || (character === " " ? null : FONT["?"]);
        if (glyph) {
          const rows = glyph.split("/");
          for (let row = 0; row < rows.length; row += 1) {
            for (let column = 0; column < 5; column += 1) {
              if (rows[row][column] !== "1") continue;
              if (options.shadow) {
                ctx.fillStyle = options.shadow;
                ctx.fillRect(
                  cursorX + column * scale + scale,
                  lineY + row * scale + scale,
                  scale,
                  scale,
                );
              }
            }
          }
          if (options.shadow) {
            ctx.fillStyle = color;
            for (let row = 0; row < rows.length; row += 1) {
              for (let column = 0; column < 5; column += 1) {
                if (rows[row][column] !== "1") continue;
                ctx.fillRect(
                  cursorX + column * scale,
                  lineY + row * scale,
                  scale,
                  scale,
                );
              }
            }
          } else {
            ctx.fillStyle = color;
            for (let row = 0; row < rows.length; row += 1) {
              for (let column = 0; column < 5; column += 1) {
                if (rows[row][column] !== "1") continue;
                ctx.fillRect(
                  cursorX + column * scale,
                  lineY + row * scale,
                  scale,
                  scale,
                );
              }
            }
          }
          cursorX += (5 + gap) * scale;
        } else {
          cursorX += (5 + gap) * scale;
        }
      }
    }
    ctx.restore();
    return maxWidth;
  }

  function drawChinese(ctx, text, x, y, options = {}) {
    const size = options.size || 10;
    const weight = options.weight || 600;
    const color = options.color || COLORS.ink;
    const align = options.align || "left";
    ctx.save();
    ctx.font = `${weight} ${size}px ${CN_FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    if (options.shadow) {
      ctx.fillStyle = options.shadow;
      ctx.fillText(text, Math.round(x) + 1, Math.round(y) + 1);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, Math.round(x), Math.round(y));
    ctx.restore();
  }

  function drawPixelDiamond(ctx, x, y, radius, color) {
    ctx.fillStyle = color;
    for (let offset = -radius; offset < radius; offset += 2) {
      const span = Math.floor((1 - Math.abs(offset + 1) / radius) * radius * 0.82);
      ctx.fillRect(Math.round(x - span), Math.round(y + offset), Math.max(2, span * 2), 2);
    }
  }

  function drawDottedRing(ctx, x, y, radius, color, time = 0, size = 2, count = 24, gap = 0.38) {
    ctx.save();
    ctx.fillStyle = color;
    for (let index = 0; index < count; index += 1) {
      if (index % Math.round(1 / Math.max(0.2, 1 - gap)) === 0) continue;
      const angle = (index / count) * TAU + time * 0.2;
      ctx.fillRect(
        Math.round(x + Math.cos(angle) * radius - size / 2),
        Math.round(y + Math.sin(angle) * radius - size / 2),
        size,
        size,
      );
    }
    ctx.restore();
  }

  function drawDashedLine(ctx, x1, y1, x2, y2, color, segments = 10, width = 2, phase = 0) {
    ctx.save();
    ctx.fillStyle = color;
    const dx = x2 - x1;
    const dy = y2 - y1;
    for (let index = 0; index < segments; index += 1) {
      const start = (index + phase) / segments;
      const end = Math.min(1, start + 0.45 / segments);
      if (start >= 1) continue;
      const x = x1 + dx * start;
      const y = y1 + dy * start;
      const length = Math.hypot(dx, dy) * (end - start);
      const angle = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.rotate(angle);
      ctx.fillRect(0, -width / 2, Math.ceil(length), width);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFloorPattern(ctx, themeId, theme, random) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
    ctx.clip();
    ctx.fillStyle = theme.floor;
    ctx.fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
    ctx.fillStyle = theme.floorAlt;
    for (let y = ARENA.y; y < ARENA.y + ARENA.h; y += 32) {
      for (let x = ARENA.x; x < ARENA.x + ARENA.w; x += 32) {
        if (((x - ARENA.x) / 32 + (y - ARENA.y) / 32) % 2 === 0) {
          ctx.fillRect(x, y, 32, 32);
        }
      }
    }
    ctx.strokeStyle = theme.tile;
    ctx.lineWidth = 1;
    for (let x = ARENA.x; x <= ARENA.x + ARENA.w; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, ARENA.y);
      ctx.lineTo(x + 0.5, ARENA.y + ARENA.h);
      ctx.stroke();
    }
    for (let y = ARENA.y; y <= ARENA.y + ARENA.h; y += 16) {
      ctx.beginPath();
      ctx.moveTo(ARENA.x, y + 0.5);
      ctx.lineTo(ARENA.x + ARENA.w, y + 0.5);
      ctx.stroke();
    }
    if (themeId === "contact") {
      ctx.fillStyle = theme.tile;
      ctx.fillRect(94, 128, 270, 2);
      ctx.fillRect(228, 58, 2, 178);
      ctx.fillStyle = theme.accent;
      ctx.globalAlpha = 0.4;
      for (let x = 116; x < 350; x += 34) ctx.fillRect(x, 124, 18, 2);
      drawPixelText(ctx, "DOCK // 07", 48, 220, { color: theme.tile, scale: 1 });
      ctx.globalAlpha = 1;
    } else if (themeId === "siege") {
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = theme.accent;
      for (let x = 32; x < 450; x += 24) {
        ctx.save();
        ctx.translate(x, 58);
        ctx.rotate(-0.55);
        ctx.fillRect(0, 0, 8, 34);
        ctx.restore();
      }
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = theme.accent;
      ctx.strokeRect(142, 104, 196, 68);
      ctx.strokeRect(148, 110, 184, 56);
      ctx.globalAlpha = 1;
    } else if (themeId === "meltdown") {
      for (let index = 0; index < 28; index += 1) {
        const x = ARENA.x + random() * ARENA.w;
        const y = ARENA.y + random() * ARENA.h;
        const width = 3 + Math.floor(random() * 8) * 2;
        ctx.fillStyle = index % 3 === 0 ? theme.accent : theme.tile;
        ctx.globalAlpha = index % 3 === 0 ? 0.22 : 0.65;
        ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, width, 2);
        ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, 2, width / 2);
      }
      ctx.globalAlpha = 0.35;
      drawPixelDiamond(ctx, 240, 132, 82, theme.tile);
      ctx.globalAlpha = 1;
    } else if (themeId === "boss") {
      ctx.globalAlpha = 0.45;
      for (let radius = 74; radius <= 154; radius += 40) {
        drawDottedRing(ctx, 240, 142, radius, theme.tile, radius * 0.01, 2, 36);
      }
      ctx.globalAlpha = 0.26;
      drawPixelDiamond(ctx, 240, 142, 58, theme.glow);
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = theme.edge;
      for (let index = 0; index < 10; index += 1) {
        const angle = (index / 10) * TAU;
        const x1 = 240 + Math.cos(angle) * 112;
        const y1 = 142 + Math.sin(angle) * 92;
        ctx.fillRect(Math.round(x1 / 2) * 2, Math.round(y1 / 2) * 2, 3, 3);
      }
      ctx.globalAlpha = 1;
    }
    for (let index = 0; index < 170; index += 1) {
      const x = ARENA.x + Math.floor(random() * ARENA.w);
      const y = ARENA.y + Math.floor(random() * ARENA.h);
      ctx.fillStyle = index % 5 === 0 ? theme.dust : theme.tile;
      ctx.globalAlpha = index % 5 === 0 ? 0.16 : 0.28;
      ctx.fillRect(x, y, index % 7 === 0 ? 2 : 1, 1);
    }
    ctx.restore();
  }

  function drawObstacle(ctx, obstacle, theme) {
    const { x, y, w, h, kind } = obstacle;
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(x + 4, y + 5, w, h);
    ctx.fillStyle = theme.wall;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#08101a";
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = theme.tile;
    ctx.fillRect(x + 2, y + 2, w - 4, 4);
    ctx.fillRect(x + 2, y + 2, 4, h - 4);
    ctx.fillStyle = theme.edge;
    ctx.fillRect(x, y, w, 2);
    ctx.fillRect(x, y, 2, h);
    ctx.globalAlpha = 0.38;
    ctx.fillRect(x + w - 2, y + 2, 2, h - 2);
    ctx.fillRect(x + 2, y + h - 2, w - 2, 2);
    ctx.globalAlpha = 1;
    if (kind === "crate") {
      ctx.fillStyle = theme.floorAlt;
      ctx.fillRect(x + 7, y + 7, w - 14, h - 14);
      ctx.strokeStyle = theme.edge;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(x + 7.5, y + 7.5);
      ctx.lineTo(x + w - 7.5, y + h - 7.5);
      ctx.moveTo(x + w - 7.5, y + 7.5);
      ctx.lineTo(x + 7.5, y + h - 7.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = theme.accent;
      ctx.fillRect(x + 4, y + 4, 2, 2);
      ctx.fillRect(x + w - 6, y + 4, 2, 2);
      ctx.fillRect(x + 4, y + h - 6, 2, 2);
      ctx.fillRect(x + w - 6, y + h - 6, 2, 2);
    } else {
      ctx.fillStyle = theme.accent;
      ctx.globalAlpha = 0.72;
      for (let stripe = -h; stripe < w; stripe += 10) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 3, y + 3, w - 6, h - 6);
        ctx.clip();
        ctx.translate(x + stripe, y + h - 3);
        ctx.rotate(-0.62);
        ctx.fillRect(0, 0, 4, h * 1.5);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = theme.floor;
      ctx.fillRect(x + w / 2 - 7, y + 3, 14, h - 6);
      ctx.fillStyle = theme.glow;
      ctx.fillRect(x + w / 2 - 2, y + 5, 4, h - 10);
    }
    ctx.restore();
  }

  function buildBackground(themeId, theme) {
    const canvas = document.createElement("canvas");
    canvas.width = VIEW.w;
    canvas.height = VIEW.h;
    const ctx = canvas.getContext("2d");
    const random = seededRandom(
      themeId.split("").reduce((total, character) => total + character.charCodeAt(0) * 31, 719),
    );
    ctx.fillStyle = "#03060b";
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.fillStyle = "#07101a";
    ctx.fillRect(0, DATA.HUD_HEIGHT, VIEW.w, VIEW.h - DATA.HUD_HEIGHT);
    drawFloorPattern(ctx, themeId, theme, random);
    ctx.fillStyle = theme.wall;
    ctx.fillRect(ARENA.x - 4, ARENA.y - 4, ARENA.w + 8, 4);
    ctx.fillRect(ARENA.x - 4, ARENA.y + ARENA.h, ARENA.w + 8, 4);
    ctx.fillRect(ARENA.x - 4, ARENA.y, 4, ARENA.h);
    ctx.fillRect(ARENA.x + ARENA.w, ARENA.y, 4, ARENA.h);
    ctx.fillStyle = theme.edge;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(ARENA.x, ARENA.y - 1, ARENA.w, 1);
    ctx.fillRect(ARENA.x, ARENA.y + ARENA.h, ARENA.w, 1);
    ctx.fillRect(ARENA.x - 1, ARENA.y, 1, ARENA.h);
    ctx.fillRect(ARENA.x + ARENA.w, ARENA.y, 1, ARENA.h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = theme.accent;
    for (const [cornerX, cornerY] of [
      [ARENA.x - 4, ARENA.y - 4],
      [ARENA.x + ARENA.w - 12, ARENA.y - 4],
      [ARENA.x - 4, ARENA.y + ARENA.h],
      [ARENA.x + ARENA.w - 12, ARENA.y + ARENA.h],
    ]) {
      ctx.fillRect(cornerX, cornerY, 16, 4);
    }
    for (const obstacle of DATA.OBSTACLES) drawObstacle(ctx, obstacle, theme);
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(0, DATA.HUD_HEIGHT, VIEW.w, 3);
    return canvas;
  }

  function drawAmbient(ctx, themeId, theme, time) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
    ctx.clip();
    if (themeId === "contact") {
      ctx.fillStyle = theme.glow;
      ctx.globalAlpha = 0.13;
      const scanX = ARENA.x + ((time * 36) % ARENA.w);
      ctx.fillRect(scanX, ARENA.y, 2, ARENA.h);
      for (let index = 0; index < 8; index += 1) {
        const x = 46 + ((index * 67 + time * (5 + index)) % 390);
        const y = 56 + ((index * 43 + Math.sin(time + index) * 10) % 190);
        ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
      }
    } else if (themeId === "siege") {
      for (let index = 0; index < 12; index += 1) {
        const x = 38 + ((index * 59 + time * (11 + index * 0.7)) % 404);
        const y = 250 - ((time * (8 + index * 0.6) + index * 27) % 192);
        ctx.fillStyle = index % 3 === 0 ? theme.accent : theme.glow;
        ctx.globalAlpha = 0.16 + (index % 4) * 0.04;
        ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
      }
    } else if (themeId === "meltdown") {
      for (let index = 0; index < 18; index += 1) {
        const x = 28 + ((index * 71 + Math.sin(time * 0.6 + index) * 22 + 420) % 424);
        const y = 50 + ((index * 37 + Math.cos(time * 0.5 + index) * 18 + 188) % 190);
        const pulse = 2 + Math.floor((Math.sin(time * 2 + index) + 1) * 1.2);
        ctx.fillStyle = index % 3 === 0 ? theme.accent : theme.glow;
        ctx.globalAlpha = 0.12;
        ctx.fillRect(Math.round(x), Math.round(y), pulse, pulse);
      }
    } else {
      const pulse = 0.08 + Math.sin(time * 2.2) * 0.025;
      ctx.fillStyle = theme.glow;
      ctx.globalAlpha = pulse;
      drawPixelDiamond(ctx, 240, 142, 58 + Math.round(Math.sin(time * 1.5) * 3), theme.glow);
      ctx.globalAlpha = 0.22;
      drawDottedRing(ctx, 240, 142, 92 + Math.sin(time * 1.2) * 4, theme.edge, time, 2, 28);
    }
    ctx.restore();
  }

  function drawSprite(ctx, rows, x, y, scale, palette, options = {}) {
    const width = rows[0].length * scale;
    const height = rows.length * scale;
    const startX = Math.round(x - width / 2);
    const startY = Math.round(y - height / 2);
    ctx.save();
    if (options.alpha !== undefined) ctx.globalAlpha = options.alpha;
    if (options.flash) {
      ctx.fillStyle = "#ffffff";
      for (let row = 0; row < rows.length; row += 1) {
        for (let column = 0; column < rows[row].length; column += 1) {
          if (rows[row][column] !== ".") {
            const px = options.flipX ? rows[row].length - 1 - column : column;
            ctx.fillRect(startX + px * scale, startY + row * scale, scale, scale);
          }
        }
      }
      ctx.restore();
      return;
    }
    for (let row = 0; row < rows.length; row += 1) {
      for (let column = 0; column < rows[row].length; column += 1) {
        const key = rows[row][column];
        if (key === ".") continue;
        const px = options.flipX ? rows[row].length - 1 - column : column;
        ctx.fillStyle = palette[key] || "#ffffff";
        ctx.fillRect(startX + px * scale, startY + row * scale, scale, scale);
      }
    }
    ctx.restore();
  }

  function drawPlayer(ctx, player, run, time) {
    const weapon = WEAPONS[run.stats.weaponId];
    const angle = player.aimAngle;
    const moving = player.moving ? 1 : 0;
    const step = Math.sin(time * 13) * moving;
    const bob = Math.round(Math.abs(Math.sin(time * 13)) * moving);
    const flash = player.invuln > 0 && player.dashTime <= 0 && Math.floor(time * 24) % 2 === 0;
    ctx.save();
    ctx.globalAlpha = player.dashTime > 0 ? 0.82 : 1;
    ctx.fillStyle = "rgba(0, 0, 0, 0.46)";
    ctx.fillRect(Math.round(player.x) - 7, Math.round(player.y) + 7, 14, 3);
    ctx.fillRect(Math.round(player.x) - 5, Math.round(player.y) + 10, 10, 2);
    if (player.dashTime > 0) {
      ctx.fillStyle = weapon.color;
      ctx.globalAlpha = 0.2;
      ctx.fillRect(Math.round(player.x - player.dashX * 8) - 5, Math.round(player.y - player.dashY * 8) - 5, 10, 10);
      ctx.globalAlpha = 0.12;
      ctx.fillRect(Math.round(player.x - player.dashX * 15) - 4, Math.round(player.y - player.dashY * 15) - 4, 8, 8);
      ctx.globalAlpha = 0.82;
    }
    const x = Math.round(player.x);
    const y = Math.round(player.y) - bob;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "#122131";
    ctx.fillRect(-3, 4 + Math.round(step * 2), 3, 5);
    ctx.fillRect(1, 4 - Math.round(step * 2), 3, 5);
    ctx.fillStyle = "#07101a";
    ctx.fillRect(-7, 7 + Math.round(step * 2), 5, 2);
    ctx.fillRect(3, 7 - Math.round(step * 2), 5, 2);
    ctx.fillStyle = "#15374b";
    ctx.fillRect(-5, -6, 10, 10);
    ctx.fillStyle = "#0a1825";
    ctx.fillRect(-6, -3, 2, 8);
    ctx.fillRect(4, -3, 2, 8);
    ctx.fillStyle = flash ? "#ffffff" : "#2aa6bd";
    ctx.fillRect(-5, -3, 10, 8);
    ctx.fillStyle = flash ? "#ffffff" : "#71f4ff";
    ctx.fillRect(-4, -4, 8, 2);
    ctx.fillRect(-5, -1, 2, 5);
    ctx.fillRect(3, -1, 2, 5);
    ctx.fillStyle = flash ? "#ffffff" : "#dffcff";
    ctx.fillRect(-3, -7, 6, 6);
    ctx.fillStyle = flash ? "#ffffff" : "#16465d";
    ctx.fillRect(-3, -6, 6, 2);
    const visorX = Math.cos(angle) > 0 ? 1 : -3;
    const visorY = Math.sin(angle) > 0.35 ? 0 : -3;
    ctx.fillStyle = flash ? "#ffffff" : weapon.color;
    ctx.fillRect(visorX, visorY, 2, 2);
    ctx.restore();
    ctx.save();
    ctx.translate(x, y - 1);
    ctx.rotate(angle);
    const gunLength = weapon.id === "rail" ? 15 : weapon.id === "scatter" ? 12 : 11;
    ctx.fillStyle = "#07101a";
    ctx.fillRect(2, -4, gunLength + 2, 7);
    ctx.fillStyle = "#24445a";
    ctx.fillRect(3, -3, gunLength, 5);
    ctx.fillStyle = flash ? "#ffffff" : weapon.color;
    ctx.fillRect(5, -2, gunLength - 2, 2);
    ctx.fillStyle = "#0b1420";
    ctx.fillRect(gunLength + 2, -2, 4, 3);
    ctx.fillStyle = weapon.core;
    ctx.fillRect(gunLength + 3, -2, 1, 2);
    if (player.muzzle > 0) {
      ctx.fillStyle = weapon.core;
      const muzzleX = gunLength + 6;
      ctx.fillRect(muzzleX, -3, 7, 2);
      ctx.fillRect(muzzleX + 2, -5, 3, 2);
      ctx.fillRect(muzzleX + 2, 1, 3, 2);
      ctx.fillStyle = weapon.color;
      ctx.fillRect(muzzleX + 5, -1, 4, 1);
    }
    ctx.restore();
    if (player.shield > 0) {
      const shieldPulse = 0.48 + Math.sin(time * 7) * 0.14;
      ctx.globalAlpha = shieldPulse;
      drawDottedRing(ctx, x, y, 12, "#67efff", time * 2.2, 2, 16, 0.4);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawDrone(ctx, drone, time) {
    const x = Math.round(drone.x);
    const y = Math.round(drone.y);
    const spin = time * 7 + drone.index;
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
    ctx.fillRect(x - 4, y + 4, 8, 2);
    ctx.fillStyle = "#17394b";
    ctx.fillRect(x - 4, y - 3, 8, 6);
    ctx.fillStyle = "#64efff";
    ctx.fillRect(x - 2, y - 4, 4, 8);
    ctx.fillRect(x - 5, y - 2, 10, 4);
    ctx.fillStyle = "#d9fcff";
    ctx.fillRect(x - 1, y - 1, 2, 2);
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(x + Math.round(Math.cos(spin) * 6) - 1, y + Math.round(Math.sin(spin) * 2) - 1, 2, 2);
    ctx.fillRect(x - Math.round(Math.cos(spin) * 6) - 1, y - Math.round(Math.sin(spin) * 2) - 1, 2, 2);
    ctx.restore();
  }

  function enemyPalette(enemy) {
    const config = ENEMIES[enemy.type];
    return { 1: config.dark, 2: config.color, 3: config.light };
  }

  function drawEnemyTelegraph(ctx, enemy, time) {
    if (enemy.dead || enemy.type === "boss") return;
    const config = ENEMIES[enemy.type];
    ctx.save();
    if (enemy.type === "dasher" && enemy.mode === "telegraph") {
      const ratio = 1 - enemy.modeTimer / config.telegraph;
      const dx = Math.cos(enemy.dashAngle);
      const dy = Math.sin(enemy.dashAngle);
      ctx.globalAlpha = 0.22 + ratio * 0.42;
      drawDashedLine(
        ctx,
        enemy.x + dx * 9,
        enemy.y + dy * 9,
        enemy.x + dx * 190,
        enemy.y + dy * 190,
        config.light,
        16,
        2,
        time * 2,
      );
      ctx.fillStyle = config.light;
      const endX = enemy.x + dx * 190;
      const endY = enemy.y + dy * 190;
      ctx.fillRect(Math.round(endX) - 1, Math.round(endY) - 8, 2, 16);
      ctx.fillRect(Math.round(endX) - 8, Math.round(endY) - 1, 16, 2);
    } else if (enemy.type === "sentinel" && enemy.telegraph > 0) {
      const ratio = 1 - enemy.telegraph / 0.42;
      ctx.globalAlpha = 0.2 + ratio * 0.42;
      const dx = Math.cos(enemy.telegraphAngle);
      const dy = Math.sin(enemy.telegraphAngle);
      drawDashedLine(
        ctx,
        enemy.x + dx * 8,
        enemy.y + dy * 8,
        enemy.x + dx * 260,
        enemy.y + dy * 260,
        config.color,
        19,
        1.5,
        time,
      );
      drawDottedRing(ctx, enemy.x, enemy.y, 10 + ratio * 7, config.light, time, 2, 12);
    } else if (enemy.type === "bomber" && enemy.armed) {
      const ratio = CORE.clamp(enemy.fuse / config.fuse, 0, 1);
      const radius = config.blastRadius;
      ctx.globalAlpha = 0.22 + (1 - ratio) * 0.32;
      drawDottedRing(ctx, enemy.x, enemy.y, radius, config.light, time * 0.4, 2, 32, 0.32);
      drawDottedRing(ctx, enemy.x, enemy.y, radius - 8 + Math.round(ratio * 28), config.color, -time, 2, 22);
      ctx.globalAlpha = 0.08 + (1 - ratio) * 0.12;
      ctx.fillStyle = config.color;
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, radius, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawEnemyHealth(ctx, enemy) {
    if (enemy.type === "boss" || enemy.hp >= enemy.maxHp || enemy.dead) return;
    const width = enemy.elite ? 22 : 16;
    const x = Math.round(enemy.x - width / 2);
    const y = Math.round(enemy.y - enemy.radius - (enemy.elite ? 13 : 10));
    ctx.fillStyle = "rgba(0, 0, 0, 0.66)";
    ctx.fillRect(x - 1, y - 1, width + 2, 4);
    ctx.fillStyle = enemy.elite ? "#ffd166" : "#ff5971";
    ctx.fillRect(x, y, Math.ceil(width * CORE.clamp(enemy.hp / enemy.maxHp, 0, 1)), 2);
  }

  function drawEliteMark(ctx, enemy, time) {
    if (!enemy.elite || enemy.dead) return;
    ctx.save();
    ctx.globalAlpha = 0.56 + Math.sin(time * 6) * 0.15;
    drawDottedRing(ctx, enemy.x, enemy.y, enemy.radius + 7, "#ffd166", time, 2, 10, 0.28);
    ctx.fillStyle = "#ffe6a1";
    ctx.fillRect(Math.round(enemy.x) - 1, Math.round(enemy.y - enemy.radius - 17), 2, 5);
    ctx.fillRect(Math.round(enemy.x) - 2, Math.round(enemy.y - enemy.radius - 16), 4, 2);
    ctx.restore();
  }

  function drawEnemy(ctx, enemy, time) {
    if (enemy.type === "boss") {
      drawBoss(ctx, enemy, time);
      return;
    }
    const config = ENEMIES[enemy.type];
    const palette = enemyPalette(enemy);
    const bob = Math.round(Math.sin(time * 5 + enemy.id * 0.7) * 1.2);
    const scale = enemy.elite ? 1.2 : 1;
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.fillRect(Math.round(enemy.x - 6 * scale), Math.round(enemy.y + 6 * scale), Math.round(12 * scale), 3);
    if (enemy.type === "crawler") {
      const frame = SPRITES.crawler[Math.floor(time * 10 + enemy.id) % 2];
      drawSprite(ctx, frame, enemy.x, enemy.y + bob, scale, palette, { flash: enemy.hitFlash > 0 });
    } else if (enemy.type === "sentinel") {
      const frame = SPRITES.sentinel[enemy.telegraph > 0 || Math.floor(time * 4 + enemy.id) % 2 === 0 ? 1 : 0];
      drawSprite(ctx, frame, enemy.x, enemy.y + bob, scale, palette, { flash: enemy.hitFlash > 0 });
    } else if (enemy.type === "dasher") {
      ctx.save();
      ctx.translate(Math.round(enemy.x), Math.round(enemy.y));
      ctx.rotate(enemy.angle || 0);
      if (enemy.mode === "telegraph") {
        ctx.globalAlpha = 0.65 + Math.sin(time * 28) * 0.25;
      }
      drawSprite(ctx, SPRITES.dasher[0], 0, 0, scale, palette, { flash: enemy.hitFlash > 0 });
      ctx.restore();
    } else if (enemy.type === "bomber") {
      const fuseRatio = enemy.armed ? CORE.clamp(enemy.fuse / config.fuse, 0, 1) : 1;
      const pulse = enemy.armed ? (Math.sin(time * 28) > 0 ? 1.12 : 0.92) : 0.94 + Math.sin(time * 5 + enemy.id) * 0.06;
      drawSprite(
        ctx,
        SPRITES.bomber[0],
        enemy.x,
        enemy.y + bob,
        scale * pulse,
        palette,
        { flash: enemy.hitFlash > 0 || (enemy.armed && fuseRatio < 0.4 && Math.floor(time * 20) % 2 === 0) },
      );
    }
    drawEliteMark(ctx, enemy, time);
    drawEnemyHealth(ctx, enemy);
    ctx.restore();
  }

  function drawBoss(ctx, boss, time) {
    const config = ENEMIES.boss;
    const x = Math.round(boss.x);
    const y = Math.round(boss.y);
    const phaseColor = boss.phase === 1 ? "#ff4d9d" : boss.phase === 2 ? "#ff7a5c" : "#ffd166";
    const glowAmount = boss.telegraph ? 0.25 + Math.sin(time * 18) * 0.1 : 0.12;
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.fillRect(x - 24, y + 24, 48, 6);
    ctx.fillStyle = config.dark;
    ctx.globalAlpha = 0.6;
    drawPixelDiamond(ctx, x, y, 44 + Math.round(Math.sin(time * 3) * 2), config.dark);
    ctx.globalAlpha = 1;
    ctx.fillStyle = phaseColor;
    ctx.globalAlpha = glowAmount;
    drawPixelDiamond(ctx, x, y, 39, phaseColor);
    ctx.globalAlpha = 1;
    for (let index = 0; index < 6; index += 1) {
      const angle = time * (0.55 + boss.phase * 0.12) + (index / 6) * TAU;
      const orbit = 33 + Math.sin(time * 2 + index) * 2;
      const blockX = Math.round(x + Math.cos(angle) * orbit);
      const blockY = Math.round(y + Math.sin(angle) * orbit);
      ctx.save();
      ctx.translate(blockX, blockY);
      ctx.rotate(angle);
      ctx.fillStyle = "#150c20";
      ctx.fillRect(-7, -4, 14, 8);
      ctx.fillStyle = config.color;
      ctx.fillRect(-5, -3, 10, 2);
      ctx.fillStyle = phaseColor;
      ctx.fillRect(2, 1, 4, 2);
      ctx.restore();
    }
    ctx.fillStyle = boss.hitFlash > 0 ? "#ffffff" : "#24102e";
    drawPixelDiamond(ctx, x, y, 30, ctx.fillStyle);
    ctx.fillStyle = boss.hitFlash > 0 ? "#ffffff" : config.dark;
    drawPixelDiamond(ctx, x, y, 24, ctx.fillStyle);
    ctx.fillStyle = boss.hitFlash > 0 ? "#ffffff" : phaseColor;
    drawPixelDiamond(ctx, x, y, 17, ctx.fillStyle);
    ctx.fillStyle = boss.hitFlash > 0 ? "#ffffff" : "#fff0f7";
    drawPixelDiamond(ctx, x, y, 10, ctx.fillStyle);
    const pupilX = Math.round(x + Math.cos(boss.aimAngle || 0) * 4);
    const pupilY = Math.round(y + Math.sin(boss.aimAngle || 0) * 4);
    ctx.fillStyle = "#100818";
    ctx.fillRect(pupilX - 3, pupilY - 4, 6, 8);
    ctx.fillRect(pupilX - 4, pupilY - 2, 8, 4);
    ctx.fillStyle = phaseColor;
    ctx.fillRect(pupilX - 1, pupilY - 1, 2, 2);
    if (boss.phase >= 3) {
      ctx.globalAlpha = 0.45 + Math.sin(time * 12) * 0.16;
      drawDottedRing(ctx, x, y, 43, "#ffd166", -time, 2, 28, 0.3);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawBossTelegraph(ctx, boss, time) {
    if (!boss || boss.dead || !boss.telegraph) return;
    const telegraph = boss.telegraph;
    const progress = 1 - telegraph.timer / telegraph.duration;
    const color = "#ff6ca8";
    ctx.save();
    ctx.globalAlpha = 0.24 + progress * 0.48;
    drawDottedRing(ctx, boss.x, boss.y, 36 + progress * 24, color, time * 2, 2, 28, 0.3);
    if (telegraph.type === "aimed") {
      const dx = Math.cos(telegraph.angle);
      const dy = Math.sin(telegraph.angle);
      const spreadSpan = boss.phase === 3 ? 0.44 : boss.phase === 2 ? 0.3 : 0.18;
      for (const spread of [-spreadSpan, 0, spreadSpan]) {
        const angle = telegraph.angle + spread;
        drawDashedLine(
          ctx,
          boss.x + Math.cos(angle) * 30,
          boss.y + Math.sin(angle) * 30,
          boss.x + Math.cos(angle) * 230,
          boss.y + Math.sin(angle) * 230,
          color,
          13,
          2,
          time * 2,
        );
      }
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(boss.x + dx * 30) - 2, Math.round(boss.y + dy * 30) - 2, 4, 4);
    } else if (telegraph.type === "cross") {
      for (let index = 0; index < 4; index += 1) {
        const angle = telegraph.angle + (index / 4) * TAU;
        drawDashedLine(
          ctx,
          boss.x + Math.cos(angle) * 30,
          boss.y + Math.sin(angle) * 30,
          boss.x + Math.cos(angle) * 240,
          boss.y + Math.sin(angle) * 240,
          color,
          14,
          2,
          time * 2,
        );
      }
    } else if (telegraph.type === "summon") {
      for (const marker of telegraph.markers || []) {
        drawDottedRing(ctx, marker.x, marker.y, 14 + progress * 8, "#ffd166", time * 2, 2, 14);
        ctx.fillStyle = "#ffd166";
        ctx.fillRect(Math.round(marker.x) - 1, Math.round(marker.y) - 5, 2, 10);
        ctx.fillRect(Math.round(marker.x) - 5, Math.round(marker.y) - 1, 10, 2);
      }
    }
    ctx.restore();
  }

  function drawSpawner(ctx, spawner, time) {
    const config = ENEMIES[spawner.type];
    const progress = 1 - spawner.timer / spawner.maxTimer;
    const radius = (spawner.type === "boss" ? 28 : 11) + progress * 5;
    ctx.save();
    ctx.globalAlpha = 0.25 + progress * 0.65;
    drawDottedRing(ctx, spawner.x, spawner.y, radius, config.light, time * 3, 2, 18, 0.3);
    drawDottedRing(ctx, spawner.x, spawner.y, Math.max(3, radius * (1 - progress)), config.color, -time * 4, 2, 10);
    ctx.fillStyle = config.light;
    ctx.fillRect(Math.round(spawner.x) - 1, Math.round(spawner.y - radius) - 1, 2, 4);
    ctx.fillRect(Math.round(spawner.x) - 1, Math.round(spawner.y + radius) - 3, 2, 4);
    ctx.fillRect(Math.round(spawner.x - radius) - 1, Math.round(spawner.y) - 1, 4, 2);
    ctx.fillRect(Math.round(spawner.x + radius) - 3, Math.round(spawner.y) - 1, 4, 2);
    ctx.restore();
  }

  function drawPlayerBullet(ctx, bullet) {
    const radius = Math.max(1, Math.round(bullet.radius));
    const speed = Math.hypot(bullet.vx, bullet.vy);
    const trailLength = bullet.trail;
    ctx.save();
    if (trailLength > 0 && speed > 0) {
      const dx = (bullet.vx / speed) * trailLength;
      const dy = (bullet.vy / speed) * trailLength;
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = bullet.color;
      ctx.fillRect(
        Math.round(bullet.x - dx) - radius,
        Math.round(bullet.y - dy) - radius,
        Math.round(dx) + radius * 2,
        Math.round(dy) + radius * 2,
      );
      ctx.globalAlpha = 0.5;
      ctx.fillRect(Math.round(bullet.x - dx * 0.45), Math.round(bullet.y - dy * 0.45), radius * 2, radius * 2);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = bullet.color;
    ctx.fillRect(Math.round(bullet.x) - radius - 1, Math.round(bullet.y) - radius - 1, radius * 2 + 2, radius * 2 + 2);
    ctx.fillStyle = bullet.core || "#ffffff";
    ctx.fillRect(Math.round(bullet.x) - radius, Math.round(bullet.y) - radius, radius * 2, radius * 2);
    if (bullet.crit) {
      ctx.fillStyle = "#ffd166";
      ctx.fillRect(Math.round(bullet.x) - radius - 3, Math.round(bullet.y), radius + 2, 1);
      ctx.fillRect(Math.round(bullet.x) + 1, Math.round(bullet.y), radius + 2, 1);
    }
    ctx.restore();
  }

  function drawEnemyBullet(ctx, bullet, time) {
    const radius = Math.max(2, Math.round(bullet.radius));
    const x = Math.round(bullet.x);
    const y = Math.round(bullet.y);
    ctx.save();
    ctx.fillStyle = "#120610";
    ctx.fillRect(x - radius - 2, y - radius - 1, radius * 2 + 4, radius * 2 + 2);
    ctx.fillRect(x - radius - 1, y - radius - 2, radius * 2 + 2, radius * 2 + 4);
    ctx.fillStyle = bullet.color;
    ctx.fillRect(x - radius - 1, y - radius, radius * 2 + 2, radius * 2);
    ctx.fillRect(x - radius, y - radius - 1, radius * 2, radius * 2 + 2);
    ctx.fillStyle = bullet.core || "#fff1f5";
    const core = Math.max(1, radius - 1);
    ctx.fillRect(x - core, y - core, core * 2, core * 2);
    if (Math.floor(time * 10 + bullet.seed) % 3 === 0) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
    ctx.restore();
  }

  function drawPickup(ctx, pickup, time) {
    const bob = Math.sin(time * 5 + pickup.seed) * 2;
    const x = Math.round(pickup.x);
    const y = Math.round(pickup.y + bob);
    ctx.save();
    ctx.globalAlpha = 0.25 + Math.sin(time * 7) * 0.08;
    drawDottedRing(ctx, pickup.x, pickup.y, 10, "#6fffb0", time * 1.5, 2, 12, 0.35);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#0a2f24";
    ctx.fillRect(x - 6, y - 6, 12, 12);
    ctx.fillStyle = "#6fffb0";
    ctx.fillRect(x - 2, y - 5, 4, 10);
    ctx.fillRect(x - 5, y - 2, 10, 4);
    ctx.fillStyle = "#e1fff0";
    ctx.fillRect(x - 1, y - 3, 2, 6);
    ctx.restore();
  }

  function drawParticle(ctx, particle) {
    const alpha = CORE.clamp(particle.life / Math.max(0.001, particle.maxLife), 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha * (particle.alpha === undefined ? 1 : particle.alpha);
    ctx.fillStyle = particle.color;
    const size = Math.max(1, Math.round(particle.size * (0.55 + alpha * 0.45)));
    ctx.fillRect(Math.round(particle.x - size / 2), Math.round(particle.y - size / 2), size, size);
    if (particle.streak) {
      ctx.fillRect(
        Math.round(particle.x - particle.vx * 0.025) - 1,
        Math.round(particle.y - particle.vy * 0.025) - 1,
        Math.max(1, Math.round(particle.vx * 0.025)),
        Math.max(1, Math.round(particle.vy * 0.025)),
      );
    }
    ctx.restore();
  }

  function drawRing(ctx, ring) {
    const ratio = CORE.clamp(ring.life / ring.maxLife, 0, 1);
    const radius = CORE.lerp(ring.endRadius, ring.startRadius, ratio);
    ctx.save();
    ctx.globalAlpha = Math.min(1, ratio * (ring.alpha || 1));
    drawDottedRing(ctx, ring.x, ring.y, radius, ring.color, ring.time || 0, ring.size || 2, ring.count || 32, 0.24);
    if (ring.fill) {
      ctx.globalAlpha *= 0.12;
      ctx.fillStyle = ring.color;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFloatingText(ctx, item) {
    const ratio = CORE.clamp(item.life / item.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = Math.min(1, ratio * 2.2);
    const y = Math.round(item.y - (1 - ratio) * 18);
    const scale = item.scale || 1;
    ctx.fillStyle = item.color;
    if (/^[A-Z0-9 +.:!\-/]+$/.test(item.text)) {
      drawPixelText(ctx, item.text, item.x, y, {
        color: item.color,
        scale,
        align: "center",
        shadow: "rgba(0, 0, 0, 0.8)",
      });
    } else {
      drawChinese(ctx, item.text, item.x, y, {
        color: item.color,
        size: 9 * scale,
        weight: 800,
        align: "center",
        shadow: "rgba(0, 0, 0, 0.8)",
      });
    }
    ctx.restore();
  }

  function drawHud(ctx, state) {
    const { player, run, wave, waveIndex, totalWaves, time, boss, muted, hardMode } = state;
    ctx.save();
    ctx.fillStyle = "#050a12";
    ctx.fillRect(0, 0, VIEW.w, DATA.HUD_HEIGHT);
    ctx.fillStyle = "#143047";
    ctx.fillRect(0, DATA.HUD_HEIGHT - 2, VIEW.w, 2);
    ctx.fillStyle = "#57f0ff";
    ctx.globalAlpha = 0.7;
    ctx.fillRect(0, DATA.HUD_HEIGHT - 2, 112, 2);
    ctx.fillRect(VIEW.w - 112, DATA.HUD_HEIGHT - 2, 112, 2);
    ctx.globalAlpha = 1;
    drawPixelText(ctx, "HP", 8, 6, { color: COLORS.cyan, scale: 1 });
    const healthRatio = CORE.clamp(player.hp / player.maxHp, 0, 1);
    const healthColor = healthRatio > 0.55 ? "#5fe7a0" : healthRatio > 0.28 ? COLORS.amber : COLORS.red;
    ctx.fillStyle = "#142333";
    ctx.fillRect(23, 5, 86, 8);
    ctx.fillStyle = healthColor;
    ctx.fillRect(24, 6, Math.round(84 * healthRatio), 6);
    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    ctx.fillRect(24, 6, Math.round(84 * healthRatio), 1);
    drawPixelText(ctx, Math.ceil(Math.max(0, player.hp)), 113, 6, { color: "#e7f8ff", scale: 1 });
    if (player.shieldMax > 0) {
      const shieldRatio = CORE.clamp(player.shield / player.shieldMax, 0, 1);
      ctx.fillStyle = "#0d2d3d";
      ctx.fillRect(23, 15, 86, 3);
      ctx.fillStyle = "#61efff";
      ctx.fillRect(23, 15, Math.round(86 * shieldRatio), 3);
    }
    const weapon = WEAPONS[run.stats.weaponId];
    drawPixelText(ctx, weapon.en, 8, 21, { color: weapon.color, scale: 1 });
    if (player.shieldMax > 0) {
      drawPixelText(ctx, `SH ${Math.ceil(player.shield)}`, 69, 21, {
        color: "#61efff",
        scale: 1,
      });
    }
    const waveCode = wave.id === "boss" ? "BOSS" : wave.code;
    drawPixelText(ctx, `${waveCode} ${waveIndex + 1}/${totalWaves}`, 166, 6, {
      color: COLORS.cyan,
      scale: 1,
    });
    drawChinese(ctx, wave.name, 166, 19, { size: 10, color: "#d9eff9", weight: 800 });
    drawPixelText(ctx, CORE.formatTime(time), 263, 6, {
      color: "#9fc1d3",
      scale: 1,
    });
    if (hardMode) {
      drawPixelText(ctx, "OVERCLOCK", 251, 22, { color: COLORS.amber, scale: 1 });
    }
    drawPixelText(ctx, "SCORE", 326, 5, { color: "#64869d", scale: 1 });
    drawPixelText(ctx, CORE.formatScore(run.score), 367, 5, {
      color: "#edfaff",
      scale: 1,
    });
    const multiplier = CORE.clamp(
      1 + Math.floor(run.combo / SCORE.comboStep) * SCORE.comboIncrement,
      1,
      SCORE.maxMultiplier,
    );
    drawPixelText(ctx, `X${multiplier.toFixed(2)}`, 430, 5, {
      color: run.combo > 0 ? COLORS.amber : "#608095",
      scale: 1,
    });
    const dashRatio = player.dashCooldown <= 0 ? 1 : CORE.clamp(1 - player.dashTimer / player.dashCooldown, 0, 1);
    drawPixelText(ctx, "DASH", 326, 16, { color: dashRatio >= 1 ? COLORS.cyan : "#668398", scale: 1 });
    ctx.fillStyle = "#122437";
    ctx.fillRect(359, 17, 54, 4);
    ctx.fillStyle = dashRatio >= 1 ? COLORS.cyan : "#3f89a0";
    ctx.fillRect(359, 17, Math.round(54 * dashRatio), 4);
    const energyRatio = CORE.clamp(player.energy / 100, 0, 1);
    const ready = energyRatio >= 1;
    drawPixelText(ctx, ready ? "EMP!" : "EMP", 326, 26, {
      color: ready ? (Math.floor(time * 6) % 2 ? "#fff0af" : COLORS.amber) : "#668398",
      scale: 1,
    });
    ctx.fillStyle = "#122437";
    ctx.fillRect(359, 27, 54, 4);
    ctx.fillStyle = ready ? COLORS.amber : "#a17a3c";
    ctx.fillRect(359, 27, Math.round(54 * energyRatio), 4);
    if (muted) {
      drawPixelText(ctx, "MUTE", 438, 27, { color: "#566f82", scale: 1 });
    } else {
      ctx.fillStyle = "#405c70";
      ctx.fillRect(461, 26, 2, 2);
      ctx.fillRect(458, 27, 3, 2);
      ctx.fillRect(456, 28, 2, 2);
    }
    if (boss && !boss.dead) {
      const width = 282;
      const x = 99;
      const y = 245;
      const ratio = CORE.clamp(boss.hp / boss.maxHp, 0, 1);
      ctx.fillStyle = "rgba(4, 7, 13, 0.9)";
      ctx.fillRect(x - 8, y - 13, width + 16, 23);
      ctx.fillStyle = "#1f1328";
      ctx.fillRect(x, y, width, 8);
      const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
      gradient.addColorStop(0, "#ff355f");
      gradient.addColorStop(0.55, "#ff4d9d");
      gradient.addColorStop(1, "#ffd166");
      ctx.fillStyle = gradient;
      ctx.fillRect(x + 1, y + 1, Math.round((width - 2) * ratio), 6);
      ctx.fillStyle = "rgba(255, 255, 255, 0.38)";
      ctx.fillRect(x + 1, y + 1, Math.round((width - 2) * ratio), 1);
      ctx.fillStyle = "#09060f";
      for (const threshold of [0.65, 0.3]) {
        ctx.fillRect(Math.round(x + width * threshold), y - 1, 2, 10);
      }
      drawPixelText(ctx, "RIFT MATRIARCH", x, y - 11, { color: "#ffd3e4", scale: 1, shadow: "#07030b" });
      drawPixelText(ctx, `PHASE ${boss.phase}`, x + width, y - 11, {
        color: "#ff9abf",
        scale: 1,
        align: "right",
        shadow: "#07030b",
      });
    }
    if (healthRatio <= 0.28) {
      const pulse = 0.08 + Math.sin(time * 8) * 0.04;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = COLORS.red;
      ctx.fillRect(0, DATA.HUD_HEIGHT, VIEW.w, 5);
      ctx.fillRect(0, VIEW.h - 5, VIEW.w, 5);
      ctx.fillRect(0, DATA.HUD_HEIGHT, 5, VIEW.h - DATA.HUD_HEIGHT);
      ctx.fillRect(VIEW.w - 5, DATA.HUD_HEIGHT, 5, VIEW.h - DATA.HUD_HEIGHT);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawBanner(ctx, banner) {
    if (!banner) return;
    const elapsed = banner.duration - banner.timer;
    const alpha = CORE.clamp(Math.min(elapsed / 0.25, banner.timer / 0.45), 0, 1);
    if (alpha <= 0) return;
    const theme = THEMES[banner.theme] || THEMES.contact;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(3, 7, 13, 0.86)";
    ctx.fillRect(82, 96, 316, 72);
    ctx.fillStyle = theme.edge;
    ctx.fillRect(82, 96, 84, 2);
    ctx.fillRect(314, 166, 84, 2);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(392, 96, 6, 6);
    ctx.fillRect(82, 160, 6, 6);
    drawPixelText(ctx, banner.code, 240, 105, {
      color: theme.edge,
      scale: 2,
      align: "center",
      shadow: "#000000",
    });
    drawChinese(ctx, banner.name, 240, 126, {
      size: 22,
      color: "#f1fbff",
      weight: 900,
      align: "center",
      shadow: "#000000",
    });
    drawChinese(ctx, banner.objective, 240, 153, {
      size: 9,
      color: "#9bb9ca",
      weight: 600,
      align: "center",
    });
    ctx.restore();
  }

  function drawAttractScene(ctx, backgrounds, time) {
    const themeId = "contact";
    const theme = THEMES[themeId];
    ctx.drawImage(backgrounds[themeId], 0, 0);
    drawAmbient(ctx, themeId, theme, time);
    ctx.save();
    ctx.globalAlpha = 0.72;
    const player = {
      x: 240 + Math.cos(time * 0.55) * 108,
      y: 148 + Math.sin(time * 0.72) * 55,
      aimAngle: time * 0.55 + Math.PI / 2,
      moving: true,
      invuln: 0,
      dashTime: 0,
      dashX: 0,
      dashY: 0,
      shield: 0,
      shieldMax: 0,
      muzzle: Math.sin(time * 14) > 0.6 ? 0.04 : 0,
    };
    const run = { stats: { weaponId: "pulse" } };
    drawPlayer(ctx, player, run, time);
    for (let index = 0; index < 4; index += 1) {
      const angle = time * 0.22 + (index / 4) * TAU;
      const fakeEnemy = {
        id: 100 + index,
        type: index % 2 ? "sentinel" : "crawler",
        x: 240 + Math.cos(angle) * 155,
        y: 146 + Math.sin(angle) * 68,
        hp: 20,
        maxHp: 20,
        radius: 6,
        hitFlash: 0,
        elite: false,
        dead: false,
        angle: angle + Math.PI,
      };
      drawEnemy(ctx, fakeEnemy, time);
    }
    ctx.restore();
    ctx.fillStyle = "rgba(2, 6, 12, 0.22)";
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }

  function drawScreenFade(ctx, alpha) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = CORE.clamp(alpha, 0, 1);
    ctx.fillStyle = "#02050a";
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.restore();
  }

  root.PB_RENDER = {
    buildBackground,
    drawAmbient,
    drawPixelText,
    drawChinese,
    drawPlayer,
    drawDrone,
    drawEnemyTelegraph,
    drawEnemy,
    drawBossTelegraph,
    drawSpawner,
    drawPlayerBullet,
    drawEnemyBullet,
    drawPickup,
    drawParticle,
    drawRing,
    drawFloatingText,
    drawHud,
    drawBanner,
    drawAttractScene,
    drawScreenFade,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
