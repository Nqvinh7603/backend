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

Chưa cần Kubernetes cho chuyện này. Ba việc dưới đây làm theo thứ tự, xong việc nào là đỡ ngay việc đó.

## Giao app cho systemd trông

Việc đầu tiên là chuyện đêm qua. Ubuntu có sẵn systemd, chương trình khởi động và trông chừng các service trên máy. Bạn mô tả app trong một file, gọi là unit file:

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

Chạy `systemctl enable --now order-api`. Từ giờ app chết thì 5 giây sau được chạy lại, máy reboot thì app tự lên, còn log xem bằng `journalctl -u order-api -f`. Mật khẩu database để trong `app.env` với quyền 600. Sửa unit file xong nhớ `systemctl daemon-reload`, không thì systemd vẫn dùng bản cũ.

## Đặt Nginx ở cửa

App đang mở cổng 8080 ra Internet, không có HTTPS. Cho Nginx đứng trước giữ cổng 80 và 443, còn app chỉ nghe `127.0.0.1`. Trỏ tên miền về máy rồi chạy `sudo certbot --nginx -d api.example.com`, certbot xin chứng chỉ, sửa cấu hình Nginx và chuyển HTTP sang HTTPS cho bạn. Giữ cổng 80 mở, lần gia hạn nào nó cũng cần. Thử `certbot renew --dry-run` ngay hôm nay, đừng để tới hôm chứng chỉ hết hạn mới biết là hỏng.

Firewall chỉ mở 22, 80 và 443. Nếu app chạy trong Docker thì để ý thêm một chỗ: `ports: "8081:8080"` mở cổng ra ngoài và đi vòng qua cả ufw. Phải viết `127.0.0.1:8081:8080`.

## Hai bản cạnh nhau, đổi trong một lần reload

Còn 40 giây 502 mỗi lần deploy. Chúng đến từ khoảng trống giữa lúc bản cũ tắt và bản mới khởi động xong, nên đừng tắt bản cũ vội.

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
# rollback: ghi lại port của $LIVE vào upstream, reload Nginx
```

`reload` không cắt ai cả: worker cũ của Nginx làm xong request đang cầm rồi mới nghỉ, worker mới nhận khách theo cấu hình mới. Bản mới không khoẻ sau 60 giây thì script dừng, khách vẫn ở bản cũ và không biết gì.

Đừng gộp `nginx -t && systemctl reload nginx` vào một dòng. Với `set -e`, vế đầu của `&&` lỗi thì bash vẫn chạy tiếp, file `live` bị ghi sai, và lần deploy sau sẽ thay đúng bản đang phục vụ khách.

Địa chỉ `/actuator/health/readiness` có sẵn từ Spring Boot 4. Boot 3 chạy ngoài Kubernetes thì phải bật `management.endpoint.health.probes.enabled=true`.

## Trước khi tắt bản cũ

Bản cũ còn chạy là bạn còn đường lui, nên để nó thêm 5 tới 10 phút. Muốn quay lại thì ghi port cũ vào file upstream rồi reload.

Đường lui đó chỉ dùng được nếu database vẫn hợp với code cũ. Hai bản dùng chung một PostgreSQL, nên migration đổi tên hay xoá cột trong cùng lần deploy là bản cũ hỏng ngay, kể cả khi chưa ai rollback. Thêm trước, xoá ở lần sau.

RAM là chỗ hay vấp nhất trên máy nhỏ. Trong vài phút ấy có hai JVM cùng PostgreSQL, máy 4 GB phải tính `-Xmx` cho cả hai. Job hẹn giờ cũng chạy ở cả hai bản, cần [khoá chung](https://steelreed.com/posts/cron-job/). Còn kết nối WebSocket hay SSE thì ở lại worker cũ tới khi đóng, đặt `worker_shutdown_timeout` và cho client tự nối lại.

Cách này sống khoẻ khi có một máy và vài service. Máy chết thì cả hai bản cùng chết, tới lúc không chấp nhận được chuyện đó thì mới là lúc thêm máy thứ hai và load balancer.

## Bài tập

### Bài 1: Duyệt unit file AI viết

AI ghi: "chạy ổn định, tự khởi động lại, an toàn". Đặt nó cạnh unit file ở trên, tìm những chỗ khác nhau và nói xem mỗi chỗ gây chuyện gì.

```ini
[Service]
User=root
ExecStart=/usr/bin/java -jar /opt/order-api/app.jar --spring.datasource.password=S3cret
Restart=always
```

::::deep[Lời giải Bài 1]
App chạy bằng root, nên một lỗ hổng trong app là mất cả máy. Mật khẩu nằm ngay trên dòng lệnh, ai gõ `ps aux` hay `systemctl status` cũng đọc được.

Thiếu phần `[Install]`, nên `systemctl enable` không có tác dụng gì và chuyện đêm qua sẽ lặp lại. `Restart=always` thì chạy lại cả khi app tự thoát bình thường, `on-failure` hợp hơn, kèm `RestartSec=5`.

Thiếu `SuccessExitStatus=143` thì nhẹ hơn: JVM nhận SIGTERM sẽ thoát với mã 143, và systemd ghi mỗi lần dừng bình thường là failed. Để lâu thì không ai còn tin trạng thái failed nữa.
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
