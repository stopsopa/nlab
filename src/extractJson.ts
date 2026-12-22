/**
 * Finds JSON documents embedded in any text (logs, output of LLM, html, markdown ...) and returns
 * where they are, not the parsed values:
 *
 *    const extractJson = require("nlab/extractJson");
 *
 *    const str = 'abc {"a":1} def [1,2] ghi';
 *
 *    const list = extractJson(str); // [[4, 11], [16, 21]]
 *
 *    list.map(([start, end]) => JSON.parse(str.slice(start, end))); // [{ a: 1 }, [1, 2]]
 *
 * Rules:
 *  - only objects {...} and arrays [...] are reported. Standalone numbers, strings, true, false and null are
 *    valid JSON too, but reporting every number in the text would be useless
 *  - [startindex, endindex]: startindex is index of the opening bracket, endindex is index right AFTER the closing
 *    bracket (exclusive), so str.slice(startindex, endindex) is exactly the JSON
 *  - validation is strict (RFC 8259): no single quotes, no trailing commas, no comments, no unquoted keys.
 *    Every reported range is accepted by JSON.parse()
 *  - broken JSON is not reported, it is passed over character by character. That means valid JSON nested inside of
 *    the broken one is still found: '{"a": [1,2], oops}' -> [[6, 11]]
 *  - ranges never overlap, the outermost valid JSON wins: '[{"a":1}]' is one range, not two
 *  - empty {} and [] are valid JSON, so these are reported too
 *
 * Validator is iterative (own stack, no recursion): deeply nested input can't overflow the call stack.
 * Cost is linear for ordinary text. Worst case is quadratic: thousands of nested brackets which never close
 * ("[[[[[[..."), each of them is tried and each try reads to the end of the string.
 *
 * This file is the source: src/extractJson.js and src/extractJson.d.ts are generated from it by transpile.sh
 */
const extractJson = (function () {
  function th(msg: string): Error {
    return new Error("extractJson error: " + String(msg));
  }

  const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;

  const hex4 = /[0-9a-fA-F]{4}/y;

  // states of the validator: what is expected at the current position
  const VALUE = 1; // any value
  const ARRAY_FIRST = 2; // right after [ : value or ]
  const OBJECT_FIRST = 3; // right after { : key or }
  const KEY = 4; // key of the object (string)
  const COLON = 5; // : after the key
  const AFTER_VALUE = 6; // , or closing bracket

  function isWhitespace(code: number): boolean {
    return code === 32 || code === 10 || code === 13 || code === 9;
  }

  /**
   * str[start] is ". Returns index right after closing " or -1
   */
  function matchString(str: string, start: number): number {
    const len = str.length;

    let i = start + 1;

    while (i < len) {
      const code = str.charCodeAt(i);

      if (code === 34) {
        // "
        return i + 1;
      }

      if (code < 32) {
        // raw control characters are not allowed inside of the string
        return -1;
      }

      if (code === 92) {
        // backslash
        const next = str[i + 1];

        if (next === "u") {
          hex4.lastIndex = i + 2;

          if (!hex4.test(str)) {
            return -1;
          }

          i += 6;

          continue;
        }

        if (next === undefined || !'"\\/bfnrt'.includes(next)) {
          return -1;
        }

        i += 2;

        continue;
      }

      i += 1;
    }

    return -1;
  }

  /**
   * str[start] is { or [. Returns index right after matching closing bracket if what is between
   * is valid JSON, otherwise -1
   */
  function matchJson(str: string, start: number): number {
    const len = str.length;

    const stack: string[] = [];

    let state = VALUE;

    let i = start;

    while (i < len) {
      const code = str.charCodeAt(i);

      if (isWhitespace(code)) {
        i += 1;

        continue;
      }

      const c = str[i];

      if (state === ARRAY_FIRST) {
        // no character consumed here: ] is handled by AFTER_VALUE, anything else has to be a value
        state = c === "]" ? AFTER_VALUE : VALUE;

        continue;
      }

      if (state === OBJECT_FIRST) {
        state = c === "}" ? AFTER_VALUE : KEY;

        continue;
      }

      if (state === VALUE) {
        if (c === "{") {
          stack.push("}");

          state = OBJECT_FIRST;

          i += 1;

          continue;
        }

        if (c === "[") {
          stack.push("]");

          state = ARRAY_FIRST;

          i += 1;

          continue;
        }

        if (c === '"') {
          i = matchString(str, i);

          if (i === -1) {
            return -1;
          }

          state = AFTER_VALUE;

          continue;
        }

        if (c === "-" || (code >= 48 && code <= 57)) {
          number.lastIndex = i;

          if (!number.test(str)) {
            return -1;
          }

          i = number.lastIndex;

          state = AFTER_VALUE;

          continue;
        }

        if (str.startsWith("true", i) || str.startsWith("null", i)) {
          i += 4;

          state = AFTER_VALUE;

          continue;
        }

        if (str.startsWith("false", i)) {
          i += 5;

          state = AFTER_VALUE;

          continue;
        }

        return -1;
      }

      if (state === KEY) {
        if (c !== '"') {
          return -1;
        }

        i = matchString(str, i);

        if (i === -1) {
          return -1;
        }

        state = COLON;

        continue;
      }

      if (state === COLON) {
        if (c !== ":") {
          return -1;
        }

        state = VALUE;

        i += 1;

        continue;
      }

      // state === AFTER_VALUE
      const closing = stack[stack.length - 1];

      if (c === closing) {
        stack.pop();

        i += 1;

        if (stack.length === 0) {
          return i;
        }

        continue;
      }

      if (c === ",") {
        state = closing === "}" ? KEY : VALUE;

        i += 1;

        continue;
      }

      return -1;
    }

    return -1;
  }

  return (str: string): [number, number][] => {
    if (typeof str !== "string") {
      throw th(`str is not a string`);
    }

    const list: [number, number][] = [];

    const len = str.length;

    let i = 0;

    while (i < len) {
      const c = str[i];

      if (c === "{" || c === "[") {
        const end = matchJson(str, i);

        if (end === -1) {
          i += 1;
        } else {
          list.push([i, end]);

          i = end;
        }
      } else {
        i += 1;
      }
    }

    return list;
  };
})();

export = extractJson;
