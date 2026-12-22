/**
 * Makes sure the browser replacement of node:assert (jasmine/lib/node-assert.ts) behaves like the real one:
 * the same calls pass and the same calls throw, so a test gives the same verdict in node and in the browser.
 *
 *   /bin/bash test.sh tests/jasmine/node-assert.unit.ts
 */
import { describe, it } from "node:test";

import assert from "node:assert";

import shim from "../../jasmine/lib/node-assert.ts";

type Method = (...args: any[]) => unknown;

/**
 * "pass" or the name of the thrown error
 */
function verdict(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    return (e as Error).name;
  }

  return "pass";
}

async function verdictAsync(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
  } catch (e) {
    return (e as Error).name;
  }

  return "pass";
}

class Custom extends Error {
  code = "E_CUSTOM";
  constructor(message: string) {
    super(message);
    this.name = "Custom";
  }
}

class Point {
  x: number;
  constructor(x: number) {
    this.x = x;
  }
}

function cycle(extra?: unknown) {
  const o: Record<string, unknown> = { a: 1, extra };

  o.self = o;

  return o;
}

const sym = Symbol("s");

const values: [string, () => unknown][] = [
  ["undefined", () => undefined],
  ["null", () => null],
  ["true", () => true],
  ["false", () => false],
  ["0", () => 0],
  ["-0", () => -0],
  ["1", () => 1],
  ["NaN", () => NaN],
  ["Infinity", () => Infinity],
  ["1n", () => 1n],
  ["''", () => ""],
  ["'1'", () => "1"],
  ["'a'", () => "a"],
  ["symbol", () => sym],
  ["{}", () => ({})],
  ["[]", () => []],
  ["{a:1}", () => ({ a: 1 })],
  ["{a:'1'}", () => ({ a: "1" })],
  ["{a:1,b:2}", () => ({ a: 1, b: 2 })],
  ["{b:2,a:1}", () => ({ b: 2, a: 1 })],
  ["{a:undefined}", () => ({ a: undefined })],
  ["{[sym]:1}", () => ({ [sym]: 1 })],
  ["{a:{b:{c:[1,2]}}}", () => ({ a: { b: { c: [1, 2] } } })],
  ["{a:{b:{c:[1,3]}}}", () => ({ a: { b: { c: [1, 3] } } })],
  ["[1,2]", () => [1, 2]],
  ["[2,1]", () => [2, 1]],
  ["[1,2,3]", () => [1, 2, 3]],
  ["['1',2]", () => ["1", 2]],
  ["[undefined]", () => [undefined]],
  ["[,]", () => new Array(1)],
  ["[null]", () => [null]],
  ["{0:1,1:2}", () => ({ 0: 1, 1: 2 })],
  ["Object.create(null)", () => Object.create(null)],
  ["Point(1)", () => new Point(1)],
  ["Point(2)", () => new Point(2)],
  ["{x:1}", () => ({ x: 1 })],
  ["Date(0)", () => new Date(0)],
  ["Date(1)", () => new Date(1)],
  // no invalid date (new Date(NaN)) here: versions of node disagree if two of them are deep strict equal
  ["/a/", () => /a/],
  ["/a/g", () => /a/g],
  ["/b/", () => /b/],
  ["Number(1)", () => new Number(1)],
  ["Number(2)", () => new Number(2)],
  ["String('a')", () => new String("a")],
  ["String('b')", () => new String("b")],
  ["Boolean(true)", () => new Boolean(true)],
  ["Error('a')", () => new Error("a")],
  ["Error('b')", () => new Error("b")],
  ["TypeError('a')", () => new TypeError("a")],
  ["Custom('a')", () => new Custom("a")],
  ["Map()", () => new Map()],
  ["Map(a=>1,b=>2)", () => new Map<unknown, unknown>([["a", 1], ["b", 2]])], // prettier-ignore
  ["Map(b=>2,a=>1)", () => new Map<unknown, unknown>([["b", 2], ["a", 1]])], // prettier-ignore
  ["Map(a=>1,b=>3)", () => new Map<unknown, unknown>([["a", 1], ["b", 3]])], // prettier-ignore
  ["Map({k}=>{v})", () => new Map<unknown, unknown>([[{ k: 1 }, { v: 1 }]])],
  ["Map({k}=>{v2})", () => new Map<unknown, unknown>([[{ k: 1 }, { v: 2 }]])],
  ["Set()", () => new Set()],
  ["Set(1,2)", () => new Set<unknown>([1, 2])],
  ["Set(2,1)", () => new Set<unknown>([2, 1])],
  ["Set(1,3)", () => new Set<unknown>([1, 3])],
  ["Set({a:1},[1])", () => new Set<unknown>([{ a: 1 }, [1]])],
  ["Set([1],{a:1})", () => new Set<unknown>([[1], { a: 1 }])],
  ["Set({a:2},[1])", () => new Set<unknown>([{ a: 2 }, [1]])],
  ["Uint8Array(1,2)", () => new Uint8Array([1, 2])],
  ["Uint8Array(1,3)", () => new Uint8Array([1, 3])],
  ["Uint8Array(1,2,3)", () => new Uint8Array([1, 2, 3])],
  ["Int8Array(1,2)", () => new Int8Array([1, 2])],
  ["ArrayBuffer(1,2)", () => new Uint8Array([1, 2]).buffer],
  ["ArrayBuffer(1,3)", () => new Uint8Array([1, 3]).buffer],
  ["cycle", () => cycle()],
  ["cycle(1)", () => cycle(1)],
  ["function", () => verdict],
];

