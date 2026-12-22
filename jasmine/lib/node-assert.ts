/**
 * Browser replacement of "node:assert" for tests bundled by jasmine/esbuild.js.
 *
 * Tests are written once, for the node.js builtin test runner:
 *
 *   import assert from "node:assert";
 *
 * In node that is the real module. In the browser jasmine/esbuild.js aliases "node:assert" to this file,
 * so the same test file runs in both environments with the same interface of assertions
 * (including these asserting errors: throws, rejects).
 *
 * Implemented: assert(), ok, fail, strictEqual, notStrictEqual, deepStrictEqual, notDeepStrictEqual,
 *              throws, doesNotThrow, rejects, doesNotReject, match, doesNotMatch, AssertionError, strict
 * Not implemented on purpose: legacy loose methods (equal, notEqual, deepEqual, notDeepEqual).
 *
 * Behaviour is compared with real node:assert in tests/jasmine/node-assert.unit.ts
 * (that's why this file uses only erasable typescript syntax: node imports it directly):
 *
 *   /bin/bash test.sh tests/jasmine/node-assert.unit.ts
 */

type Fn = (...args: any[]) => any;

class AssertionError extends Error {
  actual: unknown;
  expected: unknown;
  operator: string;
  code: string;
  generatedMessage: boolean;
  constructor(options: { message?: string; actual?: unknown; expected?: unknown; operator?: string }) {
    super(options.message);
    this.name = "AssertionError";
    this.code = "ERR_ASSERTION";
    this.actual = options.actual;
    this.expected = options.expected;
    this.operator = options.operator || "fail";
    this.generatedMessage = false;
  }
}

function inspect(value: unknown): string {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }

  if (typeof value === "function") {
    return `[Function: ${value.name || "anonymous"}]`;
  }

  if (typeof value === "bigint") {
    return `${value}n`;
  }

  if (typeof value !== "object" || value === null) {
    if (Object.is(value, -0)) {
      return "-0";
    }

    return String(value);
  }

  if (value instanceof Error) {
    return `[${value.name}: ${value.message}]`;
  }

  if (value instanceof RegExp || value instanceof Date) {
    return String(value);
  }

  try {
    const seen = new Set();

    const json = JSON.stringify(
      value instanceof Map ? { Map: Array.from(value) } : value instanceof Set ? { Set: Array.from(value) } : value,
      (key, val) => {
        if (typeof val === "object" && val !== null) {
          if (seen.has(val)) {
            return "[Circular]";
          }

          seen.add(val);
        }

        if (val === undefined || typeof val === "function" || typeof val === "symbol" || typeof val === "bigint") {
          return inspect(val);
        }

        if (typeof val === "number" && !Number.isFinite(val)) {
          return String(val);
        }

        return val;
      },
      2,
    );

    if (json.length > 2000) {
      return `${json.substring(0, 2000)}... (${json.length} characters)`;
    }

    return json;
  } catch (e) {
    return Object.prototype.toString.call(value);
  }
}

/**
 * message given by the user always wins, like in node: instance of Error is thrown as is
 */
function fail(
  message: unknown,
  generated: string,
  actual: unknown,
  expected: unknown,
  operator: string,
  stackStartFn: Fn,
): never {
  if (message instanceof Error) {
    throw message;
  }

  const error = new AssertionError({
    message: message === undefined ? generated : String(message),
    actual,
    expected,
    operator,
  });

  error.generatedMessage = message === undefined;

  const capture = (Error as unknown as { captureStackTrace?: (target: object, fn: Fn) => void }).captureStackTrace;

  if (typeof capture === "function") {
    capture(error, stackStartFn);
  }

  throw error;
}

function tag(value: unknown): string {
  return Object.prototype.toString.call(value);
}

function ownKeys(value: object): (string | symbol)[] {
  const symbols = Object.getOwnPropertySymbols(value).filter((s) =>
    Object.prototype.propertyIsEnumerable.call(value, s),
  );

  return [...Object.keys(value), ...symbols];
}

function isBoxed(value: object): boolean {
  return (
    value instanceof Number ||
    value instanceof String ||
    value instanceof Boolean ||
    value instanceof BigInt ||
    value instanceof Symbol
  );
}

/**
 * The same rules as assert.deepStrictEqual of node:
 *  primitives with Object.is (NaN equals NaN, 0 doesn't equal -0), prototypes and type tags have to match,
 *  own enumerable properties (also symbols) compared recursively, order of keys doesn't matter,
 *  Map and Set regardless of the order of insertion, cycles supported.
 */
