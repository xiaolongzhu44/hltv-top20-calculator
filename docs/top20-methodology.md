# HLTV Top 20 年度最佳选手评选方法论与实时计算模型

本文档系统梳理了 **HLTV Top 20 Players of the Year**（年度最佳选手榜单）的官方评价体系，并在此基础上构建了一套透明、可复现、支持实时调参的五步数学计算模型，用于驱动本项目的实时排行引擎与多维雷达图分析。

---

## 一、HLTV 官方评选核心原则

HLTV 年度 Top 20 由 HLTV 编辑部数据与内容团队综合整年（通常为完整自然年或赛季周期）在顶级线下赛事中的个人表现评定，遵循四条核心原则：

1. **个人表现优先于团队成绩，但团队走得更远带来更高的舞台权重**：选手必须通过个人数据证明统治力，但只有在顶级赛事淘汰赛（Playoffs）与场馆舞台（Arena）面对顶级强队时的数据才具备最高含金量。
2. **大赛与高对抗环境加权（Context Matters）**：线上赛、二三线预选赛及弱旅刷分会被显著弱化，核心样本聚焦于 **Big Events**（大型线下赛事）、**Elite / Super-Elite** 顶级赛事与 **Major** 锦标赛。
3. **荣誉含金量分层（MVP & EVP）**：在重要赛事中获得 **MVP**（Most Valuable Player）或 **EVP**（Exceptionally Valuable Player）是区分前十乃至争夺年度 #1 的关键分水岭。同一级别下，Major / Super-Elite 的 MVP 远重于普通 Big Event 的 MVP。
4. **全年稳定性与样本置信度（Consistency & Sample Size）**：短暂的“高光月”无法支撑年度高位，HLTV 会重点考察选手全年的有效地图数（Big Event Maps）、正战绩图率（`Rating >= 1.00`）、高光图率（`Rating >= 1.15`）以及关键赛事是否出现“下限崩盘”。

---

## 二、核心数据指标体系（Rating 2.1 与演进）

### 1. HLTV Rating 2.1 核心构成
在 CS2 全面进入 MR12 赛制后，HLTV 推出 **Rating 2.1** 以修正 CS:GO 时代 Rating 2.0 在短赛制和保枪（Save）机制下的评分膨胀问题（降低败局无意义保枪的存活加分，重新校准基准均值至 `1.00`）。其核心由五大子维度及延伸指标构成：

| 指标 | 英文全称 | 含义与评价方向 | 顶级水准参考 (Top 20) |
| :--- | :--- | :--- | :--- |
| **Rating 2.1** | HLTV Rating 2.1 | 综合赛场效率总评分，联盟基准 `1.00`（越高越好） | `1.12 – 1.40` |
| **KPR** | Kills Per Round | 回合均击杀，衡量直接终结能力（越高越好） | `0.70 – 0.93` |
| **DPR** | Deaths Per Round | 回合均死亡，衡量存活与站位纪律（**越低越好**） | `0.56 – 0.68` |
| **KAST** | Kill / Assist / Survived / Traded | 有效回合贡献率（百分比，越高越好） | `72% – 78%` |
| **Impact** | Impact Rating | 影响力评分，综合首杀、多杀与关键残局（越高越好） | `1.10 – 1.50` |
| **ADR** | Average Damage Per Round | 回合均伤害，衡量稳定火力输出（越高越好） | `74 – 97` |
| **Opening Kill Rating** | Opening Duel Rating | 首杀对枪评分，反映破点/控图能力（越高越好） | `1.00 – 1.32` |
| **Clutches Won** | 1vX Clutches Won | 赛季残局胜场数，衡量残局阅读与大心脏能力 | `20 – 55+` |

> **演进说明（Rating 3.0）**：HLTV 在 2025–2026 周期中进一步引入了 **Rating 3.0** 理念，用 **Round Swing（回合胜率波动）** 替代传统 Impact，并引入经济差修正（Eco-Adjustment），降低刷 Eco 局对数据的虚高影响。本项目在保留业界通用的 Rating 2.1 字段结构的同时，通过“对手强度修正”与“淘汰赛/Major 权重”实现等效的高含金量还原。

---

## 三、赛事分级体系（Event Tiers）

HLTV 按照参赛强队数量（Top 5 / Top 10 / Top 20 覆盖率）、赛制深度（瑞士轮 + 场馆 BO3/BO5 淘汰赛）与历史声望，将年度赛事划分为五个层级：

