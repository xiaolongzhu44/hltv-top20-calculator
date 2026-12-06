# HLTV Top 20 实时计算引擎 & 数据雷达图看板 (`v1.1.0`)

一款面向 Counter-Strike 2 (CS2) 电竞数据爱好者的 **HLTV 年度 Top 20 最佳选手实时计算、过程拆解与多维数据雷达图分析桌面/网页应用**。内置 **2026 赛季最新基线快照（截至 2026 年 12 月，30 位全球一线选手）**，并集成了 **四重实时数据更新引擎**，支持五步透明公式推导、双模式 SVG 雷达图对比、实时权重调参与 What-If 情景模拟。

---

## 核心特性

### 1. 四重实时数据中心（`v1.1.0` 全新升级）
彻底解决静态快照滞后问题，全部严格遵循公开网页与 API 合规规范（不绕过任何 Cloudflare / 人机验证）：
- **方案 1 · 桌面端 HLTV 可见窗口实时采集（推荐，`.exe` 专属）**：
  - 点击顶部「HLTV 实时采集」直接弹出内置桌面采集窗口，预设一键直达 `2026 总榜`、`Big Events`、`Majors`、`淘汰赛/场馆`、`vs Top 10`、`vs Top 5` 六大 HLTV 统计筛选页。
  - 用户在正常可见窗口内浏览页面（若触发人机验证由用户自行完成），待表格加载后点击 **「提取当前页数据」** 即可自动合并更新选手数据并即时重算 Top 20，修改会自动持久化保存。
- **方案 2 · Valve VRS + Liquipedia 自动同步（一键更新最新阵容）**：
  - 后端直接拉取 Valve 官方 VRS 仓库（`ValveSoftware/counter-strike_regional_standings/live/2026`）最新全球排名与 5 人现役大名单，并结合 Liquipedia CS2 MediaWiki API 自动刷新队伍归属与选手肖像，展示逐条变更明细（如 `jL: NAVI → Vitality`）。
- **方案 3 · 浏览器一键书签脚本（Bookmarklet，网页版专属）**：
  - 在数据中心选择目标更新维度，将书签拖入浏览器收藏栏或一键复制控制台脚本；在浏览器访问任意 `hltv.org/stats/players` 筛选页时点击书签，自动提取表格并推送至本地服务（或复制 JSON 供一键粘贴）。
- **方案 4 · 2026 最新赛季基线快照 + 多维度手动导入**：
  - 内置截至 **2026 年 12 月** 的最新 30 人赛季基线（涵盖 **IEM Kraków 2026**、**IEM Cologne Major 2026**、**Esports World Cup 2026**、**BLAST Open/Rivals 2026**、**ESL Pro League S24**、**IEM Rio 2026**、**PGL Major Singapore 2026** 与 Valve VRS 现役阵容）。
  - 手动导入支持 `JSON / CSV / HLTV HTML` 与目标维度选择（`overall` / `bigEvents` / `majors` / `arena` / `vsTop5` / `vsTop10` / `vsTop20`），并支持一键恢复默认 2026 快照。

### 2. 五步透明 Top 20 计算过程可视化
- 实时展示选中选手的完整代入等式（五步贡献值严格加和等于总分）。
- 配备分阶段堆叠瀑布条与 5 张可展开计算明细卡：完整呈现原始指标、选手池均值与标准差（Mean ± StdDev）、Z-Score、0–100 标准化得分、权重占比及实得分数。

### 3. 双模式交互式 SVG 数据雷达图 & 双人对比
- **Top 20 评分模型（8 维）**：`Rating 2.1`、大赛表现、Major 发挥、淘汰赛/场馆、对阵 Top 10、影响力 Impact、MVP/EVP 荣誉、稳定性。
- **HLTV 赛场风格（6 维）**：火力输出、首杀突破、协同 KAST、残局能力、存活效率、稳定下限。
- 支持叠加 **Top 20 均值基准多边形**、悬停查看精确分数与池内百分位排名，以及 **双人对比模式（Head-to-Head）** 的双多边形叠加与逐阶段得分差拆解。

