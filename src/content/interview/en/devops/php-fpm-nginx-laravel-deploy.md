---
status: hidden
title: "Deploying a PHP (Laravel) app with Nginx + PHP-FPM: how does a request flow, and how do queue workers and cron run?"
level: mid
access: pro
order: 440
subtopic: proxy
tier: extended
tags: [php, laravel, nginx, php-fpm, deployment]
posts: []
related: [nginx-in-front-of-spring-boot, spring-boot-systemd-service, cron-vs-systemd-timer]
quiz:
  question: "After a Laravel deploy, queued jobs still run the old code. Which step is missing?"
  options:
    - "`php artisan queue:restart`: workers are long-lived and keep old code in RAM"
    - "Restart Nginx to clear PHP's cache"
    - "Run `composer install` again on the production box"
    - "Delete the `vendor` folder and redeploy from scratch"
  answer: 0
  why: "Web requests load fresh code each time, but `queue:work` runs forever with the code it loaded. `queue:restart` tells workers to exit after the current job; supervisor or systemd starts them again. Nginx holds no PHP code."
  wrong:
    - "Nginx holds no PHP code. The old code sits in the worker process's memory."
    - "`composer install` only updates libraries on disk; a running worker reloads nothing."
    - "However fresh the files on disk, a worker that was not restarted keeps running the code it loaded earlier."
---

## Short answer

**Nginx** takes the request, serves static files itself and passes `.php` to **PHP-FPM** (a pool of PHP processes) over **FastCGI**. Laravel adds two background parts: the **queue worker** (kept alive by systemd/supervisor) and the **scheduler** (cron every minute).

```mermaid
flowchart TD
  U["Browser"] --> N["Nginx :443"]
  N -->|"static files"| S["public/css, js"]
  N -->|"fastcgi_pass"| F["PHP-FPM pool"]
  F --> D["MySQL / PostgreSQL"]
  W["queue:work (systemd)"] --> D
```

**3 points to say:**

1. Nginx `root` points at `public/`.
2. A 502 is usually PHP-FPM down or a wrong socket.
3. Run `queue:restart` after each deploy.

## 1. How does Nginx talk to PHP-FPM?

Like a front desk and a kitchen: the desk hands out water itself (static files) and sends cooked orders to the kitchen (PHP-FPM).

- `root /var/www/app/public;` so `.env` and code are not served.
- `try_files $uri $uri/ /index.php?$query_string;`
- `fastcgi_pass unix:/run/php/php8.3-fpm.sock;`
- `pm.max_children` in the pool sets the process count; when all are busy, requests wait.

## 2. What are the deploy steps?

1. `composer install --no-dev --optimize-autoloader`
2. `php artisan migrate --force`
3. `php artisan config:cache && php artisan route:cache` (from now on `env()` called outside config files returns `null`)
4. `systemctl reload php8.3-fpm` (clears OPcache), then `php artisan queue:restart`

`storage/` and `bootstrap/cache/` must be writable by the FPM user (`www-data`).

## 3. Where do the queue and cron run?

| Job | How it runs |
| --- | --- |
| Queue worker | `php artisan queue:work`, a systemd unit with `Restart=always` |
| Scheduler | cron: `* * * * * php /var/www/app/artisan schedule:run` |

## Follow-up questions

- **502 or 504?** 502: FPM did not answer (down, wrong socket path); 504: the script ran past `fastcgi_read_timeout`.
- **In Docker?** Two containers, `nginx` and `php-fpm`, sharing the code volume, with `fastcgi_pass php:9000`.
- **Symlink deploys (`current`) still serve old code?** OPcache caches by path; use `$realpath_root` in Nginx, or reload FPM after each switch.
- **Trap:** pointing `root` at the project root, so anyone can download `/.env`.
