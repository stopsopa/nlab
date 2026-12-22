const { describe, it } = require("node:test");

const assert = require("node:assert");

const generateSalt = require("nlab/generateSalt.js");

it(`generateSalt - len`, (t, done) => {
  (async function () {
    const salt = generateSalt();

    assert.deepStrictEqual(typeof salt, "string");

    assert.deepStrictEqual(salt.length, 12);

    done();
  })();
});

it(`generateSalt - 1`, (t, done) => {
  (async function () {
    const salt = generateSalt(1);

    assert.deepStrictEqual(typeof salt, "string");

    assert.deepStrictEqual(salt.length, 1);

    done();
  })();
});

it(`generateSalt - false`, (t, done) => {
  (async function () {
    try {
      generateSalt(false);

      done("error");
    } catch (e) {
      assert.deepStrictEqual(String(e), "Error: generateSalt error: characters is not an integer");

      done();
    }
  })();
});

it(`generateSalt - -1`, (t, done) => {
  (async function () {
    try {
      generateSalt(-1);

      done("error");
    } catch (e) {
      assert.deepStrictEqual(String(e), "Error: generateSalt error: characters < 1");

      done();
    }
  })();
});
