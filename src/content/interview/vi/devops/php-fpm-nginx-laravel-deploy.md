---
status: hidden
title: "Deploy app PHP (Laravel) với Nginx + PHP-FPM: request đi thế nào, queue worker và cron chạy ra sao?"
level: mid
access: pro
order: 440
subtopic: proxy
tier: extended
tags: [php, laravel, nginx, php-fpm, deployment]
posts: []
related: [nginx-in-front-of-spring-boot, spring-boot-systemd-service, cron-vs-systemd-timer]
quiz:
  question: "Sau deploy Laravel, job trong queue vẫn chạy theo code cũ. Thiếu bước nào?"
  options:
    - "`php artisan queue:restart`: worker là process sống lâu, giữ code cũ trong RAM"
    - "Restart Nginx để xoá cache của PHP"
    - "Chạy lại `composer install` trên máy production"
    - "Xoá thư mục `vendor` rồi deploy lại từ đầu"
  answer: 0
  why: "Request web nạp code mới mỗi lần, nhưng `queue:work` là process chạy mãi, giữ code đã nạp. `queue:restart` báo worker thoát êm sau job hiện tại; supervisor hay systemd chạy lại. Nginx không giữ code PHP."
  wrong:
    - "Nginx không giữ code PHP nào. Code cũ nằm trong RAM của process worker."
    - "`composer install` chỉ cập nhật thư viện trên đĩa; worker đang chạy không nạp lại gì."
    - "File trên đĩa có mới tới đâu thì worker chưa restart vẫn chạy code đã nạp từ trước."
---

## Trả lời ngắn

**Nginx** nhận request, tự trả file tĩnh, chuyển file `.php` cho **PHP-FPM** (nhóm process chạy PHP) qua **FastCGI**. Laravel còn hai thứ chạy nền: **queue worker** (systemd/supervisor giữ sống) và **scheduler** (cron mỗi phút).

```mermaid
flowchart TD
  U["Trình duyệt"] --> N["Nginx :443"]
  N -->|"file tĩnh"| S["public/css, js"]
  N -->|"fastcgi_pass"| F["PHP-FPM pool"]
  F --> D["MySQL / PostgreSQL"]
  W["queue:work (systemd)"] --> D
```

**3 ý phải nói:**

1. Nginx trỏ `root` vào `public/`.
2. 502 thường là PHP-FPM chết hoặc sai socket.
3. Deploy xong phải `queue:restart`.

## 1. Nginx nói chuyện với PHP-FPM thế nào?

Giống quầy lễ tân và bếp: lễ tân tự đưa nước (file tĩnh), món nấu thì chuyển vào bếp (PHP-FPM).

- `root /var/www/app/public;` để `.env` và code không lộ ra web.
- `try_files $uri $uri/ /index.php?$query_string;`
- `fastcgi_pass unix:/run/php/php8.3-fpm.sock;`
- Số process do `pm.max_children` trong pool quyết định; hết process thì request phải chờ.

## 2. Các bước deploy?

1. `composer install --no-dev --optimize-autoloader`
2. `php artisan migrate --force`
3. `php artisan config:cache && php artisan route:cache` (từ đây `env()` gọi ngoài file config trả `null`)
4. `systemctl reload php8.3-fpm` (xoá OPcache), rồi `php artisan queue:restart`

Thư mục `storage/` và `bootstrap/cache/` phải ghi được bởi user chạy FPM (`www-data`).

## 3. Queue và cron chạy ở đâu?

| Việc | Cách chạy |
| --- | --- |
| Queue worker | `php artisan queue:work`, unit systemd `Restart=always` |
| Scheduler | cron: `* * * * * php /var/www/app/artisan schedule:run` |

## Câu hỏi nối tiếp

- **502 hay 504?** 502: FPM không trả lời (chết, sai đường socket); 504: script chạy quá `fastcgi_read_timeout`.
- **Chạy trong Docker?** Hai container `nginx` và `php-fpm` chung volume code, `fastcgi_pass php:9000`.
- **Deploy kiểu đổi symlink `current` mà vẫn chạy code cũ?** OPcache nhớ theo đường dẫn; dùng `$realpath_root` trong Nginx, hoặc reload FPM sau mỗi lần đổi.
- **Bẫy:** trỏ `root` vào thư mục gốc dự án, ai cũng tải được `/.env`.
