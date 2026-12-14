# HLTV Top 20 年度最佳选手评选方法论与实时计算模型 (`v1.3.0` · Rating 3.0)

本文档系统梳理了 **HLTV Top 20 Players of the Year**（年度最佳选手榜单）在 2026 赛季 **Rating 3.0** 时代的官方评价体系，并在此基础上构建了一套透明、可复现、支持实时调参的五步数学计算模型，用于驱动本项目的实时排行引擎、一线资格门槛过滤与多维雷达图分析。

---

## 一、HLTV 官方评选核心原则

HLTV 年度 Top 20 由 HLTV 编辑部数据与内容团队综合整年（完整赛季周期）在顶级线下赛事中的个人表现评定，遵循四条核心原则：

1. **个人表现优先于团队成绩，但团队走得更远带来更高的舞台权重**：选手必须通过个人数据证明统治力，但只有在顶级赛事淘汰赛（Playoffs）与场馆舞台（Arena）面对顶级强队时的数据才具备最高含金量。
2. **一线大赛资格门槛（Tier-1 Eligibility Gate）**：线上杯赛、地区预选赛及二三线赛事刷分（例如在低级赛事刷出超高 Rating 但缺乏 Big Events 样本的选手）**不具备年度 Top 20 评选资格**。核心样本严格聚焦于 **Big Events**、**Elite / Super-Elite** 顶级赛事与 **Major** 锦标赛。
3. **荣誉含金量分层（MVP & EVP）**：在重要赛事中获得 **MVP**（Most Valuable Player）或 **EVP**（Exceptionally Valuable Player）是区分前十乃至争夺年度 #1 的关键分水岭。同一级别下，Major / Super-Elite 的 MVP 远重于普通 Big Event 的 MVP。
4. **全年稳定性与样本置信度（Consistency & Sample Size）**：短暂的“高光月”无法支撑年度高位，HLTV 会重点考察选手全年的有效大赛地图数（Big Event Maps）、正战绩图率（`Rating >= 1.00`）、高光图率（`Rating >= 1.15`）以及关键赛事是否出现“下限崩盘”。

---

## 二、核心数据指标体系：HLTV Rating 3.0 与 Round Swing (RS)

### 1. HLTV Rating 版本说明（截至 2026 年 12 月）
- **当前官方正式版本**：**HLTV Rating 3.0**（由 HLTV 数据团队于 2025 年 8 月正式推出，并在 2026 赛季持续进行权重校准、决胜无解回合修正与新地图池基准标定）。
- **关于“Rating 3.1”的说明**：截至 2026 年 12 月，HLTV 官方**尚未**独立发布命名为 “Rating 3.1” 的新版本；社区偶有将 2026 年的 Rating 3.0 校准更新口头称为 “3.0+ / 3.1”，但 HLTV 官网与年度评选统一标注为 **Rating 3.0**。

### 2. Rating 3.0 的六大子维度与核心革新
相比旧版 Rating 2.1，**Rating 3.0** 彻底退役了传统 `Impact` 指标，升级为**六大核心子评分**：
1. **Kills（经济修正击杀）**：根据双方武器/经济层级动态折算击杀价值，显著削弱刷 Eco 局与手枪局的数据通胀。
2. **Damage（经济修正伤害）**：按对枪经济预期调整伤害权重。
3. **Survival（存活效率）**：结合保枪合理性与回合胜负语境评估存活价值。
4. **KAST（经济修正有效回合贡献率）**：击杀 / 助攻 / 存活 / 被补枪四合一贡献率。
5. **Multi-Kills（多杀能力）**：单独拆出多杀子评分，奖励单回合破局能力。
6. **Round Swing (RS，回合胜率波动)**：Rating 3.0 的核心旗舰指标，量化选手每次击杀/死亡/补枪/闪光助攻对本方**回合胜率（Win Probability）**的直接拉升幅度（百分比，如 `+3.04%`、`+3.18%`），同时对已经数学定局的回合（如炸弹不足 10 秒且 CT 无拆弹器）进行归零去噪。

| 指标 | 英文全称 | 含义与评价方向 | 顶级水准参考 (Top 20) |
| :--- | :--- | :--- | :--- |
| **Rating 3.0** | HLTV Rating 3.0 | 综合赛场效率总评分，联盟基准 `1.00`（越高越好） | `1.14 – 1.39` |
| **Round Swing (RS)** | Round Swing (%) | 回合胜率拉升均值，替代旧版 Impact（越高越好） | `+1.20% – +3.20%` |
| **KPR** | Kills Per Round | 回合均击杀，衡量直接终结能力（越高越好） | `0.73 – 0.92` |
| **DPR** | Deaths Per Round | 回合均死亡，衡量存活与站位纪律（**越低越好**） | `0.55 – 0.67` |
| **KAST** | Kill / Assist / Survived / Traded | 有效回合贡献率（百分比，越高越好） | `73% – 78%` |
| **ADR** | Average Damage Per Round | 回合均伤害，衡量稳定火力输出（越高越好） | `75 – 96` |
| **Opening Kill Rating** | Opening Duel Rating | 首杀对枪评分，反映破点/控图能力（越高越好） | `1.07 – 1.37` |
| **Clutches Won** | 1vX Clutches Won | 赛季残局胜场数，衡量残局阅读与大心脏能力 | `28 – 54+` |

