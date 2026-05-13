'use strict';

const createController = (options = {}) => {
  const middlewares = [];
  const { onError } = options;

  const use = (fn) => {
    if (typeof fn !== 'function') {
      throw new TypeError('middleware must be a function');
    }
    middlewares.push(fn);
    return controller;
  };

  const when = (matcher, handler) =>
    use(async (ctx, next) => {
      const result = await matcher(ctx);
      if (!result) return next();
      ctx.match = result === true ? ctx.match : result;
      ctx.matched = true;
      await handler(ctx, next);
    });

  const handle = async (ctx = {}) => {
    if (ctx.matched === undefined) ctx.matched = false;

    const dispatch = (i) => {
      if (i >= middlewares.length) return Promise.resolve();
      const fn = middlewares[i];
      return Promise.resolve(fn(ctx, () => dispatch(i + 1)));
    };

    try {
      await dispatch(0);
    } catch (err) {
      if (onError) {
        await onError(err, ctx);
      } else {
        throw err;
      }
    }
    return ctx;
  };

  const controller = { use, when, handle };
  return controller;
};

module.exports = { createController };