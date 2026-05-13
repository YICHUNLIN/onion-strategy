'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const { createController, matchers } = require('../src');

test('middleware 按順序執行', async () => {
  const bot = createController();
  const trace = [];

  bot.use(async (ctx, next) => {
    trace.push('a-in');
    await next();
    trace.push('a-out');
  });
  bot.use(async (ctx, next) => {
    trace.push('b-in');
    await next();
    trace.push('b-out');
  });

  await bot.handle({});
  assert.deepStrictEqual(trace, ['a-in', 'b-in', 'b-out', 'a-out']);
});

test('regex matcher 把 match 塞進 ctx', async () => {
  const bot = createController();
  bot.when(matchers.regex(/^hi\s+(\w+)/), (ctx) => {
    ctx.reply = `hello ${ctx.match[1]}`;
  });

  const ctx = await bot.handle({ text: 'hi vic' });
  assert.strictEqual(ctx.reply, 'hello vic');
  assert.strictEqual(ctx.matched, true);
});

test('沒匹配時 matched 為 false', async () => {
  const bot = createController();
  bot.when(matchers.exact('ping'), (ctx) => {
    ctx.reply = 'pong';
  });

  const ctx = await bot.handle({ text: 'other' });
  assert.strictEqual(ctx.matched, false);
  assert.strictEqual(ctx.reply, undefined);
});

test('onError 接得到丟出的錯誤', async () => {
  let captured = null;
  const bot = createController({
    onError: (err) => { captured = err; },
  });

  bot.use(async () => {
    throw new Error('boom');
  });

  await bot.handle({});
  assert.strictEqual(captured.message, 'boom');
});