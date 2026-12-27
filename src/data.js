(function attachData(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.PB_DATA = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createData() {
  const VIEW = { w: 480, h: 270 };
  const HUD_HEIGHT = 38;
  const ARENA = { x: 14, y: 42, w: 452, h: 216 };

  const COLORS = {
    ink: "#e8f7ff",
    muted: "#7f9db3",
    cyan: "#57f0ff",
    cyanBright: "#c5fbff",
    blue: "#4ea8ff",
    magenta: "#ff4d9d",
    red: "#ff4e65",
    orange: "#ff9a47",
    amber: "#ffd166",
    green: "#6fffb0",
    purple: "#b47bff",
    panel: "#08111e",
    panelLight: "#102238",
    black: "#03060b",
  };

  const RARITIES = {
    common: { name: "标准", color: "#72b7dc", weight: 10 },
    rare: { name: "稀有", color: "#57f0ff", weight: 6 },
    epic: { name: "超频", color: "#ffd166", weight: 3 },
  };

  const WEAPON_ORDER = ["pulse", "scatter", "rail"];

  const WEAPONS = {
    pulse: {
      id: "pulse",
      order: 1,
      name: "脉冲手炮",
      en: "PULSE",
      role: "均衡 / 持续输出",
      description: "稳定的中距离自动武器，移动射击几乎没有惩罚。",
      detail: "适合第一次行动，也最容易与控制类强化配合。",
      bars: { power: 3, speed: 5, control: 5 },
      damage: 13,
      cooldown: 0.19,
      pellets: 1,
      spread: 0.035,
      speed: 340,
      life: 1.35,
      pierce: 0,
      radius: 1.7,
      knockback: 34,
      trail: 0.024,
      color: "#68f4ff",
      core: "#e5fdff",
      sound: "pulse",
      icon: "▰",
    },
    scatter: {
      id: "scatter",
      order: 2,
      name: "裂变霰弹",
      en: "SCATTER",
      role: "近距 / 爆发清场",
      description: "一次喷射五枚弹丸，贴近目标时能造成极高伤害。",
      detail: "需要主动拉近距离，用冲刺穿过危险区后反击。",
      bars: { power: 5, speed: 2, control: 2 },
      damage: 7,
      cooldown: 0.62,
      pellets: 5,
      spread: 0.27,
      speed: 315,
      life: 0.56,
      pierce: 0,
      radius: 1.65,
      knockback: 72,
      trail: 0.02,
      color: "#ffd166",
      core: "#fff6cf",
      sound: "scatter",
      icon: "✦",
    },
    rail: {
      id: "rail",
      order: 3,
      name: "磁轨长枪",
      en: "RAIL",
      role: "远程 / 直线穿透",
      description: "高伤害穿透武器，一枪可以贯穿整条直线上的敌人。",
      detail: "单发间隔较长，但强化穿甲和反射后成长最明显。",
      bars: { power: 5, speed: 2, control: 4 },
      damage: 36,
      cooldown: 0.74,
      pellets: 1,
      spread: 0.012,
      speed: 680,
      life: 1,
      pierce: 2,
      radius: 1.55,
      knockback: 90,
      trail: 0.042,
      color: "#bd9dff",
      core: "#f2eaff",
      sound: "rail",
      icon: "➤",
    },
  };

  function createRunStats(weaponId) {
    return {
      weaponId,
      damage: 1,
      fireRate: 1,
      projectiles: 0,
      multishotPenalty: 1,
      pierce: 0,
      ricochet: 0,
      explosive: 0,
      critChance: 0.05,
      critMult: 1.8,
      projectileSpeed: 1,
      projectileLife: 1,
      dashCooldown: 1.05,
      dashDamage: 0,
      energyMult: 1,
      healOnKill: 0,
      drones: 0,
      shieldMax: 0,
      empDamage: 80,
      empRadius: 150,
    };
  }

  const UPGRADES = [
    {
      id: "damage",
      name: "超频弹芯",
      en: "OVERCLOCK",
      icon: "×",
      rarity: "common",
      max: 2,
      description: "所有伤害提高 22%。",
      apply(run) {
        run.stats.damage *= 1.22;
      },
    },
    {
      id: "rate",
      name: "扳机伺服",
      en: "TRIGGER SERVO",
      icon: "»",
      rarity: "common",
      max: 2,
      description: "射击速度提高 17%。",
      apply(run) {
        run.stats.fireRate *= 1.17;
      },
    },
    {
      id: "split",
      name: "分裂枪管",
      en: "SPLIT BARREL",
      icon: "Y",
      rarity: "rare",
      max: 2,
      description: "每次射击增加 1 枚弹丸，单发伤害降低 8%。",
      apply(run) {
        run.stats.projectiles += 1;
        run.stats.multishotPenalty *= 0.92;
      },
    },
    {
      id: "pierce",
      name: "钨芯穿甲",
      en: "TUNGSTEN CORE",
      icon: "→",
      rarity: "common",
      max: 2,
      description: "子弹额外穿透 1 个敌人。",
      apply(run) {
        run.stats.pierce += 1;
      },
    },
    {
      id: "ricochet",
      name: "反射涂层",
      en: "RICOCHET",
      icon: "↯",
      rarity: "rare",
      max: 2,
      description: "子弹可以在墙面额外反弹 1 次。",
      apply(run) {
        run.stats.ricochet += 1;
      },
    },
    {
      id: "explosive",
      name: "爆裂弹头",
      en: "HE ROUNDS",
      icon: "✹",
      rarity: "epic",
      max: 2,
      description: "命中引发爆炸；再次选择可扩大范围并提高溅射伤害。",
      apply(run) {
        run.stats.explosive += 1;
      },
    },
    {
      id: "crit",
      name: "弱点扫描",
      en: "WEAK POINT",
      icon: "◎",
      rarity: "common",
      max: 2,
      description: "暴击率提高 12%。暴击造成 1.8 倍伤害。",
      apply(run) {
        run.stats.critChance += 0.12;
      },
    },
    {
      id: "phase",
      name: "相位引擎",
      en: "PHASE ENGINE",
      icon: "◇",
      rarity: "rare",
      max: 2,
      description: "冲刺冷却降低 18%，并让冲刺对穿过的敌人造成 20 伤害。",
      apply(run) {
        run.stats.dashCooldown *= 0.82;
        run.stats.dashDamage += 20;
      },
    },
    {
      id: "recycle",
      name: "回收集成",
      en: "RECLAIM",
      icon: "✚",
      rarity: "common",
      max: 2,
      description: "每次击杀恢复 1.2 点生命。",
      apply(run) {
        run.stats.healOnKill += 1.2;
      },
    },
    {
      id: "shield",
      name: "相位护盾",
      en: "AEGIS",
      icon: "⬡",
      rarity: "rare",
      max: 2,
      description: "获得 25 点护盾，每波开始时自动补满。",
      apply(run, player) {
        run.stats.shieldMax += 25;
        player.shieldMax += 25;
        player.shield = Math.min(player.shieldMax, player.shield + 25);
      },
    },
    {
      id: "drone",
      name: "伴飞无人机",
      en: "WINGMAN",
      icon: "◈",
      rarity: "epic",
      max: 2,
      description: "增加一架自动攻击附近敌人的无人机。",
      apply(run) {
        run.stats.drones += 1;
      },
    },
    {
      id: "emp",
      name: "震爆扩容",
      en: "NOVA CORE",
      icon: "☢",
      rarity: "epic",
      max: 2,
      description: "能量脉冲伤害提高 45，能量获取提高 20%。",
      apply(run) {
        run.stats.empDamage += 45;
        run.stats.energyMult += 0.2;
      },
    },
  ];

  const ENEMIES = {
    crawler: {
      id: "crawler",
      name: "蚀虫",
      en: "CRAWLER",
      role: "追击",
      tip: "单独威胁很低，但会从各个方向包围。",
      hp: 28,
      speed: 66,
      radius: 5.5,
      contact: 10,
      score: 100,
      energy: 7,
      color: "#ff536f",
      dark: "#7d1d3a",
      light: "#ffd166",
    },
    sentinel: {
      id: "sentinel",
      name: "哨兵",
      en: "SENTINEL",
      role: "远程",
      tip: "开火前核心会发亮，保持横向移动即可躲开。",
      hp: 46,
      speed: 44,
      radius: 6,
      contact: 9,
      score: 160,
      energy: 9,
      fireInterval: 1.85,
      bulletSpeed: 158,
      bulletDamage: 9,
      color: "#b47bff",
      dark: "#43206f",
      light: "#f0d4ff",
    },
    dasher: {
      id: "dasher",
      name: "猎犬",
      en: "DASHER",
      role: "冲撞",
      tip: "锁定时出现直线警告，随后向该方向高速冲刺。",
      hp: 42,
      speed: 48,
      radius: 6,
      contact: 16,
      score: 140,
      energy: 8,
      dashSpeed: 320,
      dashTime: 0.38,
      telegraph: 0.55,
      color: "#ff984a",
      dark: "#7e371b",
      light: "#ffe0a6",
    },
    bomber: {
      id: "bomber",
      name: "孢子",
      en: "SPORE",
      role: "自爆",
      tip: "进入倒计时后远离圆形爆炸范围，也可以提前击毁。",
      hp: 38,
      speed: 42,
      radius: 6.5,
      contact: 20,
      score: 150,
      energy: 9,
      fuse: 0.75,
      blastRadius: 44,
      color: "#b6e85b",
      dark: "#4e6d19",
      light: "#f0ffb0",
    },
    boss: {
      id: "boss",
      name: "裂隙母体",
      en: "RIFT MATRIARCH",
      role: "首领",
      tip: "弹幕出现前核心会展开预警环，第三阶段会明显加速。",
      hp: 1250,
      speed: 32,
      radius: 25,
      contact: 14,
      score: 2000,
      energy: 0,
      color: "#ff3d86",
      dark: "#4c1238",
      light: "#ffd3e4",
    },
  };

  const OBSTACLES = [
    { x: 78, y: 78, w: 34, h: 26, kind: "crate" },
    { x: 368, y: 78, w: 34, h: 26, kind: "crate" },
    { x: 78, y: 190, w: 34, h: 26, kind: "crate" },
    { x: 368, y: 190, w: 34, h: 26, kind: "crate" },
    { x: 214, y: 134, w: 52, h: 18, kind: "barrier" },
  ];

  const THEMES = {
    contact: {
      floor: "#08151e",
      floorAlt: "#0c1e2a",
      tile: "#163546",
      wall: "#234b5e",
      edge: "#57dfee",
      accent: "#ffbd55",
      glow: "#4de7ff",
      dust: "#72b8c6",
      danger: "#ff4e65",
      ambient: "rail",
    },
    siege: {
      floor: "#171210",
      floorAlt: "#211813",
      tile: "#3a261d",
      wall: "#573425",
      edge: "#ff974d",
      accent: "#ffe07a",
      glow: "#ff6a32",
      dust: "#e3a06a",
      danger: "#ff553f",
      ambient: "furnace",
    },
    meltdown: {
      floor: "#160d17",
      floorAlt: "#211222",
      tile: "#3a1f3c",
      wall: "#5a2e5d",
      edge: "#ff72b2",
      accent: "#d5ef65",
      glow: "#ff4d9d",
      dust: "#d68dc7",
      danger: "#ff405f",
      ambient: "acid",
    },
    boss: {
      floor: "#100917",
      floorAlt: "#180d22",
      tile: "#2f1b42",
      wall: "#4b2a61",
      edge: "#ff5ca8",
      accent: "#ffd166",
      glow: "#ff3d86",
      dust: "#c187de",
      danger: "#ff365f",
      ambient: "core",
    },
  };

  const WAVES = [
    {
      id: "contact",
      number: 1,
      code: "WAVE 01",
      name: "初次接触",
      objective: "清除敌对信号，校准武器回路",
      theme: "contact",
      groups: [
        { at: 0.7, type: "crawler", count: 5, gap: 0.3 },
        { at: 5.2, type: "sentinel", count: 2, gap: 0.5 },
        { at: 5.6, type: "crawler", count: 3, gap: 0.24 },
        { at: 10.5, type: "crawler", count: 3, gap: 0.26 },
        { at: 10.9, type: "sentinel", count: 2, gap: 0.55 },
        { at: 16.2, type: "crawler", count: 3, gap: 0.24 },
        { at: 16.6, type: "sentinel", count: 2, gap: 0.55 },
      ],
    },
    {
      id: "siege",
      number: 2,
      code: "WAVE 02",
      name: "合围",
      objective: "在高速单位靠近前打断它们的节奏",
      theme: "siege",
      groups: [
        { at: 0.6, type: "crawler", count: 4, gap: 0.28 },
        { at: 4.5, type: "dasher", count: 3, gap: 0.58 },
        { at: 9.1, type: "sentinel", count: 3, gap: 0.5 },
        { at: 9.6, type: "crawler", count: 4, gap: 0.22 },
        { at: 14.8, type: "dasher", count: 3, gap: 0.52 },
        { at: 15.2, type: "crawler", count: 3, gap: 0.24 },
        { at: 20.5, type: "bomber", count: 2, gap: 0.55 },
        { at: 20.9, type: "crawler", count: 3, gap: 0.24 },
      ],
    },
    {
      id: "meltdown",
      number: 3,
      code: "WAVE 03",
      name: "熔毁",
      objective: "突破混合编队，为最终跃迁充能",
      theme: "meltdown",
      groups: [
        { at: 0.6, type: "bomber", count: 2, gap: 0.55 },
        { at: 0.9, type: "crawler", count: 4, gap: 0.24 },
        { at: 7, type: "sentinel", count: 2, gap: 0.55 },
        { at: 7.4, type: "crawler", count: 3, gap: 0.24 },
        { at: 14, type: "dasher", count: 3, gap: 0.52 },
        { at: 14.4, type: "crawler", count: 3, gap: 0.24 },
        { at: 21, type: "bomber", count: 2, gap: 0.6 },
        { at: 21.4, type: "sentinel", count: 1, gap: 0.3, elite: true },
        { at: 21.8, type: "crawler", count: 3, gap: 0.22 },
        { at: 28, type: "dasher", count: 3, gap: 0.52 },
        { at: 28.4, type: "sentinel", count: 2, gap: 0.55 },
        { at: 28.8, type: "crawler", count: 3, gap: 0.24 },
      ],
    },
  ];

  const BOSS_WAVE = {
    id: "boss",
    number: 4,
    code: "FINAL SIGNAL",
    name: "裂隙母体",
    objective: "击破母体，封闭失控的裂隙",
    theme: "boss",
  };

  const SCORE = {
    boss: 2000,
    eliteMultiplier: 2,
    healthVictoryBonus: 8,
    comboWindow: 3,
    comboStep: 5,
    comboIncrement: 0.25,
    maxMultiplier: 3,
  };

  function buildUpgradeChoices(run, random, core) {
    const eligible = UPGRADES.filter((upgrade) => (run.upgradeLevels[upgrade.id] || 0) < upgrade.max);
    return core.chooseWeighted(eligible, 3, {
      random,
      weightOf: (upgrade) => RARITIES[upgrade.rarity].weight,
    });
  }

  return {
    VIEW,
    HUD_HEIGHT,
    ARENA,
    COLORS,
    RARITIES,
    WEAPON_ORDER,
    WEAPONS,
    UPGRADES,
    ENEMIES,
    OBSTACLES,
    THEMES,
    WAVES,
    BOSS_WAVE,
    SCORE,
    createRunStats,
    buildUpgradeChoices,
  };
});