function isDeepStrictEqual(a: unknown, b: unknown, memo?: Map<object, Set<object>>): boolean {
  if (Object.is(a, b)) {
    return true;
  }

  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return false;
  }

  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) {
    return false;
  }

  if (tag(a) !== tag(b)) {
    return false;
  }

  if (Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }

  const pairs = memo || new Map<object, Set<object>>();

  let set = pairs.get(a);

  if (set && set.has(b)) {
    // this pair is being compared already higher in the tree: cycle
    return true;
  }

  if (!set) {
    set = new Set();

    pairs.set(a, set);
  }

  set.add(b);

  if (a instanceof Date && b instanceof Date) {
    // two invalid dates are equal here, like in newer node. Versions of node disagree:
    // older (22, 24.13) compare NaN !== NaN and report them as not equal
    if (!Object.is(a.getTime(), b.getTime())) {
      return false;
    }
  }

  if (a instanceof RegExp && b instanceof RegExp) {
    if (a.source !== b.source || a.flags !== b.flags || a.lastIndex !== b.lastIndex) {
      return false;
    }
  }

  if (isBoxed(a) || isBoxed(b)) {
    if (!Object.is((a as Number).valueOf(), (b as Number).valueOf())) {
      return false;
    }
  }

  if (a instanceof Error && b instanceof Error) {
    if (a.message !== b.message || a.name !== b.name) {
      return false;
    }

    if (!isDeepStrictEqual((a as { cause?: unknown }).cause, (b as { cause?: unknown }).cause, pairs)) {
      return false;
    }
  }

  if (a instanceof ArrayBuffer && b instanceof ArrayBuffer) {
    return isDeepStrictEqual(new Uint8Array(a), new Uint8Array(b), pairs);
  }

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return false;
    }
  }

  if (ArrayBuffer.isView(a) && ArrayBuffer.isView(b)) {
    if (a.byteLength !== b.byteLength) {
      return false;
    }
  }

  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) {
      return false;
    }

    const left = Array.from(b);

    for (const [key, value] of a) {
      const index = left.findIndex(
        ([k, v]) => (Object.is(k, key) || isDeepStrictEqual(k, key, pairs)) && isDeepStrictEqual(v, value, pairs),
      );

      if (index === -1) {
        return false;
      }

      left.splice(index, 1);
    }
  }

  if (a instanceof Set && b instanceof Set) {
    if (a.size !== b.size) {
      return false;
    }

    const left = Array.from(b);

    for (const value of a) {
      const index = left.findIndex((v) => Object.is(v, value) || isDeepStrictEqual(v, value, pairs));

      if (index === -1) {
        return false;
      }

      left.splice(index, 1);
    }
  }

  const keysA = ownKeys(a);

  const keysB = ownKeys(b);

  if (keysA.length !== keysB.length) {
    return false;
  }

  for (const key of keysA) {
    if (!Object.prototype.propertyIsEnumerable.call(b, key)) {
      return false;
    }

    if (!isDeepStrictEqual((a as any)[key], (b as any)[key], pairs)) {
      return false;
    }
  }

  return true;
}

function ok(value: unknown, message?: string | Error): void {
  if (!value) {
    fail(
      message,
      arguments.length === 0
        ? "No value argument passed to `assert.ok()`"
        : `The expression evaluated to a falsy value: ${inspect(value)}`,
      value,
      true,
      "==",
      ok,
    );
  }
}

function strictEqual(actual: unknown, expected: unknown, message?: string | Error): void {
  if (!Object.is(actual, expected)) {
    fail(
      message,
      `Expected values to be strictly equal:\n\nactual:   ${inspect(actual)}\nexpected: ${inspect(expected)}\n`,
      actual,
      expected,
      "strictEqual",
      strictEqual,
    );
  }
}

function notStrictEqual(actual: unknown, expected: unknown, message?: string | Error): void {
  if (Object.is(actual, expected)) {
    fail(
      message,
      `Expected "actual" to be strictly unequal to: ${inspect(expected)}`,
      actual,
      expected,
      "notStrictEqual",
      notStrictEqual,
    );
  }
}

function deepStrictEqual(actual: unknown, expected: unknown, message?: string | Error): void {
  if (!isDeepStrictEqual(actual, expected)) {
    fail(
      message,
      `Expected values to be strictly deep-equal:\n\nactual:   ${inspect(actual)}\nexpected: ${inspect(expected)}\n`,
      actual,
      expected,
      "deepStrictEqual",
      deepStrictEqual,
    );
  }
}

function notDeepStrictEqual(actual: unknown, expected: unknown, message?: string | Error): void {
  if (isDeepStrictEqual(actual, expected)) {
    fail(
      message,
      `Expected "actual" not to be strictly deep-equal to: ${inspect(expected)}`,
      actual,
      expected,
      "notDeepStrictEqual",
      notDeepStrictEqual,
    );
  }
}

