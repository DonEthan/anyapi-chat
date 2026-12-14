# anyapi-chat

> **This is a fork of [deepseek-ai/chat-demo](https://github.com/deepseek-ai/chat-demo) (`DonEthan/anyapi-chat`).**
> The original UI and interactions are kept intact, but the hard-coded DeepSeek endpoint is now **configurable in Settings**, and the app works with self-hosted Anthropic-compatible gateways. See "Changes from upstream" below.

English | [简体中文](README.zh-CN.md)

No application backend is required: the browser talks directly to the Anthropic-compatible API service you configure in Settings.

You can also use the `dist/` directory from this repository: extract it and double-click `index.html`. Enter the **API endpoint**, **API key**, and **model** in Settings before your first chat.

## Changes from upstream

- **Runtime API endpoint**: a new "Endpoint and model" section in Settings. Enter the base URL up to the version prefix; chat requests go to `${origin}/messages`. Default: `https://api.deepseek.com/anthropic/v1`.
- **Configurable model**: the model name is no longer hard-coded to `deepseek-flash`. Type any model the upstream supports, or use "Fetch models" to read `${origin}/models`.
- **Attachments sent inline**: the Files API is no longer used. Images are resized and sent as base64 with the message (12 MB limit after encoding). Only image attachments are supported in this fork.
- **DeepSeek-only tools are opt-in**: `deepseek_web_search` / `deepseek_read_url` are only sent when Smart Search is enabled, so gateways never forward tools the upstream model cannot use.
- **Self-hosted gateway verified**: default endpoint, model list, message format, and the required `max_tokens` were tested with a self-hosted Anthropic-compatible gateway, including SSE streaming and base64 image input.

### Self-hosted gateway example

In Settings:

| Field | Value |
| --- | --- |
| API endpoint | `https://gateway.example.com/v1` (replace with your gateway) |
| API key | Your gateway API key |
| Model | Fetch models or type a name, e.g. `deepseek-flash` |
| Max output tokens | Default `8192`; some gateways require it. `0` leaves it to the server |

When opened via `file://`, the browser sends `Origin: null`; the gateway must allow CORS (for example `access-control-allow-origin: *`).

## Known limitations

- Only the Anthropic-compatible Messages API is supported; OpenAI `/v1/chat/completions` and `/v1/responses` are not.
- Only image attachments are supported. PDF, Word, spreadsheet, and other document attachments are unavailable.
- Deep thinking, smart search, link reading, voice features, and automatic titles depend on server-side extension endpoints and may be unsupported by self-hosted gateways.

## Getting started

Install Node.js 22.12+ and pnpm, then run:

```sh
git clone https://github.com/DonEthan/anyapi-chat.git
cd anyapi-chat
pnpm install
pnpm dev
```

Open http://localhost:8090.

To build the static site:

```sh
pnpm build
```

The output is written to `dist/`. Deploy it to a static web server or open `dist/index.html` directly. Opening the file directly requires browser support for storage on `file://` pages and an API service that permits their cross-origin requests.

## Features

- Multiple conversations with automatic titles, renaming, and deletion; edit prompts, regenerate replies, and switch between message branches.
- Streaming replies, deep thinking, smart search, link reading, and source citations; stop generation or continue eligible replies.
- Image upload, paste, and drag and drop; voice input and read-aloud playback. A live audio spectrum appears in the first row of the input area while recording on mobile.
- Markdown, syntax highlighting, KaTeX math, and Mermaid diagrams.
- Simplified Chinese and English, light and dark themes, mobile layouts, location settings, and chat history import and export.

Deep thinking, smart search, link reading, voice features, and automatic titles depend on server-side extension endpoints and may be unavailable on self-hosted gateways. See "Known limitations".

## Data and storage

Your API key and settings are stored in the browser's localStorage. Conversations and original attachments are stored in IndexedDB. Local data is isolated by browser profile and site origin. Sending messages, uploading attachments, and using speech features sends the relevant content to the configured API service.

History import and export in Settings use ZIP archives. After confirmation and successful validation, importing replaces all local conversations and attachments. Exports include conversations and locally available original images, but exclude API keys, settings, and original non-image attachments. See the [history import/export documentation (Chinese)](src/services/chat/history/README.md) for the archive format and preservation details.

Settings → Data → Delete all chats clears all local conversations, original attachments, and unsent drafts after confirmation. It stops ongoing replies and returns to a new chat. Your API key and settings are preserved. Images in this fork are sent inline as base64, so no files are uploaded to the API service.

## Development

| Command       | Description                  |
| ------------- | ---------------------------- |
| `pnpm dev`    | Start the development server |
| `pnpm build`  | Build into `dist/`           |
| `pnpm type`   | Run TypeScript type checks   |
| `pnpm lint`   | Lint with oxlint             |
| `pnpm format` | Format with oxfmt            |

The API endpoint is no longer a build-time setting; it is read at runtime from Settings. [rspack.config.ts](rspack.config.ts) only keeps build and dev-server options (`createConfig({ devServer })`).

Chat requests use the Anthropic-compatible Messages API (`POST {origin}/messages`), and the model name comes from Settings. Images are sent inline as base64; the Files API is not called. Speech ASR/TTS, search, link reading, automatic titles, and `latest_reminder` depend on server-side support and may be unavailable on self-hosted gateways.

```text
src/
  app/                 Application layout, themes, and global styles
  components/          Chat, settings, Markdown, and other UI components
  i18n/                English and Chinese translations
  services/
    api/               API requests, SSE, and protocol types
    chat/              Conversations, message branches, storage, and history import/export
    markdown/          Markdown parsing, syntax highlighting, and diagrams
    speech/            Audio recording and read-aloud playback
  utils/               Shared utilities
```

## License

[MIT](LICENSE). The build copies the license to `dist/LICENSE`; include it when distributing the app. Third-party dependencies are subject to their own licenses.
