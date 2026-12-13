# HLTV Top 20 实时计算引擎 & 数据雷达图看板 (`v1.2.0` · Rating 3.0)

一款面向 Counter-Strike 2 (CS2) 电竞数据爱好者的 **HLTV 年度 Top 20 最佳选手实时计算、过程拆解与多维数据雷达图分析桌面/网页应用**。全面升级至 **HLTV Rating 3.0 + Round Swing (RS)** 评价体系，内置 **2026 年 12 月核验版 30 人一线基线快照**（完整校准 ZywOo 6 MVP / donk 3 MVP 与全部 2026 S 级赛事荣誉），配备 **一线资格门槛防刷分机制** 与 **四重实时数据更新引擎**。

---

## `v1.2.0` 核心升级亮点

- **HLTV Rating 3.0 + Round Swing (RS) 全面升级**
  - 对齐 HLTV 官方现行标准：**Rating 3.0**（含 2026 校准与经济修正六维子指标；截至 2026 年 12 月官方尚未单独发布 Rating 3.1），以核心指标 **Round Swing (RS, %)** 替代传统 Impact，驱动五步评分公式、8 维/6 维雷达图与 What-If 模拟器。
- **2026 全年 HLTV MVP & 赛事荣誉精确核验**
  - **ZywOo（6 座 MVP）**：IEM Kraków 2026 (1.59)、PGL Cluj-Napoca 2026、IEM Rio 2026、BLAST Rivals 2026 S1、StarLadder StarSeries Fall 2026 (1.50)、ESL Pro League S24。
  - **donk（3 座 MVP）**：PGL Astana 2026 (1.61)、Esports World Cup 2026 (1.50)、BLAST Open Porto 2026 (1.40)。
  - 同步补全 **m0NESY**（IEM Cologne Major 2026）、**ropz**（BLAST Open Rotterdam）、**NiKo**（BLAST Bounty Winter）、**KSCERATO**（BLAST Rivals S2）、**YEKINDAR**（PGL Masters Bucharest）、**w0nderful**（IEM Atlanta 1.31）、**makazze**（EPL S23）及 **PGL Major Singapore 2026**（NAVI 夺冠、FURIA 亚军）等全部 2026 大赛记录，阵容同步 Valve VRS `2026_12_07`。
- **一线大赛资格门槛 & 防二三线刷分机制**
  - 默认启用 **大赛资格门槛 (`minBigEventMaps >= 30`)**，并在桌面端采集与手动导入默认开启 **「仅更新一线候选池（自动过滤二三线选手）」**，同时将默认采集预设锁定至 `matchType=BigEvents`、彻底禁止为未核验新选手虚构大赛地图/Major 数据，防止非一线刷分选手（如低级别赛事高分样本）混入 Top 20。

---

## 核心特性

### 1. 四重实时数据中心
严格遵循公开网页与 API 合规规范（不绕过任何 Cloudflare / 人机验证）：
- **方案 1 · 桌面端 HLTV 可见窗口实时采集（`.exe` 专属）**：内置采集窗口一键直达 `2026 大赛总榜 (Big Events · 推荐)`、`Majors`、`淘汰赛/场馆`、`vs Top 10`、`vs Top 5` 筛选页；用户在可见窗口浏览并自行完成验证后点击「提取当前页数据」即可合并更新并自动持久化。
- **方案 2 · Valve VRS + Liquipedia 自动同步**：一键拉取 Valve 官方 VRS 仓库（`ValveSoftware/counter-strike_regional_standings/live/2026`）最新排名与 5 人现役大名单，结合 Liquipedia CS2 MediaWiki API 刷新肖像与队伍变更明细。
- **方案 3 · 浏览器一键书签脚本（Bookmarklet）**：网页版在任意 `hltv.org/stats/players` 筛选页点击书签即可按所选维度提取表格并推送至本地服务（默认开启一线池过滤）。
- **方案 4 · 2026-12 核验基线快照 + 多维度手动导入**：支持 `JSON / CSV / HLTV HTML` 与 7 种目标维度（`overall` / `bigEvents` / `majors` / `arena` / `vsTop5` / `vsTop10` / `vsTop20`），支持一键恢复默认快照。

