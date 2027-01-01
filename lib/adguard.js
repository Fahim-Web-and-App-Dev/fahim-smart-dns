"use strict";

const DEFAULT_TIMEOUT_MS = 5000;

function createAdGuardClient({ baseUrl, username, password, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  if (!baseUrl) return null;
  const root = baseUrl.replace(/\/+$/, "");
  const authorization = "Basic " + Buffer.from(String(username || "") + ":" + String(password || "")).toString("base64");

  async function request(endpoint, { method = "GET", body } = {}) {
    const response = await fetch(root + endpoint, {
      method,
      headers: {
        authorization,
        accept: "application/json",
        ...(body === undefined ? {} : { "content-type": "application/json" })
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    });
    const raw = await response.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = { message: raw.slice(0, 500) }; }
    if (!response.ok) {
      const error = new Error(data?.message || data?.error?.message || `AdGuard Home returned HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  return Object.freeze({
    status: () => request("/control/status"),
    stats: () => request("/control/stats"),
    filteringStatus: () => request("/control/filtering/status"),
    getRules: () => request("/control/filtering/status").then(data => data.user_rules || []),
    setRules: rules => request("/control/filtering/set_rules", { method: "POST", body: { rules } }),
    addFilter: ({ name, url }) => request("/control/filtering/add_url", {
      method: "POST", body: { name, url, whitelist: false }
    }),
    refreshFilters: () => request("/control/filtering/refresh", { method: "POST", body: {} })
  });
}

module.exports = { createAdGuardClient };
