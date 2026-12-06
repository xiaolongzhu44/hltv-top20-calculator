# HLTV Top 20 实时计算引擎 & 数据雷达图看板

一款面向 Counter-Strike 2 (CS2) 电竞数据爱好者的 **HLTV 年度 Top 20 最佳选手实时计算、过程拆解与多维数据雷达图分析桌面/网页应用**。内置 2025–2026 赛季 30 位全球一线职业选手完整数据快照（完整覆盖 HLTV 2025 官方 Top 20 及 Top 21–30 边缘竞争者），支持实时权重调参、五步透明公式推导、双模式 SVG 雷达图对比、What-If 情景模拟以及 HLTV 数据同步与多格式导入。

---

## 核心特性

- **五步透明 Top 20 计算过程可视化**
  - 实时展示选中选手的完整代入等式（如 `总分 94.69 = 基础 28.52 + 大赛 25.41 + 强敌 15.14 + 荣誉 16.00 + 稳定 9.62`），五步贡献值严格加和等于总分。
  - 配备分阶段堆叠瀑布条与 5 张可展开计算明细卡：完整呈现原始指标、选手池均值与标准差（Mean ± StdDev）、Z-Score、0–100 标准化得分、权重占比及实得分数。
- **双模式交互式 SVG 数据雷达图**
  - **Top 20 评分模型（8 维）**：`Rating 2.1`、大赛表现、Major 发挥、淘汰赛/场馆、对阵 Top 10、影响力 Impact、MVP/EVP 荣誉、稳定性。
  - **HLTV 赛场风格（6 维）**：火力输出、首杀突破、协同 KAST、残局能力、存活效率、稳定下限。
  - 支持叠加 **Top 20 均值基准多边形**、悬停查看精确分数与池内百分位排名，以及 **双人对比模式（Head-to-Head）** 的双多边形叠加与逐阶段得分差拆解。
- **实时权重调参与四套分析预设**
  - 内置 `HLTV 官方均衡`、`大赛/Major 优先`、`极致火力`、`稳定性优先` 四套预设及自定义滑块、最低 Big Event 地图数过滤器。
  - 毫秒级前端实时重算，排行榜卡片即时呈现 `▲ +N` / `▼ -N` / `NEW` 排名变化徽章，支持展开 `#21–#30` 边缘竞争者列表观察 Top 20 席位更替。
- **What-If 情景模拟器**
  - 临时调整任意选手的 `Rating 2.1`、`Major Rating`、`Arena/Playoff Rating` 或增减不同赛事级别的 `MVP / EVP` 奖牌，即时观测其雷达图形态、五步得分变化及 Top 20 排名跃升。
- **HLTV 合规数据同步 & 多格式数据导入**
  - 支持一键探测并尝试同步 HLTV 公开统计页面（遵循合规原则，遇到 Cloudflare 403 防护时清晰提示并保护本地快照），同时支持通过 **JSON / CSV / HLTV Stats 页面 HTML 片段** 合并或替换选手数据。
- **Windows 独立桌面版（`.exe`）**
  - 支持打包为单文件便携版 Windows `.exe`（内置前端界面、后端 Express 服务与离线数据快照，双击即用，无需安装 Node.js）。

---

## 项目结构

```text
hltv-top20-calculator/
├── client/                  # Vite + React 18 + TypeScript + Tailwind CSS 前端应用
├── server/                  # Express + TypeScript 后端服务（REST API / 导入解析 / 肖像代理 / 静态资源托管）
├── shared/                  # 前后端共享的纯 TypeScript 类型定义与五步评分引擎
├── desktop/                 # Electron 桌面外壳与 Windows 便携版 .exe 打包配置
├── data/
│   └── players-snapshot.json # 2025–2026 赛季 30 位顶级 CS2 选手数据快照
├── docs/
│   └── top20-methodology.md  # HLTV Top 20 评选方法论、赛事分级与数学公式详解
├── .github/workflows/
│   └── build-exe.yml         # GitHub Actions 自动构建 Windows .exe 发布工作流
└── package.json              # 根工作区开发、测试、构建与打包脚本
```

详细评分规则、赛事分级权重（Major / Super-Elite / Elite / Big Event）及数学标准化公式，请参阅：
👉 **[HLTV Top 20 评选方法论与评分模型文档 (`docs/top20-methodology.md`)](docs/top20-methodology.md)**

---

## 下载 Windows 便携版 `.exe`

如果你只想直接体验桌面版，无需配置开发环境，可前往 GitHub Releases 下载最新发布的 Windows 便携版可执行文件：

- **发布页面**：[https://github.com/xiaolongzhu44/hltv-top20-calculator/releases](https://github.com/xiaolongzhu44/hltv-top20-calculator/releases)
- 下载 `HLTV-Top20-Calculator-x.y.z.exe` 后直接双击即可启动（内置离线数据快照与本地服务）。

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
同时启动后端服务（默认端口 `3001`）与 Vite 前端热更新服务器（默认端口 `5173`，自动代理 `/api`）：
```bash
npm run dev
```
启动后在浏览器访问 `http://localhost:5173`。

### 3. 运行单元测试与构建校验
```bash
# 运行 Vitest 评分引擎与后端 API 测试
npm test

# 构建后端 (server/dist) 与前端 (client/dist)
npm run build
```

### 4. 打包 Windows 便携版 `.exe`
```bash
npm run build:exe
```
构建完成后，独立可执行文件将生成在 `release/` 目录下（如 `release/HLTV-Top20-Calculator-1.0.0.exe`）。

---

## 免责声明与数据说明

- 本项目为开源电竞数据分析与可视化工具，非 HLTV.org 官方产品。
- 内置数据快照基于 2025–2026 赛季公开赛事统计整理；HLTV 在线同步功能严格遵守公开 HTTP 规范，不绕过任何 Cloudflare 防护或人机验证，用户可通过内置导入面板自行导入最新公开统计数据。