describe("jasmine/lib/node-assert.ts behaves like node:assert", () => {
  describe("interface", () => {
    for (const name of [
      "ok",
      "fail",
      "strictEqual",
      "notStrictEqual",
      "deepStrictEqual",
      "notDeepStrictEqual",
      "throws",
      "doesNotThrow",
      "rejects",
      "doesNotReject",
      "match",
      "doesNotMatch",
      "AssertionError",
      "strict",
    ] as const) {
      it(name, () => {
        assert.strictEqual(typeof shim[name], typeof assert[name]);
      });
    }

    it("default export is a function", () => {
      assert.strictEqual(typeof shim, "function");
    });
  });

  describe("every pair of values", () => {
    for (const method of ["strictEqual", "notStrictEqual", "deepStrictEqual", "notDeepStrictEqual"] as const) {
      it(method, () => {
        let checked = 0;

        for (const [nameA, a] of values) {
          for (const [nameB, b] of values) {
            const expected = verdict(() => (assert[method] as Method)(a(), b()));

            const actual = verdict(() => (shim[method] as Method)(a(), b()));

            assert.strictEqual(actual, expected, `${method}(${nameA}, ${nameB})`);

            checked += 1;
          }
        }

        assert.strictEqual(checked, values.length * values.length);
      });
    }

    it("the same reference", () => {
      for (const [name, a] of values) {
        const value = a();

        assert.strictEqual(
          verdict(() => shim.strictEqual(value, value)),
          "pass",
          name,
        );

        assert.strictEqual(
          verdict(() => shim.deepStrictEqual(value, value)),
          "pass",
          name,
        );
      }
    });
  });

  describe("ok, assert(), fail, match", () => {
    it("ok and assert()", () => {
      for (const [name, a] of values) {
        assert.strictEqual(
          verdict(() => shim.ok(a())),
          verdict(() => assert.ok(a())),
          `ok(${name})`,
        );

        assert.strictEqual(
          verdict(() => shim(a())),
          verdict(() => assert(a())),
          `assert(${name})`,
        );
      }
    });

    it("fail", () => {
      assert.strictEqual(
        verdict(() => shim.fail("x")),
        verdict(() => assert.fail("x")),
      );

      assert.strictEqual(
        verdict(() => shim.fail(new TypeError("x"))),
        verdict(() => assert.fail(new TypeError("x"))),
      );
    });

    it("match, doesNotMatch", () => {
      const cases: [unknown, RegExp][] = [
        ["abc", /b/],
        ["abc", /x/],
        ["", /^$/],
        [123, /2/],
        [null, /null/],
      ];

      for (const [str, reg] of cases) {
        assert.strictEqual(
          verdict(() => shim.match(str, reg)),
          verdict(() => assert.match(str as string, reg)),
          `match(${str}, ${reg})`,
        );

        assert.strictEqual(
          verdict(() => shim.doesNotMatch(str, reg)),
          verdict(() => assert.doesNotMatch(str as string, reg)),
          `doesNotMatch(${str}, ${reg})`,
        );
      }
    });

    it("message of the user", () => {
      for (const lib of [assert, shim]) {
        // newer node appends the comparison to the message of the user, that's why regexp
        assert.throws(() => lib.strictEqual(1, 2, "my message"), { name: "AssertionError", message: /^my message/ });

        assert.throws(() => lib.deepStrictEqual([1], [2], new TypeError("mine")), { name: "TypeError", message: "mine" }); // prettier-ignore

        assert.throws(() => lib.ok(false, "not ok"), { name: "AssertionError", message: /^not ok/ });
      }
    });

    it("properties of the error", () => {
      for (const lib of [assert, shim]) {
        try {
          lib.strictEqual(1, 2);

          throw new Error("should not get here");
        } catch (e) {
          const error = e as InstanceType<typeof assert.AssertionError>;

          assert.strictEqual(error.name, "AssertionError");

          assert.strictEqual(error.code, "ERR_ASSERTION");

          assert.strictEqual(error.actual, 1);

          assert.strictEqual(error.expected, 2);

          assert.strictEqual(error.operator, "strictEqual");

          assert.strictEqual(error.generatedMessage, true);

          assert.ok(error instanceof Error);
        }
      }
    });
  });

  describe("asserting errors", () => {
    const throwers: [string, () => unknown][] = [
      ["no throw", () => 1],
      ["Error('boom')", () => { throw new Error("boom"); }], // prettier-ignore
      ["TypeError('boom')", () => { throw new TypeError("boom"); }], // prettier-ignore
      ["Custom('boom')", () => { throw new Custom("boom"); }], // prettier-ignore
      ["Error('other')", () => { throw new Error("other"); }], // prettier-ignore
      ["string 'boom'", () => { throw "boom"; }], // prettier-ignore
      ["object {message}", () => { throw { message: "boom", name: "Error" }; }], // prettier-ignore
      ["null", () => { throw null; }], // prettier-ignore
      ["undefined", () => { throw undefined; }], // prettier-ignore
    ];

    const expectations: [string, () => unknown[]][] = [
      ["nothing", () => []],
      ["undefined", () => [undefined]],
      ["message only", () => ["my message"]],
      ["Error", () => [Error]],
      ["TypeError", () => [TypeError]],
      ["Custom", () => [Custom]],
      ["SyntaxError + message", () => [SyntaxError, "my message"]],
      ["/boom/", () => [/boom/]],
      ["/^Error: boom$/", () => [/^Error: boom$/]],
      ["/nope/", () => [/nope/]],
      ["{message}", () => [{ message: "boom" }]],
      ["{name,message}", () => [{ name: "Error", message: "boom" }]],
      ["{name: TypeError}", () => [{ name: "TypeError" }]],
      ["{message: regexp}", () => [{ message: /^bo+m$/ }]],
      ["{message: regexp nope}", () => [{ message: /nope/ }]],
      ["{code}", () => [{ code: "E_CUSTOM" }]],
      ["{code: other}", () => [{ code: "E_OTHER" }]],
      ["{missing}", () => [{ missing: undefined }]],
      ["{}", () => [{}]],
      ["Error instance", () => [new Error("boom")]],
      ["Error instance other", () => [new Error("zzz")]],
      ["TypeError instance", () => [new TypeError("boom")]],
      ["validate true", () => [(e: unknown) => e instanceof Error && e.message === "boom"]],
      ["validate false", () => [() => false]],
      ["validate truthy", () => [() => 1]],
      ["validate throws", () => [() => { throw new RangeError("from validate"); }]], // prettier-ignore
      ["number", () => [1]],
      ["null", () => [null]],
    ];

    it("throws", () => {
      for (const [nameT, thrower] of throwers) {
        for (const [nameE, args] of expectations) {
          assert.strictEqual(
            verdict(() => (shim.throws as Method)(thrower, ...args())),
            verdict(() => (assert.throws as Method)(thrower, ...args())),
            `throws(${nameT}, ${nameE})`,
          );
        }
      }
    });

    it("doesNotThrow", () => {
      for (const [nameT, thrower] of throwers) {
        assert.strictEqual(
          verdict(() => shim.doesNotThrow(thrower)),
          verdict(() => assert.doesNotThrow(thrower)),
          `doesNotThrow(${nameT})`,
        );
      }
    });

    it("throws - not a function", () => {
      assert.strictEqual(
        verdict(() => (shim.throws as Method)("x")),
        verdict(() => (assert.throws as Method)("x")),
      );
    });

    it("rejects - async function", async () => {
      for (const [nameT, thrower] of throwers) {
        for (const [nameE, args] of expectations) {
          const fn = async () => thrower();

          const actual = await verdictAsync(() => (shim.rejects as Method)(fn, ...args()) as Promise<unknown>);

          const expected = await verdictAsync(() => (assert.rejects as Method)(fn, ...args()) as Promise<unknown>);

          assert.strictEqual(actual, expected, `rejects(${nameT}, ${nameE})`);
        }
      }
    });

    it("rejects - promise", async () => {
      for (const [nameE, args] of expectations) {
        const actual = await verdictAsync(
          () => (shim.rejects as Method)(Promise.reject(new Error("boom")), ...args()) as Promise<unknown>,
        );

        const expected = await verdictAsync(
          () => (assert.rejects as Method)(Promise.reject(new Error("boom")), ...args()) as Promise<unknown>,
        );

        assert.strictEqual(actual, expected, `rejects(promise, ${nameE})`);
      }
    });

    it("rejects - wrong input", async () => {
      const inputs: [string, unknown][] = [
        ["sync throw", () => { throw new RangeError("sync"); }], // prettier-ignore
        ["function returning not a promise", () => 1],
        ["number", 1],
        ["resolved promise", Promise.resolve(1)],
      ];

      for (const [name, input] of inputs) {
        const actual = await verdictAsync(() => (shim.rejects as Method)(input) as Promise<unknown>);

        const expected = await verdictAsync(() => (assert.rejects as Method)(input) as Promise<unknown>);

        assert.strictEqual(actual, expected, `rejects(${name})`);
      }
    });

    it("doesNotReject", async () => {
      for (const [nameT, thrower] of throwers) {
        const fn = async () => thrower();

        const actual = await verdictAsync(() => shim.doesNotReject(fn));

        const expected = await verdictAsync(() => assert.doesNotReject(fn));

        assert.strictEqual(actual, expected, `doesNotReject(${nameT})`);
      }
    });
  });
});
