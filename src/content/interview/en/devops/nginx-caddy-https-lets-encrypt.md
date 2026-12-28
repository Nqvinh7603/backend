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

Let's Encrypt issues free certificates valid for 90 days. Nginx needs certbot to get and renew them; Caddy does both itself. Port 80 stays open for domain validation and a 301 redirect.

| | Nginx + certbot | Caddy 2 |
|---|---|---|
| Issue certificate | `certbot --nginx -d ...` | automatic when it sees the domain |
| Renew | `certbot.timer` | automatic |
| HTTP → HTTPS | `return 301` | automatic |

**3 points to say:**

1. Keep port 80 open for validation.
2. Renewal is automatic; test it with `--dry-run`.
3. One `server` block per subdomain.

## 1. Certbot gets a certificate for Nginx over port 80

When you run certbot for `api.example.com`, a Let's Encrypt server calls that domain back on port 80, looking for a token certbot just placed there. Only when it finds the token does it issue the certificate. This check is called HTTP-01, so DNS must already point at the machine and the firewall must allow port 80.

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d api.example.com -d admin.example.com
systemctl list-timers | grep certbot   # the renewal timer is there
sudo certbot renew --dry-run           # rehearse a renewal
```

Certbot adds the certificate to the 443 `server` block and sets up the 301 redirect on port 80. Renewal needs validation too, so port 80 has to stay open. Lifetimes will drop to 64 days (Feb 2027) and then 45 days (Feb 2028).

## 2. A Caddyfile for two subdomains

```text
api.example.com {
    reverse_proxy localhost:8080
}
admin.example.com {
    reverse_proxy localhost:8081
}
```

Caddy reads the domain names in the file, then issues, renews and redirects on its own. For a new machine with a simple setup, choose Caddy. If the team already knows Nginx or needs a complex setup, stay with Nginx, which has more documentation and more people who know it.

## 3. Checking the redirect and the expiry date

- `curl -I http://api.example.com` must return a `301` to `https://`.
- `openssl s_client -connect api.example.com:443 -servername api.example.com` shows the expiry date.
- Spring Boot must read `X-Forwarded-Proto`, see [Nginx in front of Spring Boot](https://steelreed.com/en/interview/devops/nginx-in-front-of-spring-boot/).

## Follow-up questions

- **A wildcard `*.example.com` certificate?** It needs DNS-01 validation, a TXT record; HTTP-01 can't issue it.
- **Blocked after many attempts?** Let's Encrypt limits how often it issues, so try with `--staging` first.
- **Renewed, but browsers still say expired?** Nginx holds the old certificate in memory. If you used `certonly`, add `--deploy-hook "systemctl reload nginx"`.
- **Trap:** Close port 80 for safety and HTTPS keeps working, until the certificate expires because every renewal failed and nobody noticed.
