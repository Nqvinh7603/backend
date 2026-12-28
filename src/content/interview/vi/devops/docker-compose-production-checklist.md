---
status: hidden
title: "Dùng Docker Compose trên production: restart policy, healthcheck, giới hạn tài nguyên và ghim tag image thế nào?"
level: mid
access: pro
order: 420
subtopic: docker
tier: extended
tags: [docker-compose, docker, deployment, production]
posts: [docker-compose-production-mot-vps]
related: [docker-compose-when-to-use, docker-non-root-healthcheck, vps-docker-compose-blue-green-rollback]
quiz:
  question: "Compose production dùng `image: myapp:latest`. Bản mới lỗi, cần quay về bản trước. Vấn đề là gì?"
  options:
    - "Không sao: `docker compose down` rồi `up` là tự về bản trước"
    - "Compose tự giữ lịch sử image, chạy `docker compose rollback`"
    - "`latest` đã trỏ sang bản lỗi, không biết bản trước là tag nào"
    - "Chỉ cần xoá cache Docker là image cũ được kéo lại"
  answer: 2
  why: "`latest` là nhãn di động: bản mới ghi đè nó. Ghim tag theo version hoặc git SHA thì rollback chỉ là đổi tag và `up -d`. Compose không có lệnh rollback."
  wrong:
    - "`up` lại vẫn chạy `myapp:latest`, mà `latest` giờ là bản lỗi."
    - "Compose không có lệnh `rollback` và không ghi lại bản nào đã chạy trước đó."
    - "Kéo lại `latest` thì vẫn ra bản lỗi; xoá image local còn có thể mất luôn bản cũ duy nhất."
---

## Trả lời ngắn

Bổ sung vào file Compose cho dev: tự khởi động lại, healthcheck, trần RAM/CPU, trần log. Ghim tag image theo version để quay về bản trước được.

```mermaid
flowchart TD
  P["Tag cố định: app:1.4.2"] --> U["docker compose up -d"]
  U --> H["healthcheck: healthy?"]
  U -->|"process thoát"| R["restart: unless-stopped"]
  H --> L["mem_limit, log max-size"]
```

**3 ý phải nói:**

1. Không dùng `latest` trên production.
2. Healthcheck chỉ gắn nhãn, không tự restart.
3. `up -d` thay container gây gián đoạn ngắn.

## 1. Những dòng cần thêm vào `compose.yaml`

VPS reboot sau khi cập nhật kernel, app không tự lên lại vì file Compose thiếu restart policy. Trên production, thêm:

- `restart: unless-stopped` để chạy lại khi process chết hoặc máy reboot.
- `healthcheck` cho DB, kèm `depends_on` với `condition: service_healthy` ở app, để chờ DB nhận kết nối.
- `mem_limit: 1g` và `cpus: 1.0`, tránh một service rò bộ nhớ làm sập cả máy.
- `logging` với `max-size: 10m`, `max-file: 3` để log không làm đầy ổ đĩa.
- `ports: ["127.0.0.1:8080:8080"]` để chỉ Nginx trên máy gọi được app.

## 2. Ghim tag image để rollback

Bản mới lỗi mà file ghi `app:latest` thì bạn không biết bản trước là tag nào, vì `latest` đã trỏ sang bản lỗi. Hãy dùng version hoặc git SHA: CI ghi `APP_TAG=1.4.2` vào `.env`, file Compose viết `image: app:${APP_TAG}`. Rollback là đổi lại tag rồi `docker compose up -d`.

Tag vẫn có thể bị ghi đè trên registry; thêm digest `@sha256:...` thì chắc chắn đúng image.

## 3. `docker compose up -d` làm rớt request vài giây

Compose dừng container cũ rồi mới chạy container mới. App Java khởi động mất vài giây tới vài chục giây, trong lúc đó Nginx trả 502. Cần tránh thì chạy blue-green sau Nginx.

## Câu hỏi nối tiếp

- **Secret để đâu?** File `.env` quyền 600, không vào Git; hoặc `secrets:` của Compose.
- **Kiểm file trước khi chạy?** `docker compose config` in ra cấu hình cuối, báo lỗi cú pháp. Nó in cả secret, đừng để lọt vào log CI.
- **Bẫy:** Chờ healthcheck cứu container bị treo. Docker chỉ gắn nhãn `unhealthy`, còn `restart:` chỉ chạy khi process thoát, nên cần cảnh báo hoặc một tiến trình giám sát.