### 2. 五步透明 Top 20 计算过程可视化
- 实时展示选中选手的完整代入等式（五步贡献值严格加和等于总分）。
- 配备分阶段堆叠瀑布条与 5 张可展开计算明细卡：完整呈现原始指标、选手池均值与标准差（Mean ± StdDev）、Z-Score、0–100 标准化得分、权重占比及实得分数。

### 3. 双模式交互式 SVG 数据雷达图 & 双人对比
- **Top 20 评分模型（8 维）**：`Rating 3.0`、大赛表现、Major 发挥、淘汰赛/场馆、对阵 Top 10、回合波动 RS、MVP/EVP 荣誉、稳定性。
- **HLTV 赛场风格（6 维）**：火力输出、首杀与 RS、协同 KAST、残局能力、存活效率、稳定下限。
- 支持叠加 **Top 20 均值基准多边形**、悬停查看精确分数与池内百分位排名，以及 **双人对比模式（Head-to-Head）** 的双多边形叠加与逐阶段得分差拆解。

### 4. 实时权重调参 & What-If 情景模拟器
- 内置 `HLTV 官方均衡`、`大赛/Major 优先`、`极致火力`、`稳定性优先` 四套预设及自定义滑块、大赛地图数资格门槛过滤器，实时呈现 `▲ +N` / `▼ -N` / `NEW` 排名变化。
- What-If 模拟器支持临时调整任意选手的 `Rating 3.0`、`Round Swing (RS)`、Major/Arena Rating 或增减各级别 MVP/EVP，即时观测雷达图与 Top 20 排位变动。

---

## 项目结构

```text
hltv-top20-calculator/
├── client/                   # Vite + React 18 + TypeScript + Tailwind CSS 前端应用（Rating 3.0 + 4-Tab 数据中心）
├── server/                   # Express + TypeScript 后端（REST API / Valve VRS + Liquipedia 同步 / 防刷分多维度导入 / 持久化）
├── shared/                   # 前后端共享的纯 TypeScript 类型定义与 Rating 3.0 五步评分引擎
├── desktop/                  # Electron 桌面外壳（含 HLTV 可见采集窗口 & Windows 便携版 .exe 打包）
├── data/
│   └── players-snapshot.json # 2026-12-13 核验版 30 位全球一线 CS2 选手基线快照
├── docs/
│   └── top20-methodology.md  # HLTV Rating 3.0 & Top 20 评选方法论、资格门槛与数学公式详解
├── .github/workflows/
│   └── build-exe.yml         # GitHub Actions 手动触发构建 Windows .exe 工作流
└── package.json              # 根工作区开发、测试、构建与打包脚本
```

详细评分规则、Rating 3.0 与 Round Swing 指标解析、赛事分级权重及资格门槛设计，请参阅：
👉 **[HLTV Top 20 评选方法论与评分模型文档 (`docs/top20-methodology.md`)](docs/top20-methodology.md)**

---

## 下载 Windows 便携版 `.exe`

无需安装 Node.js 或配置环境，直接前往 GitHub Releases 下载独立便携版 `.exe`：

- **发布页面**：[https://github.com/xiaolongzhu44/hltv-top20-calculator/releases](https://github.com/xiaolongzhu44/hltv-top20-calculator/releases)
- 下载最新便携版 `HLTV-Top20-Calculator-x.y.z.exe` 后直接双击即可启动，支持桌面端内置 HLTV 实时采集窗口与自动持久化。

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
```bash
npm run dev
```
启动后在浏览器访问 `http://localhost:5173`（后端运行在 `http://localhost:3001`）。

### 3. 运行单元测试与构建校验
```bash
# 运行 Vitest 评分引擎、Rating 3.0、Valve VRS 同步与防刷分导入测试
npm test

# 构建后端 (server/dist) 与前端 (client/dist)
npm run build
```

### 4. 打包 Windows 便携版 `.exe`
```bash
npm run build:exe
```
构建完成后，独立可执行文件将生成在 `release/HLTV-Top20-Calculator-1.2.0.exe`。

---

## 免责声明与数据说明

- 本项目为开源电竞数据分析与可视化工具，非 HLTV.org 或 Valve 官方产品。
- 内置数据快照基于 2026 赛季截至 12 月公开赛事、HLTV MVP 归属与 Valve VRS 排名整理；HLTV 实时采集采用正常可见浏览器窗口由用户自主浏览与触发，严格遵守公开 HTTP 规范，不绕过任何 Cloudflare 防护或人机验证。
