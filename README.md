# 数学通 · 河南高中数学筑基助手 (`math-tong`)

面向**河南省新高考（3+1+2 · 人教 A 版）基础薄弱高中生**的极简纯静态 iOS PWA 网页应用，专治**公式记不牢、没有解题思路、初中前置知识断层**三大痛点。

## 核心特点

- **零构建极简纯静态**：原生 HTML + CSS + ES Modules + 本地化 KaTeX，无需 Node 打包即可直接部署到 GitHub Pages / Cloudflare Pages / 任意静态托管。
- **初中公式 15 秒急救**：内置 12 张初中高频地基卡（十字相乘法、配方法、韦达定理、二次函数图像、不等式变号等），在高中公式与破题步骤中随点随看，不打断学习心流。
- **公式主动记忆**：按高一必修（重点精做）/ 高二选修 / 高三保分分类，支持「精学卡片」「挖空快测」与本地间隔复习。
- **三步破题脚手架**：拒绝直接甩答案，按 **① 翻译题干 → ② 召唤公式 → ③ 分步拆解与自查** 阶梯展开，并按「没思路 / 公式忘了 / 计算粗心」归类错题本。
- **iOS PWA 沉浸体验**：完整配置 `manifest.webmanifest`、iOS 安全区适配、Service Worker 离线缓存与本地 JSON 导入/导出备份。
- **二期 AI 助教预留**：内置 `js/ai-coach.js` 适配层，一期零外部依赖；后期在「我的 → AI 助教预留接口」填入 OpenAI 兼容接口即可解锁苏格拉底式启发追问。

> 完整产品思路、数据 Schema 规范与后续开发路线图见 [DESIGN.md](./DESIGN.md)。

## 本地预览

> 注意：因使用 ES Modules 与 `fetch` 加载 JSON 题库，请通过本地 HTTP 服务打开（不要直接双击 `file://`）。

```bash
# Python 方式
python -m http.server 8080

# 或 Node 方式
npx serve .
```

打开浏览器访问 `http://127.0.0.1:8080`（手机在同一局域网下可访问电脑局域网 IP 进行 iOS Safari 实测）。

## 部署到 GitHub Pages（零配置上线）

1. 将本目录推送到 GitHub 仓库（例如 `git@github.com:realguoshuai/math-tong.git`）。
2. 在 GitHub 仓库 **Settings → Pages → Build and deployment** 中选择 `Deploy from a branch`，分支选 `main`、目录选 `/ (root)` 保存即可。
3. 在 iPhone Safari 打开分配的 HTTPS 网址，点击底部 **分享 → 添加到主屏幕** 即可作为原生感独立 App 离线使用。
