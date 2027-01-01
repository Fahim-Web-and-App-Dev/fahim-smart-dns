"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const ROOT = path.join(__dirname, "public");
const MIME = { ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".json":"application/json; charset=utf-8", ".svg":"image/svg+xml" };

function authorized(req) {
  if (!ADMIN_TOKEN) return false;
  const supplied = req.headers.authorization || "";
  const expected = "Bearer " + ADMIN_TOKEN;
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function send(res, status, data, type="application/json; charset=utf-8") {
  res.writeHead(status, {"content-type":type,"cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"});
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}
const server = http.createServer((req,res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && url.pathname === "/health") return send(res,200,{ok:true,service:"fahim-smart-dns-dashboard"});
  if (url.pathname.startsWith("/api/admin/")) {
    if (!authorized(req)) return send(res, ADMIN_TOKEN ? 401 : 503, {error: ADMIN_TOKEN ? "Unauthorized" : "ADMIN_TOKEN is not configured"});
    if (req.method === "GET" && url.pathname === "/api/admin/status") {
      return send(res,200,{dashboard:"online",dnsPlane:"not-connected",proxyPlane:"not-connected",deploymentMode:"control-plane-only",notice:"DNS and proxy data planes require separately provisioned infrastructure."});
    }
    if (req.method === "GET" && url.pathname === "/api/admin/policy") {
      const p = path.join(__dirname,"config","policy.json");
      return send(res,200,JSON.parse(fs.readFileSync(p,"utf8")));
    }
    return send(res,404,{error:"Not found"});
  }
  if (req.method !== "GET" && req.method !== "HEAD") return send(res,405,{error:"Method not allowed"});
  const requested = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
  const file = path.resolve(ROOT, requested);
  if (!file.startsWith(ROOT + path.sep)) return send(res,403,{error:"Forbidden"});
  fs.readFile(file,(err,body) => {
    if (err) return send(res,404,{error:"Not found"});
    res.writeHead(200,{"content-type":MIME[path.extname(file)] || "application/octet-stream","cache-control":"no-cache","x-content-type-options":"nosniff","referrer-policy":"no-referrer","x-frame-options":"DENY"});
    if (req.method === "HEAD") return res.end();
    res.end(body);
  });
});
server.listen(PORT,"0.0.0.0",()=>console.log("Smart DNS dashboard listening on "+PORT));
