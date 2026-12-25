---
status: hidden
title: "HTTPS for several subdomains with Nginx + Let's Encrypt or Caddy: how do you redirect HTTP to HTTPS and auto-renew certificates?"
level: mid
access: pro
order: 430
subtopic: proxy
tier: extended
tags: [nginx, caddy, tls, lets-encrypt]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [nginx-in-front-of-spring-boot, reverse-proxy-vs-forward-proxy, ssh-hardening-ufw-fail2ban]
quiz:
  question: "A certbot-issued Let's Encrypt certificate for `api.example.com` expired after 90 days even though renewal was on. What is the most common cause?"
  options:
    - "Let's Encrypt does not renew; you must request a new one by hand"
    - "Nginx must restart daily to pick up the new certificate"
    - "Free certificates only renew if you buy a paid add-on"
    - "The firewall closed port 80, so the HTTP-01 check failed"
  answer: 3
  why: "HTTP-01 validates over port 80; closing it makes renewal fail silently. `certbot renew --dry-run` shows the error. Redirecting 80 to 443 is fine; closing 80 is not."
  wrong:
    - "Let's Encrypt renews automatically; a scheduled `certbot renew` exists for exactly that."
    - "Nginx only needs a `reload` after a successful renewal, not a daily restart."
    - "Let's Encrypt is free for both issuing and renewing; there is no paid add-on."
---

## Short answer

**Let's Encrypt** issues free TLS certificates valid for **90 days** and checks you control the domain over **port 80**. Nginx uses **certbot** to issue and renew; **Caddy** does it all itself. Port 80 then only does a **301 redirect** to HTTPS.

| | Nginx + certbot | Caddy 2 |
|---|---|---|
| Issue certificate | `certbot --nginx -d ...` | automatic when it sees the domain |
| Renew | `certbot.timer` | automatic |
| HTTP → HTTPS | `return 301` | automatic |

**3 points to say:**

1. Keep port 80 open for validation.
2. Renewal is automatic; test it with `--dry-run`.
3. One `server` per subdomain; they can share a certificate.

## 1. How do you do it with Nginx?

Like renewing an ID card: the office checks you really live at the address (port 80) before issuing it.

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d api.example.com -d admin.example.com
systemctl list-timers | grep certbot   # the renewal timer is there
sudo certbot renew --dry-run           # rehearse a renewal
```

certbot edits the 443 `server` block and adds a port-80 block with `return 301 https://$host$request_uri;`. Let's Encrypt has announced lifetimes dropping to 64 days (Feb 2027) and then 45 days (Feb 2028), so renewal has to be automatic.

## 2. Is Caddy simpler?

```text
api.example.com {
    reverse_proxy localhost:8080
}
admin.example.com {
    reverse_proxy localhost:8081
}
```

Caddy issues, renews and redirects on its own. The cost: fewer people know it than Nginx, and advanced setups have fewer examples.

## 3. What do you check afterwards?

- `curl -I http://api.example.com` returns `301` to `https://`.
- `openssl s_client -connect api.example.com:443 -servername api.example.com` shows the expiry date.
- Spring Boot reads `X-Forwarded-Proto`, see [Nginx in front of Spring Boot](https://steelreed.com/en/interview/devops/nginx-in-front-of-spring-boot/).

## Follow-up questions

- **Wildcard `*.example.com`?** Needs DNS-01 validation (a TXT record); HTTP-01 cannot do it.
- **Blocked after many attempts?** Let's Encrypt rate-limits issuance; rehearse with `--staging` first.
- **Renewed, yet browsers still say expired?** Nginx still holds the old certificate in memory. If you issued with `certonly`, add `--deploy-hook "systemctl reload nginx"`.
- **Trap:** closing port 80 "for safety", and the certificate expires three months later.
