"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createAdGuardClient } = require("../lib/adguard");

test("client is disabled without an AdGuard URL", () => {
  assert.equal(createAdGuardClient({}), null);
});

test("client calls status with Basic auth", async t => {
  const originalFetch = global.fetch;
  let captured;
  global.fetch = async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({ running: true }), { status: 200 });
  };
  t.after(() => { global.fetch = originalFetch; });

  const client = createAdGuardClient({
    baseUrl: "http://adguard.local/",
    username: "admin",
    password: "secret"
  });
  assert.deepEqual(await client.status(), { running: true });
  assert.equal(captured.url, "http://adguard.local/control/status");
  assert.equal(captured.options.headers.authorization,
    "Basic " + Buffer.from("admin:secret").toString("base64"));
});

test("client surfaces upstream HTTP errors", async t => {
  const originalFetch = global.fetch;
  global.fetch = async () => new Response(JSON.stringify({ message: "denied" }), { status: 401 });
  t.after(() => { global.fetch = originalFetch; });
  const client = createAdGuardClient({ baseUrl: "http://adguard.local" });
  await assert.rejects(client.status(), /denied/);
});
