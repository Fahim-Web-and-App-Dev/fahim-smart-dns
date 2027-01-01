# Fahim Smart DNS

Smart DNS control plane for Railway with an AdGuard Home integration and a separately hosted AdGuard Home + Unbound DNS data plane.

## Implemented control-plane features

- Node.js dashboard and public `/health` liveness endpoint.
- Bearer-token protected admin API with timing-safe token comparison.
- Admin request rate limiting and bounded JSON request bodies.
- Local category policy read/update API with schema validation.
- Optional AdGuard Home API adapter (status, statistics, custom rules and blocklist sync).
- Starter AdGuard DNS and phishing blocklist definitions.
- Node.js test suite and GitHub Actions CI workflow.

## Deploy the control plane

1. Deploy the repository to Railway using Node.js 22 or the included Dockerfile.
2. Set a unique random `ADMIN_TOKEN` (for example, generate locally with `openssl rand -hex 32`).
3. If AdGuard Home is already reachable over a private network, set `ADGUARD_URL`, `ADGUARD_USERNAME`, and `ADGUARD_PASSWORD`.
4. Keep the AdGuard API private. Do not expose its administrative API or setup UI to the public internet.
5. Open the generated Railway domain. `/health` is public; `/api/admin/*` requires `Authorization: Bearer <ADMIN_TOKEN>`.

See [Environment variables](.env.example), [Admin API](docs/api.md), and the [production checklist](docs/production-checklist.md).

## DNS data plane (separate VPS required)

Railway web services are not a suitable general-purpose public DNS host: conventional DNS needs UDP/TCP port 53 and VPN routing needs UDP support and stable networking. Use a VPS with a static public IP for the DNS data plane.

On a fresh supported Linux VPS:

1. Install Docker Engine and the Compose plugin.
2. Clone this repository and review `docker-compose.dns.yml` and `dns/unbound.conf`.
3. Start the stack with `docker compose -f docker-compose.dns.yml up -d`.
4. Complete AdGuard Home setup privately and set its upstream DNS to `unbound:5335`.
5. Configure strict client ACLs, rate limits, host firewall rules, and private administrative access.
6. Do not open recursive DNS to the internet until access controls and abuse protections have been externally tested.

The Compose file is a bootstrap configuration, not a production-hardened public resolver. The current DNS deployment still requires operator provisioning and security validation.

## Country proxy

Country-specific egress requires a separate VPS/node in each target country, plus a secure VPN/proxy control plane (for example, WireGuard). DNS filtering alone does not change a user's public IP. Country proxy service is not implemented or included in this release.

## Important limitations

- Category policy is saved by the control plane, but category enforcement is not automatically inferred from the policy flags. Actual blocking depends on AdGuard filters and rules.
- AdGuard integration is optional and requires private network reachability plus valid AdGuard API credentials.
- The control plane filesystem may be ephemeral on Railway. Persist policy storage or move it to a managed database before treating it as durable configuration.
- Country proxy nodes, Wireguard provisioning, client/device management, DoH/DoT/DoQ listener configuration, external monitoring, and production DNS firewall deployment remain infrastructure tasks.

Do not advertise this as a production public DNS or country proxy service until the data plane, ACLs, monitoring, and external security tests are complete.
