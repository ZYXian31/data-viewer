<div align="center">

# 🪟 Data Viewer

### 在一个界面里完成 JSONL 查看、多字段对照、AI 分析与人工标注

不用再逐行展开 JSON、来回复制内容，也不用在多个工具之间切换。

![Node.js](https://img.shields.io/badge/Node.js-18%2B-6f8f5e?style=flat-square&logo=nodedotjs&logoColor=white)
![JSONL](https://img.shields.io/badge/Format-JSONL-c77958?style=flat-square)
![Local First](https://img.shields.io/badge/Local-First-d3b978?style=flat-square)

</div>

---

## 💡 为什么需要 Data Viewer？

JSONL 很适合保存训练数据、评测结果和多轮对话，但人工 Review 时并不好用。

### 1. 在 VS Code 里逐行查看太麻烦

一个 JSONL 文件可能有几千甚至几万行。使用 VS Code 查看时，通常需要逐行定位、展开并阅读原始 JSON；字段内容较长时，Markdown、表格和数学公式也不能直接以最终效果呈现。

Data Viewer 将每一行转换成可展开的 JSON 树，并支持渲染字段中的 Markdown、表格和 LaTeX 公式，让长文本更容易阅读。

### 2. 想问 AI，却要反复复制 JSON

Review 某条数据时，经常会想继续追问：

> 这个字段是什么意思？字段内容有没有问题？字段内容中的某个部分看不懂？

传统流程需要把 JSON 复制到另一个 AI 对话页面，分析完再切回原文件。Data Viewer 将 AI 对话放在查看器右侧，可以按需把当前 JSON 加入对话，不必来回复制。

### 3. 普通 JSON Viewer 不方便同时对照多个字段

很多时候，我们关注的不是一个字段，而是需要同时比较 `prompt`、`response`、`label` 或多轮对话中的不同内容。

Data Viewer 使用多浮窗形式：点击需要查看的字段，就能同时打开、平铺、拖动和调整多个字段窗口，并分别选择原文或 Markdown 渲染模式。

### 4. 发现问题后，还需要另外记录

Review 过程中可能发现内容错误、需要修改或需要进一步确认。VS Code 和常见 JSON Viewer 通常不方便在查看数据的同时完成标注。

Data Viewer 把查看、AI 分析和人工标注放在同一个界面中，并支持导出标注结果，减少工具切换带来的重复操作。

---

## 🔍 和常见查看方式有什么不同？

| 使用场景 | VS Code | 常见 JSON Viewer | Data Viewer |
|---|:---:|:---:|:---:|
| JSONL 按行浏览 | 需要手动定位 | 部分支持 | ✅ |
| Markdown、表格与公式渲染 | 需要额外处理 | 通常不支持 | ✅ |
| 同时对照多个 JSON 字段 | ❌ | 通常一次查看一个 | ✅ |
| 在当前界面询问 AI | ❌ | 通常不支持 | ✅ |
| Review 时直接标注 | ❌ | 通常不支持 | ✅ |

> 对比描述针对常见默认使用方式；具体能力可能因编辑器插件或查看器版本而不同。

---

## 🎬 Demo

演示流程：打开 JSONL → 选择多个字段 → 自动平铺并渲染 → 询问 AI → 完成人工标注。

<div align="center">
  <img src="images/demo_use.png" alt="Data Viewer 使用演示" width="100%">
</div>

---

## 🚀 Quick Start

### 环境要求

- macOS、Linux 或 Windows
- [Node.js](https://nodejs.org/) 18 或更高版本
- npm

### 安装

```bash
git clone https://github.com/<your-github-username>/data-viewer.git
cd data-viewer
npm install
npm start
```

看到下面的提示，就说明服务已经启动：

```text
数据查看服务器运行在 http://localhost:8765
```

然后在浏览器打开：

```text
http://127.0.0.1:8765
```

点击 **打开 JSONL 文件**，即可从本地选择一个 `.jsonl` 文件开始查看。

## 🤖 配置 DeepSeek API

不配置 API Key 也可以使用 JSONL 查看、字段对照、渲染和标注功能；只有右侧 AI 对话需要 API。

### 临时配置

API Key 仅对本次启动生效：

```bash
DEEPSEEK_API_KEY="你的 API Key" npm start
```

如果使用 DeepSeek 兼容服务，也可以指定 API 地址：

```bash
DEEPSEEK_API_KEY="你的 API Key" \
DEEPSEEK_BASE_URL="https://api.deepseek.com" \
npm start
```

### 写入 `~/.zshrc`

如果使用 macOS 的 zsh，可以把 API Key 和快捷启动命令写入 `~/.zshrc`，以后不需要重复输入。

打开配置文件：

```bash
nano ~/.zshrc
```

在文件末尾加入：

```bash
export DEEPSEEK_API_KEY="你的 API Key"

data-viewer() {
  cd "/你的实际路径/data-viewer" || return
  npm start
}
```

保存后让配置立即生效：

```bash
source ~/.zshrc
```

以后在任意目录运行：

```bash
data-viewer
```

### 遇到 `EADDRINUSE` 怎么办？

这表示 `8765` 端口已经有程序在使用，通常是 Data Viewer 已经启动，不需要再次运行。

查看占用端口的程序：

```bash
lsof -nP -iTCP:8765 -sTCP:LISTEN
```

如果 Data Viewer 已经在运行，直接访问 `http://127.0.0.1:8765` 即可，不要重复启动。
