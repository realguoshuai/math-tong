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

## 四、当前进度（v2.0.0 精华融合版已验收集成）

- **内容量**：12 张初中急救卡 + 人教 A 版五册 18 主题概念与图解（7 个动态滑杆 SVG 实验室 + 11 张概念 SVG）+ 25 张核心公式卡（精学 + 挖空快测）+ 18 道三步破题精编 + 90 道板书式分步例题 + 270 道三星分层题（★108 / ★★93 / ★★★69）+ 8 节《数学应该怎么学》指南。
- **核心机制升级**：
  - 交互式 SVG 图象引擎（`js/components/plots.js`），零外部图表依赖，适配浅色/深色护眼主题；
  - 多学习者分仓存储（`js/store.js`）、5 类错因分布统计、错题连续做对 2 次自动移出错题本；
  - Service Worker（`sw.js`）缓存清理限定 `math-tong-` 前缀，与同域名下 `web-games` 等其他 GitHub Pages 仓库零干扰。
- **已通过验证**：
  - 全部 KaTeX 数学表达式（原有 + 迁移主题共 **4,100+ 处**）在 `throwOnError: true` 下 100% 编译通过，零残留裸 LaTeX；
  - 所有章节/公式/初中急救交叉引用零断链；
  - 全部 JS 文件语法校验通过；
  - 本地静态 HTTP 实测 `sw.js` 清单内 **38/38 个核心资源均返回 HTTP 200**。

---

## 五、下一步推荐开发路线（拉取后可直接继续）

1. **内容扩充（优先高一）**：补齐高一必修一/二各章的高频母题（目标每章 6～10 道 L1/L2 题 + 常见错题变式），再逐步充实高二选择性必修与高三一轮保分专题。
2. **真机 iOS Safari 实测与细节打磨**：上线 GitHub Pages 后用 iPhone Safari 添加到主屏幕，检验长公式滑动手感、暗黑模式观感、离线断网可用性。
3. **融合参考老版本亮点**：如有历史版本的交互、题型或 UI 亮点，可对照整合进当前 4 视图架构。
4. **二期 AI 助教上线**：如需面向多名学生公开发放，新增极轻量 Cloudflare Worker 转发代理隐藏主 Key 并处理 CORS，在「我的」中配置默认代理地址即可。
