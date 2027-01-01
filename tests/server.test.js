"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

async function freePort() {
  return new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.once("error", reject);
    socket.listen(0, "127.0.0.1", () => {
      const port = socket.address().port;
      socket.close(error => error ? reject(error) : resolve(port));
    });
  });
}

test("health is public and admin API requires a bearer token", async t => {
  const port = await freePort();
  const token = "test-only-secret-token";
  const child = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
    env: { ...process.env, PORT: String(port), ADMIN_TOKEN: token, ADGUARD_URL: "" },
    stdio: "ignore"
  });
  t.after(() => child.kill("SIGTERM"));

  let ready = false;
  for (let i = 0; i < 40; i += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      if (response.ok) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, "server should become ready");

  const health = await fetch(`http://127.0.0.1:${port}/health`);
  assert.equal(health.status, 200);

  const denied = await fetch(`http://127.0.0.1:${port}/api/admin/status`);
  assert.equal(denied.status, 401);

  const allowed = await fetch(`http://127.0.0.1:${port}/api/admin/status`, {
    headers: { authorization: `Bearer ${token}` }
  });
  assert.equal(allowed.status, 200);
  const data = await allowed.json();
  assert.equal(data.dashboard, "online");
  assert.equal(data.dnsPlane, "not-configured");
});
