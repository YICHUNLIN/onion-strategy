# OnionStrategy

> 基於洋蔥模型(Onion Model)的訊息策略控制器,讓你用 middleware 的方式組合訊息路由邏輯。

適合用來處理 LINE Bot、Telegram Bot、Discord Bot、WebSocket 訊息、CLI 指令,或任何「依條件分派處理」的場景。

## 特色

- **洋蔥模型**:每一層 middleware 都能在 `next()` 前後做事,前置/後置處理一氣呵成
- **平台無關**:核心引擎不綁定 LINE 或任何訊息平台,自己決定 ctx 結構
- **可組合的 matcher**:內建 regex、keyword、exact、startsWith,還能用 `all` / `any` / `not` 組合
- **子路由**:把一群 strategies 包成模組,獨立測試、獨立維護
- **零依賴**:純 JavaScript,不依賴任何第三方套件
- **TypeScript 友善**:附完整型別宣告檔

## 安裝

本套件目前透過 GitHub 安裝(尚未發佈到 npm registry):

```bash
# 鎖定特定版本(推薦,避免上游更新影響)
npm install YICHUNLIN/onion-strategy#v1.0.0
```

需要 Node.js 14 以上。

## 快速開始

```js
const { createController, matchers } = require('onion-strategy');

const bot = createController();

bot.when(matchers.exact('ping'), (ctx) => {
  ctx.reply = 'pong';
});

bot.when(matchers.regex(/^echo\s+(.+)/), (ctx) => {
  ctx.reply = ctx.match[1];
});

(async () => {
  const ctx = await bot.handle({ text: 'ping' });
  console.log(ctx.reply); // 'pong'
})();
```

## 洋蔥模型概念

每個 middleware 都拿到 `(ctx, next)`,呼叫 `next()` 會進入下一層,等下一層跑完才回到自己 `next()` 之後的程式碼。執行順序像剝洋蔥一樣由外往內,再由內往外:

```
請求進來
   │
   ▼
┌─────────────────────────────────┐
│  錯誤處理(try/await)            │
│  ┌───────────────────────────┐  │
│  │  Logging(計時 in)         │  │
│  │  ┌─────────────────────┐  │  │
│  │  │  預處理(trim、auth) │  │  │
│  │  │  ┌───────────────┐  │  │  │
│  │  │  │  Strategies   │  │  │  │
│  │  │  └───────────────┘  │  │  │
│  │  └─────────────────────┘  │  │
│  │  Logging(計時 out)        │  │
│  └───────────────────────────┘  │
└─────────────────────────────────┘
   │
   ▼
回應送出
```

**註冊順序很重要**:越外層的越先 `use()`。

## API

### `createController(options?)`

建立一個 controller 實例。

**參數**

- `options.onError`(可選):全域錯誤處理函式,簽章 `(err, ctx) => void | Promise<void>`。沒設定時錯誤會往外丟。

**回傳**:controller 物件,有 `use` / `when` / `handle` 三個方法,支援鏈式呼叫。

```js
const bot = createController({
  onError: (err, ctx) => {
    console.error(err);
    ctx.reply = '系統錯誤';
  },
});
```

### `controller.use(middleware)`

註冊一個 middleware,簽章 `(ctx, next) => any | Promise<any>`。

```js
bot.use(async (ctx, next) => {
  const t0 = Date.now();
  await next();
  console.log(`耗時 ${Date.now() - t0}ms`);
});
```

### `controller.when(matcher, handler)`

註冊一個條件式策略,只有 matcher 回傳 truthy 時 handler 才會執行。

- `matcher`:`(ctx) => any | Promise<any>`,回傳 truthy 算匹配,回傳值會塞進 `ctx.match`
- `handler`:跟 middleware 同樣簽章 `(ctx, next) => any | Promise<any>`

```js
bot.when(matchers.regex(/^hi\s+(\w+)/), (ctx) => {
  ctx.reply = `hello ${ctx.match[1]}`;
});
```

