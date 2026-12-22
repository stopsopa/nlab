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
declare const extractJson: (str: string) => [number, number][];
export = extractJson;
