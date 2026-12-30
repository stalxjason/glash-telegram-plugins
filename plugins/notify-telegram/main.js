/// <reference path="../../types/glash-plugin.d.ts" />

/**
 * 构造 Telegram Bot API sendMessage 地址。
 * 支持 API 根地址、以 /bot 结尾的前缀地址，以及已包含 Token 的完整 /sendMessage 地址。
 */
function buildTargetUrl(rawApi, token) {
  var base = String(rawApi || '').trim();
  if (!base) base = 'https://api.telegram.org';
  if (!/^https?:\/\/\S+$/i.test(base)) {
    throw new Error('自定义 TG API 地址格式不正确，需以 http:// 或 https:// 开头且不含空格');
  }
  base = base.replace(/\/+$/, '');
  if (/\/sendMessage$/i.test(base)) {
    return base;
  }
  var encodedToken = encodeURIComponent(token).replace(/%3A/gi, ':');
  if (/\/bot$/i.test(base)) {
    return base + encodedToken + '/sendMessage';
  }
  return base + '/bot' + encodedToken + '/sendMessage';
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeMarkdownV2(text) {
  return String(text).replace(/([_*\[\]()~`>#+\-=|{}.!\\])/g, '\\$1');
}

/** 按 UTF-16 码元截断，并避免截断在代理对（surrogate pair）中间。 */
function safeSlice(text, maxLen) {
  if (maxLen <= 0) return '';
  if (text.length <= maxLen) return text;
  var out = text.slice(0, maxLen);
  var last = out.charCodeAt(out.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) {
    out = out.slice(0, out.length - 1);
  }
  return out;
}

/**
 * 生成不超过 Telegram 4096 字符限制的 text（超出时二分截取正文并追加截断提示）。
 */
function buildMessageText(title, message, mode) {
  var cleanTitle = safeSlice(title, 200);
  var format = function (bodyText) {
    if (mode === 'HTML') {
      return '<b>' + escapeHtml(cleanTitle) + '</b>\n\n' + escapeHtml(bodyText);
    }
    if (mode === 'MarkdownV2') {
      return '*' + escapeMarkdownV2(cleanTitle) + '*\n\n' + escapeMarkdownV2(bodyText);
    }
    return cleanTitle + '\n\n' + bodyText;
  };

  var full = format(message);
  if (full.length <= 4096) return full;

  var notice = '\n…（内容过长已截断）';
  var low = 0;
  var high = message.length;
  while (low < high) {
    var mid = Math.floor((low + high + 1) / 2);
    var candidate = safeSlice(message, mid) + notice;
    if (format(candidate).length <= 4096) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return format(safeSlice(message, low) + notice);
}

/** 清除错误文本中可能出现的 Bot Token，防止随 URL 泄露到面板日志。 */
function redactToken(text, token) {
  var out = String(text || '');
  var variants = [token, encodeURIComponent(token), encodeURIComponent(token).replace(/%3A/gi, ':')];
  for (var i = 0; i < variants.length; i++) {
    var v = variants[i];
    if (v && out.indexOf(v) !== -1) {
      out = out.split(v).join('***');
    }
  }
  return out.slice(0, 400);
}

function onNotify(event, ctx) {
  var s = ctx.settings || {};
  var token = String(s.botToken || '').trim();
  if (!token) {
    throw new Error('请先配置 Telegram Bot Token');
  }
  if (/^bot\d+:/i.test(token)) {
    token = token.slice(3);
  }

  var chatId = String(s.chatId || '').trim();
  if (!chatId) {
    throw new Error('请先配置 Telegram Chat ID');
  }

  var mode = String(s.parseMode || 'plain');
  var title = String((event && event.title) || 'Glash 通知').trim() || 'Glash 通知';
  var message = String((event && event.message) || '');
  var text = buildMessageText(title, message, mode);

  var body = {
    chat_id: chatId,
    text: text,
    disable_web_page_preview: s.disableWebPagePreview !== false,
  };
  if (mode === 'HTML' || mode === 'MarkdownV2') {
    body.parse_mode = mode;
  }

  var rawThread = s.messageThreadId;
  if (rawThread !== undefined && rawThread !== null && String(rawThread).trim() !== '') {
    var threadId = Number(rawThread);
    if (!isFinite(threadId) || Math.floor(threadId) !== threadId || threadId <= 0) {
      throw new Error('群组话题 ID（message_thread_id）必须是正整数');
    }
    body.message_thread_id = threadId;
  }

  var proxyMode = String(s.proxyMode || 'auto').trim().toLowerCase() === 'direct' ? 'direct' : 'auto';
  var targetUrl = buildTargetUrl(s.tgapi, token);

  var resp = ctx.http.request({
    url: targetUrl,
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Connection': 'close' },
    body: body,
    // 宿主 onNotify 钩子总时限为 15s，单次请求上限取 13s 以留出脚本收尾余量。
    timeoutMs: 13000,
    proxy: proxyMode,
    followRedirects: false,
  });

  var rawBody = resp && resp.body ? String(resp.body) : '';
  var parsed = null;
  if (rawBody) {
    try {
      parsed = JSON.parse(rawBody);
    } catch (e) {
      parsed = null;
    }
  }

  if (!resp || !resp.ok || !parsed || parsed.ok !== true) {
    var detail = '';
    if (parsed && parsed.description) {
      detail = String(parsed.description);
    } else if (resp && resp.error) {
      detail = String(resp.error);
    } else if (rawBody) {
      detail = rawBody;
    }
    detail = redactToken(detail, token);
    if (resp && resp.ok && !detail) {
      detail = '接口未返回有效的 Telegram Bot API 成功响应';
    }
    // sendMessage 非幂等，超时不做自动重发，避免服务端已受理时出现重复消息。
    if (/context deadline exceeded|timeout|timed out/i.test(detail)) {
      detail += '（注意：Telegram 可能已收到并发出该消息，请先查看会话确认，切勿立即重复发送；插件未自动重发。若频繁超时请更换代理节点、使用自定义反代或切换请求网络方式。）';
    }
    var status = (resp && resp.status) || 0;
    throw new Error('TG 推送失败 (HTTP ' + status + '): ' + (detail || '未知错误'));
  }

  ctx.log('已推送 Telegram 通知:', title);
}
