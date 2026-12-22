/**
 * Browser replacement of "node:test" for tests bundled by jasmine/esbuild.js.
 *
 * Tests are written once, for the node.js builtin test runner:
 *
 *   import { describe, it } from "node:test";
 *
 * In node that is the real module. In the browser jasmine/esbuild.js aliases "node:test" to this file
 * and everything is delegated to the globals of jasmine (describe, it, beforeAll...).
 *
 * Differences between node:test and jasmine covered here:
 *   - the test function in node gets the context as first argument and (optionally) the callback as second:
 *       it("name", (t, done) => { ...; done(); })       jasmine: it("name", (done) => ...)
 *   - options are the second argument in node: it("name", { timeout: 1000, skip: true }, fn)
 *   - it.skip / it.todo / it.only, describe.skip / describe.todo / describe.only
 *   - before / after of node are beforeAll / afterAll of jasmine
 *
 * Globals of jasmine are read at the time of the call, not at the time of import of this file.
 */

type Done = (error?: unknown) => void;

type Context = {
  name: string;
  diagnostic: (message: string) => void;
  skip: (message?: string) => void;
  todo: (message?: string) => void;
};

type TestFn = (t: Context, done: Done) => unknown;

type Options = {
  timeout?: number;
  skip?: boolean | string;
  todo?: boolean | string;
  only?: boolean;
};

type JasmineDone = Done & { fail: (error?: unknown) => void };

function jasmineGlobal(name: string): (...args: unknown[]) => unknown {
  const fn = (globalThis as Record<string, unknown>)[name];

  if (typeof fn !== "function") {
    throw new Error(`jasmine/lib/node-test.ts error: global function >${name}< of jasmine is not defined`);
  }

  return fn as (...args: unknown[]) => unknown;
}

function context(name: string): Context {
  return {
    name,
    diagnostic: (message) => console.log(message),
    skip: (message) => jasmineGlobal("pending")(message),
    todo: (message) => jasmineGlobal("pending")(message),
  };
}

/**
 * jasmine decides if the function is asynchronous by number of its declared arguments,
 * so the wrapper has to declare "done" only when original function asked for the callback (second argument)
 */
function adapt(name: string, fn: TestFn, spec: boolean) {
  if (fn.length >= 2) {
    return function (done: JasmineDone) {
      if (spec) {
        // thrown error is the only way of failing, without it jasmine complains "spec has no expectations"
        jasmineGlobal("expect")().nothing();
      }

      fn(context(name), (error) => {
        if (error) {
          done.fail(error);
        } else {
          done();
        }
      });
    };
  }

  return function () {
    if (spec) {
      jasmineGlobal("expect")().nothing();
    }

    return fn(context(name), () => {
      throw new Error(`jasmine/lib/node-test.ts error: declare second argument (t, done) to use callback in >${name}<`);
    });
  };
}

function split(a?: Options | TestFn, b?: TestFn): { options: Options; fn?: TestFn } {
  if (typeof a === "function") {
    return { options: {}, fn: a };
  }

  return { options: a || {}, fn: b };
}

function register(normal: string, skipped: string, focused: string, spec: boolean, force?: "skip" | "only") {
  return function (name: string, a?: Options | TestFn, b?: TestFn) {
    const { options, fn } = split(a, b);

    let target = normal;

    if (force === "only" || options.only) {
      target = focused;
    }

    if (force === "skip" || options.skip || options.todo || !fn) {
      target = skipped;
    }

    const body = fn || (() => {});

    if (spec) {
      return jasmineGlobal(target)(name, adapt(name, body, true), options.timeout);
    }

    // suite: function of describe is executed synchronously, without arguments
    return jasmineGlobal(target)(name, () => {
      body(context(name), () => {});
    });
  };
}

function hook(target: string) {
  return function (fn: TestFn, options?: Options) {
    return jasmineGlobal(target)(adapt(target, fn, false), options && options.timeout);
  };
}

const it = Object.assign(register("it", "xit", "fit", true), {
  skip: register("it", "xit", "fit", true, "skip"),
  todo: register("it", "xit", "fit", true, "skip"),
  only: register("it", "xit", "fit", true, "only"),
});

const describe = Object.assign(register("describe", "xdescribe", "fdescribe", false), {
  skip: register("describe", "xdescribe", "fdescribe", false, "skip"),
  todo: register("describe", "xdescribe", "fdescribe", false, "skip"),
  only: register("describe", "xdescribe", "fdescribe", false, "only"),
});

const before = hook("beforeAll");

const after = hook("afterAll");

const beforeEach = hook("beforeEach");

const afterEach = hook("afterEach");

const test = Object.assign(it, { it, describe, suite: describe, before, after, beforeEach, afterEach });

export default test;

export { test, it, describe, describe as suite, before, after, beforeEach, afterEach };