---

## 三、赛事分级体系（Event Tiers）

HLTV 按照参赛强队数量（Top 5 / Top 10 / Top 20 覆盖率）、赛制深度（瑞士轮 + 场馆 BO3/BO5 淘汰赛）与历史声望，将年度赛事划分为五个层级：

| 赛事级别 (`tier`) | 中文称谓 | 2026 代表赛事示例 | MVP 基准分 | EVP 基准分 |
| :--- | :--- | :--- | :---: | :---: |
| **`major`** | Major 锦标赛 | IEM Cologne Major 2026, PGL Major Singapore 2026 | **10.0** | **4.5** |
| **`super_elite`** | Super-Elite 超顶级大赛 | IEM Kraków 2026 | **7.5** | **3.5** |
| **`elite`** | Elite 顶级大赛 | ESL Pro League S23 / S24, Esports World Cup 2026, BLAST Open Rotterdam / Porto 2026, BLAST Rivals S1 / S2, BLAST Bounty Winter 2026 | **5.5** | **2.5** |
| **`big_event`** | Big Events 大型赛事 | PGL Cluj-Napoca 2026, PGL Astana 2026, PGL Masters Bucharest 2026, IEM Rio 2026, IEM Atlanta 2026, StarLadder StarSeries Fall 2026 | **4.0** | **1.75** |
| `studio / medium` | 中小型线下/线上赛 | 地区杯赛、二三线预选赛（**不计入 Top 20 资格**） | 不计入 | 不计入 |

> **质量修正系数**：实际计算中，荣誉得分会结合选手在该届赛事的个人 Rating 进行微调（例如 IEM Kraków 1.59 MVP 或 PGL Astana 1.61 MVP 拥有更高含金量加成）：
> $$\text{AccoladeScore} = \text{BaseTierPoints} \times \left(1 + \max(-0.15,\; (\text{EventRating} - 1.15) \times 0.6)\right)$$

---

## 四、一线资格门槛与防刷分机制（Tier-1 Eligibility Gate）

为了杜绝二三线刷分选手（例如未打满一线 Big Events、却在低级别赛事中刷出高 Rating 的选手如 `s1mple`）污染年度 Top 20 榜单，本引擎在 `v1.2.0` 起实施三层硬性保护：

1. **默认大赛样本门槛（`minBigEventMaps >= 30`）**：评分引擎默认仅允许全年拥有至少 **30 张一线 Big Event 地图**的选手进入 Top 20 评选池（用户仍可通过顶部调参滑块自由调整 `0–120` 门槛）。
2. **HLTV 采集默认锁定 `matchType=BigEvents`**：桌面端采集窗口与书签脚本的默认总榜预设已切换为 **2026 大赛总榜 (`matchType=BigEvents`)**，不再默认拉取混杂二三线杯赛的未筛选页面。
3. **一线候选池保护模式（`onlyUpdateExisting: true`）与严禁虚构大赛数据**：在合并 HLTV 表格时默认仅更新现有 30 人一线候选池，自动跳过非一线选手并报告过滤数量；即使关闭该保护手动导入全新选手，后端也**绝不虚构** `bigEventMaps` / `majorRating` / `vsTop5Rating`（非大赛切片导入的新选手 `bigEventMaps = 0`），确保无真实大赛履历的选手不会绕过门槛挤进 Top 20。

---

## 五、透明五步数学评分模型（Real-Time Scoring Formula）

本计算引擎采用 **池内 Z-Score 标准化 + 五步加权求和模型**，确保每一步得分之和严格等于最终总分：

$$\text{FinalScore} = \sum_{k=1}^{5} \left( \text{StepScore}_k \times \frac{w_k}{\sum w} \right)$$

