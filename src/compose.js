'use strict';

const compose = (middlewares) => async (ctx, next) => {
  const dispatch = (i) => {
    if (i >= middlewares.length) return next ? next() : Promise.resolve();
    return Promise.resolve(middlewares[i](ctx, () => dispatch(i + 1)));
  };
  return dispatch(0);
};

const mount = (subController) => async (ctx, next) => {
  await subController.handle(ctx);
  if (!ctx.matched) await next();
};

module.exports = { compose, mount };