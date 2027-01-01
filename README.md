# Fahim Smart DNS

A Smart DNS platform scaffold with a Railway-hosted control dashboard and a separately hosted DNS data plane.

## Current scope

- Node.js dashboard/API for Railway.
- Token-protected admin status and policy endpoints.
- Starter policy categories: ads, trackers, adult, gambling, malware and phishing.
- Docker Compose starter for AdGuard Home + Unbound on a separate VPS.

## Deploy the control plane to Railway

1. Create a Railway service from this repository, branch `main`.
2. Set a long random `ADMIN_TOKEN` in the service Variables.
3. Deploy using the included Dockerfile.
4. Open the generated Railway domain. The public health endpoint is `/health`; admin API requires `Authorization: Bearer <ADMIN_TOKEN>`.

Generate a token locally with `openssl rand -hex 32`. Never commit the token to Git.

## DNS data plane (separate VPS required)

Railway web services are not a suitable general-purpose public DNS host: conventional DNS needs UDP/TCP port 53 and VPN routing needs UDP support and stable networking. Use a VPS with a static public IP for the DNS data plane.

On a fresh supported Linux VPS:

1. Install Docker Engine and the Compose plugin.
2. Clone this repository.
3. Review `docker-compose.dns.yml` and `dns/unbound.conf`.
4. Start with `docker compose -f docker-compose.dns.yml up -d`.
5. Complete AdGuard Home setup privately, set its upstream DNS to `unbound:5335`, and configure strict client ACLs, rate limits and firewall rules.
6. Do not open recursive DNS to the internet until access controls and abuse protections have been tested.

The compose file is a starter, not a production-hardened public resolver. Restrict the setup UI (port 3000) to trusted admin IPs. Keep the resolver closed to unknown clients until policy is configured.

## Country proxy

Country-specific egress requires a separate VPS/node in each target country, plus a secure VPN/proxy control plane. DNS filtering alone does not change a user's public IP. This repository does not yet claim to provide country proxy service.

## Security and status

The dashboard is a control-plane starter. DNS/proxy nodes are not yet connected to the dashboard; admin policy currently describes intended categories and is not yet enforced by a live resolver. Do not advertise this as a functioning public DNS service until the data plane, ACLs, monitoring and external tests are complete.
