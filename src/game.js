(function bootNeonBreach() {
  const DATA = window.PB_DATA;
  const CORE = window.PB_CORE;
  const RENDER = window.PB_RENDER;
  const {
    VIEW,
    ARENA,
    COLORS,
    WEAPONS,
    WEAPON_ORDER,
    UPGRADES,
    ENEMIES,
    OBSTACLES,
    THEMES,
    WAVES,
    BOSS_WAVE,
    SCORE,
  } = DATA;
  const TAU = Math.PI * 2;
  const FIXED_STEP = 1 / 60;
  const SAVE_KEY = "neon_breach_save_v1";
  const MAX_ACTIVE_ENEMIES = 16;
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay");
  const audio = new window.PBAudio.AudioEngine();
  ctx.imageSmoothingEnabled = false;

  const backgrounds = {};
  for (const [themeId, theme] of Object.entries(THEMES)) {
    backgrounds[themeId] = RENDER.buildBackground(themeId, theme);
  }

  const DEFAULT_SAVE = {
    version: 1,
    bestScore: 0,
    bestCombo: 0,
    runs: 0,
    wins: 0,
    bestTime: 0,
    muted: false,
    shake: true,
  };

  function safeNumber(value, fallback = 0) {
    return Number.isFinite(Number(value)) ? Number(value) : fallback;
  }

  function loadSave() {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return { ...DEFAULT_SAVE };
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        bestScore: Math.max(0, safeNumber(parsed.bestScore)),
        bestCombo: Math.max(0, safeNumber(parsed.bestCombo)),
        runs: Math.max(0, safeNumber(parsed.runs)),
        wins: Math.max(0, safeNumber(parsed.wins)),
        bestTime: Math.max(0, safeNumber(parsed.bestTime)),
        muted: parsed.muted === true,
        shake: parsed.shake !== false,
      };
    } catch {
      return { ...DEFAULT_SAVE };
    }
  }

  let save = loadSave();
  audio.setMuted(save.muted);
  let audioPromise = null;

  let state = "title";
  let stateTime = 0;
  let titleTime = 0;
  let selectedWeapon = "pulse";
  let hardMode = false;
  let upgradeChoices = [];
  let run = null;
  let player = null;
  let enemies = [];
  let playerBullets = [];
  let enemyBullets = [];
  let particles = [];
  let rings = [];
  let floatingTexts = [];
  let pickups = [];
  let spawners = [];
  let spawnQueue = [];
  let boss = null;
  let bossEnding = false;
  let currentWave = WAVES[0];
  let waveIndex = 0;
  let waveTime = 0;
  let gameTime = 0;
  let themeId = "contact";
  let banner = null;
  let clearPending = false;
  let clearTimer = 0;
  let shake = 0;
  let flash = 0;
  let flashColor = "#ffffff";
  let hitstop = 0;
  let fade = 0;
  let enemyId = 1;
  let result = null;
  let lastTimestamp = performance.now();
  let accumulator = 0;
  let dashRequested = false;
  let empRequested = false;
  let debugAutoPlay = false;
  let debugTimeScale = 1;
  const keys = new Set();
  const mouse = { x: 240, y: 138, down: false };

  function persistSave() {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch {
      return;
    }
  }

  function ensureAudio() {
    if (!audioPromise) {
      audioPromise = audio
        .init()
        .then((ready) => {
          if (ready) {
            audio.setMuted(save.muted);
            syncAudio();
          }
          return ready;
        })
        .catch(() => false);
    }
    return audioPromise;
  }

  function syncAudio() {
    if (!audio.context) return;
    audio.setMuted(save.muted);
    if (state === "playing") {
      audio.setMusicTheme(themeId);
      audio.setMusicPaused(false);
    } else if (state === "paused" || state === "upgrade" || state === "result") {
      audio.setMusicPaused(true);
    } else {
      audio.setMusicTheme("title");
      audio.setMusicPaused(false);
    }
  }

  function showOverlay(html, centered) {
    overlay.innerHTML = html;
    overlay.className = centered ? "overlay overlay-center" : "overlay";
  }

  function hideOverlay() {
    overlay.innerHTML = "";
    overlay.className = "overlay is-hidden";
  }

  function comboMultiplier(currentRun) {
    return CORE.clamp(
      1 + Math.floor(currentRun.combo / SCORE.comboStep) * SCORE.comboIncrement,
      1,
      SCORE.maxMultiplier,
    );
  }

  function upgradeCount(currentRun) {
    if (!currentRun) return 0;
    return Object.values(currentRun.upgradeLevels).reduce((total, level) => total + level, 0);
  }

  function renderTitle() {
    showOverlay(
      `
      <div class="screen screen-title">
        <div class="eyebrow">ORBITAL DEFENSE ARCHIVE // SECTOR 07</div>
        <h1 class="logo">NEON<br><span>BREACH</span></h1>
        <div class="cn-title">霓虹裂隙：零号回廊</div>
        <p class="tagline">选择武器 · 三重波次 · 随机强化 · 击破裂隙母体</p>
        <div class="menu-actions">
          <button class="btn btn-primary" data-action="start">开始行动 [ENTER]</button>
          <button class="btn" data-action="help">操作说明</button>
          <button class="btn" data-action="toggle-mute">${save.muted ? "声音：关闭" : "声音：开启"}</button>
        </div>
        <div class="record-strip">
          <span>最高分<strong>${CORE.formatScore(save.bestScore)}</strong></span>
          <span>行动次数<strong>${String(save.runs).padStart(2, "0")}</strong></span>
          <span>裂隙封锁<strong>${String(save.wins).padStart(2, "0")}</strong></span>
          <span>最高连击<strong>${String(save.bestCombo).padStart(2, "0")}</strong></span>
        </div>
        <div class="micro-note">WASD MOVE · MOUSE AIM / FIRE · SPACE DASH · E EMP · ESC PAUSE</div>
      </div>
      `,
      true,
    );
  }

  function statBars(bars) {
    const labels = { power: "火力", speed: "射速", control: "操控" };
    return Object.entries(bars)
      .map(
        ([key, value]) => `
          <div class="bar-row">
            <span>${labels[key]}</span>
            <span class="bar-track">
              ${[1, 2, 3, 4, 5]
                .map((step) => `<i class="bar-cell ${step <= value ? "is-on" : ""}"></i>`)
                .join("")}
            </span>
          </div>
        `,
      )
      .join("");
  }

  function renderLoadout() {
    if (save.wins <= 0) hardMode = false;
    const cards = WEAPON_ORDER.map((weaponId) => {
      const weapon = WEAPONS[weaponId];
      const selected = weaponId === selectedWeapon;
      return `
        <button
          class="choice-card ${selected ? "is-selected" : ""}"
          style="--card-accent:${weapon.color}"
          data-action="weapon"
          data-id="${weapon.id}"
        >
          <div class="card-top">
            <span>${weapon.en}</span>
            <span class="card-key">${weapon.order}</span>
          </div>
          <div class="card-icon">${weapon.icon}</div>
          <h3>${weapon.name}</h3>
          <div class="en-name">${weapon.role}</div>
          <p>${weapon.description}</p>
          <p class="detail">${weapon.detail}</p>
          <div class="card-footer">
            <div class="bars">${statBars(weapon.bars)}</div>
          </div>
        </button>
      `;
    }).join("");
    const protocol = save.wins > 0
      ? `
        <button class="btn btn-small protocol-toggle ${hardMode ? "is-active" : ""}" data-action="toggle-hard">
          过热协议：${hardMode ? "开启" : "关闭"}
        </button>
      `
      : `<span class="micro-note">首次封闭裂隙后解锁过热协议</span>`;
    showOverlay(
      `
      <div class="screen">
        <div class="screen-header">
          <div>
            <div class="eyebrow">LOADOUT // SELECT PRIMARY</div>
            <h2>选择初始武器</h2>
            <p>三把武器拥有独立手感与强化适配；强化将在每一波结束后三选一。</p>
          </div>
          <div class="header-index">03 / ARSENAL</div>
        </div>
        <div class="weapon-grid">${cards}</div>
        <div class="screen-footer">
          <div class="key-row">
            <span><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> 选择</span>
            <span><kbd>ENTER</kbd> 部署</span>
            <span><kbd>ESC</kbd> 返回</span>
          </div>
          <div class="menu-actions">
            ${protocol}
            <button class="btn" data-action="back-title">返回</button>
            <button class="btn btn-primary" data-action="deploy">确认部署</button>
          </div>
        </div>
      </div>
      `,
      false,
    );
  }

  function renderHelp() {
    const enemyMarks = { crawler: "⌁", sentinel: "◎", dasher: "»", bomber: "✹", boss: "◉" };
    const enemyCards = Object.values(ENEMIES)
      .map(
        (enemy) => `
          <div class="enemy-card" style="--enemy-color:${enemy.color}">
            <div class="enemy-mark">${enemyMarks[enemy.id]}</div>
            <div>
              <strong>${enemy.name} / ${enemy.role}</strong>
              <span>${enemy.tip}</span>
            </div>
          </div>
        `,
      )
      .join("");
    showOverlay(
      `
      <div class="screen">
        <div class="screen-header">
          <div>
            <div class="eyebrow">FIELD MANUAL // PILOT PROTOCOL</div>
            <h2>行动手册</h2>
            <p>优先观察攻击预兆，保持移动，并利用冲刺的无敌帧穿过危险区域。</p>
          </div>
          <div class="header-index">READ BEFORE DEPLOY</div>
        </div>
        <div class="help-layout">
          <div class="info-panel">
            <h3>CONTROLS // 操作</h3>
            <div class="control-list">
              <div class="control-row"><div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div><div>移动，方向键同样可用</div></div>
              <div class="control-row"><div><kbd>鼠标</kbd></div><div>瞄准方向</div></div>
              <div class="control-row"><div><kbd>左键</kbd></div><div>射击，可以按住连发</div></div>
              <div class="control-row"><div><kbd>SPACE</kbd><kbd>SHIFT</kbd></div><div>冲刺，短暂无敌并取消碰撞伤害</div></div>
              <div class="control-row"><div><kbd>E</kbd></div><div>能量满后释放震爆，清除敌方子弹</div></div>
              <div class="control-row"><div><kbd>ESC</kbd><kbd>P</kbd></div><div>暂停或继续行动</div></div>
              <div class="control-row"><div><kbd>M</kbd></div><div>开关全部声音</div></div>
            </div>
            <div class="tip-strip">冲刺可以穿行但不能穿过障碍。被包围时先冲刺拉开距离，不要连续后退到场地边缘。</div>
          </div>
          <div class="info-panel">
            <h3>THREAT ARCHIVE // 敌对图鉴</h3>
            <div class="enemy-list">${enemyCards}</div>
            <div class="tip-strip">每波结束可选择三张强化之一。强化会改变武器行为和生存方式，同一强化最多叠加两层。</div>
          </div>
        </div>
        <div class="screen-footer">
          <span>行动时所有关键攻击都有视觉预兆。</span>
          <button class="btn btn-primary" data-action="back-title">返回标题</button>
        </div>
      </div>
      `,
      false,
    );
  }

  function renderUpgrade() {
    const cards = upgradeChoices
      .map((upgrade, index) => {
        const rarity = DATA.RARITIES[upgrade.rarity];
        const level = run.upgradeLevels[upgrade.id] || 0;
        const pips = Array.from({ length: upgrade.max }, (_, pip) => {
          return `<i class="stack-pip ${pip < level ? "is-on" : ""}"></i>`;
        }).join("");
        return `
          <button
            class="choice-card upgrade-card"
            style="--card-accent:${rarity.color}"
            data-action="upgrade"
            data-id="${upgrade.id}"
          >
            <div class="card-top">
              <span>${upgrade.en}</span>
              <span class="card-key">${index + 1}</span>
            </div>
            <div class="card-icon">${upgrade.icon}</div>
            <h3>${upgrade.name}</h3>
            <div class="en-name">
              <span class="rarity">${rarity.name}</span>
              <span class="stack-pips">${pips}</span>
            </div>
            <p>${upgrade.description}</p>
            <div class="card-footer">
              <span class="control-hint">按 <kbd>${index + 1}</kbd> 立即选择</span>
              <span>${level}/${upgrade.max}</span>
            </div>
          </button>
        `;
      })
      .join("");
    showOverlay(
      `
      <div class="screen">
        <div class="screen-header">
          <div>
            <div class="eyebrow">${currentWave.code} CLEARED // BUILD 0${upgradeCount(run) + 1}</div>
            <h2>选择战斗强化</h2>
            <p>只能选择一项。重复选择同一强化可提升效果，但无法超过两层。</p>
          </div>
          <div class="header-index">${upgradeCount(run)} / 6 MODULES</div>
        </div>
        <div class="upgrade-grid">${cards}</div>
        <div class="screen-footer">
          <span>当前武器：${WEAPONS[run.stats.weaponId].name}</span>
          <span><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> 选择强化</span>
        </div>
      </div>
      `,
      false,
    );
  }

  function renderPause() {
    showOverlay(
      `
      <section class="modal-panel pause-panel">
        <div class="eyebrow">ACTION SUSPENDED</div>
        <h2>行动暂停</h2>
        <p>战斗模拟已完全冻结。你可以调整设置或重新开始本次行动。</p>
        <div class="pause-stats">
          <span>SCORE <strong>${CORE.formatScore(run.score)}</strong></span>
          <span>KILLS <strong>${run.kills}</strong></span>
          <span>TIME <strong>${CORE.formatTime(run.time)}</strong></span>
          <span>BUILD <strong>${upgradeCount(run)}/6</strong></span>
        </div>
        <div class="menu-actions">
          <button class="btn btn-primary" data-action="resume">继续行动</button>
          <button class="btn" data-action="restart">重新开始</button>
          <button class="btn" data-action="toggle-mute">${save.muted ? "声音：关闭" : "声音：开启"}</button>
          <button class="btn" data-action="toggle-shake">${save.shake ? "震动：开启" : "震动：关闭"}</button>
          <button class="btn btn-danger" data-action="pause-title">返回标题</button>
        </div>
        <div class="micro-note">ESC 继续 · M 静音 · 返回标题将放弃当前行动</div>
      </section>
      `,
      true,
    );
  }

  function renderResult() {
    const weapon = WEAPONS[result.weaponId];
    const color = result.victory ? "#6fffb0" : "#ff5b72";
    const title = result.victory ? "SECTOR CLEARED" : "SIGNAL LOST";
    const subtitle = result.victory
      ? "裂隙母体已被击破，零号回廊暂时恢复稳定。"
      : `行动终止于${currentWave.name}${boss && !boss.dead ? "，裂隙母体仍在活动。" : "。"}`;
    const buildChips = [
      `<span class="build-chip" style="--card-accent:${weapon.color}">武器 <b>${weapon.name}</b></span>`,
      ...Object.entries(result.upgradeLevels)
        .filter(([, level]) => level > 0)
        .map(([id, level]) => {
          const upgrade = UPGRADES.find((item) => item.id === id);
          return `<span class="build-chip">${upgrade.name}<b>×${level}</b></span>`;
        }),
    ].join("");
    showOverlay(
      `
      <section class="modal-panel result-panel" style="--result-color:${color}">
        <div class="result-kicker">${result.victory ? "MISSION COMPLETE // RIFT SEALED" : "MISSION FAILED // PILOT DOWN"}</div>
        <h1 class="result-title">${title}</h1>
        <p class="result-subtitle">${subtitle}</p>
        ${result.newBest ? `<div class="new-record">NEW PERSONAL BEST</div>` : ""}
        <div class="result-stats">
          <div class="result-stat"><span>SCORE</span><strong>${CORE.formatScore(result.score)}</strong></div>
          <div class="result-stat"><span>KILLS</span><strong>${result.kills}</strong></div>
          <div class="result-stat"><span>TIME</span><strong>${CORE.formatTime(result.time)}</strong></div>
          <div class="result-stat"><span>MAX COMBO</span><strong>${result.maxCombo}</strong></div>
        </div>
        <div class="build-list">${buildChips}</div>
        <p class="micro-note">封锁进度 ${result.wavesCleared}/4${result.hardMode ? " · 过热协议" : ""}${result.victory ? ` · 生命奖励 +${result.victoryBonus}` : ""}</p>
        <div class="menu-actions">
          <button class="btn btn-primary" data-action="again">再次行动 [ENTER]</button>
          <button class="btn" data-action="title">返回标题 [ESC]</button>
        </div>
      </section>
      `,
      true,
    );
  }

  function refreshCurrentOverlay() {
    if (state === "title") renderTitle();
    else if (state === "loadout") renderLoadout();
    else if (state === "help") renderHelp();
    else if (state === "upgrade") renderUpgrade();
    else if (state === "paused") renderPause();
    else if (state === "result") renderResult();
  }

  function showTitle() {
    state = "title";
    stateTime = 0;
    run = null;
    player = null;
    enemies = [];
    playerBullets = [];
    enemyBullets = [];
    particles = [];
    rings = [];
    floatingTexts = [];
    pickups = [];
    spawners = [];
    spawnQueue = [];
    boss = null;
    banner = null;
    clearPending = false;
    result = null;
    keys.clear();
    mouse.down = false;
    renderTitle();
    syncAudio();
  }

  function showLoadout() {
    state = "loadout";
    stateTime = 0;
    keys.clear();
    mouse.down = false;
    if (!WEAPONS[selectedWeapon]) selectedWeapon = "pulse";
    renderLoadout();
    syncAudio();
  }

  function showHelp() {
    state = "help";
    stateTime = 0;
    keys.clear();
    mouse.down = false;
    renderHelp();
    syncAudio();
  }

  function selectWeapon(weaponId) {
    if (!WEAPONS[weaponId]) return;
    selectedWeapon = weaponId;
    audio.play("select");
    renderLoadout();
  }

  function createPlayer() {
    return {
      x: 240,
      y: 180,
      r: 5.5,
      hp: 100,
      maxHp: 100,
      shield: 0,
      shieldMax: 0,
      energy: 0,
      invuln: 1.4,
      fireTimer: 0,
      aimAngle: -Math.PI / 2,
      moving: false,
      muzzle: 0,
      dashTime: 0,
      dashDuration: 0.16,
      dashTimer: 0,
      dashCooldown: 1.05,
      dashX: 0,
      dashY: 1,
      dashHitIds: new Set(),
      kx: 0,
      ky: 0,
      drones: [],
    };
  }

  function startRun(weaponId = selectedWeapon, hardOverride) {
    if (!WEAPONS[weaponId]) weaponId = "pulse";
    selectedWeapon = weaponId;
    const useHard = hardOverride === undefined ? hardMode && save.wins > 0 : Boolean(hardOverride);
    hardMode = useHard;
    run = {
      stats: DATA.createRunStats(weaponId),
      upgradeLevels: {},
      score: 0,
      kills: 0,
      time: 0,
      combo: 0,
      comboMax: 0,
      comboTimer: 0,
      wavesCleared: 0,
      hard: useHard,
      victoryBonus: 0,
    };
    player = createPlayer();
    player.dashCooldown = run.stats.dashCooldown;
    result = null;
    enemyId = 1;
    gameTime = 0;
    stateTime = 0;
    accumulator = 0;
    audio.play("start");
    beginWave(0);
  }

  function buildSpawnQueue(index) {
    if (index >= WAVES.length) {
      return [{ at: 0.85, type: "boss", elite: false }];
    }
    const wave = WAVES[index];
    const queue = [];
    for (const group of wave.groups) {
      for (let indexInGroup = 0; indexInGroup < group.count; indexInGroup += 1) {
        queue.push({
          at: group.at + indexInGroup * group.gap,
          type: group.type,
          elite: Boolean(group.elite && indexInGroup === 0),
        });
      }
    }
    return queue.sort((left, right) => left.at - right.at);
  }

  function beginWave(index) {
    waveIndex = index;
    currentWave = index < WAVES.length ? WAVES[index] : BOSS_WAVE;
    themeId = currentWave.theme;
    waveTime = 0;
    spawnQueue = buildSpawnQueue(index);
    enemies = [];
    playerBullets = [];
    enemyBullets = [];
    particles = [];
    rings = [];
    floatingTexts = [];
    pickups = [];
    spawners = [];
    boss = null;
    bossEnding = false;
    clearPending = false;
    clearTimer = 0;
    shake = 0;
    flash = 0;
    hitstop = 0;
    fade = 1;
    dashRequested = false;
    empRequested = false;
    mouse.down = false;
    keys.clear();
    banner = {
      code: currentWave.code,
      name: currentWave.name,
      objective: currentWave.objective,
      theme: themeId,
      timer: 2.9,
      duration: 2.9,
    };
    player.x = 240;
    player.y = 184;
    player.invuln = 1.45;
    player.fireTimer = 0.12;
    player.dashTime = 0;
    player.dashTimer = 0;
    player.dashCooldown = run.stats.dashCooldown;
    player.kx = 0;
    player.ky = 0;
    player.shield = run.stats.shieldMax;
    player.shieldMax = run.stats.shieldMax;
    player.drones = Array.from({ length: run.stats.drones }, (_, droneIndex) => ({
      index: droneIndex,
      x: player.x + Math.cos((droneIndex / Math.max(1, run.stats.drones)) * TAU) * 25,
      y: player.y + Math.sin((droneIndex / Math.max(1, run.stats.drones)) * TAU) * 25,
      fireTimer: 0.35 + droneIndex * 0.2,
    }));
    state = "playing";
    hideOverlay();
    syncAudio();
  }

  function pauseGame() {
    if (state !== "playing") return;
    state = "paused";
    stateTime = 0;
    keys.clear();
    mouse.down = false;
    dashRequested = false;
    empRequested = false;
    renderPause();
    syncAudio();
  }

  function resumeGame() {
    if (state !== "paused") return;
    state = "playing";
    hideOverlay();
    accumulator = 0;
    syncAudio();
  }

  function showUpgrade() {
    state = "upgrade";
    stateTime = 0;
    clearPending = false;
    banner = null;
    keys.clear();
    mouse.down = false;
    upgradeChoices = DATA.buildUpgradeChoices(run, Math.random, CORE);
    renderUpgrade();
    syncAudio();
    audio.play("upgrade");
  }

  function pickUpgrade(upgradeId) {
    if (state !== "upgrade") return;
    const upgrade = upgradeChoices.find((item) => item.id === upgradeId);
    if (!upgrade) return;
    run.upgradeLevels[upgrade.id] = (run.upgradeLevels[upgrade.id] || 0) + 1;
    upgrade.apply(run, player);
    player.dashCooldown = run.stats.dashCooldown;
    audio.play("upgrade");
    beginWave(waveIndex + 1);
  }

  function endRun(victory) {
    if (state === "result") return;
    if (victory) {
      run.victoryBonus = Math.round(player.hp * SCORE.healthVictoryBonus + player.shield * 4);
      run.score += run.victoryBonus;
      run.wavesCleared = 4;
    }
    const previousBest = save.bestScore;
    save.runs += 1;
    if (victory) {
      save.wins += 1;
      if (save.bestTime === 0 || run.time < save.bestTime) save.bestTime = run.time;
    }
    save.bestScore = Math.max(save.bestScore, run.score);
    save.bestCombo = Math.max(save.bestCombo, run.comboMax);
    persistSave();
    result = {
      victory,
      score: run.score,
      kills: run.kills,
      time: run.time,
      maxCombo: run.comboMax,
      weaponId: run.stats.weaponId,
      upgradeLevels: { ...run.upgradeLevels },
      wavesCleared: victory ? 4 : run.wavesCleared,
      hardMode: run.hard,
      newBest: run.score > previousBest,
      victoryBonus: run.victoryBonus,
    };
    state = "result";
    stateTime = 0;
    clearPending = false;
    bossEnding = false;
    keys.clear();
    mouse.down = false;
    renderResult();
    syncAudio();
    audio.play(victory ? "victory" : "defeat");
  }

  function toggleMute() {
    if (!save.muted) audio.play("ui");
    save.muted = !save.muted;
    audio.setMuted(save.muted);
    persistSave();
    if (!save.muted) audio.play("ui");
    refreshCurrentOverlay();
  }

  function toggleShake() {
    save.shake = !save.shake;
    if (!save.shake) shake = 0;
    persistSave();
    audio.play("ui");
    refreshCurrentOverlay();
  }

  function handleAction(action, target) {
    ensureAudio();
    if (action === "toggle-mute") {
      toggleMute();
      return;
    }
    if (action === "toggle-shake") {
      toggleShake();
      return;
    }
    audio.play("ui");
    if (action === "start") {
      showLoadout();
    } else if (action === "help") {
      showHelp();
    } else if (action === "back-title" || action === "title") {
      showTitle();
    } else if (action === "weapon") {
      selectWeapon(target.dataset.id);
    } else if (action === "toggle-hard") {
      if (save.wins > 0) {
        hardMode = !hardMode;
        audio.play("select");
        renderLoadout();
      }
    } else if (action === "deploy") {
      startRun(selectedWeapon);
    } else if (action === "upgrade") {
      pickUpgrade(target.dataset.id);
    } else if (action === "resume") {
      resumeGame();
    } else if (action === "restart") {
      startRun(run.stats.weaponId, run.hard);
    } else if (action === "pause-title") {
      showTitle();
    } else if (action === "again") {
      showLoadout();
    }
  }

  overlay.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (!target) {
      ensureAudio();
      return;
    }
    handleAction(target.dataset.action, target);
  });

  function updateMousePosition(event) {
    const bounds = canvas.getBoundingClientRect();
    mouse.x = CORE.clamp(((event.clientX - bounds.left) / bounds.width) * VIEW.w, 0, VIEW.w);
    mouse.y = CORE.clamp(((event.clientY - bounds.top) / bounds.height) * VIEW.h, 0, VIEW.h);
  }

  canvas.addEventListener("pointermove", updateMousePosition);
  canvas.addEventListener("pointerdown", (event) => {
    ensureAudio();
    updateMousePosition(event);
    if (state !== "playing") return;
    if (event.button === 0) mouse.down = true;
    if (event.button === 2) dashRequested = true;
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  window.addEventListener("pointerup", (event) => {
    if (event.button === 0) mouse.down = false;
  });

  function handleKeyDown(event) {
    const code = event.code;
    if (state === "playing" && ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) {
      event.preventDefault();
    }
    if (code === "KeyM" && !event.repeat) {
      ensureAudio();
      toggleMute();
      return;
    }
    ensureAudio();
    if (event.repeat) return;
    if (state === "title") {
      if (code === "Enter" || code === "NumpadEnter") showLoadout();
      return;
    }
    if (state === "help") {
      if (code === "Escape" || code === "Enter" || code === "Backspace") showTitle();
      return;
    }
    if (state === "loadout") {
      const index = ["Digit1", "Digit2", "Digit3"].indexOf(code);
      if (index >= 0) selectWeapon(WEAPON_ORDER[index]);
      else if (code === "Enter" || code === "NumpadEnter") startRun(selectedWeapon);
      else if (code === "Escape") showTitle();
      return;
    }
    if (state === "upgrade") {
      const index = ["Digit1", "Digit2", "Digit3"].indexOf(code);
      if (index >= 0 && upgradeChoices[index]) pickUpgrade(upgradeChoices[index].id);
      return;
    }
    if (state === "paused") {
      if (code === "Escape" || code === "KeyP" || code === "Enter") resumeGame();
      return;
    }
    if (state === "result") {
      if (code === "Enter" || code === "NumpadEnter") showLoadout();
      else if (code === "Escape") showTitle();
      return;
    }
    if (state === "playing") {
      if (code === "Escape" || code === "KeyP") {
        pauseGame();
      } else if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") {
        dashRequested = true;
      } else if (code === "KeyE") {
        empRequested = true;
      } else {
        keys.add(code);
      }
    }
  }

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", (event) => keys.delete(event.code));
  window.addEventListener("blur", () => {
    keys.clear();
    mouse.down = false;
    if (state === "playing") pauseGame();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "playing") pauseGame();
  });

  function addParticle(particle) {
    if (particles.length > 520) particles.shift();
    particles.push({
      x: particle.x,
      y: particle.y,
      vx: particle.vx || 0,
      vy: particle.vy || 0,
      life: particle.life || 0.3,
      maxLife: particle.life || 0.3,
      size: particle.size || 2,
      color: particle.color || COLORS.cyan,
      drag: particle.drag === undefined ? 3 : particle.drag,
      gravity: particle.gravity || 0,
      alpha: particle.alpha === undefined ? 1 : particle.alpha,
      streak: Boolean(particle.streak),
    });
  }

  function burst(x, y, count, color, options = {}) {
    const speed = options.speed || 90;
    const baseAngle = options.angle === undefined ? 0 : options.angle;
    const spread = options.spread === undefined ? TAU : options.spread;
    for (let index = 0; index < count; index += 1) {
      const angle = baseAngle + CORE.randomRange(-spread / 2, spread / 2);
      const velocity = speed * CORE.randomRange(options.minFactor || 0.25, 1);
      addParticle({
        x: x + CORE.randomRange(-2, 2),
        y: y + CORE.randomRange(-2, 2),
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life: CORE.randomRange((options.life || 0.38) * 0.45, options.life || 0.38),
        size: options.size || 2,
        color: Array.isArray(color) ? color[index % color.length] : color,
        drag: options.drag === undefined ? 3.4 : options.drag,
        gravity: options.gravity || 0,
        alpha: options.alpha,
        streak: options.streak,
      });
    }
  }

  function addRing(x, y, startRadius, endRadius, life, color, options = {}) {
    if (rings.length > 40) rings.shift();
    rings.push({
      x,
      y,
      startRadius,
      endRadius,
      life,
      maxLife: life,
      color,
      time: Math.random() * 4,
      size: options.size || 2,
      count: options.count || 32,
      fill: Boolean(options.fill),
      alpha: options.alpha === undefined ? 1 : options.alpha,
    });
  }

  function addText(x, y, text, color = COLORS.ink, scale = 1, life = 0.68) {
    if (floatingTexts.length > 80) floatingTexts.shift();
    floatingTexts.push({
      x: CORE.clamp(x, 22, VIEW.w - 22),
      y: CORE.clamp(y, ARENA.y + 8, ARENA.y + ARENA.h - 8),
      text: String(text),
      color,
      scale,
      life,
      maxLife: life,
    });
  }

  function addShake(amount) {
    if (!save.shake) return;
    shake = Math.max(shake, amount);
  }

  function addFlash(amount, color) {
    flash = Math.max(flash, amount);
    flashColor = color || "#ffffff";
  }

  function gainEnergy(amount) {
    if (!player || state !== "playing") return;
    const before = player.energy;
    player.energy = CORE.clamp(player.energy + amount * run.stats.energyMult, 0, 100);
    if (before < 100 && player.energy >= 100) {
      audio.play("ready");
      addText(player.x, player.y - 20, "EMP READY", COLORS.amber, 1, 1);
      addRing(player.x, player.y, 8, 30, 0.45, COLORS.amber, { count: 18 });
      addFlash(0.1, COLORS.amber);
    }
  }

  function movementVector() {
    let x = 0;
    let y = 0;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) x -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) x += 1;
    if (keys.has("KeyW") || keys.has("ArrowUp")) y -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) y += 1;
    return CORE.normalize(x, y);
  }

  function tryDash(input) {
    if (player.dashTimer > 0 || player.dashTime > 0) return false;
    let direction = input.length > 0 ? input : CORE.normalize(Math.cos(player.aimAngle), Math.sin(player.aimAngle));
    player.dashX = direction.x;
    player.dashY = direction.y;
    player.dashTime = player.dashDuration;
    player.dashCooldown = Math.max(0.3, run.stats.dashCooldown);
    player.dashTimer = player.dashCooldown;
    player.invuln = Math.max(player.invuln, 0.3);
    player.dashHitIds = new Set();
    audio.play("dash");
    addShake(1.8);
    burst(player.x, player.y, 8, ["#57f0ff", "#d7fdff"], {
      speed: 75,
      angle: Math.atan2(-player.dashY, -player.dashX),
      spread: 1.1,
      life: 0.26,
      size: 2,
    });
    return true;
  }

  function fireWeapon() {
    const weapon = WEAPONS[run.stats.weaponId];
    const stats = run.stats;
    const pelletCount = weapon.pellets + stats.projectiles;
    const muzzleX = player.x + Math.cos(player.aimAngle) * 13;
    const muzzleY = player.y + Math.sin(player.aimAngle) * 13;
    for (let index = 0; index < pelletCount; index += 1) {
      let offset = 0;
      if (pelletCount > 1) {
        offset = CORE.lerp(-weapon.spread, weapon.spread, index / (pelletCount - 1));
      } else {
        offset = CORE.randomRange(-weapon.spread, weapon.spread);
      }
      const angle = player.aimAngle + offset;
      const speed = weapon.speed * stats.projectileSpeed;
      playerBullets.push({
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: weapon.radius,
        damageBase: weapon.damage,
        knockback: weapon.knockback,
        pierce: weapon.pierce + stats.pierce,
        bounces: stats.ricochet,
        explosive: stats.explosive,
        life: weapon.life * stats.projectileLife,
        color: weapon.color,
        core: weapon.core,
        trail: weapon.trail,
        hitIds: new Set(),
        dead: false,
        weaponId: weapon.id,
      });
    }
    player.fireTimer = weapon.cooldown / stats.fireRate;
    player.muzzle = 0.055;
    addShake(weapon.id === "rail" ? 1.2 : weapon.id === "scatter" ? 0.8 : 0.25);
    burst(muzzleX, muzzleY, weapon.id === "scatter" ? 6 : 3, [weapon.color, weapon.core], {
      speed: 90,
      angle: player.aimAngle,
      spread: weapon.id === "scatter" ? 0.7 : 0.3,
      life: 0.18,
      size: 1.5,
      drag: 5,
    });
    audio.play(weapon.sound);
  }

  function activateEmp() {
    if (player.energy < 100) return;
    player.energy = 0;
    player.invuln = Math.max(player.invuln, 0.38);
    const radius = run.stats.empRadius;
    const targets = enemies.slice();
    for (const bullet of enemyBullets) {
      if (bullet.dead) continue;
      addParticle({
        x: bullet.x,
        y: bullet.y,
        vx: bullet.vx * 0.08,
        vy: bullet.vy * 0.08,
        life: 0.28,
        size: 2,
        color: COLORS.amber,
      });
      bullet.dead = true;
    }
    enemyBullets = [];
    addRing(player.x, player.y, 14, radius, 0.5, "#ffe27a", { size: 3, count: 56, fill: true });
    addRing(player.x, player.y, 8, radius * 0.82, 0.36, "#57f0ff", { size: 2, count: 40 });
    addFlash(0.34, "#c9fbff");
    addShake(9);
    hitstop = Math.max(hitstop, 0.07);
    audio.play("emp");
    addText(player.x, player.y - 20, "EMP", COLORS.amber, 2, 0.9);
    for (const enemy of targets) {
      if (enemy.dead) continue;
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      if (Math.hypot(dx, dy) > radius + enemy.r) continue;
      const direction = CORE.normalize(dx, dy);
      damageEnemy(enemy, run.stats.empDamage * run.stats.damage, {
        final: true,
        source: "emp",
        knockX: direction.x * 180,
        knockY: direction.y * 180,
      });
    }
    burst(player.x, player.y, 28, ["#ffe27a", "#57f0ff", "#ffffff"], {
      speed: 260,
      life: 0.46,
      size: 2,
      drag: 5,
      streak: true,
    });
  }

  function updateAutopilot() {
    for (const code of ["KeyW", "KeyA", "KeyS", "KeyD"]) keys.delete(code);
    const target = nearestEnemy(player.x, player.y, 620);
    const orbitX = 240 + Math.cos(gameTime * 0.62) * 142;
    const orbitY = 132 + Math.sin(gameTime * 0.62) * 68;
    const toOrbit = CORE.normalize(orbitX - player.x, orbitY - player.y);
    let moveX = toOrbit.x * 0.52;
    let moveY = toOrbit.y * 0.52;
    let closestDistance = Infinity;
    for (const enemy of enemies) {
      if (enemy.dead) continue;
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const dangerDistance = Math.hypot(dx, dy);
      if (enemy === target) closestDistance = dangerDistance;
      const dangerRadius = enemy.r + 68;
      if (dangerDistance < dangerRadius && dangerDistance > 0.01) {
        const force = ((dangerRadius - dangerDistance) / dangerRadius) * 2.1;
        moveX += (dx / dangerDistance) * force;
        moveY += (dy / dangerDistance) * force;
      }
    }
    const movement = CORE.normalize(moveX, moveY);
    if (movement.x > 0.22) keys.add("KeyD");
    if (movement.x < -0.22) keys.add("KeyA");
    if (movement.y > 0.22) keys.add("KeyS");
    if (movement.y < -0.22) keys.add("KeyW");
    if (target) {
      mouse.x = target.x;
      mouse.y = target.y;
      mouse.down = true;
    } else {
      mouse.down = false;
    }
    const bulletNear =
      enemyBullets.some(
        (bullet) => !bullet.dead && CORE.distance(bullet.x, bullet.y, player.x, player.y) < 23,
      ) || closestDistance < 27;
    if (bulletNear && player.dashTimer <= 0 && player.dashTime <= 0) dashRequested = true;
    const enemiesNear = enemies.filter(
      (enemy) => !enemy.dead && CORE.distance(enemy.x, enemy.y, player.x, player.y) < 145,
    ).length;
    const bulletsNear = enemyBullets.filter(
      (bullet) => !bullet.dead && CORE.distance(bullet.x, bullet.y, player.x, player.y) < 150,
    ).length;
    if (player.energy >= 100 && (enemiesNear >= 3 || bulletsNear >= 5 || closestDistance < 58)) {
      empRequested = true;
    }
  }

  function updatePlayer(dt) {
    if (debugAutoPlay) updateAutopilot();
    const input = movementVector();
    player.aimAngle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    player.moving = input.length > 0;
    player.invuln = Math.max(0, player.invuln - dt);
    player.muzzle = Math.max(0, player.muzzle - dt);
    player.fireTimer -= dt;
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    if (dashRequested) {
      dashRequested = false;
      tryDash(input);
    }
    if (empRequested) {
      empRequested = false;
      activateEmp();
      if (state !== "playing") return;
    }
    if (player.dashTime > 0) {
      player.dashTime = Math.max(0, player.dashTime - dt);
      CORE.moveCircle(
        player,
        player.dashX * 500 * dt,
        player.dashY * 500 * dt,
        player.r,
        OBSTACLES,
        ARENA,
      );
      if (run.stats.dashDamage > 0) {
        for (const enemy of enemies.slice()) {
          if (enemy.dead || player.dashHitIds.has(enemy.id)) continue;
          if (CORE.distance(player.x, player.y, enemy.x, enemy.y) > enemy.r + 8) continue;
          player.dashHitIds.add(enemy.id);
          const direction = CORE.normalize(enemy.x - player.x, enemy.y - player.y);
          damageEnemy(enemy, run.stats.dashDamage * run.stats.damage, {
            final: true,
            source: "dash",
            knockX: direction.x * 90,
            knockY: direction.y * 90,
          });
        }
      }
      addParticle({
        x: player.x - player.dashX * 5,
        y: player.y - player.dashY * 5,
        vx: -player.dashX * 24,
        vy: -player.dashY * 24,
        life: 0.19,
        size: 4,
        color: "#57f0ff",
        drag: 3,
        alpha: 0.55,
      });
    } else {
      CORE.moveCircle(
        player,
        input.x * 118 * dt + player.kx * dt,
        input.y * 118 * dt + player.ky * dt,
        player.r,
        OBSTACLES,
        ARENA,
      );
    }
    const damping = Math.exp(-10 * dt);
    player.kx *= damping;
    player.ky *= damping;
    if (mouse.down && player.fireTimer <= 0) fireWeapon();
  }

  function nearestEnemy(x, y, maximumDistance) {
    let closest = null;
    let closestDistance = maximumDistance;
    for (const enemy of enemies) {
      if (enemy.dead) continue;
      const currentDistance = CORE.distance(x, y, enemy.x, enemy.y);
      if (currentDistance < closestDistance) {
        closest = enemy;
        closestDistance = currentDistance;
      }
    }
    return closest;
  }

  function updateDrones(dt) {
    const count = run.stats.drones;
    while (player.drones.length < count) {
      player.drones.push({
        index: player.drones.length,
        x: player.x,
        y: player.y - 20,
        fireTimer: 0.4 + player.drones.length * 0.18,
      });
    }
    if (player.drones.length > count) player.drones.length = count;
    for (const drone of player.drones) {
      const angle = gameTime * 2.35 + drone.index * Math.PI;
      const radius = 23 + drone.index * 6;
      drone.x = player.x + Math.cos(angle) * radius;
      drone.y = player.y + Math.sin(angle) * radius * 0.72 - 2;
      drone.fireTimer -= dt;
      if (drone.fireTimer > 0) continue;
      const target = nearestEnemy(drone.x, drone.y, 205);
      if (!target) {
        drone.fireTimer = 0.12;
        continue;
      }
      const aim = Math.atan2(target.y - drone.y, target.x - drone.x);
      const speed = 390 * run.stats.projectileSpeed;
      playerBullets.push({
        x: drone.x + Math.cos(aim) * 5,
        y: drone.y + Math.sin(aim) * 5,
        vx: Math.cos(aim) * speed,
        vy: Math.sin(aim) * speed,
        radius: 1.35,
        damageBase: 8.5,
        knockback: 16,
        pierce: run.stats.pierce > 0 ? 1 : 0,
        bounces: 0,
        explosive: 0,
        life: 0.92 * run.stats.projectileLife,
        color: "#72f4ff",
        core: "#ffffff",
        trail: 0.018,
        hitIds: new Set(),
        dead: false,
        weaponId: "drone",
        fromDrone: true,
      });
      drone.fireTimer = 0.92 / Math.sqrt(run.stats.fireRate);
    }
  }

  function findSpawnPoint(type, elite) {
    const config = ENEMIES[type];
    if (type === "boss") return { x: 240, y: 132 };
    const radius = config.radius * (elite ? 1.5 : 1.1) + 5;
    const margin = 22;
    for (let attempt = 0; attempt < 70; attempt += 1) {
      const side = CORE.randomInt(0, 3);
      let x;
      let y;
      if (side === 0) {
        x = CORE.randomRange(ARENA.x + margin, ARENA.x + ARENA.w - margin);
        y = ARENA.y + margin;
      } else if (side === 1) {
        x = ARENA.x + ARENA.w - margin;
        y = CORE.randomRange(ARENA.y + margin, ARENA.y + ARENA.h - margin);
      } else if (side === 2) {
        x = CORE.randomRange(ARENA.x + margin, ARENA.x + ARENA.w - margin);
        y = ARENA.y + ARENA.h - margin;
      } else {
        x = ARENA.x + margin;
        y = CORE.randomRange(ARENA.y + margin, ARENA.y + ARENA.h - margin);
      }
      if (CORE.circleBlocked(x, y, radius, OBSTACLES, ARENA).hit) continue;
      if (CORE.distance(x, y, player.x, player.y) < 78) continue;
      let occupied = false;
      for (const enemy of enemies) {
        if (!enemy.dead && CORE.distance(x, y, enemy.x, enemy.y) < 18) {
          occupied = true;
          break;
        }
      }
      if (!occupied) {
        for (const spawner of spawners) {
          if (CORE.distance(x, y, spawner.x, spawner.y) < 22) {
            occupied = true;
            break;
          }
        }
      }
      if (!occupied) return { x, y };
    }
    const fallbacks = [
      { x: 130, y: 62 },
      { x: 350, y: 62 },
      { x: 130, y: 230 },
      { x: 350, y: 230 },
      { x: 40, y: 132 },
      { x: 440, y: 132 },
    ];
    return fallbacks[Math.floor(Math.random() * fallbacks.length)];
  }

  function updateSpawnQueue() {
    while (spawnQueue.length > 0 && spawnQueue[0].at <= waveTime) {
      const active = spawners.length + enemies.filter((enemy) => !enemy.dead).length;
      if (spawnQueue[0].type !== "boss" && active >= MAX_ACTIVE_ENEMIES) {
        spawnQueue[0].at = waveTime + 0.55;
        break;
      }
      const entry = spawnQueue.shift();
      const point = findSpawnPoint(entry.type, entry.elite);
      const bossSpawn = entry.type === "boss";
      spawners.push({
        x: point.x,
        y: point.y,
        type: entry.type,
        elite: entry.elite,
        timer: bossSpawn ? 1.3 : 0.58,
        maxTimer: bossSpawn ? 1.3 : 0.58,
      });
      if (bossSpawn) audio.play("boss");
      else if (Math.random() < 0.32) audio.play("spawn");
    }
  }

  function updateSpawners(dt) {
    for (const spawner of spawners) {
      spawner.timer -= dt;
      if (spawner.timer > 0) continue;
      spawner.done = true;
      if (spawner.type === "boss") {
        spawnEnemy("boss", spawner.x, spawner.y, false);
        addRing(spawner.x, spawner.y, 20, 92, 0.68, "#ff6ca8", { size: 3, count: 38, fill: true });
        addFlash(0.25, "#ff8ebc");
        addShake(10);
        audio.play("boss");
      } else {
        spawnEnemy(spawner.type, spawner.x, spawner.y, spawner.elite);
        addRing(spawner.x, spawner.y, 6, 22, 0.28, ENEMIES[spawner.type].color, { count: 14 });
      }
    }
    spawners = spawners.filter((spawner) => !spawner.done);
  }

  function createBoss(x, y) {
    const config = ENEMIES.boss;
    const hp = Math.round(config.hp * (run.hard ? 1.28 : 1));
    return {
      id: enemyId++,
      type: "boss",
      x,
      y,
      r: config.radius,
      hp,
      maxHp: hp,
      speed: config.speed * (run.hard ? 1.08 : 1),
      elite: false,
      dead: false,
      hitFlash: 0,
      kx: 0,
      ky: 0,
      angle: 0,
      contactCooldown: 0,
      phase: 1,
      attackTimer: 1.7,
      telegraph: null,
      patternIndex: 0,
      schedule: [],
      aimAngle: 0,
      fadeIn: 0.85,
    };
  }

  function spawnEnemy(type, x, y, elite = false) {
    if (type === "boss") {
      boss = createBoss(x, y);
      enemies.push(boss);
      burst(x, y, 24, ["#ff4d9d", "#ffd166", "#ffffff"], {
        speed: 160,
        life: 0.62,
        size: 2.4,
        streak: true,
      });
      return boss;
    }
    const config = ENEMIES[type];
    const difficulty = 1 + waveIndex * (run.hard ? 0.17 : 0.12);
    const eliteHealth = elite ? 1.8 : 1;
    const hardHealth = run.hard ? 1.25 : 1;
    const hp = Math.round(config.hp * difficulty * eliteHealth * hardHealth);
    const enemy = {
      id: enemyId++,
      type,
      x,
      y,
      r: config.radius * (elite ? 1.16 : 1),
      hp,
      maxHp: hp,
      speed: config.speed * (elite ? 1.16 : 1) * (run.hard ? 1.09 : 1),
      elite,
      dead: false,
      hitFlash: 0,
      kx: 0,
      ky: 0,
      angle: 0,
      contactCooldown: 0,
      age: 0,
    };
    if (type === "sentinel") {
      enemy.fireTimer = CORE.randomRange(0.6, 1.5);
      enemy.telegraph = 0;
      enemy.telegraphAngle = 0;
      enemy.orbitDir = Math.random() < 0.5 ? -1 : 1;
    } else if (type === "dasher") {
      enemy.mode = "approach";
      enemy.modeTimer = 0;
      enemy.dashAngle = 0;
      enemy.dashHit = false;
      enemy.cooldown = CORE.randomRange(0.1, 0.55);
    } else if (type === "bomber") {
      enemy.armed = false;
      enemy.fuse = 0;
    }
    enemies.push(enemy);
    burst(x, y, 8, [config.color, config.light], {
      speed: 80,
      life: 0.34,
      size: 2,
      drag: 4,
    });
    return enemy;
  }

  function hasLineOfSight(x1, y1, x2, y2, radius) {
    const distance = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.ceil(distance / 12));
    for (let step = 1; step < steps; step += 1) {
      const ratio = step / steps;
      const x = CORE.lerp(x1, x2, ratio);
      const y = CORE.lerp(y1, y2, ratio);
      if (CORE.circleBlocked(x, y, radius, OBSTACLES, ARENA).hit) return false;
    }
    return true;
  }

  function moveEnemySmart(enemy, dirX, dirY, speed, dt) {
    const desired = CORE.normalize(dirX, dirY);
    let moveX = 0;
    let moveY = 0;
    if (desired.length > 0) {
      const baseAngle = Math.atan2(desired.y, desired.x);
      const offsets = [0, 0.48, -0.48, 0.92, -0.92, 1.38, -1.38, 1.85, -1.85, 2.35, -2.35];
      const probeDistance = 13 + enemy.r;
      for (const offset of offsets) {
        const angle = baseAngle + offset;
        const probeX = enemy.x + Math.cos(angle) * probeDistance;
        const probeY = enemy.y + Math.sin(angle) * probeDistance;
        if (!CORE.circleBlocked(probeX, probeY, enemy.r + 1, OBSTACLES, ARENA).hit) {
          moveX = Math.cos(angle) * speed;
          moveY = Math.sin(angle) * speed;
          enemy.angle = angle;
          break;
        }
      }
    }
    CORE.moveCircle(
      enemy,
      (moveX + enemy.kx) * dt,
      (moveY + enemy.ky) * dt,
      enemy.r,
      OBSTACLES,
      ARENA,
    );
    const damping = Math.exp(-11 * dt);
    enemy.kx *= damping;
    enemy.ky *= damping;
  }

  function addEnemyBullet(x, y, angle, speed, damage, color, radius = 2.5, core = "#fff1f5") {
    if (CORE.circleBlocked(x, y, radius, OBSTACLES, ARENA).hit) return null;
    const bullet = {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      damage,
      life: 5.2,
      color,
      core,
      seed: Math.random() * 10,
      dead: false,
    };
    enemyBullets.push(bullet);
    return bullet;
  }

  function sentinelFire(enemy, config) {
    const offsets = enemy.elite ? [-0.16, 0, 0.16] : [0];
    for (const offset of offsets) {
      const angle = enemy.telegraphAngle + offset;
      addEnemyBullet(
        enemy.x + Math.cos(angle) * 10,
        enemy.y + Math.sin(angle) * 10,
        angle,
        config.bulletSpeed * (enemy.elite ? 1.12 : 1),
        config.bulletDamage,
        config.color,
        2.4,
      );
    }
    audio.play("enemyShot");
    addRing(enemy.x, enemy.y, 5, 11, 0.18, config.light, { count: 10, alpha: 0.6 });
  }

  function updateSentinel(enemy, config, dt, distanceToPlayer, dx, dy) {
    if (enemy.telegraph > 0) {
      enemy.telegraph -= dt;
      if (enemy.telegraph <= 0) {
        enemy.telegraph = 0;
        sentinelFire(enemy, config);
        enemy.fireTimer = config.fireInterval * (enemy.elite ? 0.84 : 1) * CORE.randomRange(0.88, 1.14);
      }
      return;
    }
    enemy.fireTimer -= dt;
    if (enemy.fireTimer <= 0 && distanceToPlayer < 250) {
      enemy.telegraph = 0.42;
      enemy.telegraphAngle = Math.atan2(dy, dx);
      audio.play("charge");
      return;
    }
    if (distanceToPlayer > 152) {
      moveEnemySmart(enemy, dx, dy, enemy.speed, dt);
    } else if (distanceToPlayer < 96) {
      moveEnemySmart(enemy, -dx, -dy, enemy.speed * 0.9, dt);
    } else {
      moveEnemySmart(enemy, -dy * enemy.orbitDir, dx * enemy.orbitDir, enemy.speed * 0.72, dt);
    }
  }

  function updateDasher(enemy, config, dt, distanceToPlayer, dx, dy) {
    if (enemy.mode === "approach") {
      enemy.cooldown -= dt;
      if (
        distanceToPlayer < 155 &&
        distanceToPlayer > 18 &&
        enemy.cooldown <= 0 &&
        hasLineOfSight(enemy.x, enemy.y, player.x, player.y, enemy.r + 1)
      ) {
        enemy.mode = "telegraph";
        enemy.modeTimer = config.telegraph;
        enemy.dashAngle = Math.atan2(dy, dx);
        enemy.angle = enemy.dashAngle;
        audio.play("charge");
        addRing(enemy.x, enemy.y, 18, 7, config.telegraph, config.color, { count: 14, alpha: 0.75 });
      } else if (distanceToPlayer > 32) {
        moveEnemySmart(enemy, dx, dy, enemy.speed, dt);
      }
      return;
    }
    if (enemy.mode === "telegraph") {
      enemy.modeTimer -= dt;
      enemy.angle = enemy.dashAngle;
      if (enemy.modeTimer <= 0) {
        enemy.mode = "dash";
        enemy.modeTimer = config.dashTime;
        enemy.dashHit = false;
        enemy.angle = enemy.dashAngle;
        burst(enemy.x, enemy.y, 8, [config.color, config.light], {
          speed: 100,
          angle: enemy.dashAngle + Math.PI,
          spread: 1.2,
          life: 0.26,
          size: 2,
        });
      }
      return;
    }
    if (enemy.mode === "dash") {
      enemy.modeTimer -= dt;
      const flags = CORE.moveCircle(
        enemy,
        Math.cos(enemy.dashAngle) * config.dashSpeed * dt,
        Math.sin(enemy.dashAngle) * config.dashSpeed * dt,
        enemy.r,
        OBSTACLES,
        ARENA,
      );
      addParticle({
        x: enemy.x,
        y: enemy.y,
        vx: -Math.cos(enemy.dashAngle) * 30,
        vy: -Math.sin(enemy.dashAngle) * 30,
        life: 0.18,
        size: 4,
        color: config.dark,
        alpha: 0.62,
      });
      if (!enemy.dashHit && CORE.distance(enemy.x, enemy.y, player.x, player.y) < enemy.r + player.r + 1) {
        if (damagePlayer(config.contact, enemy.x, enemy.y)) enemy.dashHit = true;
      }
      if (flags.x || flags.y || enemy.modeTimer <= 0) {
        enemy.mode = "recover";
        enemy.modeTimer = 0.55;
        addShake(1.8);
        burst(enemy.x, enemy.y, 8, [config.color, config.light], {
          speed: 100,
          life: 0.28,
          size: 2,
        });
      }
      return;
    }
    enemy.modeTimer -= dt;
    if (enemy.modeTimer <= 0) {
      enemy.mode = "approach";
      enemy.cooldown = 0.34;
    }
  }

  function explodeBomber(enemy, config) {
    enemy.dead = true;
    const targets = enemies.slice();
    addRing(enemy.x, enemy.y, 8, config.blastRadius, 0.34, config.light, {
      size: 3,
      count: 30,
      fill: true,
    });
    addRing(enemy.x, enemy.y, 4, config.blastRadius * 0.72, 0.25, config.color, {
      size: 2,
      count: 22,
    });
    burst(enemy.x, enemy.y, 24, [config.color, config.light, "#ffffff"], {
      speed: 190,
      life: 0.48,
      size: 2.4,
      drag: 4.5,
      streak: true,
    });
    addShake(5.2);
    addFlash(0.12, "#d8ff9b");
    audio.play("explosion");
    for (const target of targets) {
      if (target.dead || target === enemy || target.type === "boss") continue;
      if (CORE.distance(enemy.x, enemy.y, target.x, target.y) > config.blastRadius + target.r) continue;
      const push = CORE.normalize(target.x - enemy.x, target.y - enemy.y);
      damageEnemy(target, 24, {
        final: true,
        source: "bomber",
        knockX: push.x * 120,
        knockY: push.y * 120,
      });
    }
    if (CORE.distance(enemy.x, enemy.y, player.x, player.y) <= config.blastRadius + player.r) {
      damagePlayer(config.contact, enemy.x, enemy.y);
    }
  }

  function updateBomber(enemy, config, dt, distanceToPlayer, dx, dy) {
    if (enemy.armed) {
      enemy.fuse -= dt;
      if (enemy.fuse <= 0) explodeBomber(enemy, config);
      return;
    }
    if (distanceToPlayer < 39) {
      enemy.armed = true;
      enemy.fuse = config.fuse;
      addText(enemy.x, enemy.y - 13, "!", config.light, 1.5, config.fuse);
      audio.play("charge");
      return;
    }
    moveEnemySmart(enemy, dx, dy, enemy.speed, dt);
  }

  function bossAttackInterval(bossEnemy) {
    const base = bossEnemy.phase === 1 ? 1.06 : bossEnemy.phase === 2 ? 0.78 : 0.52;
    return base * (run.hard ? 0.9 : 1);
  }

  function aliveNormalEnemyCount() {
    return (
      enemies.filter((enemy) => !enemy.dead && enemy.type !== "boss").length +
      spawners.filter((spawner) => spawner.type !== "boss").length
    );
  }

  function findBossSummonPoint(index, count, radius) {
    const baseAngle = gameTime * 0.55 + (index / count) * TAU;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const angle = baseAngle + attempt * 0.58;
      const x = CORE.clamp(boss.x + Math.cos(angle) * radius, ARENA.x + 20, ARENA.x + ARENA.w - 20);
      const y = CORE.clamp(boss.y + Math.sin(angle) * radius * 0.82, ARENA.y + 20, ARENA.y + ARENA.h - 20);
      if (CORE.circleBlocked(x, y, 10, OBSTACLES, ARENA).hit) continue;
      if (CORE.distance(x, y, player.x, player.y) < 38) continue;
      return { x, y };
    }
    return {
      x: index % 2 === 0 ? 100 : 380,
      y: index % 3 === 0 ? 84 : 218,
    };
  }

  function chooseBossAttack(bossEnemy) {
    const patterns = {
      1: ["ring", "aimed", "summon", "aimed", "ring"],
      2: ["cross", "aimed", "ring", "summon", "cross", "aimed"],
      3: ["cross", "aimed", "ring", "cross", "summon", "aimed"],
    };
    const sequence = patterns[bossEnemy.phase];
    let type = sequence[bossEnemy.patternIndex % sequence.length];
    bossEnemy.patternIndex += 1;
    if (type === "summon" && aliveNormalEnemyCount() >= 5) {
      type = bossEnemy.phase === 1 ? "aimed" : "ring";
    }
    const aimAngle = Math.atan2(player.y - bossEnemy.y, player.x - bossEnemy.x);
    const durations = { ring: 0.56, aimed: 0.48, cross: 0.52, summon: 0.72 };
    const telegraph = {
      type,
      timer: durations[type],
      duration: durations[type],
      angle: type === "aimed" || type === "cross" ? aimAngle : gameTime,
      markers: [],
    };
    if (type === "summon") {
      const count = bossEnemy.phase === 1 ? 2 : bossEnemy.phase === 2 ? 2 : 3;
      const types =
        bossEnemy.phase === 1
          ? ["crawler", "crawler"]
          : bossEnemy.phase === 2
            ? ["crawler", "dasher"]
            : ["dasher", "crawler", "bomber"];
      for (let index = 0; index < count; index += 1) {
        const point = findBossSummonPoint(index, count, 76);
        telegraph.markers.push({ x: point.x, y: point.y, type: types[index] });
      }
    }
    bossEnemy.telegraph = telegraph;
    audio.play(type === "summon" ? "spawn" : "charge");
  }

  function bossFireCrossWave(bossEnemy, angle, speed, damage) {
    const offset = bossEnemy.r + 4;
    for (let index = 0; index < 4; index += 1) {
      const currentAngle = angle + (index / 4) * TAU;
      addEnemyBullet(
        bossEnemy.x + Math.cos(currentAngle) * offset,
        bossEnemy.y + Math.sin(currentAngle) * offset,
        currentAngle,
        speed,
        damage,
        bossEnemy.phase === 3 ? "#ffd166" : bossEnemy.phase === 2 ? "#ff8d61" : "#ff5ca8",
        bossEnemy.phase === 3 ? 3 : 2.7,
      );
    }
  }

  function bossFireRing(bossEnemy, count, speed, damage, offset) {
    const radius = bossEnemy.r + 4;
    const color = bossEnemy.phase === 1 ? "#ff5ca8" : bossEnemy.phase === 2 ? "#ff8d61" : "#ffd166";
    for (let index = 0; index < count; index += 1) {
      const angle = offset + (index / count) * TAU;
      addEnemyBullet(
        bossEnemy.x + Math.cos(angle) * radius,
        bossEnemy.y + Math.sin(angle) * radius,
        angle,
        speed,
        damage,
        color,
        bossEnemy.phase === 3 ? 3 : 2.7,
      );
    }
  }

  function executeBossTelegraph(bossEnemy, telegraph) {
    if (telegraph.type === "ring") {
      const counts = { 1: 12, 2: 16, 3: 20 };
      const speeds = { 1: 96, 2: 103, 3: 110 };
      bossFireRing(bossEnemy, counts[bossEnemy.phase], speeds[bossEnemy.phase], 9, telegraph.angle);
      audio.play("enemyShot");
    } else if (telegraph.type === "aimed") {
      const counts = { 1: 3, 2: 5, 3: 7 };
      const count = counts[bossEnemy.phase];
      const spread = bossEnemy.phase === 1 ? 0.18 : 0.145;
      const speed = 174 + bossEnemy.phase * 11;
      const radius = bossEnemy.r + 4;
      for (let index = 0; index < count; index += 1) {
        const offset = (index - (count - 1) / 2) * spread;
        const angle = telegraph.angle + offset;
        addEnemyBullet(
          bossEnemy.x + Math.cos(angle) * radius,
          bossEnemy.y + Math.sin(angle) * radius,
          angle,
          speed,
          10,
          bossEnemy.phase === 3 ? "#ffd166" : "#ff6988",
          2.8,
        );
      }
      audio.play("enemyShot");
    } else if (telegraph.type === "cross") {
      const waves = bossEnemy.phase >= 3 ? 4 : 3;
      const speed = 108 + bossEnemy.phase * 7;
      for (let wave = 0; wave < waves; wave += 1) {
        bossEnemy.schedule.push({
          t: 0.02 + wave * 0.13,
          type: "crossWave",
          angle: telegraph.angle + wave * 0.27,
          speed,
          damage: 9,
        });
      }
      audio.play("enemyShot");
    } else if (telegraph.type === "summon") {
      for (const marker of telegraph.markers) {
        spawners.push({
          x: marker.x,
          y: marker.y,
          type: marker.type,
          elite: false,
          timer: 0.42,
          maxTimer: 0.42,
        });
      }
      audio.play("spawn");
    }
  }

  function enterBossPhase(bossEnemy, nextPhase) {
    bossEnemy.phase = nextPhase;
    bossEnemy.telegraph = null;
    bossEnemy.schedule = [];
    bossEnemy.attackTimer = 1.08;
    for (const bullet of enemyBullets) {
      addParticle({
        x: bullet.x,
        y: bullet.y,
        vx: bullet.vx * 0.16,
        vy: bullet.vy * 0.16,
        life: 0.34,
        size: 2.2,
        color: bullet.color,
      });
    }
    enemyBullets = [];
    player.invuln = Math.max(player.invuln, 0.7);
    addRing(bossEnemy.x, bossEnemy.y, 16, 128, 0.72, nextPhase === 3 ? "#ffd166" : "#ff8d61", {
      size: 3,
      count: 48,
      fill: true,
    });
    addFlash(0.3, nextPhase === 3 ? "#ffe9b0" : "#ffb098");
    addShake(10);
    hitstop = Math.max(hitstop, 0.065);
    audio.play("phase");
    addText(bossEnemy.x, bossEnemy.y - 40, `PHASE ${nextPhase}`, "#ffd3e4", 1.6, 1.15);
    bossFireRing(bossEnemy, nextPhase === 2 ? 10 : 14, 88 + nextPhase * 6, 9, gameTime);
  }

  function updateBoss(bossEnemy, dt) {
    const config = ENEMIES.boss;
    bossEnemy.hitFlash = Math.max(0, bossEnemy.hitFlash - dt);
    bossEnemy.contactCooldown = Math.max(0, bossEnemy.contactCooldown - dt);
    bossEnemy.fadeIn = Math.max(0, bossEnemy.fadeIn - dt);
    bossEnemy.aimAngle = Math.atan2(player.y - bossEnemy.y, player.x - bossEnemy.x);
    if (bossEnemy.phase === 1 && bossEnemy.hp <= bossEnemy.maxHp * 0.65) {
      enterBossPhase(bossEnemy, 2);
    } else if (bossEnemy.phase === 2 && bossEnemy.hp <= bossEnemy.maxHp * 0.3) {
      enterBossPhase(bossEnemy, 3);
    }
    const phaseSpeed = bossEnemy.phase === 3 ? 1.38 : bossEnemy.phase === 2 ? 1.16 : 1;
    const targetX = 240 + Math.cos(gameTime * 0.36 * phaseSpeed) * 103;
    const targetY = 132 + Math.sin(gameTime * 0.53 * phaseSpeed) * 46;
    const follow = Math.min(1, dt * 1.8 * phaseSpeed);
    bossEnemy.x += (targetX - bossEnemy.x) * follow;
    bossEnemy.y += (targetY - bossEnemy.y) * follow;
    if (bossEnemy.schedule.length > 0) {
      for (const item of bossEnemy.schedule) {
        item.t -= dt;
        if (item.t > 0) continue;
        item.done = true;
        if (item.type === "crossWave") {
          bossFireCrossWave(bossEnemy, item.angle, item.speed, item.damage);
        } else if (item.type === "ring") {
          bossFireRing(bossEnemy, item.count || 12, item.speed || 96, item.damage || 9, item.angle || 0);
        }
      }
      bossEnemy.schedule = bossEnemy.schedule.filter((item) => !item.done);
    }
    if (bossEnemy.telegraph) {
      bossEnemy.telegraph.timer -= dt;
      if (bossEnemy.telegraph.timer <= 0) {
        const finished = bossEnemy.telegraph;
        bossEnemy.telegraph = null;
        executeBossTelegraph(bossEnemy, finished);
        bossEnemy.attackTimer = bossAttackInterval(bossEnemy);
      }
    } else if (bossEnemy.fadeIn <= 0) {
      bossEnemy.attackTimer -= dt;
      if (bossEnemy.attackTimer <= 0) chooseBossAttack(bossEnemy);
    }
    if (
      bossEnemy.fadeIn <= 0 &&
      CORE.distance(bossEnemy.x, bossEnemy.y, player.x, player.y) <
        bossEnemy.r + player.r - 1
    ) {
      damagePlayer(config.contact, bossEnemy.x, bossEnemy.y);
    }
  }

  function updateEnemy(enemy, dt) {
    if (enemy.dead) return;
    if (enemy.type === "boss") {
      updateBoss(enemy, dt);
      return;
    }
    const config = ENEMIES[enemy.type];
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    enemy.contactCooldown = Math.max(0, enemy.contactCooldown - dt);
    enemy.age += dt;
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distanceToPlayer = Math.hypot(dx, dy);
    if (enemy.type === "crawler") {
      const base = Math.atan2(dy, dx) + Math.sin(gameTime * 3.2 + enemy.id * 0.6) * 0.16;
      moveEnemySmart(enemy, Math.cos(base), Math.sin(base), enemy.speed, dt);
    } else if (enemy.type === "sentinel") {
      updateSentinel(enemy, config, dt, distanceToPlayer, dx, dy);
    } else if (enemy.type === "dasher") {
      updateDasher(enemy, config, dt, distanceToPlayer, dx, dy);
    } else if (enemy.type === "bomber") {
      updateBomber(enemy, config, dt, distanceToPlayer, dx, dy);
    }
    if (enemy.dead) return;
    const skipContact = enemy.type === "bomber" || (enemy.type === "dasher" && enemy.mode === "dash");
    if (
      !skipContact &&
      CORE.distance(enemy.x, enemy.y, player.x, player.y) < enemy.r + player.r + 0.6
    ) {
      const contactDamage =
        enemy.type === "dasher" && enemy.mode !== "dash" ? 7 : config.contact;
      damagePlayer(contactDamage, enemy.x, enemy.y);
    }
  }

  function updateEnemies(dt) {
    for (const enemy of enemies) {
      if (state !== "playing") return;
      updateEnemy(enemy, dt);
    }
  }

  function dropPickup(x, y, value) {
    if (pickups.length >= 8) return;
    pickups.push({
      x: CORE.clamp(x, ARENA.x + 12, ARENA.x + ARENA.w - 12),
      y: CORE.clamp(y, ARENA.y + 12, ARENA.y + ARENA.h - 12),
      value,
      seed: Math.random() * 8,
      vx: CORE.randomRange(-24, 24),
      vy: CORE.randomRange(-24, 24),
      age: 0,
      dead: false,
    });
  }

  function killBoss(enemy) {
    for (const other of enemies) {
      if (other === enemy || other.dead) continue;
      other.dead = true;
      burst(other.x, other.y, 8, [ENEMIES[other.type].color, "#ffffff"], {
        speed: 100,
        life: 0.38,
        size: 2,
      });
    }
    for (const bullet of enemyBullets) {
      addParticle({
        x: bullet.x,
        y: bullet.y,
        vx: bullet.vx * 0.08,
        vy: bullet.vy * 0.08,
        life: 0.3,
        size: 2,
        color: bullet.color,
      });
    }
    enemyBullets = [];
    spawners = [];
    spawnQueue = [];
    clearPending = true;
    bossEnding = true;
    clearTimer = 1.45;
    player.invuln = Math.max(player.invuln, 1.5);
    addRing(enemy.x, enemy.y, 20, 160, 0.85, "#ffd166", {
      size: 3,
      count: 58,
      fill: true,
    });
    addRing(enemy.x, enemy.y, 12, 110, 0.62, "#ff5ca8", {
      size: 3,
      count: 44,
    });
    addFlash(0.42, "#fff1f6");
    addShake(15);
    hitstop = Math.max(hitstop, 0.1);
    audio.play("explosion");
  }

  function killEnemy(enemy) {
    if (enemy.dead) return;
    enemy.dead = true;
    const config = ENEMIES[enemy.type];
    run.kills += 1;
    run.combo += 1;
    run.comboMax = Math.max(run.comboMax, run.combo);
    run.comboTimer = SCORE.comboWindow;
    const multiplier = comboMultiplier(run);
    const scoreValue = Math.round(
      config.score *
        (enemy.elite ? SCORE.eliteMultiplier : 1) *
        (run.hard ? 1.35 : 1) *
        multiplier,
    );
    run.score += scoreValue;
    addText(enemy.x, enemy.y - 11, `+${scoreValue}`, COLORS.amber, 1, 0.58);
    if (config.energy > 0) gainEnergy(config.energy * (enemy.elite ? 2 : 1));
    if (run.stats.healOnKill > 0 && player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + run.stats.healOnKill);
    }
    if (enemy.type === "boss") {
      burst(enemy.x, enemy.y, 52, ["#ff4d9d", "#ffd166", "#ffffff", "#ff764f"], {
        speed: 260,
        life: 0.82,
        size: 3,
        drag: 3.2,
        streak: true,
      });
      killBoss(enemy);
      return;
    }
    burst(
      enemy.x,
      enemy.y,
      enemy.elite ? 24 : 12,
      [config.color, config.light, config.dark],
      {
        speed: enemy.elite ? 155 : 120,
        life: enemy.elite ? 0.5 : 0.4,
        size: enemy.elite ? 2.6 : 2,
        drag: 4,
        streak: true,
      },
    );
    addRing(enemy.x, enemy.y, 4, enemy.elite ? 30 : 21, 0.28, config.color, {
      count: enemy.elite ? 20 : 14,
      alpha: 0.8,
    });
    addShake(enemy.elite ? 4.2 : 1.5);
    audio.play("kill");
    if (enemy.type === "bomber") {
      addRing(enemy.x, enemy.y, 4, 30, 0.28, config.light, { count: 18, fill: true });
    }
    const dropChance = enemy.elite ? 1 : player.hp / player.maxHp < 0.72 ? 0.11 : 0.035;
    if (Math.random() < dropChance) {
      dropPickup(enemy.x, enemy.y, enemy.elite ? 15 : 10);
    }
  }

  function damageEnemy(enemy, amount, options = {}) {
    if (!enemy || enemy.dead || state !== "playing") return;
    const value = Math.max(0.5, amount);
    enemy.hp -= value;
    enemy.hitFlash = 0.085;
    if (enemy.type !== "boss" && options.knockX !== undefined) {
      enemy.kx += options.knockX;
      enemy.ky += options.knockY;
    }
    const color = options.crit ? COLORS.amber : options.source === "emp" ? "#fff0a8" : "#eafaff";
    addText(
      enemy.x + CORE.randomRange(-4, 4),
      enemy.y - enemy.r - 5,
      `${Math.max(1, Math.round(value))}${options.crit ? "!" : ""}`,
      color,
      options.crit ? 1.15 : 1,
      0.52,
    );
    if (options.crit) audio.play("crit");
    else if (!options.silentHit) audio.play("hit");
    if (options.source === "bullet") {
      burst(enemy.x, enemy.y, options.crit ? 5 : 3, [color, "#ffffff"], {
        speed: options.crit ? 95 : 70,
        life: 0.2,
        size: 1.5,
      });
    }
    if (enemy.hp <= 0) {
      enemy.hp = 0;
      killEnemy(enemy);
    }
  }

  function explodeBullet(x, y, baseDamage, level, excludedId) {
    const radius = 26 + (level - 1) * 8;
    const ratio = 0.35 + (level - 1) * 0.15;
    addRing(x, y, 6, radius, 0.24, "#ffd166", { count: 20, fill: true, alpha: 0.65 });
    burst(x, y, 8, ["#ffd166", "#fff2b0", "#ff914d"], {
      speed: 110,
      life: 0.3,
      size: 2,
      drag: 5,
    });
    const targets = enemies.slice();
    for (const target of targets) {
      if (target.dead || target.id === excludedId) continue;
      if (CORE.distance(x, y, target.x, target.y) > radius + target.r) continue;
      const direction = CORE.normalize(target.x - x, target.y - y);
      damageEnemy(target, baseDamage * ratio, {
        final: true,
        source: "explosion",
        knockX: direction.x * 38,
        knockY: direction.y * 38,
        silentHit: true,
      });
    }
  }

  function resolveBulletHit(bullet, enemy) {
    const stats = run.stats;
    let damage = bullet.damageBase * stats.damage * stats.multishotPenalty;
    const crit = Math.random() < stats.critChance;
    if (crit) damage *= stats.critMult;
    const direction = CORE.normalize(bullet.vx, bullet.vy);
    const knockback = (bullet.knockback || 20) * (crit ? 1.25 : 1);
    damageEnemy(enemy, damage, {
      crit,
      final: false,
      source: bullet.fromDrone ? "drone" : "bullet",
      knockX: direction.x * knockback,
      knockY: direction.y * knockback,
    });
    if (bullet.explosive > 0) {
      explodeBullet(bullet.x, bullet.y, damage, bullet.explosive, enemy.id);
    }
    if (enemy.type === "boss") gainEnergy(0.22);
    if (bullet.pierce > 0) bullet.pierce -= 1;
    else bullet.dead = true;
  }

  function updatePlayerBullets(dt) {
    for (const bullet of playerBullets) {
      if (bullet.dead) continue;
      bullet.life -= dt;
      if (bullet.life <= 0) {
        bullet.dead = true;
        continue;
      }
      const nextX = bullet.x + bullet.vx * dt;
      if (CORE.circleBlocked(nextX, bullet.y, bullet.radius, OBSTACLES, ARENA).hit) {
        if (bullet.bounces > 0) {
          bullet.bounces -= 1;
          bullet.vx *= -1;
          bullet.hitIds.clear();
          burst(bullet.x, bullet.y, 4, [bullet.color, bullet.core], {
            speed: 75,
            life: 0.2,
            size: 1.5,
          });
          addRing(bullet.x, bullet.y, 2, 10, 0.16, bullet.color, { count: 10, alpha: 0.55 });
        } else {
          bullet.dead = true;
          burst(bullet.x, bullet.y, 3, [bullet.color, bullet.core], {
            speed: 55,
            life: 0.18,
            size: 1.4,
          });
          continue;
        }
      } else {
        bullet.x = nextX;
      }
      const nextY = bullet.y + bullet.vy * dt;
      if (CORE.circleBlocked(bullet.x, nextY, bullet.radius, OBSTACLES, ARENA).hit) {
        if (bullet.bounces > 0) {
          bullet.bounces -= 1;
          bullet.vy *= -1;
          bullet.hitIds.clear();
          burst(bullet.x, bullet.y, 4, [bullet.color, bullet.core], {
            speed: 75,
            life: 0.2,
            size: 1.5,
          });
          addRing(bullet.x, bullet.y, 2, 10, 0.16, bullet.color, { count: 10, alpha: 0.55 });
        } else {
          bullet.dead = true;
          burst(bullet.x, bullet.y, 3, [bullet.color, bullet.core], {
            speed: 55,
            life: 0.18,
            size: 1.4,
          });
          continue;
        }
      } else {
        bullet.y = nextY;
      }
      for (const enemy of enemies) {
        if (enemy.dead || bullet.hitIds.has(enemy.id)) continue;
        if (CORE.distance(bullet.x, bullet.y, enemy.x, enemy.y) > enemy.r + bullet.radius + 1) {
          continue;
        }
        bullet.hitIds.add(enemy.id);
        resolveBulletHit(bullet, enemy);
        if (bullet.dead) break;
      }
    }
  }

  function damagePlayer(amount, sourceX, sourceY) {
    if (state !== "playing" || player.invuln > 0 || player.dashTime > 0) return false;
    let remaining = amount;
    if (player.shield > 0) {
      const absorbed = Math.min(player.shield, remaining);
      player.shield -= absorbed;
      remaining -= absorbed;
      addText(player.x, player.y - 17, "SHIELD", "#72f4ff", 1, 0.62);
      addRing(player.x, player.y, 8, 24, 0.28, "#72f4ff", { count: 16, alpha: 0.8 });
      burst(player.x, player.y, 10, ["#72f4ff", "#d7fdff"], {
        speed: 105,
        life: 0.3,
        size: 2,
      });
      audio.play("shield");
      if (remaining <= 0) {
        player.invuln = 0.42;
        hitstop = Math.max(hitstop, 0.03);
        addShake(3);
        addFlash(0.08, "#72f4ff");
        return true;
      }
    }
    player.hp -= remaining;
    player.invuln = 0.86;
    hitstop = Math.max(hitstop, 0.055);
    run.combo = Math.floor(run.combo / 2);
    run.comboTimer = Math.min(run.comboTimer, 1.2);
    const direction = CORE.normalize(player.x - sourceX, player.y - sourceY);
    player.kx += direction.x * 175;
    player.ky += direction.y * 175;
    addShake(6.5);
    addFlash(0.22, "#ff5069");
    audio.play("hurt");
    burst(player.x, player.y, 16, ["#ff5069", "#ffd166", "#ffffff"], {
      speed: 145,
      life: 0.42,
      size: 2.3,
      drag: 4.5,
      streak: true,
    });
    addRing(player.x, player.y, 5, 23, 0.28, "#ff5069", { count: 16 });
    if (player.hp <= 0) {
      player.hp = 0;
      run.combo = 0;
      run.comboTimer = 0;
      endRun(false);
    }
    return true;
  }

  function updateEnemyBullets(dt) {
    for (const bullet of enemyBullets) {
      if (bullet.dead) continue;
      bullet.life -= dt;
      if (bullet.life <= 0) {
        bullet.dead = true;
        continue;
      }
      const nextX = bullet.x + bullet.vx * dt;
      const nextY = bullet.y + bullet.vy * dt;
      if (CORE.circleBlocked(nextX, nextY, bullet.radius, OBSTACLES, ARENA).hit) {
        bullet.dead = true;
        burst(bullet.x, bullet.y, 3, [bullet.color, "#ffffff"], {
          speed: 45,
          life: 0.18,
          size: 1.6,
        });
        continue;
      }
      bullet.x = nextX;
      bullet.y = nextY;
      if (
        CORE.distance(bullet.x, bullet.y, player.x, player.y) <
          player.r + bullet.radius + 0.5 &&
        damagePlayer(bullet.damage, bullet.x - bullet.vx * 0.03, bullet.y - bullet.vy * 0.03)
      ) {
        bullet.dead = true;
      }
      if (state !== "playing") return;
    }
  }

  function updatePickups(dt) {
    for (const pickup of pickups) {
      if (pickup.dead) continue;
      pickup.age += dt;
      const dx = player.x - pickup.x;
      const dy = player.y - pickup.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 82 && pickup.age > 0.18) {
        const pull = 150 + (82 - distance) * 2.2;
        pickup.x += (dx / Math.max(1, distance)) * pull * dt;
        pickup.y += (dy / Math.max(1, distance)) * pull * dt;
      } else {
        pickup.x += pickup.vx * dt;
        pickup.y += pickup.vy * dt;
        pickup.vx *= Math.exp(-4 * dt);
        pickup.vy *= Math.exp(-4 * dt);
      }
      pickup.x = CORE.clamp(pickup.x, ARENA.x + 9, ARENA.x + ARENA.w - 9);
      pickup.y = CORE.clamp(pickup.y, ARENA.y + 9, ARENA.y + ARENA.h - 9);
      if (CORE.distance(pickup.x, pickup.y, player.x, player.y) < 11) {
        pickup.dead = true;
        const before = player.hp;
        player.hp = Math.min(player.maxHp, player.hp + pickup.value);
        if (player.hp > before) {
          addText(player.x, player.y - 18, `+${Math.ceil(player.hp - before)} HP`, COLORS.green, 1, 0.72);
          addRing(player.x, player.y, 7, 22, 0.32, COLORS.green, { count: 16 });
          burst(player.x, player.y, 8, [COLORS.green, "#ffffff"], {
            speed: 70,
            life: 0.34,
            size: 2,
          });
          audio.play("shield");
        }
      }
    }
  }

  function updateEffects(dt) {
    for (const particle of particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= Math.exp(-particle.drag * dt);
      particle.vy = particle.vy * Math.exp(-particle.drag * dt) + particle.gravity * dt;
    }
    for (const ring of rings) ring.life -= dt;
    for (const text of floatingTexts) text.life -= dt;
  }

  function updateCombo(dt) {
    if (run.combo <= 0) return;
    run.comboTimer -= dt;
    if (run.comboTimer <= 0) {
      run.combo = 0;
      run.comboTimer = 0;
    }
  }

  function cleanupWorld() {
    enemies = enemies.filter((enemy) => !enemy.dead);
    playerBullets = playerBullets.filter((bullet) => !bullet.dead);
    enemyBullets = enemyBullets.filter((bullet) => !bullet.dead);
    particles = particles.filter((particle) => particle.life > 0);
    rings = rings.filter((ring) => ring.life > 0);
    floatingTexts = floatingTexts.filter((text) => text.life > 0);
    pickups = pickups.filter((pickup) => !pickup.dead);
  }

  function updateWaveFlow(dt) {
    if (clearPending) {
      clearTimer -= dt;
      if (clearTimer <= 0) {
        if (bossEnding) {
          bossEnding = false;
          clearPending = false;
          endRun(true);
        } else {
          clearPending = false;
          run.wavesCleared += 1;
          showUpgrade();
        }
      }
      return;
    }
    const livingEnemies = enemies.some((enemy) => !enemy.dead);
    if (spawnQueue.length === 0 && spawners.length === 0 && !livingEnemies) {
      clearPending = true;
      clearTimer = 0.92;
      bossEnding = false;
      player.invuln = Math.max(player.invuln, 0.9);
      for (const bullet of enemyBullets) {
        addParticle({
          x: bullet.x,
          y: bullet.y,
          vx: bullet.vx * 0.15,
          vy: bullet.vy * 0.15,
          life: 0.26,
          size: 2,
          color: bullet.color,
        });
      }
      enemyBullets = [];
      addText(player.x, player.y - 20, "AREA CLEAR", COLORS.green, 1.3, 0.86);
      addRing(player.x, player.y, 12, 52, 0.56, COLORS.green, { count: 28 });
      audio.play("clear");
    }
  }

  function stepGame(dt) {
    if (state !== "playing") return;
    gameTime += dt;
    stateTime += dt;
    run.time += dt;
    waveTime += dt;
    shake = save.shake ? Math.max(0, shake - dt * 25) : 0;
    flash = Math.max(0, flash - dt * 2.5);
    fade = Math.max(0, fade - dt * 3.6);
    if (banner) {
      banner.timer -= dt;
      if (banner.timer <= 0) banner = null;
    }
    if (hitstop > 0) {
      hitstop = Math.max(0, hitstop - dt);
      return;
    }
    updatePlayer(dt);
    if (state !== "playing") return;
    updateDrones(dt);
    updateSpawnQueue();
    updateSpawners(dt);
    updateEnemies(dt);
    if (state !== "playing") return;
    updatePlayerBullets(dt);
    updateEnemyBullets(dt);
    if (state !== "playing") return;
    updatePickups(dt);
    updateEffects(dt);
    updateCombo(dt);
    cleanupWorld();
    updateWaveFlow(dt);
  }

  function drawReticle() {
    const x = Math.round(mouse.x);
    const y = Math.round(mouse.y);
    const pulse = Math.floor(gameTime * 8) % 2;
    ctx.save();
    ctx.fillStyle = "#050a12";
    ctx.fillRect(x - 7, y - 1, 4, 2);
    ctx.fillRect(x + 4, y - 1, 4, 2);
    ctx.fillRect(x - 1, y - 7, 2, 4);
    ctx.fillRect(x - 1, y + 4, 2, 4);
    ctx.fillStyle = pulse ? "#ffffff" : "#57f0ff";
    ctx.fillRect(x - 6, y, 2, 1);
    ctx.fillRect(x + 5, y, 2, 1);
    ctx.fillRect(x, y - 6, 1, 2);
    ctx.fillRect(x, y + 5, 1, 2);
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(x, y, 1, 1);
    ctx.restore();
  }

  function drawControlHint() {
    if (!(waveIndex === 0 && waveTime < 7.5 && !clearPending)) return;
    const alpha = CORE.clamp(Math.min(waveTime / 0.4, (7.5 - waveTime) / 0.8), 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = "rgba(4, 8, 15, 0.86)";
    ctx.fillRect(72, 240, 336, 17);
    ctx.fillStyle = "#17425a";
    ctx.fillRect(72, 240, 336, 1);
    RENDER.drawPixelText(ctx, "WASD MOVE  MOUSE FIRE  SPACE DASH  E EMP", 240, 246, {
      color: "#9cc4d8",
      align: "center",
      scale: 1,
    });
    ctx.restore();
  }

  function renderWorld() {
    const theme = THEMES[themeId] || THEMES.contact;
    const shakeX = shake > 0 && save.shake ? Math.round((Math.random() * 2 - 1) * shake) : 0;
    const shakeY = shake > 0 && save.shake ? Math.round((Math.random() * 2 - 1) * shake * 0.7) : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);
    ctx.drawImage(backgrounds[themeId], 0, 0);
    RENDER.drawAmbient(ctx, themeId, theme, gameTime);
    for (const spawner of spawners) RENDER.drawSpawner(ctx, spawner, gameTime);
    for (const pickup of pickups) RENDER.drawPickup(ctx, pickup, gameTime);
    for (const enemy of enemies) {
      if (!enemy.dead && enemy.type !== "boss") RENDER.drawEnemyTelegraph(ctx, enemy, gameTime);
    }
    if (boss && !boss.dead) RENDER.drawBossTelegraph(ctx, boss, gameTime);
    for (const bullet of playerBullets) RENDER.drawPlayerBullet(ctx, bullet);
    for (const enemy of enemies) {
      if (!enemy.dead) RENDER.drawEnemy(ctx, enemy, gameTime);
    }
    for (const drone of player.drones) RENDER.drawDrone(ctx, drone, gameTime);
    RENDER.drawPlayer(ctx, player, run, gameTime);
    for (const bullet of enemyBullets) RENDER.drawEnemyBullet(ctx, bullet, gameTime);
    for (const particle of particles) RENDER.drawParticle(ctx, particle);
    for (const ring of rings) RENDER.drawRing(ctx, ring);
    for (const text of floatingTexts) RENDER.drawFloatingText(ctx, text);
    if (state === "playing") drawReticle();
    ctx.restore();
    RENDER.drawHud(ctx, {
      player,
      run,
      wave: currentWave,
      waveIndex,
      totalWaves: WAVES.length + 1,
      time: run.time,
      boss,
      muted: save.muted,
      hardMode: run.hard,
    });
    if (state === "playing") drawControlHint();
    RENDER.drawBanner(ctx, banner);
    if (flash > 0) {
      ctx.save();
      ctx.globalAlpha = CORE.clamp(flash, 0, 1);
      ctx.fillStyle = flashColor;
      ctx.fillRect(0, 0, VIEW.w, VIEW.h);
      ctx.restore();
    }
    RENDER.drawScreenFade(ctx, fade);
  }

  function render() {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, VIEW.w, VIEW.h);
    if (state === "title" || state === "loadout" || state === "help" || !run || !player) {
      RENDER.drawAttractScene(ctx, backgrounds, titleTime);
    } else {
      renderWorld();
    }
  }

  function frame(timestamp) {
    const elapsed = Math.min(0.1, Math.max(0, (timestamp - lastTimestamp) / 1000));
    lastTimestamp = timestamp;
    if (state === "title" || state === "loadout" || state === "help") {
      titleTime += elapsed;
    }
    if (state === "playing") {
      accumulator = Math.min(accumulator + elapsed * debugTimeScale, 0.1 * debugTimeScale);
      let steps = 0;
      const stepLimit = Math.max(6, Math.ceil(debugTimeScale * 8));
      while (accumulator >= FIXED_STEP && steps < stepLimit && state === "playing") {
        stepGame(FIXED_STEP);
        accumulator -= FIXED_STEP;
        steps += 1;
      }
      if (steps >= stepLimit || state !== "playing") accumulator = 0;
    }
    render();
    window.requestAnimationFrame(frame);
  }

  function installDebugApi() {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("debug")) return;
    window.PB_GAME_DEBUG = {
      snapshot() {
        return {
          state,
          waveIndex,
          waveName: currentWave.name,
          themeId,
          weaponId: run ? run.stats.weaponId : selectedWeapon,
          score: run ? run.score : 0,
          kills: run ? run.kills : 0,
          time: run ? run.time : 0,
          hp: player ? player.hp : 0,
          shield: player ? player.shield : 0,
          energy: player ? player.energy : 0,
          dashTime: player ? player.dashTime : 0,
          dashTimer: player ? player.dashTimer : 0,
          playerX: player ? player.x : 0,
          playerY: player ? player.y : 0,
          enemies: enemies.filter((enemy) => !enemy.dead).length,
          enemyList: enemies
            .filter((enemy) => !enemy.dead)
            .map((enemy) => ({
              id: enemy.id,
              type: enemy.type,
              x: enemy.x,
              y: enemy.y,
              r: enemy.r,
              hp: enemy.hp,
              elite: enemy.elite,
            })),
          spawners: spawners.length,
          queued: spawnQueue.length,
          playerBullets: playerBullets.length,
          enemyBullets: enemyBullets.length,
          boss: boss
            ? {
                hp: boss.hp,
                maxHp: boss.maxHp,
                phase: boss.phase,
                dead: boss.dead,
                telegraph: boss.telegraph ? boss.telegraph.type : null,
              }
            : null,
          combo: run ? run.combo : 0,
          comboMax: run ? run.comboMax : 0,
          upgrades: run ? { ...run.upgradeLevels } : {},
          hardMode: run ? run.hard : hardMode,
          autoPlay: debugAutoPlay,
          timeScale: debugTimeScale,
          overlayClass: overlay.className,
          overlayText: overlay.textContent.replace(/\s+/g, " ").trim().slice(0, 180),
          result: result ? { ...result, upgradeLevels: { ...result.upgradeLevels } } : null,
        };
      },
      start(weaponId = "pulse", hard = false) {
        startRun(weaponId, hard);
      },
      showLoadout,
      showTitle,
      completeWave() {
        if (state !== "playing" || waveIndex >= WAVES.length) return false;
        spawnQueue = [];
        spawners = [];
        for (const enemy of enemies) enemy.dead = true;
        cleanupWorld();
        enemyBullets = [];
        clearPending = true;
        bossEnding = false;
        clearTimer = 0.02;
        return true;
      },
      damageBoss(fraction = 0.2) {
        if (state !== "playing" || !boss || boss.dead) return false;
        damageEnemy(boss, boss.maxHp * fraction, {
          final: true,
          source: "debug",
          silentHit: true,
        });
        return true;
      },
      killPlayer() {
        if (state !== "playing") return false;
        player.invuln = 0;
        player.shield = 0;
        player.hp = 1;
        damagePlayer(999, player.x + 12, player.y);
        return true;
      },
      setEnergy(value) {
        if (!player) return;
        player.energy = CORE.clamp(Number(value) || 0, 0, 100);
      },
      setAutoPlay(enabled) {
        debugAutoPlay = Boolean(enabled);
        if (!debugAutoPlay) {
          mouse.down = false;
          for (const code of ["KeyW", "KeyA", "KeyS", "KeyD"]) keys.delete(code);
        }
        return debugAutoPlay;
      },
      setSpeed(value) {
        debugTimeScale = CORE.clamp(Number(value) || 1, 0.25, 8);
        return debugTimeScale;
      },
      spawn(type = "crawler", count = 1) {
        if (state !== "playing" || !ENEMIES[type] || type === "boss") return 0;
        let spawned = 0;
        for (let index = 0; index < count; index += 1) {
          const point = findSpawnPoint(type, false);
          spawnEnemy(type, point.x, point.y, false);
          spawned += 1;
        }
        return spawned;
      },
    };
  }

  installDebugApi();
  showTitle();
  window.requestAnimationFrame(frame);
})();
