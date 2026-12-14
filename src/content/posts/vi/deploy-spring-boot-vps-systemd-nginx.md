---
status: hidden
title: "Deploy Spring Boot lên VPS Linux: systemd, Nginx HTTPS và blue-green rollback"
description: "Đưa một service Spring Boot lên một VPS Ubuntu 24.04 mà không cần Kubernetes: chạy bằng systemd, Nginx làm HTTPS với Let's Encrypt, rồi nâng lên blue-green bằng Docker Compose để deploy không rớt request và rollback trong vài giây."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [deployment, linux, systemd, nginx, blue-green, docker-compose]
---

:::summary
```mermaid
flowchart TD
  U["Người dùng HTTPS"] --> N["Nginx :443, chứng chỉ Let's Encrypt"]
  N --> B["blue :8081, bản đang chạy"]
  N -.-> G["green :8082, bản mới"]
  B --> D["PostgreSQL"]
  G --> D
```

- Bước 1: app chạy bằng **systemd** với user riêng, tự chạy lại khi chết và khi server khởi động lại.
- Bước 2: **Nginx** giữ port 80/443, **certbot** xin và tự gia hạn chứng chỉ, app chỉ nghe `127.0.0.1`.
- Bước 3: **blue-green**: bản mới chạy cạnh bản cũ, khoẻ rồi mới đổi upstream và `reload` Nginx.
- Rollback là đổi upstream về bản cũ vẫn đang chạy: vài giây, không build lại.
- Migration phải chạy được với cả hai bản, vì hai bản dùng chung database.

**Đọc tiếp nếu:** bạn đang deploy bằng `scp app.jar` rồi `nohup java -jar &`, và mỗi lần deploy là vài chục giây trang trắng.
:::

## 1. Vấn đề

Service chạy bằng `nohup java -jar` trên một VPS 4 GB. Mỗi lần deploy: kill bản cũ, chạy bản mới, 40 giây người dùng thấy 502. Đêm qua server khởi động lại, app không chạy lại, tới 8 giờ sáng mới có người báo.

## 2. Ý chính

Đi ba bước, mỗi bước giải một nỗi đau. Giống mở quán: trước hết có người trông quán cố định (systemd), rồi có cửa và khoá đàng hoàng (Nginx + HTTPS), cuối cùng là đổi ca mà không đóng cửa (blue-green).

| Bước | Giải quyết | Công cụ |
| --- | --- | --- |
| Chạy như service | chết không ai biết, reboot là mất | unit systemd, `journalctl -u` |
| Cửa vào HTTPS | TLS, chứng chỉ hết hạn, lộ port 8080 | Nginx, certbot, ufw |
| Deploy không rớt request | 502 mỗi lần deploy, rollback chậm | Docker Compose, upstream Nginx |

### 2.1 Bước 1 và 2 cần nhớ gì?

- Unit file có `User=app`, `Restart=on-failure`, `EnvironmentFile=` quyền 600.
- `sudo certbot --nginx -d api.example.com` sửa sẵn cấu hình 443 và redirect 80 → 443; giữ port 80 mở để gia hạn.
- App chỉ nghe `127.0.0.1`, firewall chỉ mở 22, 80, 443.

### 2.2 Khi nào dùng blue-green trên một máy?

| Dùng khi | Không dùng khi |
| --- | --- |
| một VPS, vài service, cần deploy giữa giờ | RAM không đủ chạy hai bản cùng lúc |
| cần rollback trong vài giây | cần nhiều máy, tự co giãn: dùng load balancer hoặc Kubernetes |
| migration đã theo kiểu expand → contract | migration đổi tên, xoá cột trong cùng bản |

### 2.3 Chạy thật hay vấp ở đâu?

- **Máy hết RAM lúc deploy**: blue và green chạy cùng lúc. Tính `-Xmx` cho hai bản, và chỉ dừng bản cũ khi bản mới đã ổn vài phút: trước đó nó là đường rollback.
- **Đổi upstream rồi bản cũ vẫn phục vụ**: kết nối dài (WebSocket, SSE) nằm lại ở worker Nginx cũ tới khi đóng. Đặt `worker_shutdown_timeout` và cho client tự kết nối lại.
- **Rollback xong lại lỗi**: bản mới đã ghi dữ liệu mà code cũ không đọc được. Expand → contract áp dụng cho cả dữ liệu, không chỉ schema.

