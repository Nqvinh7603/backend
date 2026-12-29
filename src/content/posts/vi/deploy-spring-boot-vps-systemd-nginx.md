---
status: hidden
title: "Deploy Spring Boot lên VPS Linux: systemd, Nginx HTTPS và blue-green rollback"
description: "Từ `nohup java -jar` tới deploy không ai thấy 502, trên đúng một VPS Ubuntu 26.04. Làm lần lượt: để systemd trông app, đặt Nginx và HTTPS phía trước, rồi chạy hai bản cạnh nhau để đổi bản và rollback trong vài giây."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [deployment, linux, systemd, nginx, blue-green, docker-compose]
---

:::summary
Một VPS vẫn deploy êm được. Để systemd khởi động lại app khi nó chết hoặc khi máy reboot, để Nginx giữ HTTPS, rồi chạy bản mới cạnh bản cũ và chỉ chuyển khách sang khi bản mới đã khoẻ. Bản cũ cứ để chạy thêm vài phút, muốn quay lại chỉ mất vài giây.
:::

Service của bạn chạy trên một VPS 4 GB bằng `nohup java -jar app.jar &`. Mỗi lần deploy là kill bản cũ, chạy bản mới, và 40 giây khách thấy trang 502. Đêm qua nhà cung cấp khởi động lại máy. App không tự lên, và tới 8 giờ sáng mới có người gọi báo.

Chưa cần Kubernetes cho chuyện này. Ba việc dưới đây làm theo thứ tự, và mỗi việc làm xong là có tác dụng ngay.

## Chạy Spring Boot bằng systemd để app tự khởi động lại

Việc đầu tiên là để app tự chạy lại sau khi máy reboot như đêm qua. Ubuntu có sẵn systemd, chương trình khởi động và theo dõi các service trên máy. Bạn mô tả app trong một file, gọi là unit file:

```ini
# /etc/systemd/system/order-api.service
[Unit]
Description=Order API
After=network-online.target
Wants=network-online.target

[Service]
User=app
EnvironmentFile=/etc/order-api/app.env
ExecStart=/usr/bin/java -Xmx512m -jar /opt/order-api/app.jar
Restart=on-failure
RestartSec=5
SuccessExitStatus=143

[Install]
WantedBy=multi-user.target
```

Chạy `systemctl enable --now order-api`. Từ giờ app gặp lỗi và thoát thì 5 giây sau được chạy lại, máy reboot thì app tự lên, còn log xem bằng `journalctl -u order-api -f`. Mật khẩu database để trong `app.env` với quyền 600. Sửa unit file xong nhớ `systemctl daemon-reload`, không thì systemd vẫn dùng bản cũ.

## Đặt Nginx làm reverse proxy và bật HTTPS với certbot

App đang mở cổng 8080 ra Internet, không có HTTPS. Đặt Nginx phía trước để nhận request ở cổng 80 và 443 rồi chuyển cho app, còn app chỉ nghe `127.0.0.1`. Trỏ tên miền về máy rồi chạy `sudo certbot --nginx -d api.example.com`, certbot xin chứng chỉ, sửa cấu hình Nginx và chuyển HTTP sang HTTPS cho bạn. Giữ cổng 80 mở vì certbot cần nó mỗi lần gia hạn. Chạy thử `certbot renew --dry-run` ngay hôm nay để chắc việc gia hạn chạy được.

Firewall chỉ mở 22, 80 và 443. Nếu app chạy trong Docker thì cần để ý thêm: `ports: "8081:8080"` mở cổng ra Internet, kể cả khi ufw đang chặn cổng đó. Phải viết `127.0.0.1:8081:8080`.

## Deploy blue-green với Docker Compose và Nginx reload

Việc còn lại là 40 giây lỗi 502 mỗi lần deploy. Lỗi xảy ra từ lúc bản cũ tắt tới khi bản mới khởi động xong. Cách sửa là chạy bản mới trước, chuyển request sang rồi mới tắt bản cũ, gọi là deploy blue-green.

```mermaid
flowchart TD
  U["Người dùng HTTPS"] --> N["Nginx :443, chứng chỉ Let's Encrypt"]
  N --> B["blue :8081, bản đang chạy"]
  N -.-> G["green :8082, bản mới"]
  B --> D["PostgreSQL"]
  G --> D
```

Từ bước này app chạy bằng Docker Compose, và `restart: unless-stopped` làm phần việc của unit file ở trên. Compose có hai service `blue` (`127.0.0.1:8081`) và `green` (`127.0.0.1:8082`), cùng dùng `image: registry.example.com/order-api:${TAG}`. Trong cấu hình Nginx có `upstream app { include /etc/nginx/upstream-app.conf; }`, và script chỉ việc đổi file nhỏ đó:

