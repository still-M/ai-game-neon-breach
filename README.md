# 霓虹裂隙 / NEON BREACH

一款零依赖、可在桌面浏览器直接游玩的像素风俯视角 Roguelite 射击游戏。单竞技场、三重波次、随机三选一强化与三阶段 Boss 构成完整单局体验，全部美术和音频均由代码实时生成。

- 在线游玩：<https://still-m.github.io/neon-breach/>
- GitHub 仓库：<https://github.com/still-M/neon-breach>

## 玩法

1. 从三把武器中选择初始装备。
2. 清除三波递增的敌人编队，每波结束后从三张强化中选择一张。
3. 击败三阶段首领“裂隙母体”。
4. 结算得分、最高连击和本局构筑，并刷新本地纪录。

单局通常持续约 3～6 分钟。首次通关后会解锁“过热协议”：敌人生命提高、得分提高，并提供额外重玩压力。

### 操作

| 操作 | 按键 |
|---|---|
| 移动 | `WASD` 或方向键 |
| 瞄准 | 鼠标 |
| 射击 | 鼠标左键，可按住连发 |
| 冲刺 | `Space`、`Shift` 或鼠标右键 |
| 能量脉冲 | `E`，能量满后清除敌方子弹并造成范围伤害 |
| 暂停 | `Esc` 或 `P` |
| 静音 | `M` |

菜单和强化选择同时支持鼠标与数字键。冲刺期间短暂无敌，可以穿过敌人和敌方子弹，但不能穿过障碍。

## 内容

### 武器

| 武器 | 定位 | 特点 |
|---|---|---|
| 脉冲手炮 | 均衡 | 高射速、稳定命中，适合持续输出 |
| 裂变霰弹 | 近距爆发 | 五枚弹丸大散布，贴近时伤害极高 |
| 磁轨长枪 | 远程穿透 | 单发高伤害，初始穿透两个敌人 |

### 敌人

- **蚀虫**：高速追击并包围玩家。
- **哨兵**：保持距离，锁定后发射瞄准弹。
- **猎犬**：直线预警后高速冲撞。
- **孢子**：靠近后倒计时自爆，会波及周围敌人。
- **裂隙母体**：三阶段 Boss，使用环形弹幕、瞄准齐射、旋转十字弹幕与召唤增援。

### 强化

十二种强化不重复出现在同一组三选一中，每种最多叠加两层：

`超频弹芯`、`扳机伺服`、`分裂枪管`、`钨芯穿甲`、`反射涂层`、`爆裂弹头`、`弱点扫描`、`相位引擎`、`回收集成`、`相位护盾`、`伴飞无人机`、`震爆扩容`。

## 启动

项目没有第三方运行依赖，不需要执行 `npm install`。

```powershell
npm start
```

然后打开 <http://127.0.0.1:4173>。

也可以直接打开 `index.html`，但推荐通过本地服务器运行，以确保浏览器对本地存档的行为一致。

## 开发与测试

```powershell
npm run check
npm test
npm run verify
npm run test:browser
```

- `npm run check`：检查全部 JavaScript 和服务器脚本语法。
- `npm test`：运行核心算法与数据完整性测试。
- `npm run verify`：执行语法检查和单元测试。
- `npm run test:browser`：启动本地服务器与无头 Chrome/Edge，自动验证标题、说明、选武器、真实射击、暂停、强化、Boss 三阶段、胜负结算、过热协议和本地存档流程。

浏览器测试也可以执行完整自动通关：

```powershell
$env:SMOKE_AUTOPLAY = "1"
$env:SMOKE_WEAPON = "rail"
npm run test:browser
```

`SMOKE_WEAPON` 可选 `pulse`、`scatter`、`rail`；添加 `$env:SMOKE_HARD = "1"` 可验证过热协议。截图输出到被 Git 忽略的 `screenshots/local/`。

仅在地址后添加 `?debug=1` 时会启用 `window.PB_GAME_DEBUG`，用于自动化测试、跳过波次、模拟击杀和调整模拟速度。正常游玩地址不会暴露调试接口。

## 技术结构

```text
.
├─ index.html
├─ styles.css
├─ favicon.svg
├─ server.mjs
├─ src/
│  ├─ data.js       武器、敌人、波次、强化和主题数据
│  ├─ core.js       向量、碰撞、加权随机和格式化工具
│  ├─ audio.js      WebAudio 合成音效与生成的背景节奏
│  ├─ render.js     Canvas 像素场景、角色、HUD 与特效
│  └─ game.js       状态机、战斗、Boss、强化、输入、存档和 UI
├─ tests/
│  ├─ core.test.js
│  └─ data.test.js
├─ scripts/
│  └─ browser-smoke.mjs
└─ .github/workflows/
   ├─ ci.yml
   └─ pages.yml
```

### 实现要点

- 逻辑画布固定为 `480×270`，通过最近邻采样等比缩放。
- 战斗模拟固定为 60 Hz，渲染跟随浏览器刷新。
- 世界由 Canvas 绘制，菜单与卡片使用 HTML 覆盖层。
- 音效与节奏全部由 WebAudio 合成，不加载外部音频或图片。
- 使用圆形对矩形碰撞与障碍探测转向，不引入物理引擎或寻路库。
- 存档使用 `localStorage` 的 `neon_breach_save_v1` 键，写入失败时游戏仍可继续。
- 暂停、强化选择、窗口失焦和页面隐藏都会冻结战斗状态。
- 减少高强度闪烁，并在暂停菜单提供震动开关。

## GitHub Pages

仓库已经包含 `.github/workflows/pages.yml`。推送到 GitHub 后：

1. 打开仓库的 `Settings → Pages`。
2. 将 `Source` 设置为 `GitHub Actions`。
3. 推送到 `main` 或手动运行 `Deploy GitHub Pages` 工作流。

页面完全由静态文件组成，不需要构建步骤。
