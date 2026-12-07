import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import { readFileSync } from "node:fs";

import handler from "../contact-api/api/contact.js";

const PROD_ORIGIN = "https://zealgroups.in";
const realFetch = globalThis.fetch;

let counter = 0;
let calls;
let turnstileResult;
let emailStatus;

function setEnv(env) {
  for (const key of [
    "VERCEL",
    "VERCEL_ENV",
    "EMAILJS_SERVICE_ID",
    "EMAILJS_TEMPLATE_ID",
    "EMAILJS_PUBLIC_KEY",
    "EMAILJS_PRIVATE_KEY",
    "TURNSTILE_SECRET_KEY",
    "TURNSTILE_SECRET_KEY_DEV",
    "CONTACT_RECEIVER_EMAIL",
  ]) {
    delete process.env[key];
  }
  Object.assign(process.env, env);
}

const goodEnv = {
  VERCEL: "1",
  VERCEL_ENV: "production",
  EMAILJS_SERVICE_ID: "svc",
  EMAILJS_TEMPLATE_ID: "tpl",
  EMAILJS_PUBLIC_KEY: "pub",
  EMAILJS_PRIVATE_KEY: "priv",
  TURNSTILE_SECRET_KEY: "tsecret",
  CONTACT_RECEIVER_EMAIL: "inbox@example.test",
};

function goodBody(overrides = {}) {
  counter += 1;
  return {
    firstName: "Asha",
    lastName: "K",
    email: `asha${counter}@example.com`,
    phone: "+91 98765 43210",
    company: "Acme",
    subject: "Knit tees",
    message: "We need 5000 knit tees by March.",
    shownAt: Date.now() - 10000,
    turnstileToken: "token",
    ...overrides,
  };
}

async function call({
  body = goodBody(),
  origin = PROD_ORIGIN,
  method = "POST",
  headers = {},
} = {}) {
  counter += 1;
  const out = { status: 0, json: null, headers: {} };
  const res = {
    setHeader(k, v) {
      out.headers[k] = v;
    },
    status(code) {
      out.status = code;
      return res;
    },
    json(j) {
      out.json = j;
      return res;
    },
    end() {
      return res;
    },
  };
  const req = {
    method,
    body,
    headers: {
      ...(origin ? { origin } : {}),
      "x-real-ip": `10.0.0.${counter}`,
      ...headers,
    },
  };
  await handler(req, res);
  return out;
}

