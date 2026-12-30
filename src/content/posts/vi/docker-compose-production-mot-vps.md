---
status: hidden
title: "Docker Compose cho production trên một VPS"
description: "Một VPS 4 GB chạy bằng đúng file compose của máy dev: app ăn hết RAM, kernel giết Postgres, log chiếm 18 GB. Những dòng cần thêm trước khi cho file đó lên production, và những việc Compose vẫn không làm giúp bạn."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [docker-compose, docker, deployment, linux]
---

:::summary
File compose của máy dev chạy được trên server, cho tới khi có thứ hỏng mà không ai ngồi đó. Thêm giới hạn RAM và log, tự khởi động lại, đợi database sẵn sàng, ghim image theo commit và chỉ mở cổng cho Nginx. Compose vẫn có vài giây gián đoạn mỗi lần deploy, và không tự khởi động lại một container bị treo.
:::

VPS có 4 GB RAM, chạy app, Postgres và Redis bằng file compose mang nguyên từ máy dev lên. Một đêm app rò bộ nhớ, ăn tới 3,8 GB. Máy hết RAM, kernel phải giết bớt một process, và nó chọn Postgres. Sáng hôm sau đĩa cũng đã đầy, vì log JSON của Docker lên tới 18 GB.

## File compose.yaml cho production: giới hạn RAM, log, healthcheck

**Trên server không có ai ngồi bật lại, nên giới hạn RAM, giới hạn log và cách khởi động lại phải khai sẵn trong file compose.**

```yaml
services:
  app:
    image: registry.gitlab.com/acme/shop:${APP_TAG}   # APP_TAG=3f9c2ab, không phải latest
    restart: unless-stopped
    env_file: .env                                    # không commit
    ports: ["127.0.0.1:8080:8080"]                    # chỉ Nginx trên máy gọi được
    mem_limit: 1g
    depends_on:
      db: { condition: service_healthy }
    logging: { driver: json-file, options: { max-size: "10m", max-file: "3" } }
  db:
    image: postgres:19.0
    restart: unless-stopped
    environment: { POSTGRES_USER: shop, POSTGRES_PASSWORD: "${DB_PASSWORD}" }   # DB_PASSWORD in .env
    volumes: ["pgdata:/var/lib/postgresql"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U shop"], interval: 5s, retries: 10 }
volumes:
  pgdata:
# ghi APP_TAG=3f9c2ab vào .env, rồi: docker compose pull app && docker compose up -d   -> chỉ tạo lại app
```

| Dòng | Tác dụng | Điều kiện |
| --- | --- | --- |
| `mem_limit` | App rò tới 1 GB thì chỉ container app bị giết | Tổng các giới hạn nhỏ hơn RAM của máy, chừa phần cho hệ điều hành |
| `logging` | Giữ nhiều nhất ba file 10 MB | Khai cho cả service khác, không thì Docker ghi mãi |
| `restart: unless-stopped` | Bật lại khi process thoát hoặc máy khởi động lại | Docker phải tự chạy cùng máy: `systemctl is-enabled docker` |
| `condition: service_healthy` | App đợi tới khi `pg_isready` trả lời | Thiếu nó, `depends_on` chỉ đợi container được bật |
| Tag là mã commit | Biết đang chạy bản nào, rollback về bản nào | Không dùng `latest` |

## Docker mở cổng 8080 ra internet dù ufw đang chặn

**Viết `8080:8080` là mở cổng ra internet, vì Docker tự thêm luật iptables và traffic không đi qua luật của ufw.**

`ufw status` vẫn báo đang chặn, mà từ ngoài vào được thẳng app, không HTTPS.

```mermaid
flowchart TD
  U["Người dùng"] --> N["Nginx hoặc Caddy :443"]
  N -->|"127.0.0.1:8080"| A["app: tag SHA, mem 1g"]
  A -->|"đợi healthy"| D["db: volume, không mở port"]
  A --> L["log: max-size 10m"]
```

- App: viết `127.0.0.1:8080:8080`, chỉ process trên chính server gọi được.
- Database: bỏ hẳn `ports`. App gọi `db:5432` qua mạng riêng của Compose.
- Mật khẩu: để trong `.env` cạnh file compose, `chmod 600`, có tên trong `.gitignore`.

Trước khi chạy, gõ `docker compose config` để thấy biến nào thiếu. Lệnh này in cả mật khẩu, đừng dán kết quả vào kênh chat.

## Compose không restart app treo, không chỉnh heap, không blue-green

**Compose hợp với một máy và vài service, nhưng ba việc nó không làm thì bạn phải tự lo.**

| Compose không làm | Hậu quả | Cách bù |
| --- | --- | --- |
| Bật lại app bị treo | Container `unhealthy` vẫn chạy, vì `restart` chỉ phản ứng khi process thoát | `-XX:+ExitOnOutOfMemoryError` và uptime check gọi từ ngoài |
| Chỉnh heap cho JVM | `-Xmx1g` sớm muộn cũng vượt 1 GB, container chết với exit 137, log không có lỗi | Bắt đầu với `-XX:MaxRAMPercentage=75` rồi đo và chỉnh |
| Deploy không gián đoạn | `up -d` dừng container cũ rồi mới bật cái mới | Tự làm blue-green như bài [deploy Spring Boot lên VPS](https://steelreed.com/posts/deploy-spring-boot-vps-systemd-nginx/) |

Con số 1 GB tính cho cả process: heap, metaspace và stack của từng thread. Không đặt gì thì JVM chỉ lấy một phần tư làm heap.

Khi cần nhiều máy, tự thay máy chết hay co giãn theo tải thì chuyển sang ECS hoặc Kubernetes.

## Bài tập

### Bài 1: Tìm nguyên nhân lỗi 502 sau mỗi lần deploy

Sau mỗi lần chạy `docker compose pull && docker compose up -d`, người dùng gặp lỗi 502 khoảng 20 giây. AI đề xuất thêm `restart: always` cho app. Có đúng không?

::::deep[Lời giải Bài 1]
Không. Container cũ đã dừng, container mới thì Spring Boot còn đang khởi động. Trong 20 giây đó Nginx không kết nối được tới app nên trả 502. `restart` không liên quan gì tới khoảng này.

Cho app khởi động nhanh hơn thì đỡ được một phần. Để Nginx thử lại (`proxy_next_upstream`) chỉ có ích khi còn một bản khác để thử.

Muốn hết hẳn thì blue-green: chạy bản mới ở cổng khác, đợi nó healthy, đổi upstream của Nginx sang đó, rồi mới dừng bản cũ.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| restart policy | /ˈriː.stɑːrt ˈpɑː.lə.si/ | quy tắc tự chạy lại | "Every service has restart unless-stopped." |
| health check | /helθ tʃek/ | lệnh kiểm còn sống | "The app waits until the database health check passes." |
| memory limit | /ˈmem.ɚ.i ˈlɪm.ɪt/ | giới hạn RAM | "A memory limit stops one container from starving the host." |
| pin a tag | /pɪn ə tæɡ/ | ghim phiên bản image | "We pin images to the commit SHA, never latest." |
| log rotation | /lɑːɡ roʊˈteɪ.ʃən/ | xoay vòng, giới hạn log | "Docker log rotation keeps three files of ten megabytes." |
