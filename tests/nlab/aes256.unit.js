const { describe, it } = require("node:test");

const assert = require("node:assert");

const aes256 = require("nlab/aes256.js");

const unique = require("nlab/unique.js");

it(`aes256 - simple`, (t, done) => {
  const c = aes256(`password`);

  const msg = `message`;

  const enc = c.encrypt(msg);

  const dec = c.decrypt(enc);

  assert.notDeepStrictEqual(enc, msg);

  assert.deepStrictEqual(dec, msg);

  done();
});

it(`aes256 - long`, (t, done) => {
  const c = aes256(`password`);

  let msg = `message `;

  for (let i = 0; i < 200000; i += 1) {
    msg += unique() + " ";
  }

  const enc = c.encrypt(msg);

  const dec = c.decrypt(enc);

  assert.notDeepStrictEqual(enc, msg);

  assert.deepStrictEqual(dec, msg);

  done();
});