```bash
#!/usr/bin/env bash
set -euo pipefail
TAG="${1:?cần image tag}"
cd /opt/order-api
LIVE=$(cat live)                                            # blue hoặc green
if [ "$LIVE" = blue ]; then NEXT=green PORT=8082; else NEXT=blue PORT=8081; fi
TAG="$TAG" docker compose up -d --no-deps "$NEXT"           # bản mới cạnh bản cũ
for i in $(seq 1 30); do                                    # chờ tối đa 60 giây
  curl -fsS "http://127.0.0.1:$PORT/actuator/health/readiness" >/dev/null && break
  [ "$i" = 30 ] && { echo "$NEXT không khoẻ, giữ $LIVE"; exit 1; }
  sleep 2
done
echo "server 127.0.0.1:$PORT;" | sudo tee /etc/nginx/upstream-app.conf >/dev/null
sudo nginx -t                                               # sai cấu hình thì script dừng ở đây
sudo systemctl reload nginx                                 # đổi traffic, không rớt request
echo "$NEXT" > live
# rollback: ghi lại port của $LIVE vào upstream, reload Nginx, ghi $LIVE vào file live
```

`reload` không ngắt request đang chạy: worker cũ của Nginx xử lý xong request đang giữ rồi mới thoát, worker mới nhận request theo cấu hình mới. Nếu sau 60 giây bản mới vẫn chưa sẵn sàng thì script dừng, và khách vẫn dùng bản cũ bình thường.

Đừng gộp `nginx -t && systemctl reload nginx` vào một dòng. Với `set -e`, vế đầu của `&&` lỗi thì bash vẫn chạy tiếp, file `live` bị ghi sai, và lần deploy sau sẽ thay đúng bản đang phục vụ khách.

Địa chỉ `/actuator/health/readiness` có sẵn từ Spring Boot 4. Boot 3 chạy ngoài Kubernetes thì phải bật `management.endpoint.health.probes.enabled=true`.

## Rollback, migration và RAM khi hai bản cùng chạy

Bản cũ còn chạy thì bạn còn rollback nhanh được, nên giữ nó thêm 5 tới 10 phút. Muốn quay lại thì ghi port cũ vào file upstream, reload Nginx, rồi ghi tên bản cũ (`blue` hoặc `green`) vào file `live`. Quên bước cuối thì lần deploy sau thay nhầm bản đang phục vụ khách.

Rollback chỉ dùng được nếu database vẫn tương thích với code cũ. Hai bản dùng chung một PostgreSQL, nên migration đổi tên hay xoá cột trong cùng lần deploy là bản cũ hỏng ngay, kể cả khi chưa ai rollback. Hãy thêm cột mới trước, và để việc xoá cột cũ sang lần deploy sau.

Máy nhỏ dễ thiếu RAM trong lúc deploy. Trong vài phút đó máy chạy hai JVM cùng PostgreSQL, nên với 4 GB phải tính `-Xmx` cho cả hai. Job hẹn giờ cũng chạy ở cả hai bản, cần [khoá chung](https://steelreed.com/posts/cron-job/). Còn kết nối WebSocket hay SSE thì ở lại worker cũ tới khi đóng, đặt `worker_shutdown_timeout` và cho client tự nối lại.

Cách này phù hợp khi có một máy và vài service. Máy hỏng thì cả hai bản cùng ngừng. Khi không chấp nhận được rủi ro đó thì thêm máy thứ hai và load balancer.

## Bài tập

### Bài 1: Tìm lỗi trong unit file systemd do AI viết

AI ghi: "chạy ổn định, tự khởi động lại, an toàn". So nó với unit file ở trên, tìm những chỗ khác nhau và nêu hậu quả của mỗi chỗ.

```ini
[Service]
User=root
ExecStart=/usr/bin/java -jar /opt/order-api/app.jar --spring.datasource.password=S3cret
Restart=always
```

::::deep[Lời giải Bài 1]
App chạy bằng root, nên một lỗ hổng trong app có thể giúp kẻ tấn công chiếm cả máy. Mật khẩu nằm ngay trên dòng lệnh, ai gõ `ps aux` hay `systemctl status` cũng đọc được.

Thiếu phần `[Install]`, nên `systemctl enable` không có tác dụng, và máy reboot thì app vẫn không tự lên. `Restart=always` thì chạy lại cả khi app tự thoát bình thường, `on-failure` hợp hơn, kèm `RestartSec=5`.

Thiếu `SuccessExitStatus=143` thì nhẹ hơn: JVM nhận SIGTERM sẽ thoát với mã 143, và systemd ghi mỗi lần dừng bình thường là failed. Lâu dần bạn không phân biệt được lần nào là lỗi thật.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| unit file | /ˈjuː.nɪt faɪl/ | file mô tả service của systemd | "The unit file restarts the app on failure." |
| reverse proxy | /rɪˈvɝːs ˈprɑːk.si/ | máy đứng trước app nhận request | "Nginx is our reverse proxy and terminates TLS." |
| upstream | /ˈʌp.striːm/ | nhóm máy phía sau proxy | "We switch the upstream to green after the health check." |
| health check | /helθ tʃek/ | kiểm app sẵn sàng | "The script waits for the readiness health check." |
| roll back | /roʊl bæk/ | quay về bản trước | "Rolling back takes seconds because blue is still running." |
| backward compatible | /ˈbæk.wɚd kəmˈpæt.ə.bəl/ | tương thích ngược | "Every migration must be backward compatible with the live version." |
