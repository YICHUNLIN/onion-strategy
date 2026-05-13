export type Context = Record<string, any> & { matched?: boolean; match?: any };
export type Next = () => Promise<void>;
export type Middleware<C extends Context = Context> = (ctx: C, next: Next) => any;
export type Matcher<C extends Context = Context> = (ctx: C) => any | Promise<any>;

export interface Controller<C extends Context = Context> {
  use(fn: Middleware<C>): Controller<C>;
  when(matcher: Matcher<C>, handler: Middleware<C>): Controller<C>;
  handle(ctx?: Partial<C>): Promise<C>;
}

export interface ControllerOptions<C extends Context = Context> {
  onError?: (err: unknown, ctx: C) => any | Promise<any>;
}

export function createController<C extends Context = Context>(
  options?: ControllerOptions<C>
): Controller<C>;

export const matchers: {
  regex(pattern: RegExp, field?: string): Matcher;
  keyword(word: string, field?: string): Matcher;
  exact(str: string, field?: string): Matcher;
  startsWith(prefix: string, field?: string): Matcher;
  all(...matchers: Matcher[]): Matcher;
  any(...matchers: Matcher[]): Matcher;
  not(matcher: Matcher): Matcher;
};

export function compose(middlewares: Middleware[]): Middleware;
export function mount<C extends Context = Context>(sub: Controller<C>): Middleware<C>;