beforeEach(() => {
  setEnv(goodEnv);
  calls = { turnstile: [], emailjs: [] };
  turnstileResult = {
    success: true,
    action: "contact",
    hostname: "zealgroups.in",
  };
  emailStatus = 200;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("turnstile")) {
      calls.turnstile.push(init);
      return { ok: true, json: async () => turnstileResult };
    }
    calls.emailjs.push(JSON.parse(init.body));
    return { ok: emailStatus === 200, status: emailStatus };
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("contact API security", () => {
  test("genuine enquiry succeeds and uses private key + fixed recipient", async () => {
    const r = await call();
    assert.equal(r.status, 200);
    assert.equal(calls.emailjs.length, 1);
    const sent = calls.emailjs[0];
    assert.equal(sent.accessToken, "priv");
    assert.equal(sent.template_params.to_email, "inbox@example.test");
    assert.equal(sent.template_params.reply_to.endsWith("@example.com"), true);
  });

  test("client cannot choose the recipient", async () => {
    await call({ body: goodBody({ to_email: "victim@evil.test" }) });
    assert.equal(
      calls.emailjs[0].template_params.to_email,
      "inbox@example.test",
    );
  });

  test("rejects wrong method, missing and foreign origin", async () => {
    assert.equal((await call({ method: "GET" })).status, 405);
    assert.equal((await call({ origin: "" })).status, 403);
    assert.equal((await call({ origin: "https://evil.example" })).status, 403);
    assert.equal(calls.emailjs.length, 0);
  });

  test("localhost and preview origins are rejected in production", async () => {
    assert.equal((await call({ origin: "http://localhost:5173" })).status, 403);
    assert.equal(
      (await call({ origin: "https://zeal-catalogue-abc.vercel.app" })).status,
      403,
    );
  });

  test("localhost allowed outside production; vercel.app pages never are", async () => {
    setEnv({ ...goodEnv, VERCEL_ENV: "preview" });
    turnstileResult.hostname = "localhost";
    assert.equal((await call({ origin: "http://localhost:5173" })).status, 200);
    assert.equal(
      (await call({ origin: "https://zeal-catalogue-abc.vercel.app" })).status,
      403,
    );
    assert.equal(
      (await call({ origin: "https://zeal-contact-api.vercel.app" })).status,
      403,
    );
  });

  test("Firebase-hosted site origins are accepted in production", async () => {
    for (const origin of [
      "https://zealgroups.in",
      "https://www.zealgroups.in",
    ]) {
      turnstileResult.hostname = new URL(origin).hostname;
      assert.equal((await call({ origin })).status, 200);
    }
  });

  test("OPTIONS preflight from the site is answered with CORS headers", async () => {
    const r = await call({ method: "OPTIONS" });
    assert.equal(r.status, 204);
    assert.equal(r.headers["Access-Control-Allow-Origin"], PROD_ORIGIN);
    assert.match(r.headers["Access-Control-Allow-Methods"], /POST/);
  });

  test("CORS header only reflects allowed origins", async () => {
    const ok = await call();
    assert.equal(ok.headers["Access-Control-Allow-Origin"], PROD_ORIGIN);
    const bad = await call({ origin: "https://evil.example" });
    assert.equal(bad.headers["Access-Control-Allow-Origin"], undefined);
  });

  test("honeypot, too-fast and invalid fields are rejected without email", async () => {
    assert.equal((await call({ body: goodBody({ website: "x" }) })).status, 200);
    assert.equal(
      (await call({ body: goodBody({ shownAt: Date.now() }) })).status,
      400,
    );
    assert.equal(
      (await call({ body: goodBody({ email: "a@b.c" }) })).status,
      400,
    );
    assert.equal(
      (await call({ body: goodBody({ message: "short" }) })).status,
      400,
    );
    assert.equal(
      (
        await call({
          body: goodBody({ message: "http://a http://b http://c spam spam" }),
        })
      ).status,
      400,
    );
    assert.equal(calls.emailjs.length, 0);
  });

  test("missing token is rejected before any Turnstile call", async () => {
    const r = await call({ body: goodBody({ turnstileToken: "" }) });
    assert.equal(r.status, 400);
    assert.equal(calls.turnstile.length, 0);
    assert.equal(calls.emailjs.length, 0);
  });

  test("failed, expired or consumed token is rejected", async () => {
    turnstileResult = { success: false, "error-codes": ["timeout-or-duplicate"] };
    const r = await call();
    assert.equal(r.status, 400);
    assert.equal(calls.emailjs.length, 0);
  });

  test("wrong Turnstile action is rejected", async () => {
    turnstileResult.action = "login";
    assert.equal((await call()).status, 400);
    turnstileResult.action = undefined;
    assert.equal((await call()).status, 400);
    assert.equal(calls.emailjs.length, 0);
  });

  test("wrong Turnstile hostname is rejected", async () => {
    turnstileResult.hostname = "evil.example";
    assert.equal((await call()).status, 400);
    turnstileResult.hostname = "localhost"; // not allowed in production
    assert.equal((await call()).status, 400);
    assert.equal(calls.emailjs.length, 0);
  });

  test("dev secret is used only outside production", async () => {
    setEnv({ ...goodEnv, TURNSTILE_SECRET_KEY_DEV: "devsecret" });
    await call();
    assert.match(String(calls.turnstile[0].body), /secret=tsecret/);

    setEnv({
      ...goodEnv,
      VERCEL_ENV: "preview",
      TURNSTILE_SECRET_KEY_DEV: "devsecret",
    });
    await call();
    assert.match(String(calls.turnstile[1].body), /secret=devsecret/);
  });

  test("Turnstile outage fails closed", async () => {
    globalThis.fetch = async () => {
      throw new Error("network down");
    };
    assert.equal((await call()).status, 502);
  });

  test("EmailJS failure returns 502", async () => {
    emailStatus = 403;
    assert.equal((await call()).status, 502);
  });

  test("missing config or identical public/private key fails closed", async () => {
    setEnv({ ...goodEnv, EMAILJS_PRIVATE_KEY: "" });
    assert.equal((await call()).status, 500);
    setEnv({ ...goodEnv, EMAILJS_PRIVATE_KEY: "pub" });
    assert.equal((await call()).status, 500);
    assert.equal(calls.emailjs.length, 0);
  });

  test("rate limit uses the trusted Vercel client IP", async () => {
    const headers = { "x-real-ip": "203.0.113.50" };
    for (let i = 0; i < 5; i += 1) {
      assert.equal(
        (await call({ headers, body: goodBody({ shownAt: Date.now() }) })).status,
        400,
      );
    }
    assert.equal((await call({ headers })).status, 429);
    // spoofed x-forwarded-for does not dodge the limit on Vercel
    const spoof = {
      "x-real-ip": "203.0.113.50",
      "x-forwarded-for": "198.51.100.9",
    };
    assert.equal((await call({ headers: spoof })).status, 429);
  });

  test("same email address is capped", async () => {
    const email = "repeat@example.com";
    for (let i = 0; i < 3; i += 1) {
      assert.equal((await call({ body: goodBody({ email }) })).status, 200);
    }
    assert.equal((await call({ body: goodBody({ email }) })).status, 429);
  });

  test("receiver email is mandatory in production and preview", async () => {
    for (const env of ["production", "preview"]) {
      setEnv({ ...goodEnv, VERCEL_ENV: env, CONTACT_RECEIVER_EMAIL: "" });
      const r = await call();
      assert.equal(r.status, 500);
      assert.equal(r.json.code, "receiver_missing");
    }
    setEnv({ ...goodEnv, CONTACT_RECEIVER_EMAIL: "not-an-email" });
    const bad = await call();
    assert.equal(bad.status, 500);
    assert.equal(bad.json.code, "receiver_invalid");
    assert.equal(calls.emailjs.length, 0);
    assert.equal(calls.turnstile.length, 0);
  });

  test("no hardcoded fallback recipient remains in the API source", () => {
    const src = readFileSync(
      new URL("../contact-api/api/contact.js", import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(src, /["'][^"'\s]+@[^"'\s]+["']/);
    assert.doesNotMatch(src, /\|\|\s*["'][^"']*@/);
  });

  test("every 400 and 502 carries a reason code", async () => {
    const code = async (opts) => (await call(opts)).json.code;
    assert.equal(await code({ body: goodBody({ shownAt: Date.now() }) }), "too_fast");
    assert.equal(await code({ body: goodBody({ message: "short" }) }), "message_too_short");
    assert.equal(await code({ body: goodBody({ email: "a@b.c" }) }), "invalid_email");
    assert.equal(await code({ body: goodBody({ phone: "abc" }) }), "invalid_phone");
    assert.equal(await code({ body: goodBody({ turnstileToken: "" }) }), "token_missing");
    assert.equal(await code({ body: goodBody({ firstName: "" }) }), "missing_fields");
    turnstileResult = { success: false, "error-codes": ["timeout-or-duplicate"] };
    assert.equal(await code(), "turnstile_failed");
    turnstileResult = { success: true, action: "login", hostname: "zealgroups.in" };
    assert.equal(await code(), "turnstile_action_mismatch");
    turnstileResult = { success: true, action: "contact", hostname: "evil.example" };
    assert.equal(await code(), "turnstile_hostname_mismatch");
    turnstileResult = { success: true, action: "contact", hostname: "zealgroups.in" };
    emailStatus = 403;
    assert.equal(await code(), "emailjs_403");
    globalThis.fetch = async () => {
      throw new Error("network down");
    };
    assert.equal(await code(), "turnstile_unreachable");
  });

  test("EmailJS rejection is logged with status and sanitized detail only", async () => {
    const logs = [];
    const realError = console.error;
    console.error = (...a) => logs.push(a.join(" "));
    try {
      globalThis.fetch = async (url) => {
        if (String(url).includes("turnstile")) {
          return { ok: true, json: async () => turnstileResult };
        }
        return {
          ok: false,
          status: 403,
          text: async () =>
            "API calls are disabled for non-browser applications inbox@example.test KEY_abcdefghijklmnopqrstuvwxyz123456",
        };
      };
      const body = goodBody();
      const r = await call({ body });
      assert.equal(r.status, 502);
      const text = logs.join("\n");
      assert.match(text, /emailjs rejected status=403/);
      assert.match(text, /API calls are disabled/);
      assert.doesNotMatch(text, /inbox@example\.test/);
      assert.doesNotMatch(text, /abcdefghijklmnopqrstuvwxyz/);
      assert.doesNotMatch(text, new RegExp(body.email.replace(/\./g, "\\.")));
      assert.doesNotMatch(text, /priv|tsecret/);
    } finally {
      console.error = realError;
    }
  });

  test("project config: ESM package, function route, no secrets in config", () => {
    const root = new URL("../contact-api/", import.meta.url);
    const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
    assert.equal(pkg.type, "module");
    assert.equal(pkg.name, "zeal-contact-api");
    const vercel = JSON.parse(readFileSync(new URL("vercel.json", root), "utf8"));
    assert.ok(vercel.functions["api/contact.js"]);
    const text = JSON.stringify(vercel) + JSON.stringify(pkg);
    assert.doesNotMatch(text, /secret|0x[0-9A-Za-z_-]{10,}|[A-Za-z0-9_-]{32,}/i);
  });
});
