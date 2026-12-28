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

Nginx serves static files itself and passes PHP requests to PHP-FPM over FastCGI. The queue worker runs in the background under systemd, and cron calls the scheduler every minute.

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

## 1. `GET /orders/42` from Nginx to PHP-FPM

```nginx
root /var/www/app/public;
location / {
    try_files $uri $uri/ /index.php?$query_string;
}
location ~ \.php$ {
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
    fastcgi_pass unix:/run/php/php8.3-fpm.sock;
}
```

There is no file called `orders/42` in `public/`, so `try_files` falls through to `index.php`. Nginx sends the request over the socket to a PHP-FPM process, where Laravel runs and returns the response. A CSS file that does exist in `public/` is served by Nginx directly.

The maximum number of PHP processes is `pm.max_children`. When all of them are busy, new requests wait.

## 2. The deploy commands, and why `queue:restart` comes last

1. `composer install --no-dev --optimize-autoloader`
2. `php artisan migrate --force`
3. `php artisan config:cache && php artisan route:cache`
4. `systemctl reload php8.3-fpm` to clear OPcache
5. `php artisan queue:restart`

A worker is a long-lived process that keeps the code it loaded in RAM. The last command tells it to exit after its current job, and systemd starts it again on the new code. After step 3, `env()` called outside config files returns `null`. The FPM user (`www-data`) needs write access to `storage/` and `bootstrap/cache/`.

## 3. The queue worker runs under systemd, the scheduler under cron

Create a systemd unit that runs `php artisan queue:work` with `Restart=always`. The scheduler needs only one cron line; the timing of each task is declared in Laravel code:

```text
* * * * * php /var/www/app/artisan schedule:run
```

## Follow-up questions

- **How does a 502 differ from a 504?** 502 means FPM could not answer; 504 means the script ran past `fastcgi_read_timeout`.
- **In Docker?** Two containers, `nginx` and `php-fpm`, sharing the code volume, with `fastcgi_pass php-fpm:9000` in Nginx.
- **Switched the `current` symlink but old code still runs?** OPcache caches by path. Use `$realpath_root` as above, or reload FPM after each switch.
- **Trap:** Point `root` at the project folder and anyone can download `/.env`, with the DB password in it.
