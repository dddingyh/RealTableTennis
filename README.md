# 乒乓实验室（Real Table Tennis）（第一人称实验分支）

用手机当球拍，和 AI 打乒乓球。这是一个验证引擎的实验页：重点是球的物理、手机挥拍和对手 AI，人物只是简单模型。
可行性结论和数据见 [docs/FEASIBILITY.md](docs/FEASIBILITY.md)。

## 运行

纯静态网站，不用构建：

```bash
python3 -m http.server 8000
```

打开 <http://localhost:8000/>。鼠标甩动、键盘、触屏滑动都能打。
**用手机当球拍必须是 HTTPS 地址**（浏览器只在 HTTPS 页面开放陀螺仪），部署到 GitHub Pages 后用手机扫页面上的二维码。

## 怎么玩

- 发球：球拍往上一抬把球抛起，再往前挥打出去；没打到会接住重抛，不丢分。
- 跑位自动。正反手看你往哪边挥；靠近身体的球，手机放在哪一侧就准备哪一侧。来球提示会写该用正手还是反手，用错了球会变弱。
- 往前上方带 = 上旋，往前下方切 = 下旋，挥得越快球越快越转；拍面和挥拍的左右朝向决定线路。
- 黄圈是击球点，白圈缩到黄圈大小时就是击球时机。轨迹橙色是上旋，蓝色是下旋。
- 手感分四档：轻松、标准、进阶、纯物理。“拍面辅助”只修正拍面角度，不改你的挥拍方向和发力习惯；0% 就是完全真实的碰撞。
- “你的数据”会记录每一拍，并算出**同样的挥拍不加辅助能不能上台**。用真手机打几十拍后点“复制数据”，就是调参最有用的依据。

## 画风

侧栏“画风”可随时切换，也可以用网址参数 `?art=real`、`?art=anime`、`?art=lab`。

- **真实**：国际赛事现场，写实运动员、LED 屏、看台观众、地面倒影。
- **日漫**：夏日体育馆，日本动漫角色（VRM 模型）、落地窗、积雨云、逆光。
- **实验室**：测试引擎用的简单画面，也是其他画面加载时的临时画面。

画风只读取比赛状态，不影响物理、AI 和手感。代码在 `src/view/art/`：`human.js` 驱动真正的骨骼角色（站姿、步法、转体、握拍），`arena.js`、`places.js` 是场馆，`film.js` 是景深、泛光和调色。真实风的光影在 Blender 里提前算好，首次加载约 0.8 MB（`tools/blender/`，重新生成约半分钟）。人物素材的来源和授权见 [assets/CREDITS.md](assets/CREDITS.md)。

## 代码

| 路径 | 内容 |
|---|---|
| `src/physics/` | 球的飞行、弹跳、球网；球拍碰撞与反解；落点、发球、拍面求解 |
| `src/game/sim.js` | 规则、跑位、手机挥拍的时机判定和辅助 |
| `src/game/ai.js`、`styles.js` | 对手的决策、四种风格、五档水平 |
| `src/controller/` | 手机页：姿态融合、挥拍识别、合成传感器（测试用） |
| `src/net/` | 手机与电脑的连接（PeerJS，来自 realtennis 仓库） |
| `src/view/`、`src/main.js` | three.js 画面和界面 |

## 测试

```bash
for t in physics motion play racket_path camera coach ai; do node tests/$t.test.mjs; done
```

```bash
node tests/feasibility.mjs
```

```bash
node tests/e2e.mjs
```

```bash
node tests/sensor_e2e.mjs
node tests/teach_e2e.mjs            # 教学流程：手机答题、拍面指示、过关
node tests/pose.mjs looper        # 对手的关节角度、球拍是否真的碰到球（speed / chopper / tricky 同理）
```

`sensor_e2e.mjs` 用浏览器仿真的真实传感器事件检查手机页的轴向；`tests/compare_sports.mjs` 是和网球的物理容错对比；两个 e2e 需要 Playwright 和 Chromium。

## 发布前

改过 `src/` 或 `css/` 后运行一次，给文件加版本号，避免手机混用新旧文件：

```bash
node tools/stamp.mjs
```

## 真手机实测

1. 开“练习 → 自由来球”，手感“标准”，来球“混合”，打约 50 球；再切“对打”，对手水平“业余”，打一局。
2. 点“复制数据”，把内容发回来。里面有每一拍的时机、拍面、挥速，以及手机的采样率、延迟、轴向和重力方向判断。
