'use strict';

const getText = (ctx, field) => {
  const value = field ? ctx[field] : ctx.text;
  return typeof value === 'string' ? value : '';
};

const regex = (pattern, field) => (ctx) => {
  const text = getText(ctx, field);
  const m = text.match(pattern);
  return m || false;
};

const keyword = (word, field) => (ctx) => {
  const text = getText(ctx, field);
  return text.includes(word) ? { keyword: word } : false;
};

const exact = (str, field) => (ctx) => {
  const text = getText(ctx, field);
  return text === str ? { exact: str } : false;
};

const startsWith = (prefix, field) => (ctx) => {
  const text = getText(ctx, field);
  if (!text.startsWith(prefix)) return false;
  return { prefix, rest: text.slice(prefix.length).trim() };
};

const all = (...matchers) => async (ctx) => {
  const results = [];
  for (const m of matchers) {
    const r = await m(ctx);
    if (!r) return false;
    results.push(r);
  }
  return { all: results };
};

const any = (...matchers) => async (ctx) => {
  for (const m of matchers) {
    const r = await m(ctx);
    if (r) return r;
  }
  return false;
};

const not = (matcher) => async (ctx) => {
  const r = await matcher(ctx);
  return r ? false : true;
};

module.exports = { regex, keyword, exact, startsWith, all, any, not };