# 「数学通」产品思路、架构设计与开发交接文档

> 本文档随代码库一并托管，方便在新对话或新工作区拉取仓库后，快速恢复完整产品思路、技术约束与后续演进方向。

---

## 一、产品定位与第一性原理

- **应用名称**：数学通（副标题：河南高中数学筑基助手）
- **英文项目名 / 仓库**：`math-tong`（`git@github.com:realguoshuai/math-tong.git`）
- **适用考情**：河南省新高考（3+1+2，数学不分文理），对标**人教 A 版高中数学新教材**（必修一/二 + 选择性必修一/二/三）与**新高考Ⅰ卷**基础/中档考纲。
- **目标用户**：数学基础薄弱的高中生（通常 40～85 分段），核心目标是**战略性放弃偏难怪压轴题，先把 95～115 分的基础与中档分稳稳装进口袋**。

### 核心痛点拆解与解法

| 学生真实卡点 | 传统刷题软件的失效原因 | 「数学通」的产品解法 |
| :--- | :--- | :--- |
| **公式记不牢** | 只给静态公式大全，被动看等于没背 | 每张公式卡拆成「公式本体 + 触发信号 + 人话口诀 + 变形 + 防踩坑」；提供**挖空快测**与本地**间隔复习（忘了/模糊/秒会）** |
| **没有解题思路** | 直接摊开完整解析，学生“一看就会、一做就废” | **三步破题脚手架**：① 翻译题干（找关键词）→ ② 召唤公式（连接知识点）→ ③ 分步拆解与考场防错自查 |
| **初中地基断层** | 高一第一章《一元二次不等式》就被十字相乘、配方、韦达定理卡死；但让学生重学初中又会被劝退 | **按需急救（Just-in-Time Micro-Bridge）**：主线按高中走，内置 12 张初中高频急救卡，在高中公式与破题步骤中通过琥珀色 **`⚡ 初中急救` 胶囊**随点随看，15 秒补完立刻回当前题 |

---

## 二、技术架构与硬性约束

1. **极简纯静态前端（零构建原生 ES Modules）**：
   - 仅使用原生 `HTML + CSS + ES Modules (.js) + JSON 题库 + 本地化 KaTeX`，无 `node_modules`，无打包步骤，推送到 GitHub Pages 选 `main` 分支 `/ (root)` 即可秒级上线。
   - **不写老旧浏览器兼容代码**：直面向现代 iOS Safari 与现代桌面/移动浏览器，零冗余 polyfill。
2. **完整的 iOS PWA 离线体验**：
   - `manifest.webmanifest`（`display: standalone`，全相对路径 `./`，天然适配 GitHub Pages 子路径 `/math-tong/`）。
   - `index.html` 配置 `apple-mobile-web-app-capable`、`apple-touch-icon`（180×180）与 `viewport-fit=cover` 安全区适配。
   - `assets/vendor/katex/` 本地打包 KaTeX 0.16.21 与 20 个 `woff2` 字体，无外网 CDN 依赖，离线也能清晰渲染公式；长公式在 `.math-display` 容器内横向平滑滚动，严禁撑破移动端宽度。
   - `sw.js` 缓存全部核心壳子与种子题库；`store.js` 提供 **JSON 导入/导出备份**（自动脱敏移除 API Key），对冲 iOS Safari 长期不打开可能清理本地存储的风险。
3. **二期 AI 助教无痛演进设计**：
   - 一期 100% 纯静态零 API 依赖。
   - `js/ai-coach.js` 已预留标准 OpenAI 兼容接口适配层，能够自动把**当前题干 + `aiContext` 考点/易错锚点 + 关联高中/初中公式 + 学生当前展开步数**拼装成苏格拉底式启发 System Prompt。
   - 二期只需在「我的 → AI 助教预留接口」填写兼容接口地址与 Key（或对接轻量 Cloudflare Worker 中转隐藏主 Key）即可直接开启追问，无需重构前端和题库。

---

## 三、目录结构与数据 Schema

