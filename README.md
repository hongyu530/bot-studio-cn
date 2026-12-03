# Bot Studio CN（中文版）

基于 [Bot Studio](https://github.com/telefunction/bot-studio) 的 Telegram Bot API 调试工具。原作者及 GPL-3.0 许可证保持不变。

## 快速开始

```bash
npm ci
npm run dev
```

输入测试 Bot Token，使用 `getMe` 验证身份；向 Bot 发送消息后，通过 `getUpdates` 查看 `message.chat.id`，群组话题可查看 `message_thread_id`。已有 Webhook 或其他轮询程序时，请勿擅自切换或确认更新。使用 `sendMessage` 测试通知。

本项目在浏览器直接请求 Telegram API。不要提交真实 Token 到仓库或日志。

## 构建

```bash
npm run build
```

界面可在右上角切换中文和英文。API 方法名、参数名、类型名及请求 JSON 键名始终保留 Telegram 原始标识符；方法说明、参数说明、类型及字段说明均提供中文译文，切换英文后显示原文。

当前内置 194 个方法、997 个方法参数、426 种类型及 1992 个类型字段。`npm run validate` 会检查所有有英文说明的条目是否具备中文说明；`npm run build` 同时执行该检查。Telegram 文档更新时，生成脚本只沿用英文原文未变化的中文译文。新条目或原文变化后，需补译才能通过构建。

本分支可通过 `npm run preview` 预览 `docs/` 构建产物。GitHub Pages 发布流程仅在 `main` 分支运行。

---

# Bot Studio

A browser-based workspace for the Telegram Bot API. Search methods, build request payloads with an auto-generated form or a visual builder for nested types like inline keyboards, and send test calls straight to Telegram. Everything runs client-side: your bot token is used only to call `https://api.telegram.org` directly from your browser, and is never stored or sent anywhere else.

## Features

- Search and browse the full Telegram Bot API method list.
- Build requests with auto-generated parameter forms, plus a visual builder for nested/union types (keyboards, media, entities, ...).
- Keep form fields and the raw request JSON in sync by editing either one.
- Send requests to Telegram directly from the browser and inspect the response.
- Stay current automatically: an hourly check for changes to Telegram's docs keeps the schema up to date.