| 赛事级别 (`tier`) | 中文称谓 | 代表赛事示例 (2025–2026) | MVP 基准分 | EVP 基准分 |
| :--- | :--- | :--- | :---: | :---: |
| **`major`** | Major 锦标赛 | BLAST.tv Austin Major, StarLadder Budapest Major, PGL Major | **10.0** | **4.5** |
| **`super_elite`** | Super-Elite 超顶级大赛 | IEM Katowice, IEM Cologne | **7.5** | **3.5** |
| **`elite`** | Elite 顶级大赛 | ESL Pro League, Esports World Cup (EWC), BLAST Open / Rivals / World Final | **5.5** | **2.5** |
| **`big_event`** | Big Events 大型赛事 | IEM Chengdu / Dallas / Rio, PGL Bucharest / Astana, FISSURE Playground | **4.0** | **1.75** |
| `studio / medium` | 中小型线下/线上赛 | 地区预选赛、小型演播室杯赛 | 不计入核心荣誉 | 仅作辅助参考 |

> **质量修正系数**：在实际计算中，荣誉得分还会结合选手在该届赛事的个人 Rating 进行微调（例如 Major MVP 拿到 `1.35` Rating 与拿到 `1.18` Rating 存在含金量差异）：
> $$\text{AccoladeScore} = \text{BaseTierPoints} \times \left(1 + \max(-0.15,\; (\text{EventRating} - 1.15) \times 0.6)\right)$$

---

## 四、情境维度拆分（Context Splits）

单一的“全年总 Rating”极易被小组赛或低级赛事稀释，因此 HLTV 在终审阶段会重点拆解以下四大情境切片：

1. **Big Event Rating（大型赛事总 Rating）**：过滤所有二三线线上赛与预选赛后的核心基准线，是 Top 20 最重要的基础过滤器。
2. **Major Rating（Major 赛事 Rating）**：全年关注度最高、压力最大的两届 Valve 官办锦标赛表现。
3. **Arena / Playoff Rating（场馆与淘汰赛 Rating）**：衡量选手在观众席山呼海啸的 BO3/BO5 淘汰赛与总决赛中是否“软脚”或“大心脏升级”。
4. **对手强度切片（vs Top 5 / Top 10 / Top 20 Rating）**：
   - `vs Top 5`：直接对话世界前五强队时的表现（决定 Top 5 排位的关键）；
   - `vs Top 10`：对阵一线争冠梯队的硬实力检验；
   - `vs Top 20`：面对全体主流一线强队的稳定统治力。

---

## 五、稳定性与样本量修正（Consistency & Sample Size）

- **有效样本置信度（Big Event Maps Confidence）**：通常要求选手全年至少打满 **50–60 张 Big Event 地图**（默认过滤器可调）。当地图样本量低于 `85` 张时，置信度因子平滑衰减；达到 `120+` 张高强度大赛地图时给予满额置信度。
- **下限稳定性（`mapsAbove100Pct`）**：单图 Rating $\ge 1.00$ 的占比。顶级稳定型选手（如 ZywOo、ropz、sh1ro）通常高于 `75%`。
- **上限爆发力（`mapsAbove115Pct`）**：单图 Rating $\ge 1.15$ 的占比，反映单图接管比赛的频率（如 donk 高达 `70%+`）。
- **下限保护（Floor Rating）**：避免出现多届顶级赛事低于 `0.95` 的“掉链子”记录。

---

## 六、透明五步数学评分模型（Real-Time Scoring Formula）

为了在前端实时呈现每名选手的完整推导过程（使每一步得分之和严格等于最终总分），本计算引擎采用 **池内 Z-Score 标准化 + 五步加权求和模型**：

### 1. 池内 Z-Score 标准化（0–100 映射）
对所有通过最小地图数筛选的候选选手池，计算每项指标的均值 $\mu$ 与标准差 $\sigma$：
$$z_i = \begin{cases} \dfrac{x_i - \mu}{\sigma}, & \text{越高越好 (Rating, ADR, KAST 等)} \\[6pt] \dfrac{\mu - x_i}{\sigma}, & \text{越低越好 (DPR)} \end{cases}$$

将 $z_i$ 平滑映射至 $[0, 100]$ 评分区间（基准均值为 `62` 分，每 $+1\sigma$ 增加 `14` 分，并截断于 `[10, 100]`）：
$$S(x_i) = \text{clamp}\big(62 + 14 \cdot z_i,\; 10,\; 100\big)$$

对于荣誉原始总分 $A_i$（非线性长尾分布，部分顶级巨星远超均值），采用对数/平方根压缩叠加池内归一化，确保无 MVP 的稳定选手与多 MVP 巨星之间拉开合理梯度而不会彻底失衡。

### 2. 五大计算阶段与默认权重（总计 100%）

$$\text{FinalScore} = \sum_{k=1}^{5} \left( \text{StepScore}_k \times \frac{w_k}{\sum w} \right)$$

