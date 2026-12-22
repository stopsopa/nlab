const { describe, it } = require("node:test");

const assert = require("node:assert");

const lightFetch = require("nlab/lightFetch");

function fetchMock(url, opt) {
  const endpoint = `${process.env.NODE_API_PROTOCOL}://${process.env.NODE_API_HOST}:${process.env.NODE_API_PORT}${url}`;

  return lightFetch(endpoint, {
    ...opt,
    rejectUnauthorized: false,
  });
}

function fetchCrash(url, opt) {
  const endpoint = `${process.env.NODE_API_PROTOCOL}://${process.env.NODE_API_HOST}:${process.env.CRASH_PORT}${url}`;

  return lightFetch(endpoint, {
    ...opt,
    rejectUnauthorized: false,
  });
}

function cleanHeaders(req) {
  delete req.uniq;
  delete req.headers.etag;
  delete req.headers.date;
  delete req.headers.connection;
  delete req.headers["content-length"];
  delete req.headers["keep-alive"];
}

// try {
//   jest.setTimeout(30000);
// } catch (e) {}

it(`REPO_COVERALLS_URL https url`, (t, done) => {
  assert.deepStrictEqual(typeof process.env.REPO_COVERALLS_URL === "string", true);

  assert.deepStrictEqual(Boolean(process.env.REPO_COVERALLS_URL.trim()), true);

  assert.deepStrictEqual(/^https:\/\//.test(process.env.REPO_COVERALLS_URL), true);

  done();
});

describe(`lightFetch`, () => {
  it(`lightFetch process.env.REPO_COVERALLS_URL`, (t, done) => {
    (async function () {
      try {
        const res = await lightFetch(process.env.REPO_COVERALLS_URL);

        // delete res.body;
        // console.log(JSON.stringify(res, null, 4));

        assert.deepStrictEqual(res.status, 200);

        assert.deepStrictEqual(/text\/html/.test(res?.headers?.[`content-type`]), true);

        done();
      } catch (e) {
        done(`shouldn't happen`);
      }
    })();
  });

  it(`lightFetch - json-valid`, (t, done) => {
    (async function () {
      try {
        const res = await fetchMock(`/json-valid`);

        cleanHeaders(res);

        assert.deepStrictEqual(res, {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
          },
          body: '{"ok":true}',
        });

        done();
      } catch (e) {
        done(`test error: ${e}`);
      }
    })();
  });

  it(`lightFetch - json-valid - decode`, (t, done) => {
    (async function () {
      try {
        const res = await fetchMock(`/json-valid`, {
          decodeJson: true,
        });

        cleanHeaders(res);

        assert.deepStrictEqual(res, {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
          },
          body: { ok: true },
        });

        done();
      } catch (e) {
        done(`test error: ${e}`);
      }
    })();
  });

  it(`lightFetch - json/invalid/with/header - decode`, (t, done) => {
    (async function () {
      try {
        await fetchMock(`/json/invalid/with/header`, {
          decodeJson: true,
        });

        done(`test error: should reject`);
      } catch (e) {
        const es = String(e);

        assert.deepStrictEqual(es.includes("JSON.parse(response body) error: SyntaxError: "), true);

        done();
      }
    })();
  });

  it(`lightFetch - pass json`, (t, done) => {
    (async function () {
      try {
        const res = await fetchMock(`/pass`, {
          method: "post",
          body: {
            json: "data",
          },
          decodeJson: true,
        });

        cleanHeaders(res);

        assert.deepStrictEqual(res, {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
          },
          body: {
            pass: true,
            json: {
              json: "data",
            },
            query: {},
          },
        });

        done();
      } catch (e) {
        done(`test error: ${e}`);
      }
    })();
  });

  it(`lightFetch - pass json cyclical object`, (t, done) => {
    (async function () {
      try {
        const data = {};
        data.data = data;

        await fetchMock(`/pass`, {
          method: "post",
          body: data,
          decodeJson: true,
        });

        done(`test error: should reject`);
      } catch (e) {
        assert.deepStrictEqual(String(e).includes("Converting circular structure"), true);

        done();
      }
    })();
  });

  it(`lightFetch - fail through promiseResolvingStatusCodes`, (t, done) => {
    (async function () {
      try {
        await fetchMock(`/json-valid`, {
          promiseResolvingStatusCodes: (res) => {
            return res.statusCode !== 200;
          },
        });

        done(`test error: should reject`);
      } catch (e) {
        assert.deepStrictEqual(String(e).includes("Not resolving response status code"), true);

        done();
      }
    })();
  });

  it(`lightFetch - promiseResolvingStatusCodes throw`, (t, done) => {
    (async function () {
      try {
        await fetchMock(`/timeout`, {
          promiseResolvingStatusCodes: async (res) => {
            throw new Error(`promiseResolvingStatusCodes throw`);
          },
        });

        done(`test error: should reject`);
      } catch (e) {
        assert.deepStrictEqual(
          String(e).includes("lib.request end method error: Error: promiseResolvingStatusCodes throw"),
          true,
        );

        done();
      }
    })();
  });

  it(`lightFetch - timeout`, (t, done) => {
    (async function () {
      try {
        await fetchMock(`/timeout`, {
          method: "post",
          body: {
            delay: 40,
          },
          timeout: 30,
        });

        done(`test error: should reject`);
      } catch (e) {
        assert.deepStrictEqual(String(e).includes("timeout (30ms)"), true);

        done();
      }
    })();
  });

  it(`lightFetch - crash`, (t, done) => {
    (async function () {
      try {
        await fetchCrash(`/crash`);

        done(`test error: should reject`);
      } catch (e) {
        assert.deepStrictEqual(String(e).includes("socket hang up"), true);

        done();
      }
    })();
  });

  it(`lightFetch - noBody`, (t, done) => {
    (async function () {
      try {
        const res = await fetchMock("/pass", {
          method: "post",
          body: {
            some: "data",
          },
          noBody: true,
        });

        cleanHeaders(res);

        assert.deepStrictEqual(res, {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
          },
        });

        done();
      } catch (e) {
        done(`test error: shouldn't reject: ${e}`);
      }
    })();
  });

  it(`lightFetch - error not url`, (t, done) => {
    (async function () {
      try {
        await fetchMock("path should start with slash");

        done(`test error: should reject`);
      } catch (e) {
        assert.deepStrictEqual(String(e).includes("Invalid URL"), true);

        done();
      }
    })();
  });

  /**
   * Some edge cases coverage tests
   */
  it(`lightFetch - not valid parameter`, (t, done) => {
    (async function () {
      try {
        await fetchMock("/xxx", {
          notvalidparam: true,
        });

        done(`test error: should reject`);
      } catch (e) {
        assert.deepStrictEqual(
          String(e).includes(`key 'notvalidparam' is not on the list of allowed parameters method`),
          true,
        );

        done();
      }
    })();
  });

  it(`lightFetch - debugRequest param is not a string`, (t, done) => {
    (async function () {
      try {
        await fetchMock("/pass", {
          debugRequest: true,
        });

        done(`test error: should reject`);
      } catch (e) {
        assert.deepStrictEqual(String(e).includes(`debugRequest is not a string`), true);

        done();
      }
    })();
  });

  it(`lightFetch - method param is not a string`, (t, done) => {
    (async function () {
      try {
        await fetchMock("/pass", {
          method: true,
        });

        done(`test error: should reject`);
      } catch (e) {
        assert.deepStrictEqual(String(e).includes(`method is not a string`), true);

        done();
      }
    })();
  });

  it(`lightFetch - method GET but still body provided`, (t, done) => {
    (async function () {
      try {
        await fetchMock("/pass", {
          body: {
            data: true,
          },
        });

        done(`test error: should reject`);
      } catch (e) {
        assert.deepStrictEqual(
          String(e).includes(`since you have specified the body for request probably method shouldn't be GET`),
          true,
        );

        done();
      }
    })();
  });

  it(`lightFetch - debugRequest = reqb`, (t, done) => {
    (async function () {
      try {
        await fetchMock("/pass", {
          debugRequest: "reqb",
        });

        done();
      } catch (e) {
        done(`test error: shouldn't reject: ${e}`);
      }
    })();
  });

  it(`lightFetch - opt is not an object`, (t, done) => {
    (async function () {
      try {
        await fetchMock("/pass", false);

        done();
      } catch (e) {
        done(`test error: shouldn't reject: ${e}`);
      }
    })();
  });

  it(`lightFetch - url with get params`, (t, done) => {
    (async function () {
      try {
        const res = await fetchMock("/pass?get=param&test=true", {
          query: {
            a: "b",
            c: "d",
          },
          qsOptions: {
            encodeValuesOnly: true, // https://github.com/ljharb/qs#stringifying
          },
          debugRequest: "all",
          decodeJson: true,
          jsonSpace: 2,
        });

        cleanHeaders(res);

        assert.deepStrictEqual(res, {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
          },
          body: {
            pass: true,
            json: {},
            query: {
              a: "b",
              c: "d",
              get: ["param"],
              test: ["true"],
            },
          },
        });

        done();
      } catch (e) {
        done(`test error: shouldn't reject: ${e}`);
      }
    })();
  });

  it(`lightFetch - decodeJson = true, valid json`, (t, done) => {
    (async function () {
      try {
        const res = await fetchMock("/json/valid/with/no/header", {
          decodeJson: true,
        });

        cleanHeaders(res);

        assert.deepStrictEqual(res, {
          status: 200,
          headers: {},
          body: {
            no: "header",
          },
        });

        done();
      } catch (e) {
        done(`test error: shouldn't reject: ${e}`);
      }
    })();
  });

  it(`lightFetch - decodeJson = 'header', valid json`, (t, done) => {
    (async function () {
      try {
        const res = await fetchMock("/json/valid/with/no/header", {
          decodeJson: "header",
        });

        cleanHeaders(res);

        assert.deepStrictEqual(res, {
          status: 200,
          headers: {},
          body: '{"no":"header"}',
        });

        done();
      } catch (e) {
        done(`test error: shouldn't reject: ${e}`);
      }
    })();
  });

  it(`lightFetch - decodeJson = true, invalid json`, (t, done) => {
    (async function () {
      try {
        await fetchMock("/json/invalid/with/no/header", {
          decodeJson: true,
        });

        done(`test error: should reject`);
      } catch (e) {
        assert.deepStrictEqual(String(e).includes(`SyntaxError: `), true);

        done();
      }
    })();
  });

  it(`lightFetch - decodeJson = 'header', invalid json`, (t, done) => {
    (async function () {
      try {
        const res = await fetchMock("/json/invalid/with/no/header", {
          decodeJson: "header",
        });

        cleanHeaders(res);

        assert.deepStrictEqual(res, {
          status: 200,
          headers: {},
          body: '{"ok":true',
        });

        done();
      } catch (e) {
        done(`test error: shouldn't reject: ${e}`);
      }
    })();
  });
});
