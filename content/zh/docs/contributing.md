---
title: "参与文档贡献"
description: "如何编辑、翻译和构建 Rapira 文档站点。"
---

Rapira 文档站点使用 Hugo 和 Pagefind 构建。每个页面都是静态 HTML 文件，配合纯 CSS 和极少量 JavaScript。

## 仓库结构

内容文件放在 `content/` 目录下，每种语言对应一个文件夹：`en`、`ru`、`es`、`zh` 和 `pl`。

```text
content/en/docs/     # 英文文档（基准版本）
content/en/blog/     # 英文博客文章
content/ru/          # 俄语翻译
content/es/          # 西班牙语翻译
content/zh/          # 中文翻译
content/pl/          # 波兰语翻译
data/nav.toml        # 所有语言共享的侧边栏顺序
i18n/                # 导航和界面文案翻译
static/blog/         # 博客封面图与配图
```

英文是基准版本。每次内容更新都要同步到英文和全部四种翻译。不要翻译标识符、CLI 参数、配置键名或可执行代码。

## 写作规范

英文文档遵循 ASD-STE100 Simplified Technical English。使用主动语态和短句。不要在段落内部手动换行，段落之间留一个空行。

## Markdown 功能

### 提示框

使用 GitHub 告警语法编写提示框，可选类型包括 `[!TIP]`、`[!NOTE]`、`[!WARNING]` 和 `[!CAUTION]`。需要自定义标题时，在第一行使用加粗文本。

> [!TIP]
> **自定义标题**
>
> 在提示块中放置实用建议。

> [!NOTE]
> 使用信息块补充背景说明。

> [!WARNING]
> 提示破坏性变更或运维风险。

> [!CAUTION]
> 用于不可逆操作或安全风险。

### 标题图标与徽章

添加 Goldmark 标题属性以突出重要章节。使用 `icon` 添加行内 SVG 图标（`warning`、`package`、`layers`、`stream`、`bolt` 或 `download`）。使用 `badge` 显示章节横幅与徽章（`breaking`、`major` 或自定义文本）。

```markdown
### 破坏性变更 {#example-breaking icon="warning" badge="breaking"}

### 新增打包命令 {#example-major icon="package" badge="major"}

#### 检查此配置项 {icon="warning"}
```

#### 警告项示例 {icon="warning"}

#### 重要特性示例 {icon="package" badge="major"}

### 代码块与标签页

使用带语言标识的标准代码块。Hugo 在构建时通过 Chroma CSS 类完成语法高亮，因此所有站点主题都会自动适配代码配色。

```rust
fn main() {
    println!("Hello from Rapira");
}
```

使用 `code-group` 和 `code-tab` 短代码展示同一任务的多种命令：

{{< code-group >}}
{{< code-tab label="Linux" >}}
```bash
curl -fsSL https://rapira.rs/install.sh | sh
```
{{< /code-tab >}}
{{< code-tab label="macOS" >}}
```bash
brew install rapira-rs/tap/rapira
```
{{< /code-tab >}}
{{< /code-group >}}

### 图表

使用绑定主题 CSS 变量的内联 SVG 短代码，无需加载客户端渲染库即可适配所有主题。

{{< build-diagram write="编写 Markdown" build="Hugo + Pagefind" site="静态站点" rss="RSS 订阅" >}}

### 折叠问答（FAQ）

在章节末尾使用 `<section class="faq-section">` 和 `<details class="faq-item">` 放置补充问题。

<section class="faq-section">
<details class="faq-item">
<summary>构建站点需要 Node.js 吗？</summary>
<div class="faq-answer">

不需要。站点仅使用 Hugo Extended、Pagefind 和 Python 3（用于拉取发布数据）即可完成构建。

</div>
</details>
</section>

### 表格

使用标准 GitHub Flavored Markdown 表格。

| 功能 | 工具 |
| --- | --- |
| 静态站点生成 | Hugo Extended |
| 多语言搜索 | Pagefind Extended |
| 代码高亮 | Chroma CSS 类 |

## 添加文档页面

1. 在 `content/en/docs/` 以及各语言目录下创建 Markdown 文件。
2. 在 `data/nav.toml` 中注册页面路径，并在每个 `i18n/<lang>.toml` 中添加侧边栏译文。
3. 使用简洁的站内链接，例如 `/zh/docs/configuration/`。存在失效站内链接时构建会直接报错。

## 添加博客文章

在 `content/en/blog/<slug>.md` 创建英文文章，并在 `ru`、`es`、`zh`、`pl` 中添加对应翻译。图片保存在 `static/blog/<slug>/`，Hugo 会在构建时自动生成博客列表缩略图。

```yaml
---
title: "文章标题"
date: 2026-01-01
description: "用于博客列表和 RSS 的简短摘要。"
author: Rapira Team
image: /blog/<slug>/preview.jpg
---
```

如果封面图提供深色主题版本，可额外设置 `imageDark`。

## 本地构建

安装 Hugo Extended（`v0.171.0` 或更高版本）和 `pagefind_extended`。

```bash
python3 scripts/fetch-releases.py   # 拉取 GitHub 发布数据与 Star 数到 data/releases.json。
hugo server                         # 启动带实时刷新的本地开发服务器。
hugo --gc --minify                  # 构建静态站点到 public/。
pagefind_extended --site public     # 在 public/pagefind/ 生成多语言搜索索引。
```
