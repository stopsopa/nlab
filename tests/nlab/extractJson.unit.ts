import { describe, it } from "node:test";

import assert from "node:assert";

import extractJson from "nlab/extractJson.js";

/**
 * Returns found fragments as strings instead of indexes - easier to read in the tests.
 * Additionally checks the contract of the library on every call:
 *  - every range is accepted by JSON.parse and is an object or an array
 *  - ranges are sorted and never overlap
 */
function found(str: string): string[] {
  const list = extractJson(str);

  let last = 0;

  return list.map(([start, end]) => {
    assert.ok(Number.isInteger(start) && Number.isInteger(end), `integers: ${start} ${end}`);

    assert.ok(start >= last, `overlap or wrong order: ${start} < ${last}`);

    assert.ok(end > start, `end > start: ${end} > ${start}`);

    last = end;

    const part = str.slice(start, end);

    const parsed = JSON.parse(part);

    assert.strictEqual(typeof parsed, "object");

    assert.notStrictEqual(parsed, null);

    return part;
  });
}

function isValid(part: string): boolean {
  try {
    const parsed = JSON.parse(part);

    return typeof parsed === "object" && parsed !== null;
  } catch (e) {
    return false;
  }
}

/**
 * Slow but obviously correct implementation of the same contract built on JSON.parse:
 * at every opening bracket take the first closing bracket which makes valid JSON
 * (prefix of valid JSON object/array is never valid JSON, so there is at most one such bracket)
 */
function reference(str: string): [number, number][] {
  const list: [number, number][] = [];

  let i = 0;

  while (i < str.length) {
    let end = -1;

    if (str[i] === "{" || str[i] === "[") {
      const closing = str[i] === "{" ? "}" : "]";

      for (let k = i + 1; k < str.length; k += 1) {
        if (str[k] === closing && isValid(str.slice(i, k + 1))) {
          end = k + 1;

          break;
        }
      }
    }

    if (end === -1) {
      i += 1;
    } else {
      list.push([i, end]);

      i = end;
    }
  }

  return list;
}