```text
math-tong/
├── index.html                  # 单页壳子 + iOS PWA meta + 全局急救抽屉容器
├── manifest.webmanifest        # PWA 应用清单
├── sw.js                       # Service Worker（改动静态资源后需递增 CACHE_NAME）
├── DESIGN.md                   # 本设计交接文档
├── README.md                   # 本地运行与 GitHub Pages 部署说明
├── assets/
│   ├── icons/                  # icon.svg / icon-180.png / icon-192.png / icon-512.png
│   └── vendor/katex/           # 本地化 KaTeX 静态资源与 woff2 字体
├── css/app.css                 # 护眼纸感浅色/深色主题、移动端单手导航、安全区样式
├── js/
│   ├── app.js                  # 极简路由、主题管理、全局初中急救点击代理、SW 注册
│   ├── store.js                # localStorage 持久化（打卡、公式掌握、错题本、JSON 备份）
│   ├── data-loader.js          # JSON 按需加载与内存索引（支持跨学段公式引用）
│   ├── math-render.js          # KaTeX 渲染与防 XSS 富文本解析（支持 $...$ 与 **加粗**）
│   ├── ai-coach.js             # 二期 AI 助教预留适配层
│   ├── components/             # junior-drawer.js / pwa-guide.js
│   └── views/                  # today.js / formulas.js / problems.js / profile.js
└── data/
    ├── catalog.json            # 全学段（g1/g2/g3）与 14 个章节索引
    ├── junior-bridge.json      # 12 张初中高频急救卡
    ├── formulas/               # g1-b1.json / g1-b2.json / g2-core.json / g3-core.json
    └── problems/               # g1-b1.json / g1-b2.json / g2-core.json / g3-core.json
```

### 数据扩充规范（新增题库务必遵守）

- 所有 JSON 字符串中的 LaTeX 反斜杠必须双写（例如 `"\\frac{1}{2}"`、`"$x^2 - 4 > 0$"`），避免出现控制字符错误。
- `formula.juniorRefs`、`problem.step2_formulas.juniorRefs` 中的 ID 必须存在于 `data/junior-bridge.json`。
- `problem.step2_formulas.formulaRefs` 中的 ID 必须存在于 `data/formulas/*.json`。
- 若新增了 JSON 文件，请同步更新 `data/catalog.json` 与 `sw.js` 的 `CORE_ASSETS`，并**递增 `sw.js` 顶部的 `CACHE_NAME` 版本号**。

---

## 四、当前进度（v1.7.0 初中 14 + 高一 8 + 高二 4 = 26 节全学段数形互动微课闭环）

- **v1.7.0 新增：高二选择性必修 4 大拦路虎微课（独立拆分 `js/components/g2-labs.js`）**：
  - 覆盖选择性必修一/二/三四大高频考点：直线与圆位置关系雷达、等差等比数列阶梯赛跑、导数切线爬坡仪、正态分布钟形曲线与 $3\sigma$ 区间；
  - 首页与公式页按当前学段（高一/高二）自动切换推荐微课与册别筛选，全站共 33 个离线交互实验室。
- **v1.6.0 高一全学年 8 节微课**（`js/components/highschool-labs.js` + `data/highschool-lessons.json`）与 **v1.4.0 初中全套 14 节微课**（`js/components/junior-labs.js` + `data/junior-lessons.json`）。
- **v1.4.0 初中 14 节数形互动微课全套闭环**：
  - `data/junior-lessons.json`（数与代数 6 / 函数与图像 5 / 几何与图形 3，12/12 初中急救卡 100% 覆盖）+ `js/components/junior-labs.js`。
- **视觉与交互升级（方向 A · iOS 清爽智学风）**：
  - 全站切换为冷灰白底 `#F4F6FA` / 深海暗黑 `#0B1120` + 宝石蓝主色 `#2563EB` + 统一 24×24 线性 SVG 图标（`js/components/icons.js`）+ Web Audio 合成轻音效（`js/components/sfx.js`，顶部一键静音）；
  - 首页重构为 SVG 环形提分战力卡 + 唯一立体主按钮 + 2×2 趣味训练宫格 + 缩进细线分组列表；
  - 「公式」「刷思路」顶部统一瘦身为 1 行紧凑控制条 + 底部弹出筛选抽屉。
- **五大趣味玩法全量落地**：
  1. 今日 3 分钟 5 关微闯关（`js/components/challenge-modal.js`）；
  2. 60 秒防踩坑排雷闪电战（`data/traps.json`，30 道高频失分坑）；
  3. 公式拼积木（25 张核心公式全部配置碎片与干扰项）；
  4. 15 个离线交互实验室（7 个高中函数图 + 8 个初中数形微课实验）；
  5. 错题 Boss 2 格血条可视化 + 连对 2 次 KO 彩带庆祝。

---

## 五、下一步推荐开发路线（拉取后可直接继续）

1. **内容扩充（优先高一）**：补齐高一必修一/二各章的高频母题（目标每章 6～10 道 L1/L2 题 + 常见错题变式），再逐步充实高二选择性必修与高三一轮保分专题。
2. **真机 iOS Safari 实测与细节打磨**：上线 GitHub Pages 后用 iPhone Safari 添加到主屏幕，检验长公式滑动手感、暗黑模式观感、离线断网可用性。
3. **融合参考老版本亮点**：如有历史版本的交互、题型或 UI 亮点，可对照整合进当前 4 视图架构。
4. **二期 AI 助教上线**：如需面向多名学生公开发放，新增极轻量 Cloudflare Worker 转发代理隐藏主 Key 并处理 CORS，在「我的」中配置默认代理地址即可。
