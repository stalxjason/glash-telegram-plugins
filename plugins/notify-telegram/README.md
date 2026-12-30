# Telegram Bot 通知

参照 `notify-dingtalk` 实现的 Glash 自定义通知渠道插件。启用后，Glash 系统告警（内核崩溃、订阅失败、智能选路切换）及其他插件发出的通知会推送至 Telegram 私聊、群组或频道。

支持**自定义 TG API（反向代理 / 自建公网 Bot API 地址）**、**本机 Mihomo 代理 / 直连切换**，仅申请最小权限 `http`。安装并填写配置后，可在已安装卡片点击 **「测试通知」** 验证连通性。

## 配置项说明

| 配置项 | 必填 | 默认值 | 说明 |
| :--- | :---: | :--- | :--- |
| `botToken` | 是 | - | 向 [@BotFather](https://t.me/BotFather) 发送 `/newbot` 创建机器人后获得的 Token（以密码形式输入，错误日志中会自动脱敏）。 |
| `chatId` | 是 | - | 私聊填用户数字 ID（可用 `@userinfobot` 查询）；超级群组/频道通常以 `-100` 开头；频道也可填 `@频道用户名`。 |
| `tgapi` | 否 | `https://api.telegram.org` | 自定义 Telegram Bot API 地址（详见下文格式）。 |
| `proxyMode` | 否 | `auto` | `auto`：经本机 Mihomo 代理端口转发并按当前规则分流；`direct`：直连目标地址，适合国内可直接访问的公网反代。 |
| `parseMode` | 否 | `plain` | `plain`（纯文本，默认最稳妥）/ `HTML`（标题加粗、正文自动转义）/ `MarkdownV2`（自动转义特殊字符）。 |
| `messageThreadId` | 否 | - | 超级群组话题（Topics）的 `message_thread_id`，正整数。 |
| `disableWebPagePreview` | 否 | `true` | 是否禁用消息中的链接预览卡片。 |

## 自定义 TG API（`tgapi`）格式

插件按以下规则生成请求地址（POST JSON）：

1. **根地址（推荐）**：填 `https://api.telegram.org` 或 `https://tgapi.example.com`（结尾 `/` 可有可无），自动拼接为 `<tgapi>/bot<Token>/sendMessage`。
2. **以 `/bot` 结尾的前缀地址**：填 `https://tgapi.example.com/bot`，自动拼接为 `<tgapi><Token>/sendMessage`。
3. **完整方法地址**：填以 `/sendMessage` 结尾的完整 URL（需自行包含 `bot<Token>`），插件原样请求该地址。
4. 留空或填 `https://api.telegram.org` 时均使用官方接口。

### 常见搭配

- **官方接口直连（海外机器）**：`tgapi` 保持默认，`proxyMode` 选 `直连`。
- **官方接口走本机代理（国内机器推荐）**：`tgapi` 保持默认，`proxyMode` 选 `经本机 Mihomo 代理`。
- **Cloudflare Worker / Nginx 反代**：`tgapi` 填反代域名（如 `https://tgapi.example.com`），`proxyMode` 选 `直连` 或 `经本机 Mihomo 代理` 均可。

## 使用前提与注意事项

- 机器人需先由你私聊启动（点击 `Start`），或已被拉入目标群组/添加为频道管理员，否则 Telegram 会返回 `403 Forbidden: bot was blocked by the user` / `chat not found`。
- 插件仅申请 `http` 权限，遵循宿主 SSRF 防护策略，**不支持直接请求 `localhost` 或局域网/内网 IP 形式的 `tgapi`**。若自建 Bot API 服务在局域网，请在公网域名上配置反向代理后再填写。
- 单条消息最长 4096 字符，超出部分会自动截断并附带提示；HTML / MarkdownV2 模式会对正文做转义，避免特殊字符导致发送失败。

## 超时说明（重要）

- 单次 HTTP 请求超时为 **13 秒**（宿主 `onNotify` 钩子总时限为 15 秒），请求完成后关闭连接（`Connection: close`），避免复用代理连接池中异常的闲置连接。
- 若出现 `context deadline exceeded`，**Telegram 可能已收到并发出消息**。`sendMessage` 接口不具备幂等去重能力，因此插件在超时后**不会自动重发**；报错信息中也会附带提示。请先查看 Telegram 会话确认，切勿连续点击「测试通知」造成重复消息。
- 若频繁超时，通常是当前代理节点或反代线路响应慢：可尝试更换代理节点、给 `tgapi` 配置公网反向代理，或在网络允许时把「请求网络方式」切换为 `直连`。
