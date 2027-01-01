# Production readiness checklist

## Control plane
- Set a unique 32+ byte ADMIN_TOKEN in Railway Variables. Never commit it.
- Set ADGUARD_URL to a private-network endpoint, not a public internet address.
- Configure ADGUARD_USERNAME and ADGUARD_PASSWORD with a dedicated AdGuard administrator.
- Keep the AdGuard Home setup/API ports behind a private network, VPN, or strict IP allowlist.
- Terminate HTTPS at the trusted platform ingress.
- Back up config/policy.json and AdGuard Home configuration.

## DNS data plane
- Deploy AdGuard Home and Unbound on a supported VPS with a static IP.
- Keep Unbound reachable only from the AdGuard container/network.
- Keep the AdGuard setup UI private.
- Apply client ACLs and rate limits before opening DNS to clients.
- Configure host firewall rules for only the intended client networks.
- Do not run an unrestricted open recursive resolver.
- Test UDP/TCP DNS, DNSSEC, IPv4/IPv6, DoH/DoT, and resolver failover.

## Proxy plane
- Provision and patch each country node independently.
- Use WireGuard with per-node keys, least-privilege routing, and firewall allowlists.
- Do not advertise a country location until egress IP and leak tests pass.
- Add monitoring, key rotation, traffic limits, and automatic node health checks.

## Release gate
- CI passes.
- Admin authentication and rate limits are verified.
- DNS leak and abuse tests pass from an external network.
- Restore a backup in a test environment.
- Review privacy, retention, and abuse-handling policies.
