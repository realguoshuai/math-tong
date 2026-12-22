# 数学通 · 河南高中数学筑基助手 (`math-tong` v2.0.0)

面向**河南省新高考（3+1+2 · 人教 A 版五册）基础薄弱高中生**的极简纯静态 iOS PWA 网页应用，专治**公式记不牢、没有解题思路、初中前置知识断层**三大痛点。

在线访问：`https://realguoshuai.github.io/math-tong/`

## 核心特点

- **零构建极简纯静态**：原生 HTML + CSS + ES Modules + 本地化 KaTeX，无需 Node 打包即可直接部署到 GitHub Pages / 任意静态托管。
- **人教 A 版五册 18 主题全覆盖**：整合 **12 张初中急救卡 + 25 张核心公式卡 + 18 主题概念与图解 + 90 道板书式分步例题 + 18 道三步破题脚手架 + 270 道三星分层题（★108 / ★★93 / ★★★69）**。
- **交互式 SVG 数学图象实验室**：内置 7 个纯离线可拖滑杆动态图象（二次函数、对勾函数、指对互反、单位圆、圆方程、圆锥曲线离心率、原函数与导函数联动）+ 11 张概念结构 SVG，全面适配浅色/深色护眼主题。
- **初中公式 15 秒急救**：在高中公式、板书例题与三星刷题中随点随看琥珀色 `⚡ 初中急救` 胶囊，不打断学习心流。
- **5 类精准错因 + 连对 2 次消错题 + 多学习者档案**：支持单设备多学生分仓管理、五册进度看板、8 节《数学应该怎么学》自学方法指南与本地 JSON 脱敏备份。
- **二期 AI 助教预留**：内置 `js/ai-coach.js` 适配层，一期零外部依赖；后期在「我的 → AI 助教预留接口」填入 OpenAI 兼容接口即可解锁苏格拉底式启发追问。

## 本地预览

> 注意：因使用 ES Modules 与 `fetch` 加载 JSON 题库，请通过本地 HTTP 服务打开（不要直接双击 `file://`）。

```bash
python -m http.server 8080
```

打开浏览器访问 `http://127.0.0.1:8080`（手机在同一局域网下可访问电脑局域网 IP 进行 iOS Safari 实测）。

## 部署到 GitHub Pages（零配置上线）

1. 将本目录推送到 `git@github.com:realguoshuai/math-tong.git` 的 `main` 分支。
2. 在 GitHub 仓库 **Settings → Pages → Build and deployment** 中选择 `Deploy from a branch`，分支选 `main`、目录选 `/ (root)` 保存即可。
3. 在 iPhone Safari 打开 `https://realguoshuai.github.io/math-tong/`，点击底部 **分享 → 添加到主屏幕** 即可作为原生感独立 App 离线使用。