describe("extractJson", () => {
  describe("indexes", () => {
    it("readme example", () => {
      const str = 'abc {"a":1} def [1,2] ghi';

      const list = extractJson(str);

      assert.deepStrictEqual(list, [
        [4, 11],
        [16, 21],
      ]);

      assert.deepStrictEqual(
        list.map(([start, end]) => JSON.parse(str.slice(start, end))),
        [{ a: 1 }, [1, 2]],
      );
    });

    it("whole string is json", () => {
      assert.deepStrictEqual(extractJson('{"a":1}'), [[0, 7]]);

      assert.deepStrictEqual(extractJson("[]"), [[0, 2]]);
    });

    it("json at the very end", () => {
      assert.deepStrictEqual(extractJson('x{"a":1}'), [[1, 8]]);
    });

    it("end index is exclusive", () => {
      const str = "..[1]..";

      const [[start, end]] = extractJson(str);

      assert.strictEqual(str[start], "[");

      assert.strictEqual(str[end - 1], "]");

      assert.strictEqual(str.slice(start, end), "[1]");
    });

    it("indexes are counted in utf-16 code units, like every string method", () => {
      const str = 'zażółć 😀 {"k":"😀ł"} 😀';

      const list = extractJson(str);

      assert.deepStrictEqual(list, [[10, 21]]);

      assert.deepStrictEqual(JSON.parse(str.slice(10, 21)), { k: "😀ł" });
    });

    it("returns new array every time", () => {
      assert.notStrictEqual(extractJson("x"), extractJson("x"));
    });
  });

  describe("no json", () => {
    it("empty string", () => {
      assert.deepStrictEqual(extractJson(""), []);
    });

    it("whitespaces only", () => {
      assert.deepStrictEqual(extractJson(" \n\t\r "), []);
    });

    it("plain text", () => {
      assert.deepStrictEqual(extractJson("Lorem ipsum dolor sit amet, consectetur adipiscing elit."), []);
    });

    it("scalars are valid json but are not reported", () => {
      assert.deepStrictEqual(extractJson('123 -1.5e10 "string" true false null'), []);
    });

    it("only brackets which never close", () => {
      assert.deepStrictEqual(extractJson("{{{{[[[["), []);
    });

    it("only closing brackets", () => {
      assert.deepStrictEqual(extractJson("}}]]"), []);
    });

    it("code which looks similar", () => {
      assert.deepStrictEqual(extractJson("function a(b) { return b.x + c[i]; }"), []);
    });

    it("html", () => {
      assert.deepStrictEqual(extractJson('<div class="a" data-x="{not json}">[link]</div>'), []);
    });
  });

  describe("valid json", () => {
    it("empty object and empty array", () => {
      assert.deepStrictEqual(found("a {} b [] c"), ["{}", "[]"]);
    });

    it("empty with whitespaces inside", () => {
      assert.deepStrictEqual(found("{ \n\t\r } [ \n ]"), ["{ \n\t\r }", "[ \n ]"]);
    });

    it("all types of values", () => {
      const json = '{"s":"x","n":1,"t":true,"f":false,"z":null,"o":{},"a":[]}';

      assert.deepStrictEqual(found(`log: ${json};`), [json]);
    });

    it("array of all types of values", () => {
      const json = '["x",1,true,false,null,{},[]]';

      assert.deepStrictEqual(found(`log: ${json};`), [json]);
    });

    it("numbers", () => {
      const json =
        "[0,-0,1,-1,10,1.5,-0.5,1e5,1E5,1e+5,1e-5,1.25e+10,-1.25E-10,0.0,0e0,123456789012345678901234567890]";

      assert.deepStrictEqual(found(json), [json]);
    });

    it("string escapes", () => {
      const json = '["\\"","\\\\","\\/","\\b","\\f","\\n","\\r","\\t","\\u00e9","\\uD83D\\uDE00","\\uABCD","\\uabcd"]';

      assert.deepStrictEqual(found(json), [json]);
    });

    it("brackets, commas and colons inside of strings don't count", () => {
      const json = '{"a":"}{][,:","]":"[","}":"{"}';

      assert.deepStrictEqual(found(`x ${json} y`), [json]);
    });

    it("escaped quote doesn't end the string", () => {
      const json = '{"a":"x\\"}","b":"\\\\"}';

      assert.deepStrictEqual(found(`x ${json} y`), [json]);
    });

    it("string ending with escaped backslash", () => {
      const json = '["a\\\\"]';

      assert.deepStrictEqual(found(`${json} "]`), [json]);
    });

    it("empty key and empty string", () => {
      const json = '{"":""}';

      assert.deepStrictEqual(found(json), [json]);
    });

    it("duplicated keys are valid json", () => {
      const json = '{"a":1,"a":2}';

      assert.deepStrictEqual(found(json), [json]);
    });

    it("unicode and delete character inside of the string", () => {
      const json = '["zażółć gęślą jaźń 日本語 😀 \u007f \u2028 \u2029"]';

      assert.deepStrictEqual(found(json), [json]);
    });

    it("whitespaces everywhere where allowed", () => {
      const json = '{ "a" : [ 1 , 2 , { "b" : null } ] , "c" :\n\t"d"\r\n}';

      assert.deepStrictEqual(found(`>>>${json}<<<`), [json]);
    });

    it("pretty printed", () => {
      const json = JSON.stringify({ a: [1, 2, { b: "c" }], d: { e: { f: [[], {}] } } }, null, 4);

      assert.deepStrictEqual(found(`response:\n${json}\nend`), [json]);
    });

    it("nested - only the outermost is reported", () => {
      const json = '[{"a":[{"b":[[[{"c":{}}]]]}]}]';

      assert.deepStrictEqual(found(json), [json]);
    });

    it("json with json encoded in the string", () => {
      const json = JSON.stringify({ payload: JSON.stringify({ a: [1, 2] }) });

      assert.deepStrictEqual(found(`x ${json} y`), [json]);
    });
  });

  describe("multiple", () => {
    it("next to each other, no separator", () => {
      assert.deepStrictEqual(found('{"a":1}{"b":2}[3][4]{}[]'), ['{"a":1}', '{"b":2}', "[3]", "[4]", "{}", "[]"]);
    });

    it("ndjson", () => {
      assert.deepStrictEqual(found('{"a":1}\n{"b":2}\n{"c":3}\n'), ['{"a":1}', '{"b":2}', '{"c":3}']);
    });

    it("log lines", () => {
      const str = [
        '2026-12-22 10:00:00 INFO request {"method":"GET","url":"/a?b[]=1"} took 12ms',
        "2026-12-22 10:00:01 WARN no json here [just text]",
        '2026-12-22 10:00:02 INFO response [200,{"ok":true}] done',
      ].join("\n");

      assert.deepStrictEqual(found(str), ['{"method":"GET","url":"/a?b[]=1"}', '[200,{"ok":true}]']);
    });

    it("markdown code block", () => {
      const str = 'Here is the result:\n\n```json\n{\n  "answer": 42\n}\n```\n\nand the list: `[1, 2, 3]`.';

      assert.deepStrictEqual(found(str), ['{\n  "answer": 42\n}', "[1, 2, 3]"]);
    });

    it("valid, broken, valid", () => {
      assert.deepStrictEqual(found('{"a":1} {"b":} {"c":3}'), ['{"a":1}', '{"c":3}']);
    });
  });

  describe("broken json is not reported", () => {
    const broken: Record<string, string> = {
      "unclosed object": '{"a":1',
      "unclosed array": "[1,2",
      "unclosed string": '{"a":"b}',
      "unclosed string in array": '["a]',
      "mismatched brackets 1": '{"a":1]',
      "mismatched brackets 2": "[1,2}",
      "trailing comma in object": '{"a":1,}',
      "trailing comma in array": "[1,2,]",
      "leading comma in array": "[,1]",
      "leading comma in object": '{,"a":1}',
      "double comma": "[1,,2]",
      "only comma": "[,]",
      "missing comma in array": "[1 2]",
      "missing comma in object": '{"a":1 "b":2}',
      "missing colon": '{"a" 1}',
      "missing value": '{"a":}',
      "missing value before comma": '{"a":,"b":1}',
      "key without value": '{"a"}',
      "double colon": '{"a"::1}',
      "colon in array": '["a":1]',
      "unquoted key": "{a:1}",
      "single quoted key": "{'a':1}",
      "single quoted value": "{\"a\":'b'}",
      "single quoted string in array": "['a']",
      "number as a key": "{1:2}",
      "leading zero": "[01]",
      "negative leading zero": "[-01]",
      "plus sign": "[+1]",
      "number ending with dot": "[1.]",
      "number starting with dot": "[.5]",
      "minus only": "[-]",
      "exponent without digits": "[1e]",
      "exponent sign without digits": "[1e+]",
      "hex number": "[0x10]",
      "two dots": "[1.2.3]",
      NaN: "[NaN]",
      Infinity: "[Infinity]",
      "-Infinity": "[-Infinity]",
      undefined: "[undefined]",
      "uppercase literal": "[TRUE]",
      "capitalized literal": "[Null]",
      "cut literal": "[tru]",
      "literal with a tail": "[truee]",
      "literals glued": "[truefalse]",
      "wrong escape": '["\\x41"]',
      "escaped single quote": '["\\\'"]',
      "short unicode escape": '["\\u12"]',
      "not hex unicode escape": '["\\u12G4"]',
      "backslash at the end": '["a\\',
      "raw new line in the string": '["a\nb"]',
      "raw tab in the string": '["a\tb"]',
      "raw zero character in the string": '["a\u0000b"]',
      "line comment": '{"a":1 // comment\n}',
      "block comment": '{"a":1 /* comment */}',
      "comment in array": "[1, /* x */ 2]",
      "template placeholder": "{{name}}",
      "word in brackets": "[link]",
      "words in braces": "{ return x; }",
      "non breaking space as whitespace": "[1,\u00a02]",
      "form feed as whitespace": "[1,\f2]",
      "javascript object": "{a: 'b', c: [1, 2,], }",
      "python dict": "{'a': True, 'b': None}",
      "function call in value": '{"a": new Date()}',
      ellipsis: '{"a": ...}',
      "json cut in the middle of the key": '{"a":1,"b',
      "json cut after comma": '{"a":1,',
      "json cut after colon": '{"a":',
    };

    for (const [name, str] of Object.entries(broken)) {
      it(name, () => {
        assert.deepStrictEqual(extractJson(str), [], str);

        assert.deepStrictEqual(extractJson(`prefix ${str} suffix`), [], `prefix ${str} suffix`);
      });
    }

    it("every case above is really rejected by JSON.parse", () => {
      for (const str of Object.values(broken)) {
        assert.throws(() => JSON.parse(str), SyntaxError, str);
      }
    });
  });

  describe("valid json inside or around of broken json", () => {
    it("valid array inside of object with garbage", () => {
      const str = '{"a": [1,2], oops}';

      assert.deepStrictEqual(extractJson(str), [[6, 11]]);
    });

    it("valid object inside of unclosed array", () => {
      assert.deepStrictEqual(found('[1, {"a":1}, 2'), ['{"a":1}']);
    });

    it("many valid inside of broken one", () => {
      assert.deepStrictEqual(found('{broken {"a":1} [2] {"b":[3]} }'), ['{"a":1}', "[2]", '{"b":[3]}']);
    });

    it("extra opening bracket before valid json", () => {
      assert.deepStrictEqual(found('{{"a":1}'), ['{"a":1}']);

      assert.deepStrictEqual(found("[[[1]"), ["[1]"]);
    });

    it("extra closing bracket after valid json", () => {
      assert.deepStrictEqual(found('{"a":1}}'), ['{"a":1}']);

      assert.deepStrictEqual(found("[1]]]"), ["[1]"]);
    });

    it("garbage glued to both sides", () => {
      assert.deepStrictEqual(found('abc{"a":1}def'), ['{"a":1}']);
    });

    it("truncated stream: complete documents are found, the cut one is not", () => {
      assert.deepStrictEqual(found('{"a":1}\n{"b":2}\n{"c":'), ['{"a":1}', '{"b":2}']);
    });

    it("unclosed string swallows nothing behind broken json", () => {
      // first { is broken (string never closes within valid json), but the scanner moves on character by character
      assert.deepStrictEqual(found('{"a":"b} then [1,2]'), ["[1,2]"]);
    });

    it("quote from the text in front doesn't hide the json", () => {
      assert.deepStrictEqual(found('he said "look: {"a":1}'), ['{"a":1}']);
    });

    it("valid json doesn't care what it means in the surrounding text", () => {
      // index of an array in the code and array used as a key of broken object
      assert.deepStrictEqual(found("function a(b) { return b[0] + c[i]; }"), ["[0]"]);

      assert.deepStrictEqual(found('{["a"]:1}'), ['["a"]']);
    });

    it("trailing comma: inner valid parts are still found", () => {
      assert.deepStrictEqual(found('{"a":[1],"b":{"c":2},}'), ["[1]", '{"c":2}']);
    });
  });

  describe("compared with reference implementation built on JSON.parse", () => {
    it("handpicked", () => {
      const list = [
        "",
        "{}",
        "[]",
        "[[]]",
        "[[],[]]",
        "{{}}",
        "[{}]",
        '{"a":{}}',
        '[1]{"a":[1,{"b":null}]}[',
        '{"a":1}}{"b":2}',
        '"{}"',
        '["[","]"]',
      ];

      for (const str of list) {
        assert.deepStrictEqual(extractJson(str), reference(str), str);
      }
    });

    it("random strings built from json tokens", () => {
      // deterministic pseudo random generator (mulberry32) - failures are reproducible
      let seed = 20261222;

      function random() {
        seed = (seed + 0x6d2b79f5) | 0;

        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);

        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      }

      const tokens = [
        "{",
        "}",
        "[",
        "]",
        ",",
        ":",
        '"',
        '"a"',
        '"b\\"c"',
        "\\",
        "1",
        "0",
        "-",
        ".",
        "e",
        "true",
        "false",
        "null",
        " ",
        "\n",
        "x",
        "'",
        "{}",
        "[]",
        '{"a":1}',
        "[1,2]",
      ];

      let withJson = 0;

      for (let n = 0; n < 4000; n += 1) {
        const length = 1 + Math.floor(random() * 14);

        let str = "";

        for (let k = 0; k < length; k += 1) {
          str += tokens[Math.floor(random() * tokens.length)];
        }

        const list = extractJson(str);

        assert.deepStrictEqual(list, reference(str), JSON.stringify(str));

        if (list.length > 0) {
          withJson += 1;
        }
      }

      // make sure generator is not producing only garbage
      assert.ok(withJson > 500, `withJson: ${withJson}`);
    });

    it("every prefix and every suffix of a valid document", () => {
      const json = '{"a":[1,-2.5e3,"x\\"y",true,false,null,{"b":{}},[]],"c":"\\u00e9"}';

      for (let i = 0; i <= json.length; i += 1) {
        const prefix = json.slice(0, i);

        const suffix = json.slice(i);

        assert.deepStrictEqual(extractJson(prefix), reference(prefix), prefix);

        assert.deepStrictEqual(extractJson(suffix), reference(suffix), suffix);
      }
    });

    it("valid document with one character removed or replaced", () => {
      const json = '{"a":[1,-2.5e3,"x\\"y",true,{"b":{}},[]],"c":null}';

      for (let i = 0; i < json.length; i += 1) {
        const removed = json.slice(0, i) + json.slice(i + 1);

        assert.deepStrictEqual(extractJson(removed), reference(removed), removed);

        for (const c of ["x", '"', ",", "{", "]", " "]) {
          const replaced = json.slice(0, i) + c + json.slice(i + 1);

          assert.deepStrictEqual(extractJson(replaced), reference(replaced), replaced);
        }
      }
    });
  });

  describe("big input", () => {
    it("deep nesting doesn't overflow the stack", () => {
      const depth = 200000;

      const json = "[".repeat(depth) + "]".repeat(depth);

      assert.deepStrictEqual(extractJson(`x${json}x`), [[1, 1 + depth * 2]]);
    });

    it("deep nesting of objects", () => {
      const depth = 50000;

      const json = '{"a":'.repeat(depth) + "1" + "}".repeat(depth);

      assert.deepStrictEqual(extractJson(json), [[0, json.length]]);
    });

    it("big document", () => {
      const data = [];

      for (let i = 0; i < 20000; i += 1) {
        data.push({ id: i, name: `name ${i}`, tags: ["a", "b"], nested: { ok: i % 2 === 0, value: null } });
      }

      const json = JSON.stringify(data);

      assert.deepStrictEqual(extractJson(`start ${json} end`), [[6, 6 + json.length]]);
    });

    it("thousands of brackets which never close - quadratic worst case still finishes", () => {
      assert.deepStrictEqual(extractJson("[".repeat(5000)), []);

      assert.deepStrictEqual(extractJson('{"a":'.repeat(3000)), []);

      assert.deepStrictEqual(extractJson("[".repeat(5000) + "[1]"), [[5000, 5003]]);
    });

    it("long text without json", () => {
      const str = "lorem ipsum (dolor) <sit> amet; ".repeat(50000);

      assert.deepStrictEqual(extractJson(str), []);
    });

    it("many small documents", () => {
      const count = 50000;

      const list = extractJson('{"a":[1]} '.repeat(count));

      assert.strictEqual(list.length, count);

      assert.deepStrictEqual(list[count - 1], [(count - 1) * 10, (count - 1) * 10 + 9]);
    });
  });

  describe("wrong argument", () => {
    const wrong: Record<string, unknown> = {
      undefined: undefined,
      null: null,
      number: 123,
      boolean: true,
      object: { a: 1 },
      array: ["{}"],
      "String object": new String("{}"),
      function: () => "{}",
    };

    for (const [name, value] of Object.entries(wrong)) {
      it(name, () => {
        assert.throws(() => extractJson(value as string), {
          name: "Error",
          message: "extractJson error: str is not a string",
        });
      });
    }

    it("no argument", () => {
      // @ts-expect-error - argument is required
      assert.throws(() => extractJson(), {
        name: "Error",
        message: "extractJson error: str is not a string",
      });
    });
  });
});