### 4. 实时权重调参 & What-If 情景模拟器
- 内置 `HLTV 官方均衡`、`大赛/Major 优先`、`极致火力`、`稳定性优先` 四套预设及自定义滑块、最低 Big Event 地图数过滤器，实时呈现 `▲ +N` / `▼ -N` / `NEW` 排名变化。
- What-If 模拟器支持临时修改任意选手的 Rating 切片或增减各级别 MVP/EVP，即时观测雷达图与 Top 20 排位变动。

---

## 项目结构

```text
hltv-top20-calculator/
├── client/                   # Vite + React 18 + TypeScript + Tailwind CSS 前端应用（含 4-Tab 实时数据中心）
├── server/                   # Express + TypeScript 后端（REST API / Valve VRS + Liquipedia 同步 / 多维度导入 / 持久化）
├── shared/                   # 前后端共享的纯 TypeScript 类型定义与五步评分引擎
├── desktop/                  # Electron 桌面外壳（含 HLTV 可见采集窗口 & Windows 便携版 .exe 打包）
├── data/
│   └── players-snapshot.json # 2026 赛季最新基线快照（30 位全球一线 CS2 选手）
├── docs/
│   └── top20-methodology.md  # HLTV Top 20 评选方法论、赛事分级与数学公式详解
├── .github/workflows/
│   └── build-exe.yml         # GitHub Actions 手动触发构建 Windows .exe 工作流
└── package.json              # 根工作区开发、测试、构建与打包脚本
```

详细评分规则、赛事分级权重（Major / Super-Elite / Elite / Big Event）及数学标准化公式，请参阅：
👉 **[HLTV Top 20 评选方法论与评分模型文档 (`docs/top20-methodology.md`)](docs/top20-methodology.md)**

---

## 下载 Windows 便携版 `.exe`

无需安装 Node.js 或配置环境，直接前往 GitHub Releases 下载独立便携版 `.exe`：

- **最新正式版 (`v1.1.0`)**：[https://github.com/xiaolongzhu44/hltv-top20-calculator/releases/tag/v1.1.0](https://github.com/xiaolongzhu44/hltv-top20-calculator/releases/tag/v1.1.0)
- **全部历史版本**：[https://github.com/xiaolongzhu44/hltv-top20-calculator/releases](https://github.com/xiaolongzhu44/hltv-top20-calculator/releases)
- 下载 `HLTV-Top20-Calculator-1.1.0.exe` 后直接双击即可启动，支持桌面端内置 HLTV 实时采集窗口与自动持久化。

---

## 本地开发、测试与打包

### 环境要求
- **Node.js** `>= 20`（推荐 Node 24 LTS）与 **npm** `>= 10`
- Windows 10 / 11（用于本地构建 `.exe`）

### 1. 安装依赖
```bash
npm run install:all
```

### 2. 启动本地开发环境
同时启动后端服务（端口 `3001`）与 Vite 前端热更新服务器（端口 `5173`，自动代理 `/api`）：
```bash
npm run dev
```
启动后在浏览器访问 `http://localhost:5173`。

### 3. 运行单元测试与构建校验
```bash
# 运行 Vitest 评分引擎、Valve VRS 同步与多维度导入测试
npm test

# 构建后端 (server/dist) 与前端 (client/dist)
npm run build
```

### 4. 打包 Windows 便携版 `.exe`
```bash
npm run build:exe
```
构建完成后，独立可执行文件将生成在 `release/HLTV-Top20-Calculator-1.1.0.exe`。

---

## 免责声明与数据说明

- 本项目为开源电竞数据分析与可视化工具，非 HLTV.org 或 Valve 官方产品。
- 内置数据快照基于 2026 赛季公开赛事与 Valve VRS 排名整理；HLTV 实时采集采用正常可见浏览器窗口由用户自主浏览与触发，严格遵守公开 HTTP 规范，不绕过任何 Cloudflare 防护或人机验证。
