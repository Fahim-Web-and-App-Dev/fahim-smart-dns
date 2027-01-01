# Admin API

All routes below require `Authorization: Bearer <ADMIN_TOKEN>`. Responses are JSON and are sent with `Cache-Control: no-store`.

- `GET /health` — public liveness check; contains no secrets.
- `GET /api/admin/status` — control-plane and optional data-plane status.
- `GET /api/admin/policy` — read local category policy.
- `PUT /api/admin/policy` — validate and persist category policy.
- `GET /api/admin/dns/health` — query AdGuard Home status.
- `GET /api/admin/dns/stats` — query AdGuard Home statistics.
- `GET /api/admin/dns/rules` — read AdGuard custom filtering rules.
- `PUT /api/admin/dns/rules` — replace AdGuard custom filtering rules.
- `POST /api/admin/dns/blocklists/sync` — add enabled lists from config/blocklists.json and refresh filtering.

Policy updates are persisted to the control-plane filesystem. On ephemeral hosting, mount persistent storage or move policy storage to a managed database before relying on it as the only copy. The API never exposes AdGuard credentials to the browser.
