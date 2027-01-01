"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createAdGuardClient } = require("./lib/adguard");

const PORT = Number(process.env.PORT || 3000);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const ROOT = path.join(__dirname, "public");
const POLICY_FILE = path.join(__dirname, "config", "policy.json");
const BLOCKLIST_FILE = path.join(__dirname, "config", "blocklists.json");
const MAX_BODY_BYTES = 64 * 1024;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

const adguard = createAdGuardClient({
  baseUrl: process.env.ADGUARD_URL,
  username: process.env.ADGUARD_USERNAME,
  password: process.env.ADGUARD_PASSWORD,
  timeoutMs: Number(process.env.ADGUARD_TIMEOUT_MS || 5000)
});

const rateBuckets = new Map();
function send(res, status, data, type = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "content-type": type,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY"
  });
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}

function authorized(req) {
  if (!ADMIN_TOKEN) return false;
  const supplied = req.headers.authorization || "";
  const expected = "Bearer " + ADMIN_TOKEN;
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function rateLimited(req) {
  const now = Date.now();
  const key = req.socket.remoteAddress || "unknown";
  let bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.startedAt >= 60_000) {
    bucket = { startedAt: now, count: 0 };
    rateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (rateBuckets.size > 2000) {
    for (const [ip, item] of rateBuckets) {
      if (now - item.startedAt >= 60_000) rateBuckets.delete(ip);
    }
  }
  return bucket.count > 120;
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("Request body too large");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Invalid JSON body");
    error.status = 400;
    throw error;
  }
}

function loadPolicy() {
  return JSON.parse(fs.readFileSync(POLICY_FILE, "utf8"));
}

function validatePolicy(value) {
  const allowed = ["ads", "trackers", "adult", "gambling", "malware", "phishing"];
  if (!value || typeof value !== "object" || !value.categories || typeof value.categories !== "object") return false;
  return allowed.every(key => typeof value.categories[key] === "boolean") &&
    Object.keys(value.categories).every(key => allowed.includes(key));
}

function requireAdGuard(res) {
  if (!adguard) {
    send(res, 503, { error: "AdGuard Home is not configured", code: "DNS_PLANE_NOT_CONFIGURED" });
    return false;
  }
  return true;
}

async function handleAdmin(req, res, pathname) {
  if (!authorized(req)) {
    send(res, ADMIN_TOKEN ? 401 : 503, {
      error: ADMIN_TOKEN ? "Unauthorized" : "ADMIN_TOKEN is not configured"
    });
    return;
  }
  if (rateLimited(req)) {
    send(res, 429, { error: "Too many requests" });
    return;
  }

  if (req.method === "GET" && pathname === "/api/admin/status") {
    let dnsPlane = "not-configured";
    if (adguard) {
      try { await adguard.status(); dnsPlane = "online"; }
      catch { dnsPlane = "unreachable"; }
    }
    return send(res, 200, {
      dashboard: "online",
      dnsPlane,
      proxyPlane: "not-connected",
      deploymentMode: "control-plane",
      notice: "Country proxy nodes require separately provisioned infrastructure."
    });
  }

  if (req.method === "GET" && pathname === "/api/admin/policy") {
    return send(res, 200, loadPolicy());
  }

  if (req.method === "PUT" && pathname === "/api/admin/policy") {
    const body = await readJson(req);
    if (!validatePolicy(body)) {
      return send(res, 400, { error: "Invalid policy. All supported categories must be boolean." });
    }
    const next = { version: 1, mode: "deny-by-category", categories: body.categories };
    fs.writeFileSync(POLICY_FILE, JSON.stringify(next, null, 2) + "\n", { mode: 0o600 });
    return send(res, 200, { ok: true, policy: next, note: "Policy saved locally; category enforcement requires configured blocklists." });
  }

  if (pathname.startsWith("/api/admin/dns/")) {
    if (!requireAdGuard(res)) return;
    if (req.method === "GET" && pathname === "/api/admin/dns/health") {
      try { return send(res, 200, await adguard.status()); }
      catch (error) { return send(res, 502, { error: "AdGuard Home is unreachable", detail: error.message }); }
    }
    if (req.method === "GET" && pathname === "/api/admin/dns/stats") {
      try { return send(res, 200, await adguard.stats()); }
      catch (error) { return send(res, 502, { error: "Could not retrieve DNS statistics", detail: error.message }); }
    }
    if (req.method === "GET" && pathname === "/api/admin/dns/rules") {
      try { return send(res, 200, { rules: await adguard.getRules() }); }
      catch (error) { return send(res, 502, { error: "Could not retrieve DNS rules", detail: error.message }); }
    }
    if (req.method === "PUT" && pathname === "/api/admin/dns/rules") {
      const body = await readJson(req);
      if (!Array.isArray(body.rules) || body.rules.length > 1000 ||
          body.rules.some(rule => typeof rule !== "string" || rule.length > 2048 || /[\r\n]/.test(rule))) {
        return send(res, 400, { error: "rules must be an array of at most 1000 single-line strings." });
      }
      try {
        await adguard.setRules(body.rules);
        return send(res, 200, { ok: true, count: body.rules.length });
      } catch (error) {
        return send(res, 502, { error: "Could not update DNS rules", detail: error.message });
      }
    }
    if (req.method === "POST" && pathname === "/api/admin/dns/blocklists/sync") {
      try {
        const config = JSON.parse(fs.readFileSync(BLOCKLIST_FILE, "utf8"));
        const status = await adguard.filteringStatus();
        const existing = new Set((status.filters || []).map(item => item.url));
        const added = [];
        for (const list of config.lists.filter(item => item.enabled)) {
          if (!existing.has(list.url)) {
            await adguard.addFilter({ name: list.name, url: list.url });
            added.push(list.id);
          }
        }
        await adguard.refreshFilters();
        return send(res, 200, { ok: true, added, message: "Enabled blocklists synchronized." });
      } catch (error) {
        return send(res, 502, { error: "Blocklist synchronization failed", detail: error.message });
      }
    }
  }

  return send(res, 404, { error: "Not found" });
}

const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, "http://localhost"); }
  catch { return send(res, 400, { error: "Invalid URL" }); }

  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, { ok: true, service: "fahim-smart-dns-dashboard" });
  }

  try {
    if (url.pathname.startsWith("/api/admin/")) {
      return await handleAdmin(req, res, url.pathname);
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      return send(res, 405, { error: "Method not allowed" });
    }
    let requested;
    try { requested = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1)); }
    catch { return send(res, 400, { error: "Invalid path" }); }
    const file = path.resolve(ROOT, requested);
    if (!file.startsWith(ROOT + path.sep)) return send(res, 403, { error: "Forbidden" });
    fs.readFile(file, (err, body) => {
      if (err) return send(res, 404, { error: "Not found" });
      res.writeHead(200, {
        "content-type": MIME[path.extname(file)] || "application/octet-stream",
        "cache-control": "no-cache",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "x-frame-options": "DENY"
      });
      if (req.method === "HEAD") return res.end();
      res.end(body);
    });
  } catch (error) {
    if (!res.headersSent) send(res, error.status || 500, { error: error.status ? error.message : "Internal server error" });
  }
});

server.listen(PORT, "0.0.0.0", () => console.log("Smart DNS dashboard listening on " + PORT));
