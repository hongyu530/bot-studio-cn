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

当前汉化为初步版本，主界面支持语言切换，其他组件和 API 文档仍需完善。

---

# Bot Studio

A browser-based workspace for the Telegram Bot API. Search methods, build request payloads with an auto-generated form or a visual builder for nested types like inline keyboards, and send test calls straight to Telegram. Everything runs client-side: your bot token is used only to call `https://api.telegram.org` directly from your browser, and is never stored or sent anywhere else.

## Features

- Search and browse the full Telegram Bot API method list.
- Build requests with auto-generated parameter forms, plus a visual builder for nested/union types (keyboards, media, entities, ...).
- Keep form fields and the raw request JSON in sync by editing either one.
- Send requests to Telegram directly from the browser and inspect the response.
- Stay current automatically: an hourly check for changes to Telegram's docs keeps the schema up to date.