## 3. Script deploy

Compose có hai service `blue` (`127.0.0.1:8081`) và `green` (`127.0.0.1:8082`), cùng `image: registry.example.com/order-api:${TAG}`. Nginx có `upstream app { include /etc/nginx/upstream-app.conf; }`.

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
sudo nginx -t && sudo systemctl reload nginx                # đổi traffic, không rớt request
echo "$NEXT" > live
# rollback: ghi lại port của $LIVE vào upstream, reload Nginx
```

`/actuator/health/readiness` bật sẵn ở Spring Boot 4; Boot 3 chạy ngoài Kubernetes phải đặt `management.endpoint.health.probes.enabled=true`, không thì script chờ đủ 60 giây rồi bỏ. Nền tảng khác: app Go hay Node.js dùng y hệt, chỉ đổi đường dẫn health check.

## 4. Làm việc với AI

**Giao cho AI:** nháp unit file, `compose.yaml`, script deploy và cấu hình Nginx từ mô tả của bạn.

**Tự kiểm:**

- [ ] Unit file không chạy bằng root, secret nằm trong `EnvironmentFile` quyền 600.
- [ ] Port của container bind `127.0.0.1:`, không publish ra `0.0.0.0` (Docker đi vòng qua ufw).
- [ ] Script có `set -euo pipefail`, dừng và giữ bản cũ khi health check không qua.
- [ ] `nginx -t` chạy trước `reload`; `certbot renew --dry-run` chạy được.
- [ ] Tổng `-Xmx` của hai bản cộng Postgres vẫn vừa RAM máy.

## 5. Bài tập

### Bài 1: Duyệt unit file AI viết

AI mô tả: "chạy ổn định, tự khởi động lại, an toàn". Tìm lỗi.

```ini
[Service]
User=root
ExecStart=/usr/bin/java -jar /opt/order-api/app.jar --spring.datasource.password=S3cret
Restart=always
```

::::deep[Lời giải Bài 1]
- `User=root`: lỗ hổng trong app thành quyền root trên máy; tạo user `app`.
- Mật khẩu nằm trong `ExecStart`: ai chạy `ps aux` hay `systemctl status` cũng thấy; chuyển vào `EnvironmentFile` quyền 600.
- Thiếu `[Install]` với `WantedBy=multi-user.target`: `enable` không có tác dụng, reboot là app không chạy.
- `Restart=always` chạy lại cả khi app tự thoát bình thường; `on-failure` hợp hơn, thêm `RestartSec=5` (`systemctl stop` thì không bao giờ bị chạy lại).
- Thiếu `SuccessExitStatus=143`: JVM thoát với mã 143 khi nhận SIGTERM, nên systemd ghi mỗi lần dừng bình thường là failed.
::::

## Tóm tắt

- systemd thay `nohup`: user riêng, `Restart=on-failure`, `enable`, log bằng `journalctl -u`.
- Nginx + certbot giữ HTTPS; port 80 mở để gia hạn và redirect.
- Blue-green: chạy bản mới cạnh bản cũ, health check, đổi upstream, `reload`.
- Rollback là đổi upstream về; migration phải tương thích ngược.

Đọc thêm: [GitLab CI cho Spring Boot](/posts/gitlab-ci-cho-spring-boot).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| unit file | /ˈjuː.nɪt faɪl/ | file mô tả service của systemd | "The unit file restarts the app on failure." |
| reverse proxy | /rɪˈvɝːs ˈprɑːk.si/ | máy đứng trước app nhận request | "Nginx is our reverse proxy and terminates TLS." |
| upstream | /ˈʌp.striːm/ | nhóm máy phía sau proxy | "We switch the upstream to green after the health check." |
| health check | /helθ tʃek/ | kiểm app sẵn sàng | "The script waits for the readiness health check." |
| roll back | /roʊl bæk/ | quay về bản trước | "Rolling back takes seconds because blue is still running." |
| backward compatible | /ˈbæk.wɚd kəmˈpæt.ə.bəl/ | tương thích ngược | "Every migration must be backward compatible with the live version." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