function match(string: unknown, regexp: RegExp, message?: string | Error): void {
  if (!(regexp instanceof RegExp)) {
    throw new TypeError(`The "regexp" argument must be an instance of RegExp. Received ${inspect(regexp)}`);
  }

  if (typeof string !== "string" || !regexp.test(string)) {
    fail(
      message,
      typeof string === "string"
        ? `The input did not match the regular expression ${regexp}. Input:\n\n${inspect(string)}\n`
        : `The "string" argument must be of type string. Received type ${typeof string} (${inspect(string)})`,
      string,
      regexp,
      "match",
      match,
    );
  }
}

function doesNotMatch(string: unknown, regexp: RegExp, message?: string | Error): void {
  if (!(regexp instanceof RegExp)) {
    throw new TypeError(`The "regexp" argument must be an instance of RegExp. Received ${inspect(regexp)}`);
  }

  if (typeof string !== "string" || regexp.test(string)) {
    fail(
      message,
      typeof string === "string"
        ? `The input was expected to not match the regular expression ${regexp}. Input:\n\n${inspect(string)}\n`
        : `The "string" argument must be of type string. Received type ${typeof string} (${inspect(string)})`,
      string,
      regexp,
      "doesNotMatch",
      doesNotMatch,
    );
  }
}

function isClass(expected: Fn): boolean {
  return expected.prototype !== undefined && (expected === Error || expected.prototype instanceof Error);
}

/**
 * Second argument of throws() and rejects(), the same variants as in node:
 *   RegExp               - tested against String(error)
 *   class                - error instanceof class
 *   validation function  - has to return true
 *   object | Error       - every property of it has to be deep strict equal to the property of the error,
 *                          RegExp in property is tested against string in the error
 */
function validateError(actual: unknown, expected: unknown, message: unknown, stackStartFn: Fn): void {
  if (expected === undefined || expected === null) {
    return;
  }

  if (expected instanceof RegExp) {
    if (expected.test(String(actual))) {
      return;
    }

    fail(
      message,
      `The input did not match the regular expression ${expected}. Input:\n\n${inspect(String(actual))}\n`,
      actual,
      expected,
      stackStartFn.name,
      stackStartFn,
    );
  }

  if (typeof expected === "function") {
    if (isClass(expected as Fn)) {
      if (actual instanceof expected) {
        return;
      }

      fail(
        message,
        `The error is expected to be an instance of "${expected.name}". Received ${inspect(actual)}`,
        actual,
        expected,
        stackStartFn.name,
        stackStartFn,
      );
    }

    if (expected.prototype !== undefined && actual instanceof expected) {
      return;
    }

    const result = (expected as Fn).call({}, actual);

    if (result === true) {
      return;
    }

    fail(
      message,
      `The ${expected.name ? `"${expected.name}" ` : ""}validation function is expected to return "true". Received ${inspect(result)}\n\nCaught error:\n\n${inspect(actual)}`,
      actual,
      expected,
      stackStartFn.name,
      stackStartFn,
    );
  }

  if (typeof expected === "object" && expected !== null) {
    const keys: (string | symbol)[] = ownKeys(expected);

    if (expected instanceof Error) {
      keys.push("name", "message");
    }

    if (typeof actual !== "object" || actual === null) {
      fail(
        message,
        `Expected the error to be an object comparable with: ${inspect(expected)}\n\nCaught error:\n\n${inspect(actual)}`,
        actual,
        expected,
        stackStartFn.name,
        stackStartFn,
      );
    }

    if (keys.length === 0) {
      throw new TypeError(`The argument 'error' may not be an empty object. Received {}`);
    }

    for (const key of keys) {
      const want = (expected as any)[key];

      const got = typeof actual === "object" && actual !== null ? (actual as any)[key] : undefined;

      const has = typeof actual === "object" && actual !== null && key in actual;

      if (has && typeof got === "string" && want instanceof RegExp && want.test(got)) {
        continue;
      }

      if (has && isDeepStrictEqual(got, want)) {
        continue;
      }

      fail(
        message,
        `Expected values to be strictly deep-equal on property ${inspect(String(key))} of the error:\n\nactual:   ${inspect(got)}\nexpected: ${inspect(want)}\n\nCaught error:\n\n${inspect(actual)}`,
        actual,
        expected,
        stackStartFn.name,
        stackStartFn,
      );
    }
  }
}

/**
 * wrong type of the second argument is reported even when the function didn't throw, like in node
 */
function validateExpected(expected: unknown): void {
  if (expected === undefined || expected === null || typeof expected === "function" || typeof expected === "object") {
    return;
  }

  throw new TypeError(
    `The "expected" argument must be of type function or an instance of Error, RegExp, or Object. Received ${inspect(expected)}`,
  );
}

const NO_EXCEPTION = {};

