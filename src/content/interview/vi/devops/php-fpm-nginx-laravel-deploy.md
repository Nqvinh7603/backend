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

Nginx tự trả file tĩnh, còn request PHP thì chuyển cho PHP-FPM qua FastCGI. Queue worker chạy nền do systemd giữ, scheduler do cron gọi mỗi phút.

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

## 1. `GET /orders/42` đi từ Nginx sang PHP-FPM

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

Trong `public/` không có file nào tên `orders/42`, nên `try_files` chuyển sang `index.php`. Nginx gửi request này qua socket cho một process PHP-FPM, Laravel chạy rồi trả kết quả về. File CSS có thật trong `public/` thì Nginx trả luôn.

Số process PHP tối đa là `pm.max_children`. Khi tất cả đều bận, request mới phải chờ.

## 2. Các lệnh deploy và lý do `queue:restart` đứng cuối

1. `composer install --no-dev --optimize-autoloader`
2. `php artisan migrate --force`
3. `php artisan config:cache && php artisan route:cache`
4. `systemctl reload php8.3-fpm` để xoá OPcache
5. `php artisan queue:restart`

Worker là process sống lâu, giữ code đã nạp trong RAM. Lệnh cuối báo nó thoát sau job hiện tại, systemd mở lại với code mới. Sau bước 3, `env()` gọi ngoài file config trả `null`. User chạy FPM (`www-data`) cần quyền ghi vào `storage/` và `bootstrap/cache/`.

## 3. Queue worker chạy bằng systemd, scheduler chạy bằng cron

Tạo một unit systemd chạy `php artisan queue:work` với `Restart=always`. Scheduler chỉ cần một dòng cron, còn lịch từng việc khai trong code Laravel:

```text
* * * * * php /var/www/app/artisan schedule:run
```

## Câu hỏi nối tiếp

- **502 khác 504 thế nào?** 502 là FPM không trả lời được; 504 là script chạy quá `fastcgi_read_timeout`.
- **Chạy trong Docker?** Hai container `nginx` và `php-fpm` chung volume code, Nginx dùng `fastcgi_pass php-fpm:9000`.
- **Đổi symlink `current` mà vẫn chạy code cũ?** OPcache nhớ theo đường dẫn. Dùng `$realpath_root` như trên, hoặc reload FPM sau mỗi lần đổi.
- **Bẫy:** Trỏ `root` vào thư mục gốc dự án thì ai cũng tải được `/.env`, trong đó có mật khẩu DB.
