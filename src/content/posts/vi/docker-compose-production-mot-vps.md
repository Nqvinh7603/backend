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

VPS có 4 GB RAM, chạy app, Postgres và Redis bằng file compose mang nguyên từ máy dev lên. Một đêm app rò bộ nhớ, ăn tới 3,8 GB. Máy hết RAM, kernel phải giết bớt một process, và nó chọn Postgres. Sáng hôm sau kiểm tra thì thấy đĩa cũng đã đầy, vì log JSON của Docker đã lên 18 GB.

Ở máy dev, có gì hỏng thì bạn đang ngồi ngay đó để bật lại. Trên server lúc nửa đêm thì không có ai, nên những việc bạn vẫn làm bằng tay phải được khai sẵn trong file compose.

## File compose.yaml cho production: giới hạn RAM, log, healthcheck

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

Dòng `mem_limit` ngăn được sự cố đêm đó. Khi app rò bộ nhớ tới 1 GB thì chính container app bị giết, Postgres không bị ảnh hưởng. Tổng các giới hạn phải nhỏ hơn RAM của máy, chừa một phần cho hệ điều hành. Dòng `logging` giữ cho container app nhiều nhất ba file log 10 MB, và các service khác cũng nên khai như vậy. Không khai thì mặc định Docker ghi log mãi mà không xoá.

`restart: unless-stopped` bật lại container khi process thoát, và khi máy khởi động lại. Trường hợp máy khởi động lại chỉ đúng khi Docker cũng tự chạy cùng máy, kiểm bằng `systemctl is-enabled docker`.

`depends_on` không kèm điều kiện chỉ đợi container database được bật, trong khi Postgres cần thêm vài giây mới nhận kết nối. Có `condition: service_healthy` thì app đợi tới lúc `pg_isready` trả lời.

Image của app gắn mã commit. Với `latest`, bạn không biết đang chạy bản nào, và lúc cần rollback thì cũng không biết quay về bản nào.

## Docker mở cổng 8080 ra internet dù ufw đang chặn

Ở máy dev ai cũng viết `8080:8080`. Trên server, dòng đó mở cổng ở mọi địa chỉ, và Docker tự thêm luật iptables riêng nên traffic không đi qua luật của ufw. `ufw status` báo đang chặn mà từ ngoài vẫn vào được thẳng app, không qua Nginx, không HTTPS. Thêm `127.0.0.1:` phía trước thì chỉ các process trên chính server gọi được.

```mermaid
flowchart TD
  U["Người dùng"] --> N["Nginx hoặc Caddy :443"]
  N -->|"127.0.0.1:8080"| A["app: tag SHA, mem 1g"]
  A -->|"đợi healthy"| D["db: volume, không mở port"]
  A --> L["log: max-size 10m"]
```

Database thì bỏ hẳn `ports`. App gọi `db:5432` qua mạng riêng của Compose, không cần cổng nào ra ngoài.

Mật khẩu để trong file `.env` cạnh file compose, `chmod 600`, có tên trong `.gitignore`. Trước khi chạy, gõ `docker compose config` để xem file sau khi đã thay biến. Thiếu biến nào là thấy ngay. Lệnh này in cả mật khẩu, nên đừng dán kết quả vào kênh chat.

## Compose không restart app treo, không chỉnh heap, không blue-green

Container bị đánh dấu `unhealthy` vẫn cứ chạy. `restart` chỉ phản ứng khi process thoát, còn app bị treo mà process chưa thoát thì không được bật lại. Thêm `-XX:+ExitOnOutOfMemoryError` để JVM tự thoát khi hết heap, và đặt một uptime check gọi từ bên ngoài để biết sớm khi app không trả lời.

Compose cũng không biết JVM cần bao nhiêu RAM. Con số 1 GB tính cho cả process, gồm heap, metaspace và stack của từng thread. Đặt `-Xmx1g` thì sớm muộn cũng vượt, container chết với exit 137 mà trong log không có lỗi nào. Không đặt gì thì JVM chỉ lấy một phần tư giới hạn làm heap, phần còn lại thường bị bỏ phí. Mình sẽ bắt đầu với `-XX:MaxRAMPercentage=75` rồi nhìn số đo mà chỉnh.

Việc thứ ba là deploy không gián đoạn. `up -d` dừng container cũ rồi mới bật container mới, nên luôn có một khoảng thời gian app không trả lời. Muốn hết hẳn gián đoạn thì tự làm blue-green như trong bài [deploy Spring Boot lên VPS](https://steelreed.com/posts/deploy-spring-boot-vps-systemd-nginx/).

Với một máy, vài service và một team nhỏ, mình vẫn chọn Compose. Khi cần nhiều máy, cần tự thay máy chết hay co giãn theo tải thì chuyển sang ECS hoặc Kubernetes, đừng viết thêm script để bù cho Compose.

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
