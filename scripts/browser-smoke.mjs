import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.SMOKE_PORT) || 9333;
const baseUrl = process.env.GAME_URL || "http://127.0.0.1:4173/";
const screenshotDirectory = join(root, "screenshots", "local");
const chromeCandidates = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

const sleep = (milliseconds) => new Promise((resolvePromise) => setTimeout(resolvePromise, milliseconds));

function findChrome() {
  const candidate = chromeCandidates.find((path) => existsSync(path));
  if (!candidate) throw new Error("未找到 Chrome 或 Edge，可通过 CHROME_PATH 指定浏览器路径。");
  return candidate;
}

async function waitForPageTarget() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === "page");
      if (page) return page;
    } catch {
      await sleep(120);
    }
  }
  throw new Error("浏览器调试端口没有就绪。");
}

class CdpConnection {
  constructor(url) {
    this.url = url;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    this.socket = new WebSocket(this.url);
    await new Promise((resolvePromise, rejectPromise) => {
      this.socket.addEventListener("open", resolvePromise, { once: true });
      this.socket.addEventListener("error", rejectPromise, { once: true });
    });
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(`${message.error.code}: ${message.error.message}`));
        else pending.resolve(message.result);
        return;
      }
      const handlers = this.listeners.get(message.method) || [];
      for (const handler of handlers) handler(message.params);
    });
  }

  on(method, handler) {
    const handlers = this.listeners.get(method) || [];
    handlers.push(handler);
    this.listeners.set(method, handlers);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolvePromise, rejectPromise) => {
      this.pending.set(id, { resolve: resolvePromise, reject: rejectPromise });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.socket?.close();
  }
}