**預設行為**:匹配後不會繼續往下傳。想繼續傳就在 handler 裡呼叫 `await next()`:

```js
bot.when(matchers.keyword('緊急'), async (ctx, next) => {
  await markUrgent(ctx);
  await next(); // 繼續讓後面的 strategy 處理
});
```

### `controller.handle(ctx?)`

跑完整條 middleware chain。回傳處理完的 `ctx`。

```js
const result = await bot.handle({ text: 'ping', userId: 'U123' });
console.log(result.reply, result.matched);
```

`ctx` 是普通物件,你想塞什麼欄位都可以。內建會自動補上 `matched: false`,匹配後變 `true`。

## 內建 Matchers

從 `require('onion-strategy').matchers` 取得。所有 matcher 都預設讀 `ctx.text`,可以傳第二個參數改讀其他欄位。

### `regex(pattern, field?)`

正規表達式比對。回傳 match array(失敗回 false)。

```js
bot.when(matchers.regex(/^查詢訂單\s+(\S+)/), (ctx) => {
  ctx.reply = `訂單 ${ctx.match[1]}`;
});

// 比對 ctx.command 而不是 ctx.text
bot.when(matchers.regex(/^cmd-(\d+)/, 'command'), handler);
```

### `keyword(word, field?)`

包含某個關鍵字。

```js
bot.when(matchers.keyword('退款'), handler);
```

### `exact(str, field?)`

完全相符。

```js
bot.when(matchers.exact('help'), handler);
```

### `startsWith(prefix, field?)`

以某字串開頭。匹配後 `ctx.match.rest` 是去掉 prefix 並 trim 後的剩餘文字。

```js
bot.when(matchers.startsWith('/'), (ctx) => {
  console.log(ctx.match.rest); // '/ping' → 'ping'
});
```

### 組合器

**`all(...matchers)`**:全部都要過。

```js
bot.when(
  matchers.all(matchers.keyword('訂單'), matchers.keyword('退款')),
  handler
);
```

**`any(...matchers)`**:任一個過就算過。

```js
bot.when(
  matchers.any(matchers.exact('help'), matchers.exact('幫助'), matchers.exact('?')),
  handler
);
```

**`not(matcher)`**:反向。

```js
bot.when(matchers.not(matchers.startsWith('/')), handler);
```

## 自訂 Matcher

Matcher 就是個函式,規則只有一條:**回傳 truthy 算匹配,回傳的值會放進 `ctx.match`**。

```js
// 比對 LINE userId 白名單
const isAdmin = (ctx) => {
  const admins = ['U123', 'U456'];
  return admins.includes(ctx.userId) ? { role: 'admin' } : false;
};

bot.when(isAdmin, async (ctx) => {
  ctx.reply = '歡迎管理員';
});

// 非同步 matcher
const isPaidUser = async (ctx) => {
  const user = await db.findUser(ctx.userId);
  return user?.paid ? user : false;
};

bot.when(isPaidUser, async (ctx) => {
  ctx.reply = `付費會員專屬內容,${ctx.match.name}`;
});
```

## 子路由(Mount)

把相關的 strategies 包成獨立模組,主程式 mount 起來。

```js
// strategies/order.js
const { createController, matchers } = require('onion-strategy');

const orderRoutes = createController();

orderRoutes.when(matchers.regex(/^查詢訂單\s+(\S+)/), async (ctx) => {
  ctx.reply = `訂單 ${ctx.match[1]} 狀態:處理中`;
});

orderRoutes.when(matchers.regex(/^取消訂單\s+(\S+)/), async (ctx) => {
  ctx.reply = `訂單 ${ctx.match[1]} 已取消`;
});

module.exports = orderRoutes;
```

```js
// index.js
const { createController, mount } = require('onion-strategy');
const orderRoutes = require('./strategies/order');
const weighRoutes = require('./strategies/weighbridge');

const bot = createController();
bot.use(mount(orderRoutes));
bot.use(mount(weighRoutes));
```

