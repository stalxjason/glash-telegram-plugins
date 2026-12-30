# Glash Telegram Bot 通知插件仓

这是一个符合 Glash 第三方插件仓库协议的最小仓库，仅包含一个插件：

- **`notify-telegram`（Telegram Bot 通知）**：将 Glash 系统告警与插件通知推送到 Telegram 私聊 / 群组 / 频道，支持自定义 `tgapi`（反向代理地址）以及本机 Mihomo 代理 / 直连切换。

## 方式一：推到自己的 GitHub 并直接在 Glash 订阅（无需等官方审核）

1. 在 GitHub 新建一个**公开（Public）仓库**（Glash 通过公共 raw URL 拉取，私有仓库无法直接拉取）。
2. 将本目录下所有文件推送到仓库的 **`main`** 分支（也可本地提交后直接 push）：
   ```bash
   git init
   git add .
   git commit -m "feat: add notify-telegram plugin"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/<仓库名>.git
   git push -u origin main
   ```
   仓库自带 GitHub Actions，后续修改 `plugins/**` 并推送时会自动校验并更新 `registry.json`。
3. 打开 Glash 控制台 → **插件** → **仓库管理** → **添加第三方插件仓库**，填写：
   - 仓库地址：`https://github.com/<你的用户名>/<仓库名>`
   - 分支：`main`（留空默认也是 `main`）
4. 在商店列表中找到 **Telegram Bot 通知** → 安装并授权 `http` → 填写 `Bot Token`、`Chat ID`（以及可选的 `tgapi`）→ **测试通知** → 开启生效。

## 方式二：手动维护 `registry.json`（不启用 GitHub Actions 时）

修改插件后运行：

```bash
npm run check   # 校验清单、图标与语法，不改写索引
npm test        # 本地沙箱模拟推送
npm run build:registry  # 重新生成带 SHA256 的 registry.json
```

## 插件配置要点

| 字段 | 说明 |
| :--- | :--- |
| `botToken` | 向 `@BotFather` 获取的机器人 Token（密码输入框隐藏，错误日志自动脱敏） |
| `chatId` | 私聊用户 ID、群组负数 ID（`-100...`）或 `@频道用户名` |
| `tgapi` | 自定义 TG API 根地址，默认 `https://api.telegram.org`；自动拼接 `/bot<Token>/sendMessage`，也支持以 `/bot` 或 `/sendMessage` 结尾的地址 |
| `proxyMode` | `auto` 经本机 Mihomo 代理（官方 API 推荐）；`direct` 直连（国内可访问的公网反代推荐） |
| `parseMode` | 默认 `plain` 纯文本；可选 `HTML` 或 `MarkdownV2`（自动转义正文特殊字符） |

完整说明见 [`plugins/notify-telegram/README.md`](./plugins/notify-telegram/README.md)。

> 注意：遵循最小权限原则仅声明 `http`，宿主 SSRF 策略禁止直接请求 `localhost` / 内网 IP，因此自定义 `tgapi` 请使用公网可达域名。