async function main() {
  if (!existsSync(join(root, "index.html"))) throw new Error("项目根目录无效。");
  await mkdir(screenshotDirectory, { recursive: true });
  let serverProcess = null;
  if (!baseUrl.startsWith("file:")) {
    try {
      const response = await fetch(baseUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    } catch {
      serverProcess = spawn(process.execPath, ["server.mjs"], { cwd: root, stdio: "ignore" });
      let ready = false;
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await sleep(120);
        try {
          const response = await fetch(baseUrl);
          if (response.ok) {
            ready = true;
            break;
          }
        } catch {
          continue;
        }
      }
      if (!ready) {
        serverProcess.kill();
        throw new Error(`游戏服务器无法启动：${baseUrl}`);
      }
    }
  }
  const profileDirectory = join(tmpdir(), `neon-breach-smoke-${Date.now()}`);
  const chrome = spawn(
    findChrome(),
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--no-first-run",
      "--no-default-browser-check",
      "--mute-audio",
      "--window-size=1440,900",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDirectory}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let cdp;
  const problems = [];
  try {
    const target = await waitForPageTarget();
    cdp = new CdpConnection(target.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Log.enable");
    cdp.on("Runtime.exceptionThrown", (params) => {
      const details = params.exceptionDetails;
      problems.push(`EXCEPTION: ${details.exception?.description || details.text}`);
    });
    cdp.on("Runtime.consoleAPICalled", (params) => {
      if (params.type !== "error") return;
      const text = params.args.map((argument) => argument.value || argument.description || "").join(" ");
      problems.push(`CONSOLE: ${text}`);
    });
    cdp.on("Log.entryAdded", (params) => {
      if (params.entry.level === "error") problems.push(`LOG: ${params.entry.text}`);
    });
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Page.navigate", { url: `${baseUrl}?debug=1` });

    const evaluate = async (expression, userGesture = false) => {
      const result = await cdp.send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
        userGesture,
      });
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      }
      return result.result.value;
    };
    const waitFor = async (expression, timeout = 6000) => {
      const deadline = Date.now() + timeout;
      let value;
      while (Date.now() < deadline) {
        value = await evaluate(expression);
        if (value) return value;
        await sleep(80);
      }
      throw new Error(`等待条件超时：${expression}`);
    };
    const snapshot = () => evaluate("window.PB_GAME_DEBUG.snapshot()");
    const click = (selector) =>
      evaluate(
        `(() => { const element = document.querySelector(${JSON.stringify(selector)}); if (!element) return false; element.click(); return true; })()`,
        true,
      );
    const key = (code, keyValue) =>
      evaluate(
        `(() => {
          const event = new KeyboardEvent("keydown", { code: ${JSON.stringify(code)}, key: ${JSON.stringify(keyValue)}, bubbles: true });
          window.dispatchEvent(event);
          window.dispatchEvent(new KeyboardEvent("keyup", { code: ${JSON.stringify(code)}, key: ${JSON.stringify(keyValue)}, bubbles: true }));
        })()`,
      );
    const capture = async (name) => {
      const image = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
      const path = join(screenshotDirectory, name);
      await writeFile(path, Buffer.from(image.data, "base64"));
      return path;
    };
    const assert = (condition, message, details) => {
      if (condition) return;
      const suffix = details === undefined ? "" : `\n${JSON.stringify(details, null, 2)}`;
      throw new Error(`${message}${suffix}`);
    };

    await waitFor("document.readyState === 'complete' && !!window.PB_GAME_DEBUG");
    await sleep(250);
    let current = await snapshot();
    assert(current.state === "title", "标题状态异常", current);
    assert(current.overlayText.includes("开始行动"), "标题页缺少开始按钮", current);
    await capture("01-title.png");

    await click('[data-action="help"]');
    current = await snapshot();
    assert(current.state === "help", "操作说明未打开", current);
    await capture("02-help.png");
    await click('[data-action="back-title"]');

    await click('[data-action="start"]');
    assert((await snapshot()).state === "loadout", "武器选择页未打开");
    await click('[data-action="weapon"][data-id="scatter"]');
    await capture("03-loadout.png");
    await click('[data-action="deploy"]');
    await sleep(700);
    current = await snapshot();
    assert(current.state === "playing" && current.waveIndex === 0, "第一波未开始", current);
    assert(current.weaponId === "scatter", "武器选择未生效", current);
    await capture("04-gameplay.png");

    const canvasRect = await evaluate(
      `(() => { const rect = document.getElementById("game").getBoundingClientRect(); return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }; })()`,
    );
    const mouseX = canvasRect.left + canvasRect.width * 0.62;
    const mouseY = canvasRect.top + canvasRect.height * 0.55;
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: mouseX,
      y: mouseY,
    });
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: mouseX,
      y: mouseY,
      button: "left",
      clickCount: 1,
    });
    await sleep(110);
    const firing = await snapshot();
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: mouseX,
      y: mouseY,
      button: "left",
      clickCount: 1,
    });
    assert(firing.playerBullets > 0, "按住鼠标没有生成玩家子弹", firing);

    await waitFor("window.PB_GAME_DEBUG.snapshot().enemyList.length > 0", 4000);
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: mouseX,
      y: mouseY,
      button: "left",
      clickCount: 1,
    });
    const combatDeadline = Date.now() + 6500;
    let lastTargetId = -1;
    while (Date.now() < combatDeadline) {
      const botState = await snapshot();
      if (botState.state !== "playing") break;
      if (botState.enemyList.length > 0) {
        const target = botState.enemyList.reduce((closest, enemy) => {
          if (!closest) return enemy;
          const currentDistance = Math.hypot(enemy.x - botState.playerX, enemy.y - botState.playerY);
          const closestDistance = Math.hypot(closest.x - botState.playerX, closest.y - botState.playerY);
          return currentDistance < closestDistance ? enemy : closest;
        }, null);
        lastTargetId = target.id;
        const targetX = canvasRect.left + (target.x / 480) * canvasRect.width;
        const targetY = canvasRect.top + (target.y / 270) * canvasRect.height;
        await cdp.send("Input.dispatchMouseEvent", {
          type: "mouseMoved",
          x: targetX,
          y: targetY,
        });
      }
      await sleep(75);
    }
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: mouseX,
      y: mouseY,
      button: "left",
      clickCount: 1,
    });
    const afterCombat = await snapshot();
    assert(lastTargetId >= 0, "战斗测试未观察到敌人", afterCombat);
    assert(afterCombat.kills > 0, "真实瞄准射击未能击杀敌人", afterCombat);
    assert(afterCombat.hp > 0, "战斗测试中玩家意外死亡", afterCombat);
    await capture("04b-combat.png");

    await evaluate("window.PB_GAME_DEBUG.setEnergy(100)");
    await key("KeyE", "e");
    await sleep(180);
    const afterEmp = await snapshot();
    assert(afterEmp.energy < 100, "能量脉冲按键没有消耗能量", afterEmp);
    await key("Space", " ");
    await sleep(55);
    const afterDash = await snapshot();
    assert(
      afterDash.dashTime > 0 || afterDash.dashTimer > 0,
      "Space 没有触发冲刺",
      afterDash,
    );
    await sleep(220);

    await key("Escape", "Escape");
    const paused = await snapshot();
    assert(paused.state === "paused", "ESC 未暂停", paused);
    await sleep(350);
    const pausedLater = await snapshot();
    assert(Math.abs(pausedLater.time - paused.time) < 0.001, "暂停期间计时仍在推进", {
      paused,
      pausedLater,
    });
    await capture("05-pause.png");
    await key("Escape", "Escape");
    assert((await snapshot()).state === "playing", "ESC 未恢复游戏");

    for (let wave = 0; wave < 3; wave += 1) {
      await evaluate("window.PB_GAME_DEBUG.completeWave()");
      await waitFor("window.PB_GAME_DEBUG.snapshot().state === 'upgrade'");
      if (wave === 0) await capture("06-upgrade.png");
      const choicesBefore = await snapshot();
      assert(choicesBefore.waveIndex === wave, "波次结束后进度错误", choicesBefore);
      await click('[data-action="upgrade"]');
      await sleep(280);
      const afterChoose = await snapshot();
      assert(
        afterChoose.state === "playing" && afterChoose.waveIndex === wave + 1,
        "选择强化后没有进入下一波",
        afterChoose,
      );
      const upgradeLevels = Object.values(afterChoose.upgrades).reduce((total, level) => total + level, 0);
      assert(upgradeLevels >= wave + 1, "强化未记录", afterChoose);
    }

    await waitFor("window.PB_GAME_DEBUG.snapshot().boss", 5000);
    await sleep(650);
    current = await snapshot();
    assert(current.waveIndex === 3 && current.boss && current.boss.hp > 0, "Boss 未正常生成", current);
    await capture("07-boss.png");
    await evaluate("window.PB_GAME_DEBUG.damageBoss(0.4)");
    await sleep(260);
    current = await snapshot();
    assert(current.boss && current.boss.phase >= 2, "Boss 未进入第二阶段", current);
    await capture("08-boss-phase2.png");
    await evaluate("window.PB_GAME_DEBUG.damageBoss(0.45)");
    await sleep(240);
    current = await snapshot();
    assert(current.boss && current.boss.phase >= 3, "Boss 未进入第三阶段", current);
    await evaluate("window.PB_GAME_DEBUG.damageBoss(0.3)");
    await waitFor("window.PB_GAME_DEBUG.snapshot().state === 'result'", 5000);
    current = await snapshot();
    assert(current.result?.victory === true, "击败 Boss 后未胜利", current);
    assert(current.overlayText.includes("SECTOR CLEARED"), "胜利结算页面异常", current);
    await capture("09-victory.png");

    await click('[data-action="again"]');
    current = await snapshot();
    assert(current.state === "loadout", "再次行动未进入武器选择", current);
    assert((await evaluate("!!document.querySelector('[data-action=\"toggle-hard\"]')")), "胜利后未解锁过热协议");
    await click('[data-action="toggle-hard"]');
    await click('[data-action="deploy"]');
    await sleep(450);
    current = await snapshot();
    assert(current.state === "playing" && current.hardMode === true, "过热协议未生效", current);
    await evaluate("window.PB_GAME_DEBUG.killPlayer()");
    await sleep(220);
    current = await snapshot();
    assert(current.state === "result" && current.result?.victory === false, "玩家死亡后未进入失败结算", current);
    assert(current.overlayText.includes("SIGNAL LOST"), "失败结算页面异常", current);
    await capture("10-defeat.png");

    await click('[data-action="title"]');
    await sleep(120);
    current = await snapshot();
    assert(current.state === "title", "返回标题失败", current);
    if (process.env.SMOKE_AUTOPLAY === "1") {
      const autoWeapon = process.env.SMOKE_WEAPON || "pulse";
      const autoHard = process.env.SMOKE_HARD === "1";
      await evaluate(
        `(() => {
          window.PB_GAME_DEBUG.setSpeed(4);
          window.PB_GAME_DEBUG.start(${JSON.stringify(autoWeapon)}, ${JSON.stringify(autoHard)});
          window.PB_GAME_DEBUG.setAutoPlay(true);
          return true;
        })()`,
      );
      const autoplayDeadline = Date.now() + 90000;
      let autoplayResult = null;
      let lastReportedWave = -1;
      while (Date.now() < autoplayDeadline) {
        const autoState = await snapshot();
        if (autoState.state === "upgrade") {
          await click('[data-action="upgrade"]');
        } else if (autoState.state === "result") {
          autoplayResult = autoState;
          break;
        } else if (autoState.state === "playing" && autoState.waveIndex !== lastReportedWave) {
          lastReportedWave = autoState.waveIndex;
          console.log(`Autoplay reached wave ${lastReportedWave + 1}`);
        }
        await sleep(100);
      }
      await evaluate("window.PB_GAME_DEBUG.setAutoPlay(false); window.PB_GAME_DEBUG.setSpeed(1);");
      assert(autoplayResult, "自动试玩在限定时间内没有完成一局");
      console.log(
        `Autoplay ${autoWeapon}: victory=${autoplayResult.result?.victory} hp=${autoplayResult.hp} time=${autoplayResult.time.toFixed(1)} kills=${autoplayResult.kills} score=${autoplayResult.score}`,
      );
      await capture("11-autoplay-result.png");
      assert(autoplayResult.result?.victory === true, "自动试玩未击败 Boss", autoplayResult);
      assert(autoplayResult.kills >= 40, "自动试玩击杀数异常偏低", autoplayResult);
    }
    assert(problems.length === 0, "浏览器运行期间捕获到错误", problems);
    console.log("Browser smoke passed");
    console.log(`Screenshots: ${screenshotDirectory}`);
  } finally {
    cdp?.close();
    chrome.kill();
    serverProcess?.kill();
    await sleep(250);
    await rm(profileDirectory, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