`mount(subController)` 會把子 controller 當成一層 middleware 跑;子層沒匹配時會自動 `next()` 繼續走外層。

## 完整範例

### LINE Bot

```js
const express = require('express');
const line = require('@line/bot-sdk');
const { createController, matchers } = require('onion-strategy');
const { regex, startsWith, any } = matchers;

const lineClient = new line.Client({
  channelAccessToken: process.env.LINE_TOKEN,
});

const bot = createController({
  onError: (err, ctx) => {
    console.error('[bot error]', err);
    ctx.reply = '系統錯誤,請稍後再試';
  },
});

// 預處理
bot.use(async (ctx, next) => {
  ctx.text = ctx.text.trim();
  await next();
});

// Logging
bot.use(async (ctx, next) => {
  const t0 = Date.now();
  console.log('[in]', ctx.userId, ctx.text);
  await next();
  console.log('[out]', `${Date.now() - t0}ms`, '→', ctx.reply);
});

// Strategies
bot.when(regex(/^查詢訂單\s+(\S+)/), async (ctx) => {
  ctx.reply = `訂單 ${ctx.match[1]} 狀態:處理中`;
});

bot.when(regex(/^地磅\s+(\d+)/), async (ctx) => {
  ctx.reply = `已記錄 ${Number(ctx.match[1])} kg`;
});

bot.when(any(startsWith('help'), startsWith('幫助')), async (ctx) => {
  ctx.reply = '可用指令:查詢訂單 xxx、地磅 1234';
});

// Fallback
bot.use(async (ctx) => {
  if (!ctx.matched) ctx.reply = '聽不懂這個指令,輸入「幫助」看看';
});

const app = express();
app.use(express.json());

app.post('/webhook', async (req, res) => {
  const events = (req.body && req.body.events) || [];

  await Promise.all(
    events
      .filter((e) => e.type === 'message' && e.message.type === 'text')
      .map(async (event) => {
        const ctx = await bot.handle({
          text: event.message.text,
          userId: event.source.userId,
          event,
        });
        if (ctx.reply) {
          await lineClient.replyMessage(event.replyToken, {
            type: 'text',
            text: ctx.reply,
          });
        }
      })
  );

  res.sendStatus(200);
});

app.listen(3000);
```

### CLI 工具

```js
const readline = require('node:readline');
const { createController, matchers } = require('onion-strategy');

const bot = createController();

bot.when(matchers.exact('ping'), (ctx) => {
  ctx.reply = 'pong';
});

bot.when(matchers.regex(/^echo\s+(.+)/), (ctx) => {
  ctx.reply = ctx.match[1];
});

bot.use((ctx) => {
  if (!ctx.matched) ctx.reply = '未知指令';
});

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

rl.on('line', async (line) => {
  const ctx = await bot.handle({ text: line });
  if (ctx.reply) console.log('>', ctx.reply);
});
```

### WebSocket 訊息路由

```js
const WebSocket = require('ws');
const { createController, matchers } = require('onion-strategy');

const bot = createController();

bot.when((ctx) => ctx.type === 'telemetry' && ctx.data, async (ctx) => {
  await saveTelemetry(ctx.data);
  ctx.reply = { type: 'ack', ts: Date.now() };
});

bot.when((ctx) => ctx.type === 'command', async (ctx) => {
  const result = await runCommand(ctx.data);
  ctx.reply = { type: 'result', result };
});

const wss = new WebSocket.Server({ port: 8080 });
wss.on('connection', (ws) => {
  ws.on('message', async (raw) => {
    const msg = JSON.parse(raw);
    const ctx = await bot.handle({ ...msg, ws });
    if (ctx.reply) ws.send(JSON.stringify(ctx.reply));
  });
});
```

## 常見模式

### 錯誤處理

兩種方式擇一即可。

**用 `onError` 選項**(簡單):

```js
const bot = createController({
  onError: (err, ctx) => {
    console.error(err);
    ctx.reply = '系統錯誤';
  },
});
```

**用最外層 middleware**(可控性高):

