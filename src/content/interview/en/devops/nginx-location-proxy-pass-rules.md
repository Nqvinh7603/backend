---
title: "In what order does Nginx match locations, and what changes when proxy_pass has a trailing slash?"
level: mid
access: free
order: 150
tags: [nginx, routing]
posts: [reverse-proxy-nginx-routing]
related: [reverse-proxy-vs-forward-proxy, nginx-upstream-keepalive-buffering-retry]
---

## Short answer

Nginx finds **the longest matching prefix location**; it stops immediately on an **exact `=` match** or if the longest prefix has **`^~`**; otherwise it tries **regexes** (`~`, `~*`) **in file order**, and the first match wins; if no regex matches, the longest prefix is used. With `proxy_pass`, **no URI** keeps the path as is, while **a URI** (even just `/`) replaces the matched part of the location with that URI.

## 1. In what order are locations chosen?

1. `location = /health`: exact match, **stop immediately**.
2. The **longest** matching prefix is remembered; if it has `^~`, stop without checking regexes.
3. **Regexes in file order**; the first match wins (order matters, not length).
4. No regex matched: use the prefix from step 2.

## 2. `proxy_pass` and the trailing `/`

```nginx
location /api/ { proxy_pass http://be:8080;  }  # /api/orders → backend gets /api/orders
location /api/ { proxy_pass http://be:8080/; }  # /api/orders → backend gets /orders
```

- The two sides must **match**: `location /api/` with `proxy_pass .../`.
- Writing `location /api` (no `/`) with `proxy_pass .../` turns `/api/orders` into **`//orders`**, and `/apiv2` matches unintentionally.
- In regex locations or when `proxy_pass` uses variables, Nginx **can't substitute the path**; use `rewrite` or pass the full URI.

## 3. How do you verify the config?

- `nginx -t` checks syntax.
- A debug header (`add_header X-Loc api;`) or logging `$uri`, `$upstream_addr` shows **which location handled it**.

## Summary

- `=` → longest prefix (`^~` stops) → regexes in order → prefix.
- `proxy_pass` with a URI replaces the matched part; without one, keeps the path.
- The trailing `/` on location and proxy_pass must match.
- `nginx -t` and debug headers to verify.

## Follow-up questions

- **When is `try_files` used?** Serving an SPA: `try_files $uri /index.html;`.
- **Where is `^~` useful?** Static directories, so a regex (e.g. `~* \.php$`) doesn't steal them.
- **Trap:** "The longest location always wins." A matching regex beats a prefix without `^~`.

::::deep[Stripping the `/api` prefix can break links]
When the backend generates absolute links or redirects (`Location: /login`), stripping `/api` in Nginx means the backend doesn't know it lives under `/api`, so returned links lack the prefix and break. Two options: **keep the prefix** and set the backend's context path (`server.servlet.context-path=/api`), or send `X-Forwarded-Prefix` and enable forwarded-header handling (`server.forward-headers-strategy=framework`).
::::
