# anyapi-chat

> **这是 [deepseek-ai/chat-demo](https://github.com/deepseek-ai/chat-demo) 的 fork（`DonEthan/anyapi-chat`）。**
> 在保留原版全部界面与交互的前提下，把写死的 DeepSeek 接口地址改成**可在设置里自由填写**，并补齐了对自建 Anthropic 兼容网关的适配。改动清单见下方「相对上游的改动」。

[English](README.md) | 简体中文

无需应用后端，浏览器直接请求你在设置里填写的 Anthropic 兼容 API 服务。

也可以下载本仓库的 `dist/` 目录，解压后双击 `index.html` 在本地使用，无需安装或构建。首次使用时，请在设置里填写 **API 地址**、**API Key** 和**模型名**。

## 相对上游的改动

- **运行时 API 地址**：新增「接口地址与模型」设置项。基址填到版本前缀为止，聊天请求拼成 `${origin}/messages`。默认 `https://api.deepseek.com/anthropic/v1`。
- **模型可选**：模型名不再写死为 `deepseek-flash`，可手动填写，也可点「获取模型列表」从 `${origin}/models` 读取。
- **附件改为内联图片**：不再依赖 Files API，图片压缩后以 base64 直接随消息发送（上限 12 MB）。这意味着只支持图片附件，文档类附件在本 fork 中不可用。
- **DeepSeek 专有工具改为按需下发**：未开启「智能搜索」时不再携带 `deepseek_web_search` / `deepseek_read_url`，避免网关把请求转发给不支持这些工具的上游时出错。
- **兼容自建网关**：默认地址、模型列表、消息格式、必填的 `max_tokens` 均已在自建 Anthropic 兼容网关上实测通过（含 SSE 流式与 base64 图片输入）。

### 自建 Anthropic 兼容网关配置示例

设置里填：

| 字段 | 值 |
| --- | --- |
| API 地址 | `https://gateway.example.com/v1`（换成你自己的网关地址） |
| API Key | 你的网关 API Key |
| 模型 | 点「获取模型列表」后选择，例如 `deepseek-flash` |
| 最大输出 tokens | 默认 `8192`；部分自建网关要求该字段必填，填 0 表示交给服务端 |

直接用 `file://` 打开时，浏览器会以 `Origin: null` 发起请求，需要网关允许跨域（例如返回 `access-control-allow-origin: *`）。

## 已知限制

- 仅支持 Anthropic 兼容的 Messages API，不支持 OpenAI 的 `/v1/chat/completions` 或 `/v1/responses`。
- 仅支持图片附件，PDF、Word、表格等文档附件不可用。
- 深度思考、智能搜索、链接阅读、语音输入与朗读、自动标题等能力依赖服务端的扩展接口，自建网关可能不支持。

## 运行

准备 Node.js 22.12+ 和 pnpm：

```sh
git clone https://github.com/DonEthan/anyapi-chat.git
cd anyapi-chat
pnpm install
pnpm dev
```

打开 http://localhost:8090 。

生成静态产物：

```sh
pnpm build
```

产物位于 `dist/`，可部署到静态服务器，也可直接打开 `dist/index.html`。直接打开时，浏览器和 API 服务需允许 `file://` 页面的存储与跨域请求。

## 功能

- 多会话、自动标题、重命名与删除；编辑提问、重新生成和切换消息分支。
- 流式回答、深度思考、智能搜索、链接阅读与来源引用；支持停止和符合条件的继续生成。
- 图片上传、粘贴与拖拽；语音输入和回复朗读；移动端录音时输入框首行显示实时频谱。
- Markdown、代码高亮、KaTeX 公式和 Mermaid 图表。
- 简体中文与英文、浅色与深色主题、移动端布局、位置设置、历史导入导出。

深度思考、智能搜索、链接阅读、语音输入与朗读、自动标题等依赖服务端的扩展接口，在自建网关上不一定可用，详见「已知限制」。

## 数据

API Key 和设置保存在浏览器 localStorage，会话及附件原件保存在 IndexedDB，本地数据按浏览器用户配置和站点源（origin）隔离。发送对话、上传附件和使用语音功能时，相应内容会提交给配置的 API 服务。

设置中的历史导入导出使用 ZIP 格式。导入会在确认并校验成功后替换全部本地会话和附件；导出包含会话与本地可用的图片原件，不包含 API Key、设置或非图片附件原件。格式与保留范围见[历史导入导出](src/services/chat/history/README.md)。

设置 → 数据管理 → 删除所有对话，会在确认后清空全部本地会话、附件原件和未发送的草稿，停止正在生成的回复并回到新对话。API Key 和其他设置保留；本 fork 的图片以 base64 内联发送，不会向服务端上传文件。

## 开发

| 命令          | 用途                |
| ------------- | ------------------- |
| `pnpm dev`    | 启动开发服务器      |
| `pnpm build`  | 构建到 `dist/`      |
| `pnpm type`   | TypeScript 类型检查 |
| `pnpm lint`   | oxlint 检查         |
| `pnpm format` | oxfmt 格式化        |

API 地址不再由构建配置决定，而是运行时从设置读取；[rspack.config.ts](rspack.config.ts) 只保留构建与开发服务器选项（`createConfig({ devServer })`）。

聊天通过 Anthropic 兼容的 Messages API（`POST {origin}/messages`）通信，模型名由设置决定；图片以 base64 内联发送，不再调用 Files API。语音 ASR / TTS、搜索、链接阅读、自动标题和 `latest_reminder` 等扩展能力是否可用取决于服务端实现。

```text
src/
  app/                 应用布局、主题与全局样式
  components/          聊天、设置、Markdown 等界面组件
  i18n/                中英文文案
  services/
    api/               API 请求、SSE 与协议类型
    chat/              会话、消息分支、本地存储与历史导入导出
    markdown/          Markdown 解析、代码高亮与图表
    speech/            录音与朗读
  utils/               通用工具
```

## 许可证

[MIT](LICENSE)。构建会将许可证复制到 `dist/LICENSE`，分发时请一并保留；第三方依赖遵循各自的许可证。