| 步骤 | ID | 阶段名称 | 默认权重 | 内部子指标拆解 |
| :---: | :--- | :--- | :---: | :--- |
| **Step 1** | `base_rating` | **基础 Rating 3.0 与核心数据** | **32%** | `Rating 3.0` + `Round Swing (RS)` + `ADR` + `KAST` + `DPR` 五维池内标准化加权 |
| **Step 2** | `event_prestige` | **赛事含金量与大赛表现** | **26%** | `Big Event Rating` + `Arena/Playoff Rating` + `Major Rating` |
| **Step 3** | `opposition` | **对手强度修正** | **16%** | `vs Top 5` + `vs Top 10` + `vs Top 20` |
| **Step 4** | `accolades` | **个人荣誉积分 (MVP & EVP)** | **16%** | 基于 Major / Super-Elite / Elite / Big Event 分级 MVP 与 EVP 质量加权积分归一化 |
| **Step 5** | `consistency` | **样本量与稳定性修正** | **10%** | `mapsAbove100Pct` + `mapsAbove115Pct` + `Big Event Maps` 置信度 |

### 四套内置权重预设（Weight Presets）

| 预设名称 | ID | Base | Prestige | Opposition | Accolades | Consistency | 适用分析视角 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **HLTV 官方均衡** | `hltv-official` | 32% | 26% | 16% | 16% | 10% | 贴近 HLTV 官方评选哲学，兼顾荣誉、大赛与 Rating 3.0 |
| **大赛 / Major 优先** | `major-arena` | 22% | 38% | 14% | 18% | 8% | 放大 Major、淘汰赛舞台与顶级 MVP 含金量 |
| **极致火力优先** | `firepower` | 48% | 18% | 16% | 10% | 8% | 聚焦个人服务器统治力、Rating 3.0 与 Round Swing 上限 |
| **稳定性与下限优先** | `consistency` | 24% | 20% | 18% | 10% | 28% | 奖励全年高出勤、高正战绩图率与零崩盘下限 |

### 双模式数据雷达图体系（0–100 维度）
- **模式 A：Top 20 评分模型（8 维 `formulaRadar`）**：`Rating 3.0`、大赛表现、Major 发挥、淘汰赛/场馆、对阵 Top10、回合波动 RS、MVP/EVP 荣誉、稳定性。
- **模式 B：HLTV 赛场风格（6 维 `gameplayRadar`）**：火力输出、首杀与 RS、协同 KAST、残局能力、存活效率、稳定下限。

---

## 六、2026 赛季数据基线与在线荣誉同步机制 (`v1.3.0`)

`data/players-snapshot.json`（基线版本 `2026-12-14-sg-major`）收录截至 **2026 年 12 月 14 日**（**PGL Major Singapore 2026 完赛后**）的 30 位全球一线 CS2 职业选手：
- **新加坡 Major 完赛核验**：**FURIA 3–1 击败 NAVI 夺冠**（G2 季军，Spirit / Vitality 5–8 名），**molodoy** 以 **1.44 赛事 Rating（决赛 1.52）** 斩获 **PGL Major Singapore 2026 MVP**，**KSCERATO**（1.34）及 NAVI / G2 核心选手收获 Major EVP。
- **2026 全年 24 项官方 HLTV MVP 完整对齐**（同步自 Liquipedia `HLTV/MVP_Awards` 实时表）：
  - **ZywOo（6 MVP）**：IEM Kraków (1.59)、PGL Cluj-Napoca、IEM Rio、BLAST Rivals Spring、StarLadder StarSeries Fall (1.50)、ESL Pro League S24。
  - **donk（3 MVP）**：PGL Astana (1.61)、Esports World Cup (1.50)、BLAST Open Fall (1.40)。
  - **KSCERATO（2 MVP）**：Thunderpick World Championship 2026、BLAST Rivals Fall 2026。
  - **Major & 单项冠军 MVP**：**molodoy**（PGL Major Singapore 2026）、**m0NESY**（IEM Cologne Major 2026）、**ropz**（BLAST Open Spring）、**Spinx**（BLAST Bounty Summer）、**xertioN**（IEM Beijing）、**NiKo**（BLAST Bounty Winter）、**YEKINDAR**（PGL Masters Bucharest）、**w0nderful**（IEM Atlanta）、**makazze**（ESL Pro League S23）。
- **在线更新荣誉机制（`v1.3.0` 新增）**：
  1. **一键在线同步 HLTV MVP (`POST /api/sync/accolades`)**：直连 Liquipedia CS2 MediaWiki API（`HLTV/MVP_Awards`，遵循 `Accept-Encoding: gzip` 与合规 `User-Agent`，免 Cloudflare 拦截），自动解析当年最新 MVP 列表并按赛事分级（Major / Super-Elite / Elite / Big Event）智能去重合并，即时持久化。
  2. **按赛事批量录入 & 单选手荣誉精细编辑 (`POST /api/accolades/event` / `PATCH /api/players/:id/accolades`)**：针对 HLTV 专题文章发布的最新 EVP 榜单，支持按赛事一键批量赋予 MVP + 多名 EVP 或对单个选手逐条增删改荣誉，永久持久化保存并实时刷新 Top 20 排名与 Step 4 荣誉得分。