function throws(fn: Fn, expected?: unknown, message?: string | Error): void {
  if (typeof fn !== "function") {
    throw new TypeError(`The "fn" argument must be of type function. Received ${inspect(fn)}`);
  }

  if (typeof expected === "string") {
    message = expected;

    expected = undefined;
  }

  let actual: unknown = NO_EXCEPTION;

  try {
    fn();
  } catch (e) {
    actual = e;
  }

  validateExpected(expected);

  if (actual === NO_EXCEPTION) {
    fail(
      undefined,
      `Missing expected exception${typeof expected === "function" && expected.name ? ` (${expected.name})` : ""}${message === undefined ? "." : `: ${message instanceof Error ? message.message : message}`}`,
      undefined,
      expected,
      "throws",
      throws,
    );
  }

  validateError(actual, expected, message, throws);
}

function doesNotThrow(fn: Fn, expected?: unknown, message?: string | Error): void {
  if (typeof fn !== "function") {
    throw new TypeError(`The "fn" argument must be of type function. Received ${inspect(fn)}`);
  }

  if (typeof expected === "string") {
    message = expected;
  }

  try {
    fn();
  } catch (e) {
    fail(
      undefined,
      `Got unwanted exception${message === undefined ? "." : `: ${message instanceof Error ? message.message : message}`}\nActual message: ${inspect(e instanceof Error ? e.message : e)}`,
      e,
      expected,
      "doesNotThrow",
      doesNotThrow,
    );
  }
}

async function settle(promiseFn: unknown): Promise<unknown> {
  let promise = promiseFn;

  if (typeof promiseFn === "function") {
    // synchronous throw of the function is not a rejection: it is thrown from rejects() as is (like node)
    promise = promiseFn();

    if (!promise || typeof (promise as Promise<unknown>).then !== "function") {
      throw new TypeError(
        `Expected instance of Promise to be returned from the "promiseFn" function but got ${inspect(promise)}.`,
      );
    }
  } else {
    if (!promise || typeof (promise as Promise<unknown>).then !== "function") {
      throw new TypeError(
        `The "promiseFn" argument must be of type function or an instance of Promise. Received ${inspect(promise)}`,
      );
    }
  }

  try {
    await promise;
  } catch (e) {
    return e;
  }

  return NO_EXCEPTION;
}

async function rejects(promiseFn: unknown, expected?: unknown, message?: string | Error): Promise<void> {
  if (typeof expected === "string") {
    message = expected;

    expected = undefined;
  }

  const actual = await settle(promiseFn);

  validateExpected(expected);

  if (actual === NO_EXCEPTION) {
    fail(
      undefined,
      `Missing expected rejection${typeof expected === "function" && expected.name ? ` (${expected.name})` : ""}${message === undefined ? "." : `: ${message instanceof Error ? message.message : message}`}`,
      undefined,
      expected,
      "rejects",
      rejects,
    );
  }

  validateError(actual, expected, message, rejects);
}

async function doesNotReject(promiseFn: unknown, expected?: unknown, message?: string | Error): Promise<void> {
  if (typeof expected === "string") {
    message = expected;
  }

  const actual = await settle(promiseFn);

  if (actual !== NO_EXCEPTION) {
    fail(
      undefined,
      `Got unwanted rejection${message === undefined ? "." : `: ${message instanceof Error ? message.message : message}`}\nActual message: ${inspect(actual instanceof Error ? actual.message : actual)}`,
      actual,
      expected,
      "doesNotReject",
      doesNotReject,
    );
  }
}

function failAlways(message?: string | Error): never {
  return fail(message, "Failed", undefined, undefined, "fail", failAlways);
}

function assert(value: unknown, message?: string | Error): void {
  if (!value) {
    fail(
      message,
      arguments.length === 0
        ? "No value argument passed to `assert.ok()`"
        : `The expression evaluated to a falsy value: ${inspect(value)}`,
      value,
      true,
      "==",
      assert,
    );
  }
}

assert.ok = ok;
assert.fail = failAlways;
assert.strictEqual = strictEqual;
assert.notStrictEqual = notStrictEqual;
assert.deepStrictEqual = deepStrictEqual;
assert.notDeepStrictEqual = notDeepStrictEqual;
assert.throws = throws;
assert.doesNotThrow = doesNotThrow;
assert.rejects = rejects;
assert.doesNotReject = doesNotReject;
assert.match = match;
assert.doesNotMatch = doesNotMatch;
assert.AssertionError = AssertionError;
assert.strict = assert;

export default assert;

export {
  assert as strict,
  ok,
  failAlways as fail,
  strictEqual,
  notStrictEqual,
  deepStrictEqual,
  notDeepStrictEqual,
  throws,
  doesNotThrow,
  rejects,
  doesNotReject,
  match,
  doesNotMatch,
  AssertionError,
};