```js
bot.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    if (err.code === 'RATE_LIMIT') {
      ctx.reply = '太頻繁了,請稍後再試';
    } else {
      ctx.reply = '系統錯誤';
    }
  }
});
```

### Fallback(沒匹配時的預設回覆)

放在最後一層 middleware,檢查 `ctx.matched`:

```js
bot.use((ctx) => {
  if (!ctx.matched) ctx.reply = '聽不懂這個指令';
});
```

### 共用資料載入

在外層 middleware 載入,後面所有層直接用:

```js
bot.use(async (ctx, next) => {
  ctx.user = await db.findUser(ctx.userId);
  ctx.config = await loadConfig();
  await next();
});

bot.when(matchers.exact('me'), (ctx) => {
  ctx.reply = `你好 ${ctx.user.name}`;
});
```

### 權限控制

把權限檢查包成 middleware,放在需要保護的策略之前:

```js
const requireAdmin = async (ctx, next) => {
  if (!ctx.user?.isAdmin) {
    ctx.reply = '權限不足';
    return; // 不呼叫 next,後面 strategy 跑不到
  }
  await next();
};

// 管理員指令子路由
const adminRoutes = createController();
adminRoutes.use(requireAdmin);
adminRoutes.when(matchers.exact('reload'), (ctx) => { /* ... */ });
adminRoutes.when(matchers.exact('shutdown'), (ctx) => { /* ... */ });

bot.use(mount(adminRoutes));
```

## TypeScript

附型別宣告檔,可以指定自己的 ctx 形狀:

```ts
import { createController, matchers, Controller } from 'onion-strategy';

interface MyContext {
  text: string;
  userId: string;
  reply?: string;
  matched?: boolean;
  match?: any;
}

const bot: Controller<MyContext> = createController<MyContext>();

bot.when(matchers.exact('ping'), (ctx) => {
  ctx.reply = 'pong'; // 有完整補全
});
```

CommonJS 環境寫法:

```ts
import onion = require('onion-strategy');
const bot = onion.createController();
```

## 設計理念

**為什麼用洋蔥模型?** 比起單純的 if-else 或 switch,洋蔥模型讓「前處理 / 後處理 / 錯誤處理」變成可組合的層級。Logging 想計時、認證想擋住未授權請求、錯誤想統一捕捉 — 這些都能寫成獨立 middleware,組合順序自己決定。

**為什麼 matcher 跟 handler 分開?** 因為「怎麼判斷要不要處理」跟「處理什麼」是兩件事。把判斷邏輯抽出來變成 matcher,就能用 `all` / `any` / `not` 組合條件,也能寫單元測試。

**為什麼 ctx 是普通物件不是 class?** 為了讓你自由塞欄位。LINE 場景塞 `replyToken`,WebSocket 場景塞 `ws`,CLI 場景就只塞 `text`。Controller 完全不管你 ctx 裡有什麼。


## ctx 約定

`ctx` 是普通物件,你可以放任何欄位。但建議遵守以下慣例:

| 欄位 | 必填 | 說明 |
|------|------|------|
| `ctx.text` | 是 | 訊息內容(matcher 預設讀這個) |
| `ctx.reply` | 否 | 要回覆的內容,由 strategy 寫入 |
| `ctx.matched` | 自動 | controller 自動管理,有 strategy 匹配時為 true |
| `ctx.match` | 自動 | matcher 匹配結果 |

其他欄位(`userId`、`event`、`ws`...)依平台需求自行定義。

## 設計範圍

這個模組**不做**以下事情,即使乍看相關:

- **流程分支(if/else、switch)**:可用多個 `when` 或自寫 middleware 組合,模組不額外提供 API
- **對話狀態機**:跨訊息的狀態管理跟無狀態路由是不同領域,建議搭配獨立的 state 管理工具
- **訊息傳送**:模組只決定「要回什麼」,實際發送由 adapter 處理(讓平台無關性成立)

這些限制是刻意的,讓核心保持小、好懂、好測試。

## 授權

MIT