| 步骤 | ID | 阶段名称 | 默认权重 | 内部子指标及权重拆解 |
| :---: | :--- | :--- | :---: | :--- |
| **Step 1** | `base_rating` | **基础 Rating 2.1 与核心数据** | **32%** | `Rating 2.1` + `Impact` + `ADR` + `KAST` + `DPR` 五维池内标准化加权 |
| **Step 2** | `event_prestige` | **赛事含金量与大赛表现** | **26%** | `Big Event Rating` + `Arena/Playoff Rating` + `Major Rating` |
| **Step 3** | `opposition` | **对手强度修正** | **16%** | `vs Top 5` + `vs Top 10` + `vs Top 20` |
| **Step 4** | `accolades` | **个人荣誉积分 (MVP & EVP)** | **16%** | 基于 Major / Super-Elite / Elite / Big Event 分级 MVP 与 EVP 质量加权积分归一化 |
| **Step 5** | `consistency` | **样本量与稳定性修正** | **10%** | `mapsAbove100Pct` + `mapsAbove115Pct` + `Big Event Maps` 置信度 |

### 3. 四套内置权重预设（Weight Presets）

| 预设名称 | ID | Base | Prestige | Opposition | Accolades | Consistency | 适用分析视角 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **HLTV 官方均衡** | `hltv-official` | 32% | 26% | 16% | 16% | 10% | 贴近 HLTV 官方评选哲学，兼顾荣誉、大赛与数据 |
| **大赛 / Major 优先** | `major-arena` | 22% | 38% | 14% | 18% | 8% | 放大 Major、淘汰赛舞台与顶级 MVP 含金量 |
| **极致火力优先** | `firepower` | 48% | 18% | 16% | 10% | 8% | 纯粹考察个人服务器统治力与硬解能力 |
| **稳定性与下限优先** | `consistency` | 24% | 20% | 18% | 10% | 28% | 奖励全年高出勤、高正战绩图率与零崩盘下限 |

### 4. 双模式数据雷达图体系（0–100 维度）

- **模式 A：Top 20 评分模型（8 维 `formulaRadar`）**
  1. `Rating 2.1`（综合效率）
  2. `大赛表现`（Big Event Rating）
  3. `Major 发挥`（Major Rating）
  4. `淘汰赛/场馆`（Arena/Playoff Rating）
  5. `对阵 Top10`（vs Top 10 & Top 5 综合）
  6. `影响力 Impact`（Impact & 首杀）
  7. `MVP/EVP 荣誉`（分层荣誉积分）
  8. `稳定性`（图率稳定性与样本量）
- **模式 B：HLTV 赛场风格（6 维 `gameplayRadar`）**
  1. `火力输出`（ADR + KPR）
  2. `首杀突破`（Opening Kill Rating + Impact）
  3. `协同 KAST`（KAST）
  4. `残局能力`（Clutches Won）
  5. `存活效率`（低 DPR + K/D Ratio）
  6. `稳定下限`（`mapsAbove100Pct` + `mapsAbove115Pct`）

---

## 七、公开数据源探测结论与合规同步策略

在项目初始化阶段，我们对相关公开 HTTP 端点进行了标准、合规的只读 HTTP GET 探测（绝不尝试绕过 Cloudflare、验证码或反爬机制）：

| 目标端点 | 请求方式 | 实测 HTTP 状态 | 结论与架构处理 |
| :--- | :--- | :--- | :--- |
| `https://www.hltv.org/stats/players` | 标准 HTTP GET | `403 Forbidden` (`Server: cloudflare`) | HLTV 公开页面启用了 Cloudflare 托管防护。后端 `/api/sync/hltv` 遵循合规原则，若遇到 `403` 返回清晰的 `cloudflare_protected` 状态与中文说明，保留本地校准快照，并引导用户通过手动导入（JSON / CSV / 浏览器复制的 HLTV Stats 表格 HTML）更新实时数据。 |
| `https://www.hltv.org/ranking/teams` | 标准 HTTP GET | `403 Forbidden` (`Server: cloudflare`) | 同上，受 Cloudflare 防护。 |
| `https://liquipedia.net/counterstrike/api.php` | 标准 HTTP GET + `Accept-Encoding: gzip` + 合规 `User-Agent` | `200 OK` | Liquipedia 公开 MediaWiki API（遵循官方 gzip 与速率规范）可直接访问，可用于核验选手档案与公开肖像资源 (`liquipedia.net/commons/images/...`)。 |

---

## 八、数据快照说明

本项目内置的 `data/players-snapshot.json` 收录了 2025–2026 赛季 **30 名全球一线 CS2 职业选手**（完整涵盖 HLTV 2025 官方 Top 20 全员，外加 10 名 Top 21–30 边缘竞争者），所有选手均配备真实 HLTV 档案链接、公开赛事肖像 URL、完整 20 项核心指标、分级 MVP/EVP 荣誉及 3–5 届代表性顶级赛事记录。
